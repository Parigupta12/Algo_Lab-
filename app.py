"""
AlgoLab - Flask backend
Run:  python app.py      then open http://127.0.0.1:5000
"""
import math
import random
import time
from functools import lru_cache

from flask import Flask, jsonify, render_template, request

import algorithms as alg

app = Flask(__name__)

PATTERNS = {"random", "sorted", "reverse", "nearly"}
TRACE_ALGOS = {"merge", "quick_random", "quick_first", "quick_median3", "binary"}
QUADRATIC_CAP = 8000          # O(n^2) runs are skipped above this size
MAX_N = 64000


class BadRequest(Exception):
    pass


@app.errorhandler(BadRequest)
def bad_request(e):
    return jsonify({"error": str(e)}), 400


def body():
    return request.get_json(silent=True) or {}


def num(d, key, lo, hi, default=None, kind=int):
    v = d.get(key, default)
    try:
        v = kind(v)
    except (TypeError, ValueError):
        raise BadRequest(f"'{key}' must be a number")
    if not (lo <= v <= hi):
        raise BadRequest(f"'{key}' must be between {lo} and {hi}")
    return v


def pattern_of(d):
    p = d.get("pattern", "random")
    if p not in PATTERNS:
        raise BadRequest("unknown pattern")
    return p


@app.get("/")
def index():
    return render_template("index.html")


# ------------------------------------------------------------------ visualiser
@app.post("/api/array")
def api_array():
    d = body()
    n = num(d, "n", 4, 120, 40)
    return jsonify({"array": alg.make_array(n, pattern_of(d), num(d, "seed", 0, 10 ** 9, 7))})


@app.post("/api/trace")
def api_trace():
    d = body()
    algo = d.get("algo")
    if algo not in TRACE_ALGOS:
        raise BadRequest("unknown algorithm")
    arr = d.get("array")
    if arr is None:
        arr = alg.make_array(num(d, "n", 4, 120, 40), pattern_of(d), num(d, "seed", 0, 10 ** 9, 7))
    if not isinstance(arr, list) or not (2 <= len(arr) <= 120) or not all(isinstance(x, int) for x in arr):
        raise BadRequest("array must be 2-120 integers")
    seed = num(d, "seed", 0, 10 ** 9, 1)
    events = []
    out = {"algo": algo}
    if algo == "binary":
        arr = sorted(arr)
        rng = random.Random(seed)
        if d.get("target_mode") == "absent":
            target = rng.choice([x for x in range(arr[0] - 5, arr[-1] + 5) if x not in set(arr)])
        else:
            target = rng.choice(arr)
        idx, probes = alg.binary_search(arr, target, events.append)
        out.update(target=target, result=idx, stats={"comparisons": probes, "moves": 0})
    elif algo == "merge":
        _, c, w = alg.merge_sort(arr, events.append)
        out["stats"] = {"comparisons": c, "moves": w}
    else:
        _, c, s = alg.quick_sort(arr, algo.split("_", 1)[1], events.append, seed)
        out["stats"] = {"comparisons": c, "moves": s}
    out.update(array=arr, events=events)
    return jsonify(out)


# ------------------------------------------------------------------ benchmark
def cap_for(algo, pattern):
    if algo == "insertion":
        return MAX_N if pattern == "sorted" else QUADRATIC_CAP
    if algo == "quick_first":
        return QUADRATIC_CAP if pattern != "random" else MAX_N
    return MAX_N


@app.post("/api/benchmark")
def api_benchmark():
    d = body()
    algos = d.get("algos", [])
    sizes = d.get("sizes", [])
    if not algos or any(a not in alg.SORTERS for a in algos):
        raise BadRequest("choose at least one valid algorithm")
    if not sizes or len(sizes) > 8 or not all(isinstance(s, int) and 16 <= s <= MAX_N for s in sizes):
        raise BadRequest(f"choose up to 8 sizes between 16 and {MAX_N}")
    pattern = pattern_of(d)
    repeats = num(d, "repeats", 1, 5, 3)
    sizes = sorted(set(sizes))
    arrays = {n: alg.make_array(n, pattern, seed=11) for n in sizes}
    t_start = time.perf_counter()
    results = {}
    for a in algos:
        label, fn = alg.SORTERS[a]
        rows = []
        for n in sizes:
            if n > cap_for(a, pattern):
                rows.append({"n": n, "skipped": True})
                continue
            best, cmp_ = math.inf, None
            for r in range(repeats):
                t0 = time.perf_counter()
                res, cmp_ = fn(arrays[n])
                best = min(best, time.perf_counter() - t0)
                if r == 0 and res != sorted(arrays[n]):
                    raise BadRequest(f"{label} produced a wrong result (bug)")
            rows.append({"n": n, "ms": round(best * 1000, 4), "comparisons": cmp_})
        results[a] = {"label": label, "rows": rows}
    return jsonify({"pattern": pattern, "sizes": sizes, "results": results,
                    "cap": QUADRATIC_CAP, "seconds": round(time.perf_counter() - t_start, 2)})


# ------------------------------------------------------------------ lab
@app.post("/api/inversions")
def api_inversions():
    d = body()
    n = num(d, "n", 10, 6000, 1000)
    arr = alg.make_array(n, pattern_of(d), num(d, "seed", 0, 10 ** 9, 3))
    t0 = time.perf_counter()
    inv, c1 = alg.count_inversions(arr)
    t1 = time.perf_counter()
    inv_b, c2 = alg.count_inversions_brute(arr)
    t2 = time.perf_counter()
    return jsonify({"n": n, "inversions": inv, "agree": inv == inv_b, "dc": {"comparisons": c1, "ms": round((t1 - t0) * 1000, 2)},
                    "brute": {"comparisons": c2, "ms": round((t2 - t1) * 1000, 2)},
                    "max_possible": n * (n - 1) // 2})


@lru_cache(maxsize=1)
def karatsuba_series():
    rng = random.Random(5)
    rows = []
    for dg in (8, 16, 32, 64, 128, 256, 512, 1024):
        x = rng.randrange(10 ** (dg - 1), 10 ** dg)
        y = rng.randrange(10 ** (dg - 1), 10 ** dg)
        p, ops = alg.karatsuba(x, y)
        assert p == x * y
        rows.append({"digits": dg, "schoolbook": dg * dg, "karatsuba": ops})
    return rows


@app.post("/api/karatsuba")
def api_karatsuba():
    d = body()
    dg = num(d, "digits", 2, 2048, 256)
    rng = random.Random(num(d, "seed", 0, 10 ** 9, 9))
    x = rng.randrange(10 ** (dg - 1), 10 ** dg)
    y = rng.randrange(10 ** (dg - 1), 10 ** dg)
    t0 = time.perf_counter()
    p, ops = alg.karatsuba(x, y)
    ms = (time.perf_counter() - t0) * 1000
    short = lambda v: (str(v)[:14] + "…" + str(v)[-6:]) if len(str(v)) > 24 else str(v)
    return jsonify({"digits": dg, "x": short(x), "y": short(y), "product": short(p), "product_digits": len(str(p)),
                    "correct": p == x * y, "schoolbook_ops": dg * dg, "karatsuba_ops": ops,
                    "ms": round(ms, 2), "series": karatsuba_series()})


@app.post("/api/closest")
def api_closest():
    d = body()
    pts = d.get("points")
    if not isinstance(pts, list) or not (2 <= len(pts) <= 600):
        raise BadRequest("provide 2-600 points")
    try:
        pts = [(float(p[0]), float(p[1])) for p in pts]
    except (TypeError, ValueError, IndexError):
        raise BadRequest("points must be [x, y] pairs")
    t0 = time.perf_counter()
    dc = alg.closest_pair(pts)
    t1 = time.perf_counter()
    br = alg.closest_pair_brute(pts)
    t2 = time.perf_counter()
    dc["ms"], dc["brute_comparisons"], dc["brute_ms"] = round((t1 - t0) * 1000, 2), br["comparisons"], round((t2 - t1) * 1000, 2)
    dc["agree"] = abs(dc["distance"] - br["distance"]) < 1e-9
    return jsonify(dc)


@app.post("/api/select")
def api_select():
    d = body()
    n = num(d, "n", 10, 5000, 1000)
    trials = num(d, "trials", 5, 300, 100)
    which = d.get("which", "median")
    k = {"min": 0, "median": n // 2, "max": n - 1}.get(which)
    if k is None:
        raise BadRequest("which must be min, median or max")
    rng = random.Random(num(d, "seed", 0, 10 ** 9, 4))
    arr = rng.sample(range(10 * n), n)
    truth = sorted(arr)[k]
    comps = []
    for _ in range(trials):
        v, c = alg.quickselect(arr, k, rng)
        assert v == truth
        comps.append(c)
    return jsonify({"n": n, "k": k, "value": truth, "comparisons": comps, "mean": sum(comps) / trials,
                    "min": min(comps), "max": max(comps), "sort_cost": round(n * math.log2(n))})


if __name__ == "__main__":
    print("AlgoLab ready  ->  http://127.0.0.1:5000")
    app.run(host="127.0.0.1", port=5000, debug=False)

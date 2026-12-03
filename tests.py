"""Correctness tests for every algorithm.  Run:  python tests.py"""
import math
import random

from algorithms import (SORTERS, binary_search, closest_pair, closest_pair_brute,
                        count_inversions, count_inversions_brute, insertion_sort,
                        karatsuba, make_array, merge_sort, quick_sort, quickselect)

rng = random.Random(123)
passed = 0


def check(cond, msg):
    global passed
    assert cond, "FAILED: " + msg
    passed += 1


# ---- sorting: every sorter must agree with Python's sorted() on every pattern
for pattern in ("random", "sorted", "reverse", "nearly"):
    for n in (1, 2, 3, 10, 57, 300):
        arr = make_array(n, pattern, seed=n)
        for name, (_, fn) in SORTERS.items():
            res, _ = fn(arr)
            check(res == sorted(arr), f"{name} on {pattern} n={n}")

# ---- complexity sanity: counts follow theory
n = 4096
arr = make_array(n, "random")
_, c_merge, _ = merge_sort(arr)
check(c_merge <= n * math.log2(n), "merge sort comparisons <= n log2 n")
_, c_qr, _ = quick_sort(arr, "random")
check(c_qr < 2.2 * n * math.log2(n), "random quicksort ~ 1.39 n log2 n")
srt = make_array(1000, "sorted")
_, c_first, _ = quick_sort(srt, "first")
check(c_first == 1000 * 999 // 2, "first-pivot quicksort on sorted input is exactly n(n-1)/2")
_, c_med, _ = quick_sort(srt, "median3")
check(c_med < 1000 * math.log2(1000) * 1.5, "median-of-3 fixes the sorted-input case")

# ---- traces replay to a sorted array
for algo, kw in (("merge", {}), ("quick", {"pivot": "random"}), ("quick", {"pivot": "first"})):
    arr = make_array(40, "random", seed=5)
    ev = []
    (merge_sort(arr, emit=ev.append) if algo == "merge" else quick_sort(arr, emit=ev.append, **kw))
    state = list(arr)
    for e in ev:
        if e[0] == "swap":
            state[e[1]], state[e[2]] = state[e[2]], state[e[1]]
        elif e[0] == "set":
            state[e[1]] = e[2]
    check(state == sorted(arr), f"trace replay of {algo} {kw}")

# ---- binary search
arr = make_array(100, "sorted")
for t in arr[::7]:
    idx, probes = binary_search(arr, t)
    check(arr[idx] == t and probes <= math.log2(100) + 1, f"binary search finds {t}")
check(binary_search(arr, -5)[0] == -1, "binary search miss")

# ---- inversions
for _ in range(25):
    a = [rng.randrange(1000) for _ in range(rng.randrange(1, 80))]
    check(count_inversions(a)[0] == count_inversions_brute(a)[0], "inversions D&C == brute")
check(count_inversions([2, 4, 1, 3, 5])[0] == 3, "textbook example has 3 inversions")
check(count_inversions(list(range(50, 0, -1)))[0] == 50 * 49 // 2, "reverse array: n(n-1)/2")

# ---- Karatsuba
for d in (1, 2, 5, 17, 64, 300):
    for _ in range(5):
        x = rng.randrange(10 ** (d - 1), 10 ** d) if d > 1 else rng.randrange(1, 10)
        y = rng.randrange(10 ** (d - 1), 10 ** d) if d > 1 else rng.randrange(1, 10)
        check(karatsuba(x, y)[0] == x * y, f"karatsuba {d} digits")
_, ops_small = karatsuba(10 ** 255 + 7, 10 ** 255 + 9)
check(ops_small < 256 * 256, "karatsuba uses fewer digit products than schoolbook")

# ---- closest pair
for n in (2, 3, 4, 10, 50, 200):
    for _ in range(10):
        pts = [(rng.uniform(0, 100), rng.uniform(0, 100)) for _ in range(n)]
        a, b = closest_pair(pts), closest_pair_brute(pts)
        check(abs(a["distance"] - b["distance"]) < 1e-9, f"closest pair n={n}")
check(closest_pair([(1, 1)] * 5 + [(9, 9)])["distance"] == 0, "duplicate points")
pts = [(rng.uniform(0, 100), rng.uniform(0, 100)) for _ in range(400)]
check(closest_pair(pts)["comparisons"] < closest_pair_brute(pts)["comparisons"] / 10, "D&C does far fewer comparisons")

# ---- randomized selection
for _ in range(40):
    a = rng.sample(range(10000), rng.randrange(1, 200))
    k = rng.randrange(len(a))
    check(quickselect(a, k, rng)[0] == sorted(a)[k], "quickselect == sorted()[k]")
big = rng.sample(range(10 ** 6), 2000)
avg = sum(quickselect(big, 1000, rng)[1] for _ in range(60)) / 60
check(avg < 5 * 2000, "quickselect is linear on average")

print(f"All {passed} checks passed.")

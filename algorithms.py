"""
AlgoLab - algorithm implementations
-----------------------------------
Every algorithm here is instrumented: it counts the basic operations it performs
(comparisons / moves) so that complexity can be verified *independently of the
speed of the computer*, and (for the visualiser) it can emit a trace of events.

Trace events (compact lists, replayed by the browser):
    ["range", lo, hi]   active sub-array
    ["cmp", i, j]       compare a[i] with a[j]   (j = -1 -> compare with the search target)
    ["swap", i, j]      swap a[i] and a[j]
    ["set", k, value]   write value to a[k]       (merge step)
    ["pivot", i]        pivot is at position i
    ["fixed", i]        element at i is in its final position
    ["found", i] / ["notfound"]   binary search outcome
"""
import math
import random

# ------------------------------------------------------------------ inputs


def make_array(n, pattern="random", seed=7):
    """Distinct integers in one of four classic input patterns."""
    rng = random.Random(seed)
    vals = sorted(rng.sample(range(10, 10 + max(3 * n, 100)), n))
    if pattern == "sorted":
        return vals
    if pattern == "reverse":
        return vals[::-1]
    if pattern == "nearly":
        for _ in range(max(1, n // 25)):
            i, j = rng.randrange(n), rng.randrange(n)
            vals[i], vals[j] = vals[j], vals[i]
        return vals
    rng.shuffle(vals)
    return vals


# ------------------------------------------------------------------ sorting


def merge_sort(a, emit=None):
    """Top-down merge sort.  T(n) = 2T(n/2) + O(n).  Returns (sorted, comparisons, writes)."""
    a = list(a)
    cmp = wr = 0

    def rec(lo, hi):
        nonlocal cmp, wr
        if hi <= lo:
            return
        mid = (lo + hi) // 2
        if emit:
            emit(["range", lo, hi])
        rec(lo, mid)
        rec(mid + 1, hi)
        left, right = a[lo:mid + 1], a[mid + 1:hi + 1]
        nl, nr = len(left), len(right)
        i = j = 0
        out = []
        while i < nl and j < nr:
            cmp += 1
            if emit:
                emit(["cmp", lo + i, mid + 1 + j])
            if left[i] <= right[j]:
                out.append(left[i])
                i += 1
            else:
                out.append(right[j])
                j += 1
        out.extend(left[i:])
        out.extend(right[j:])
        a[lo:hi + 1] = out
        wr += len(out)
        if emit:                       # writes are replayed after the comparisons so the
            for off, v in enumerate(out):   # compared bars still show their original values
                emit(["set", lo + off, v])

    rec(0, len(a) - 1)
    return a, cmp, wr


def quick_sort(a, pivot="random", emit=None, seed=1):
    """QuickSort with the classic 'swap pivot to the front, then partition' scheme.

    pivot: 'random' (expected O(n log n)), 'first' (O(n^2) on sorted input),
           'median3' (median of first / middle / last).
    Iterative (explicit stack) so that worst-case inputs cannot overflow Python's
    recursion limit.  Returns (sorted, comparisons, swaps).
    """
    a = list(a)
    rng = random.Random(seed)
    cmp = sw = 0
    stack = [(0, len(a) - 1)]
    while stack:
        lo, hi = stack.pop()
        if lo > hi:
            continue
        if lo == hi:
            if emit:
                emit(["fixed", lo])
            continue
        if emit:
            emit(["range", lo, hi])
        if pivot == "random":
            p = rng.randint(lo, hi)
        elif pivot == "median3":
            mid = (lo + hi) // 2
            p = sorted([(a[lo], lo), (a[mid], mid), (a[hi], hi)])[1][1]
        else:
            p = lo
        if p != lo:
            a[lo], a[p] = a[p], a[lo]
            sw += 1
            if emit:
                emit(["swap", lo, p])
        pv = a[lo]
        if emit:
            emit(["pivot", lo])
        i = lo + 1
        for j in range(lo + 1, hi + 1):
            cmp += 1
            if emit:
                emit(["cmp", j, lo])
            if a[j] < pv:
                if i != j:
                    a[i], a[j] = a[j], a[i]
                    sw += 1
                    if emit:
                        emit(["swap", i, j])
                i += 1
        if lo != i - 1:
            a[lo], a[i - 1] = a[i - 1], a[lo]
            sw += 1
            if emit:
                emit(["swap", lo, i - 1])
        if emit:
            emit(["fixed", i - 1])
        stack.append((i, hi))        # right part
        stack.append((lo, i - 2))    # left part (popped first)
    return a, cmp, sw


def insertion_sort(a):
    """O(n^2) baseline.  Returns (sorted, comparisons, shifts)."""
    a = list(a)
    cmp = wr = 0
    for i in range(1, len(a)):
        key = a[i]
        j = i - 1
        while j >= 0:
            cmp += 1
            if a[j] > key:
                a[j + 1] = a[j]
                wr += 1
                j -= 1
            else:
                break
        a[j + 1] = key
        wr += 1
    return a, cmp, wr


def binary_search(a, target, emit=None):
    """T(n) = T(n/2) + O(1).  Returns (index or -1, probes)."""
    lo, hi, probes = 0, len(a) - 1, 0
    while lo <= hi:
        if emit:
            emit(["range", lo, hi])
        mid = (lo + hi) // 2
        probes += 1
        if emit:
            emit(["cmp", mid, -1])
        if a[mid] == target:
            if emit:
                emit(["found", mid])
            return mid, probes
        if a[mid] < target:
            lo = mid + 1
        else:
            hi = mid - 1
    if emit:
        emit(["notfound"])
    return -1, probes


# one uniform entry point used by the benchmark: name -> (label, fn(arr) -> (sorted, comparisons|None))
SORTERS = {
    "merge": ("Merge Sort", lambda x: merge_sort(x)[:2]),
    "quick_random": ("Quick Sort (random pivot)", lambda x: quick_sort(x, "random")[:2]),
    "quick_median3": ("Quick Sort (median-of-3)", lambda x: quick_sort(x, "median3")[:2]),
    "quick_first": ("Quick Sort (first pivot)", lambda x: quick_sort(x, "first")[:2]),
    "insertion": ("Insertion Sort", lambda x: insertion_sort(x)[:2]),
    "timsort": ("Python sorted() (Timsort)", lambda x: (sorted(x), None)),
}

# ------------------------------------------------------------------ counting inversions


def count_inversions(a):
    """Piggy-backs on merge sort: O(n log n).  Returns (inversions, comparisons)."""
    a = list(a)
    cmp = 0

    def rec(lo, hi):
        nonlocal cmp
        if hi <= lo:
            return 0
        mid = (lo + hi) // 2
        inv = rec(lo, mid) + rec(mid + 1, hi)
        left, right = a[lo:mid + 1], a[mid + 1:hi + 1]
        i = j = 0
        k = lo
        while i < len(left) and j < len(right):
            cmp += 1
            if left[i] <= right[j]:
                a[k] = left[i]
                i += 1
            else:
                a[k] = right[j]
                j += 1
                inv += len(left) - i      # right[j] jumps over every remaining left element
            k += 1
        while i < len(left):
            a[k] = left[i]
            i += 1
            k += 1
        while j < len(right):
            a[k] = right[j]
            j += 1
            k += 1
        return inv

    return rec(0, len(a) - 1), cmp


def count_inversions_brute(a):
    n = len(a)
    inv = 0
    for i in range(n):
        ai = a[i]
        for j in range(i + 1, n):
            if ai > a[j]:
                inv += 1
    return inv, n * (n - 1) // 2


# ------------------------------------------------------------------ Karatsuba


def _digits(x):
    return len(str(x))


def karatsuba(x, y):
    """Karatsuba multiplication: T(n) = 3T(n/2) + O(n) = O(n^1.585).

    Returns (product, digit_multiplications).  The cost of a base case (one factor is a
    single digit) is the number of digit-by-digit products it needs.
    """
    ops = 0

    def k(x, y):
        nonlocal ops
        if x < 10 or y < 10:
            ops += _digits(x) * _digits(y)
            return x * y
        m = max(_digits(x), _digits(y)) // 2
        p = 10 ** m
        a, b = divmod(x, p)
        c, d = divmod(y, p)
        ac = k(a, c)
        bd = k(b, d)
        abcd = k(a + b, c + d)
        return ac * p * p + (abcd - ac - bd) * p + bd

    return k(x, y), ops


# ------------------------------------------------------------------ closest pair


def closest_pair(points):
    """Divide-and-conquer closest pair, O(n log n).

    points: list of (x, y).  Returns dict(distance, a, b, comparisons, split_x).
    """
    pts = [(float(x), float(y), i) for i, (x, y) in enumerate(points)]
    comps = 0

    def d2(p, q):
        nonlocal comps
        comps += 1
        return (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2

    def brute(P):
        best = (math.inf, None, None)
        for i in range(len(P)):
            for j in range(i + 1, len(P)):
                dd = d2(P[i], P[j])
                if dd < best[0]:
                    best = (dd, P[i], P[j])
        return best

    def rec(px, py):
        if len(px) <= 3:
            return brute(px)
        mid = len(px) // 2
        midx = px[mid][0]
        lx, rx = px[:mid], px[mid:]
        lids = {p[2] for p in lx}
        ly = [p for p in py if p[2] in lids]
        ry = [p for p in py if p[2] not in lids]
        bl, br = rec(lx, ly), rec(rx, ry)
        best = bl if bl[0] <= br[0] else br
        d = math.sqrt(best[0])
        strip = [p for p in py if abs(p[0] - midx) < d]
        for i in range(len(strip)):
            for j in range(i + 1, min(i + 8, len(strip))):   # only ~7 neighbours can be closer than d
                if strip[j][1] - strip[i][1] >= d:
                    break
                dd = d2(strip[i], strip[j])
                if dd < best[0]:
                    best = (dd, strip[i], strip[j])
                    d = math.sqrt(dd)
        return best

    px = sorted(pts)
    py = sorted(pts, key=lambda p: (p[1], p[0]))
    best = rec(px, py)
    return {"distance": math.sqrt(best[0]), "a": [best[1][0], best[1][1]],
            "b": [best[2][0], best[2][1]], "comparisons": comps,
            "split_x": px[len(px) // 2][0]}


def closest_pair_brute(points):
    best, pair, comps = math.inf, None, 0
    for i in range(len(points)):
        for j in range(i + 1, len(points)):
            comps += 1
            dd = (points[i][0] - points[j][0]) ** 2 + (points[i][1] - points[j][1]) ** 2
            if dd < best:
                best, pair = dd, (points[i], points[j])
    return {"distance": math.sqrt(best), "pair": pair, "comparisons": comps}


# ------------------------------------------------------------------ randomized selection


def quickselect(a, k, rng=None):
    """Randomized selection of the k-th smallest (0-based). Expected O(n).

    Returns (value, comparisons).  Assumes distinct elements.
    """
    rng = rng or random
    a = list(a)
    cmp = 0
    while True:
        if len(a) == 1:
            return a[0], cmp
        pv = a[rng.randrange(len(a))]
        lows = [x for x in a if x < pv]
        highs = [x for x in a if x > pv]
        cmp += len(a) - 1
        if k < len(lows):
            a = lows
        elif k == len(lows):
            return pv, cmp
        else:
            k -= len(lows) + 1
            a = highs

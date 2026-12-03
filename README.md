# AlgoLab — Divide & Conquer Algorithm Lab (A6 DAA Project)

An interactive lab that **implements, visualises, benchmarks and proves** the classic
divide-and-conquer algorithms from the Coursera course *Divide and Conquer, Sorting and
Searching, and Randomized Algorithms*. Every algorithm counts its own operations, so the
complexity claims are checked by experiment, not just stated.

## Run it (1 minute)
```
python -m pip install -r requirements.txt     # only Flask is needed
python app.py                                  # then open http://127.0.0.1:5000
python tests.py                                # optional: 328 correctness checks
```
Windows shortcut: double-click `run.bat`. Works offline (Chart.js is bundled).

## What is inside
| Tab | What it shows |
|---|---|
| **Visualizer** | Step-by-step Merge Sort, Quick Sort (random / first / median-of-3 pivot) and Binary Search with live comparison counters, a timeline scrubber, and **Race mode** (two algorithms on identical input) |
| **Benchmark** | Real timings + exact comparison counts for up to 6 algorithms on random / sorted / reverse / nearly-sorted input, log-log growth exponent and automatic insights |
| **D&C Lab** | ① Counting inversions ② Karatsuba multiplication ③ Closest pair of points (click to add points) ④ Randomized selection (QuickSelect) |
| **Master Theorem** | Solve T(n) = aT(n/b) + O(nᵈ) with presets (Merge Sort, Karatsuba, Strassen…) and a recursion-tree work-per-level chart |
| **About** | Complexity cheat-sheet, concepts covered, limitations |

## Files
| File | Purpose |
|---|---|
| `algorithms.py` | All algorithms (instrumented, optional event traces) |
| `tests.py` | 328 assertions: every algorithm vs a trusted reference, plus complexity sanity checks |
| `app.py` | Flask API: `/api/trace`, `/api/benchmark`, `/api/inversions`, `/api/karatsuba`, `/api/closest`, `/api/select` |
| `templates/`, `static/` | Dashboard (HTML, CSS, JS canvas) |
| `screenshots/` | Screens for the project report |

## Key results to quote (your numbers will differ slightly by computer)
* **Sorted input, n = 8,000:** first-pivot Quick Sort ≈ 1,000 ms vs random-pivot ≈ 12 ms (≈ 85× slower).
  First-pivot on sorted input makes exactly n(n−1)/2 comparisons (verified by test).
* Merge Sort: 112,704 comparisons at n = 16,000 (theory n·log₂n ≈ 223k upper bound).
* Counting inversions, n = 1,500: 13,933 comparisons vs 1,124,250 brute force (≈ 81× fewer).
* Karatsuba, 512 digits: 32,948 vs 262,144 digit products (87 % fewer); result verified against Python.
* Closest pair, 60 points: 69 distance checks vs 1,770 brute force.
* QuickSelect median of 2,000 numbers: ≈ 3.35 n comparisons on average vs n·log₂n ≈ 22k for sorting.
* Master Theorem: Merge Sort (2,2,1) → Θ(n log n); Karatsuba (3,2,1) → Θ(n^1.585); Binary Search (1,2,0) → Θ(log n).

## Limitations (say these honestly in the viva)
* Python timings include interpreter overhead; compare **growth shape**, not absolute speed (built-in `sorted()` is C).
* Quick Sort uses distinct values; many duplicates need a 3-way partition.
* O(n²) runs are capped at n = 8,000 so the demo stays responsive.

## Viva cheat-sheet
* **Why is random-pivot Quick Sort expected O(n log n)?** A random pivot lands in the middle half with probability ½, so the expected recursion depth is O(log n) and each level costs O(n).
* **Why does first-pivot Quick Sort fail on sorted data?** The pivot is the minimum each time → T(n) = T(n−1) + O(n) = O(n²).
* **State the Master Theorem.** For T(n) = aT(n/b) + O(nᵈ): a = bᵈ → n^d log n; a < bᵈ → n^d; a > bᵈ → n^(log_b a).
* **Why is Karatsuba faster?** Three recursive multiplications instead of four: T(n) = 3T(n/2) + O(n) = O(n^1.585).
* **How do you count inversions in O(n log n)?** During the merge, when an element of the right half is taken first it forms an inversion with every element still left in the left half.
* **Why does the closest-pair strip need only 7 neighbours?** Points in a δ×2δ strip box are at least δ apart, so at most 8 fit.
* **When is QuickSelect O(n)?** Expected cost n + n/2 + n/4 + … ≈ 2n–4n comparisons; worst case O(n²) is vanishingly unlikely.

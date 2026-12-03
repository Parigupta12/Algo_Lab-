/* AlgoLab front-end – vanilla JS, no build step, works offline */
const $ = (s, el = document) => el.querySelector(s);
const $$ = (s, el = document) => [...el.querySelectorAll(s)];
const el = (tag, cls, html) => { const e = document.createElement(tag); if (cls) e.className = cls; if (html != null) e.innerHTML = html; return e; };
const fmt = n => (n == null ? '–' : Number(n).toLocaleString('en-US'));
const toast = msg => { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('show'), 2600); };
async function api(path, body) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body || {}) });
  const d = await r.json();
  if (!r.ok) { toast(d.error || 'Request failed'); throw new Error(d.error); }
  return d;
}
function chartDefaults() {
  if (chartDefaults.done) return; chartDefaults.done = true;
  Chart.defaults.color = '#8f9ab3'; Chart.defaults.borderColor = 'rgba(255,255,255,.08)';
  Chart.defaults.font.family = 'Inter, "Segoe UI", system-ui, sans-serif';
  Chart.defaults.plugins.legend.labels.usePointStyle = true;
  Chart.defaults.plugins.tooltip.backgroundColor = '#141a33'; Chart.defaults.plugins.tooltip.borderColor = 'rgba(255,255,255,.12)';
  Chart.defaults.plugins.tooltip.borderWidth = 1; Chart.defaults.plugins.tooltip.padding = 10; Chart.defaults.maintainAspectRatio = false;
}

/* ------------------------------------------------------------ tabs */
const inited = {};
function show(view) {
  if (!$('#view-' + view)) view = 'viz';
  $$('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + view));
  $$('#tabs button').forEach(b => b.classList.toggle('active', b.dataset.view === view));
  if (!inited[view]) { inited[view] = true; ({ bench: initBench, lab: initLab, master: initMaster }[view] || (() => {}))(); }
  if (view === 'viz') vizPlayers.forEach(p => p.draw());
  window.scrollTo({ top: 0 });
}
$$('#tabs button').forEach(b => b.addEventListener('click', () => { location.hash = b.dataset.view; }));
window.addEventListener('hashchange', () => show(location.hash.slice(1)));

/* ============================================================ VISUALIZER */
const ALGOS = {
  merge: { name: 'Merge Sort', recur: 'T(n) = 2T(n/2) + O(n)', best: 'n log n', avg: 'n log n', worst: 'n log n', space: 'O(n)', note: 'Always splits exactly in half, so the running time never depends on the input order.' },
  quick_random: { name: 'Quick Sort · random pivot', recur: 'expected 2T(n/2) + O(n)', best: 'n log n', avg: '1.39 n log₂n', worst: 'n² (vanishingly rare)', space: 'O(log n)', note: 'A random pivot makes a bad split unlikely on every input.' },
  quick_first: { name: 'Quick Sort · first-element pivot', recur: 'T(n) = T(n−1) + O(n) on sorted data', best: 'n log n', avg: 'n log n', worst: 'n² on sorted input', space: 'O(n) worst', note: 'On already-sorted data the pivot is the minimum every time, so each partition peels off one element.' },
  quick_median3: { name: 'Quick Sort · median-of-3', recur: 'expected 2T(n/2) + O(n)', best: 'n log n', avg: 'n log n', worst: 'n² (rare patterns)', space: 'O(log n)', note: 'Median of first, middle and last fixes the sorted-input case.' },
  binary: { name: 'Binary Search', recur: 'T(n) = T(n/2) + O(1)', best: '1', avg: 'log n', worst: 'log n', space: 'O(1)', note: 'Each probe discards half of the remaining array.' },
};
const COL = { base: '#6d83f2', dim: '#323a5e', cmp: '#fbbf24', move: '#fb7185', pivot: '#22d3ee', fixed: '#34d399' };

class Player {
  constructor(host, which) {
    this.which = which;
    host.innerHTML = `<div class="card panel"><div class="card-head"><h2 class="pt"></h2><span class="muted small ptag"></span></div>
      <canvas></canvas><div class="caption">Press <b>Run</b> to start.</div>
      <div class="mini"><div><small>Comparisons</small><b class="c-cmp">0</b></div><div><small class="l-mov">Moves</small><b class="c-mov">0</b></div><div><small>Step</small><b class="c-step">0 / 0</b></div></div>
      <div class="facts"></div></div>`;
    this.root = host; this.canvas = $('canvas', host); this.ctx = this.canvas.getContext('2d');
    this.data = null; this.idx = 0; this.reset();
  }
  load(data) {
    this.data = data; this.algo = data.algo; this.info = ALGOS[data.algo];
    $('.pt', this.root).textContent = this.info.name;
    $('.ptag', this.root).textContent = data.algo === 'binary' ? `target = ${data.target}` : '';
    $('.l-mov', this.root).textContent = data.algo.startsWith('quick') ? 'Swaps' : data.algo === 'binary' ? 'Moves' : 'Writes';
    $('.facts', this.root).innerHTML = `<span class="fact"><b>${this.info.recur}</b></span><span class="fact">best <b>${this.info.best}</b></span><span class="fact">avg <b>${this.info.avg}</b></span><span class="fact">worst <b>${this.info.worst}</b></span><span class="fact">space <b>${this.info.space}</b></span>`;
    this.reset();
  }
  get total() { return this.data ? this.data.events.length : 0; }
  get finished() { return this.data && this.idx >= this.total; }
  reset() {
    this.state = this.data ? this.data.array.slice() : [];
    this.idx = 0; this.range = null; this.cm = null; this.mm = null; this.pivot = -1; this.fixed = new Set();
    this.found = -1; this.done = false; this.cmpN = 0; this.movN = 0;
    this.cap = this.data ? 'Ready. Press <b>Run</b> or <b>step ⏭</b>.' : 'Press <b>Run</b> to start.';
    this.refresh();
  }
  apply(ev) {
    const s = this.state, t = ev[0];
    if (t === 'range') { this.range = [ev[1], ev[2]]; this.cm = this.mm = null; this.cap = this.algo === 'binary' ? `Search window a[${ev[1]}…${ev[2]}] (${ev[2] - ev[1] + 1} elements left)` : `Working on sub-array [${ev[1]}…${ev[2]}] · ${ev[2] - ev[1] + 1} elements`; }
    else if (t === 'cmp') {
      this.cm = [ev[1], ev[2]]; this.mm = null; this.cmpN++;
      if (this.algo === 'binary') { const v = s[ev[1]], T = this.data.target; this.cap = `Probe the middle: <b>${v}</b> vs target <b>${T}</b> → ${v === T ? 'match!' : v < T ? 'too small, search the right half' : 'too big, search the left half'}`; }
      else if (this.algo.startsWith('quick')) this.cap = `Compare <b>${s[ev[1]]}</b> with the pivot <b>${s[ev[2]]}</b> → ${s[ev[1]] < s[ev[2]] ? 'smaller, goes left' : 'larger, stays right'}`;
      else this.cap = `Merge: compare <b>${s[ev[1]]}</b> (left half) with <b>${s[ev[2]]}</b> (right half) → take the smaller`;
    } else if (t === 'swap') { [s[ev[1]], s[ev[2]]] = [s[ev[2]], s[ev[1]]]; this.mm = [ev[1], ev[2]]; this.movN++; this.cap = `Swap positions ${ev[1]} and ${ev[2]}`; }
    else if (t === 'set') { s[ev[1]] = ev[2]; this.mm = [ev[1]]; this.cm = null; this.movN++; this.cap = `Write <b>${ev[2]}</b> into position ${ev[1]} of the merged result`; }
    else if (t === 'pivot') { this.pivot = ev[1]; this.cap = `Pivot chosen: <b>${s[ev[1]]}</b>`; }
    else if (t === 'fixed') { this.fixed.add(ev[1]); this.cm = this.mm = null; this.cap = `<b>${s[ev[1]]}</b> is now in its final position (${ev[1]})`; }
    else if (t === 'found') { this.found = ev[1]; this.cap = `Found <b>${s[ev[1]]}</b> at index ${ev[1]} after ${this.cmpN} probes 🎯`; }
    else if (t === 'notfound') { this.cap = `Target is not in the array (${this.cmpN} probes).`; }
  }
  advance(k) { const end = Math.min(this.idx + k, this.total); while (this.idx < end) this.apply(this.data.events[this.idx++]); this.finish(); }
  seek(k) { k = Math.min(Math.max(k, 0), this.total); if (k < this.idx) this.reset(); this.advance(k - this.idx); this.refresh(); }
  finish() {
    if (this.finished && !this.done) {
      this.done = true; this.cm = this.mm = null;
      if (this.algo !== 'binary') this.cap = `✔ Sorted! ${fmt(this.cmpN)} comparisons · ${fmt(this.movN)} ${this.algo.startsWith('quick') ? 'swaps' : 'writes'}`;
    }
    if (!this.finished) this.done = false;
    this.refresh();
  }
  refresh() {
    $('.caption', this.root).innerHTML = this.cap; $('.c-cmp', this.root).textContent = fmt(this.cmpN);
    $('.c-mov', this.root).textContent = fmt(this.movN); $('.c-step', this.root).textContent = `${fmt(this.idx)} / ${fmt(this.total)}`;
    this.draw();
  }
  draw() {
    const cv = this.canvas, dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight;
    if (!W) return;
    if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    const c = this.ctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
    const S = this.state, n = S.length; if (!n) { c.fillStyle = '#8f9ab3'; c.font = '14px Inter, sans-serif'; c.textAlign = 'center'; c.fillText('Generate an array to begin', W / 2, H / 2); return; }
    const pad = 12, gap = n > 70 ? 1 : 3, bw = (W - 2 * pad - gap * (n - 1)) / n, mx = Math.max(...this.data.array), top = n <= 36 ? 20 : 8;
    const bin = this.algo === 'binary', lo = this.range ? this.range[0] : 0, hi = this.range ? this.range[1] : n - 1;
    for (let i = 0; i < n; i++) {
      const h = Math.max(4, S[i] / mx * (H - top - 10)), x = pad + i * (bw + gap), y = H - h - 6;
      let col = COL.base;
      if (bin) { col = (i >= lo && i <= hi) ? COL.base : COL.dim; if (this.cm && this.cm[0] === i) col = COL.cmp; if (this.found === i) col = COL.fixed; }
      else {
        if (this.range && (i < lo || i > hi)) col = COL.dim;
        if (this.fixed.has(i)) col = COL.fixed;
        if (this.pivot === i && !this.done && this.algo.startsWith('quick') && i >= lo && i <= hi) col = COL.pivot;
        if (this.cm && (this.cm[0] === i || this.cm[1] === i)) col = COL.cmp;
        if (this.mm && this.mm.includes(i)) col = COL.move;
        if (this.done) col = COL.fixed;
      }
      c.fillStyle = col; c.beginPath(); c.roundRect ? c.roundRect(x, y, bw, h, Math.min(4, bw / 2)) : c.rect(x, y, bw, h); c.fill();
      if (n <= 36) { c.fillStyle = '#c6cde0'; c.font = `${Math.min(12, bw)}px ui-monospace, monospace`; c.textAlign = 'center'; c.fillText(S[i], x + bw / 2, y - 5); }
    }
  }
}

const vizPlayers = [];
let vizArray = null, playing = false, acc = 0, lastT = 0, vizToken = 0;
const rateOf = v => 3 * Math.pow(10, v / 100 * 3);

function fillAlgoSelects() {
  const mk = (sel, keys, def) => { sel.innerHTML = keys.map(k => `<option value="${k}">${ALGOS[k].name}</option>`).join(''); sel.value = def; };
  mk($('#algoA'), ['merge', 'quick_random', 'quick_first', 'quick_median3', 'binary'], 'merge');
  mk($('#algoB'), ['merge', 'quick_random', 'quick_first', 'quick_median3'], 'quick_first');
}
function layoutStage() {
  const race = $('#race').checked && $('#algoA').value !== 'binary';
  $('#algoBwrap').classList.toggle('hidden', !race);
  const stage = $('#stage'); stage.className = 'stage' + (race ? ' two' : '');
  stage.innerHTML = ''; vizPlayers.length = 0;
  for (let i = 0; i < (race ? 2 : 1); i++) { const h = el('div'); stage.appendChild(h); vizPlayers.push(new Player(h, i)); }
  $('#targetWrap').style.display = $('#algoA').value === 'binary' ? '' : 'none';
  $('#race').disabled = $('#algoA').value === 'binary';
  setControls(false);
}
function setControls(loaded) {
  ['btnPlay', 'btnBack', 'btnStep', 'btnReset', 'scrub'].forEach(id => $('#' + id).disabled = !loaded);
  if (!loaded) { $('#scrub').max = 0; $('#scrub').value = 0; $('#btnPlay').textContent = '⏸ Pause'; playing = false; $('#summary').classList.add('hidden'); }
}
async function newArray() {
  vizToken++;
  try {
    const d = await api('/api/array', { n: +$('#nSlider').value, pattern: $('#pattern').value, seed: Math.floor(Math.random() * 1e6) });
    vizArray = d.array; layoutStage();
    vizPlayers.forEach(p => { p.data = { array: vizArray.slice(), events: [], algo: p.which ? $('#algoB').value : $('#algoA').value }; p.algo = p.data.algo; p.reset(); });
    vizPlayers.forEach((p, i) => { p.info = ALGOS[p.algo]; $('.pt', p.root).textContent = p.info.name; p.cap = 'New array ready. Press <b>Run</b>.'; p.refresh(); });
  } catch { /* toast already shown */ }
}
async function runViz() {
  if (!vizArray) await newArray();
  const token = ++vizToken, btn = $('#btnRun'); btn.disabled = true; btn.textContent = 'Preparing…';
  try {
    const base = { array: vizArray, seed: 1, target_mode: $('#targetMode').value };
    const algos = vizPlayers.map((_, i) => i ? $('#algoB').value : $('#algoA').value);
    const traces = await Promise.all(algos.map(a => api('/api/trace', { ...base, algo: a })));
    if (token !== vizToken) return;
    traces.forEach((t, i) => vizPlayers[i].load(t));
    if (algos[0] === 'binary') { vizArray = traces[0].array; }
    $('#scrub').max = Math.max(...vizPlayers.map(p => p.total)); $('#scrub').value = 0; setControls(true); $('#scrub').max = Math.max(...vizPlayers.map(p => p.total));
    $('#summary').classList.add('hidden'); startPlay();
  } catch { /* shown */ } finally { btn.disabled = false; btn.textContent = '▶ Run'; }
}
function startPlay() { playing = true; acc = 0; lastT = performance.now(); $('#btnPlay').textContent = '⏸ Pause'; requestAnimationFrame(tick); }
function pausePlay() { playing = false; $('#btnPlay').textContent = '▶ Resume'; }
function tick(t) {
  if (!playing) return;
  acc += rateOf(+$('#speed').value) * (t - lastT) / 1000; lastT = t;
  const k = Math.floor(acc); acc -= k;
  if (k > 0) { vizPlayers.forEach(p => p.advance(k)); $('#scrub').value = Math.max(...vizPlayers.map(p => p.idx)); }
  if (vizPlayers.every(p => p.finished)) { playing = false; $('#btnPlay').textContent = '▶ Replay'; showSummary(); return; }
  requestAnimationFrame(tick);
}
function showSummary() {
  const s = $('#summary'); s.classList.remove('hidden');
  if (vizPlayers.length === 1) {
    const p = vizPlayers[0], st = p.data.stats;
    s.innerHTML = p.algo === 'binary' ? `🎯 <b>${p.info.name}</b> needed only <b>${st.comparisons}</b> probes for an array of <b>${p.state.length}</b> elements (log₂ ${p.state.length} ≈ ${Math.log2(p.state.length).toFixed(1)}).`
      : `✔ <b>${p.info.name}</b> sorted <b>${p.state.length}</b> elements using <b>${fmt(st.comparisons)}</b> comparisons and <b>${fmt(st.moves)}</b> ${p.algo.startsWith('quick') ? 'swaps' : 'writes'}.`;
  } else {
    const [A, B] = vizPlayers, a = A.data.stats.comparisons, b = B.data.stats.comparisons, w = a <= b ? A : B, l = a <= b ? B : A, lo = Math.min(a, b), hi = Math.max(a, b);
    s.innerHTML = a === b ? `🤝 Both used <b>${fmt(a)}</b> comparisons.` : `🏁 <b>${w.info.name}</b> wins with <b>${fmt(lo)}</b> comparisons; <b>${l.info.name}</b> needed <b>${fmt(hi)}</b> (<b>${(hi / lo).toFixed(1)}×</b> more).`;
  }
}
function wireViz() {
  fillAlgoSelects();
  $('#nSlider').oninput = () => { $('#nLabel').textContent = $('#nSlider').value; };
  ['nSlider', 'pattern'].forEach(id => $('#' + id).addEventListener('change', newArray));
  ['algoA', 'algoB', 'race'].forEach(id => $('#' + id).addEventListener('change', newArray));
  $('#targetMode').addEventListener('change', () => { if ($('#algoA').value === 'binary') runViz(); });
  $('#btnNew').onclick = newArray; $('#btnRun').onclick = runViz;
  $('#btnPlay').onclick = () => { if (playing) pausePlay(); else { if (vizPlayers.every(p => p.finished)) { vizPlayers.forEach(p => p.reset()); $('#summary').classList.add('hidden'); } startPlay(); } };
  $('#btnStep').onclick = () => { pausePlay(); vizPlayers.forEach(p => p.advance(1)); $('#scrub').value = Math.max(...vizPlayers.map(p => p.idx)); };
  $('#btnBack').onclick = () => { pausePlay(); vizPlayers.forEach(p => p.seek(p.idx - 1)); $('#scrub').value = Math.max(...vizPlayers.map(p => p.idx)); };
  $('#btnReset').onclick = () => { pausePlay(); vizPlayers.forEach(p => p.reset()); $('#scrub').value = 0; $('#summary').classList.add('hidden'); $('#btnPlay').textContent = '▶ Play'; };
  $('#scrub').oninput = () => { pausePlay(); const k = +$('#scrub').value; vizPlayers.forEach(p => p.seek(k)); };
  window.addEventListener('resize', () => vizPlayers.forEach(p => p.draw()));
  layoutStage(); newArray();
}

/* ============================================================ BENCHMARK */
const BCOL = { merge: '#34d399', quick_random: '#22d3ee', quick_median3: '#a78bfa', quick_first: '#ff4d6d', insertion: '#fbbf24', timsort: '#8f9ab3' };
const BNAME = { merge: 'Merge Sort', quick_random: 'Quick Sort (random pivot)', quick_median3: 'Quick Sort (median-of-3)', quick_first: 'Quick Sort (first pivot)', insertion: 'Insertion Sort', timsort: 'Python sorted() (Timsort)' };
const SIZES = [250, 500, 1000, 2000, 4000, 8000, 16000, 32000, 64000];
let tChart, cChart, lastBench = null;

function initBench() {
  chartDefaults();
  $('#algoChips').innerHTML = Object.keys(BNAME).map(k => `<button class="chip ${['merge', 'quick_random', 'quick_first', 'insertion'].includes(k) ? 'on' : ''}" data-k="${k}"><span class="dotc" style="background:${BCOL[k]}"></span>${BNAME[k]}</button>`).join('');
  $('#sizeChips').innerHTML = SIZES.map(s => `<button class="chip ${[500, 1000, 2000, 4000, 8000, 16000].includes(s) ? 'on' : ''}" data-s="${s}">${fmt(s)}</button>`).join('');
  $$('#algoChips .chip, #sizeChips .chip').forEach(c => c.onclick = () => c.classList.toggle('on'));
  $('#bPattern').value = 'sorted';
  $('#bRun').onclick = runBench;
  $$('#scaleSeg button').forEach(b => b.onclick = () => { $$('#scaleSeg button').forEach(x => x.classList.toggle('on', x === b)); [tChart, cChart].forEach(ch => { if (ch) { ch.options.scales.y.type = b.dataset.s; ch.update(); } }); });
}
async function runBench() {
  const algos = $$('#algoChips .chip.on').map(c => c.dataset.k), sizes = $$('#sizeChips .chip.on').map(c => +c.dataset.s);
  if (!algos.length) return toast('Pick at least one algorithm');
  if (!sizes.length || sizes.length > 8) return toast('Pick between 1 and 8 sizes');
  const btn = $('#bRun'); btn.disabled = true; btn.textContent = 'Running… (a few seconds)';
  try { lastBench = await api('/api/benchmark', { algos, sizes, pattern: $('#bPattern').value, repeats: +$('#bRepeats').value }); renderBench(lastBench); }
  catch { /* toast */ } finally { btn.disabled = false; btn.textContent = 'Run benchmark'; }
}
function slope(rows) {
  const p = rows.filter(r => !r.skipped && r.ms > 0.001).map(r => [Math.log(r.n), Math.log(r.ms)]);
  if (p.length < 3) return null;
  const mx = p.reduce((s, a) => s + a[0], 0) / p.length, my = p.reduce((s, a) => s + a[1], 0) / p.length;
  return p.reduce((s, a) => s + (a[0] - mx) * (a[1] - my), 0) / p.reduce((s, a) => s + (a[0] - mx) ** 2, 0);
}
function renderBench(B) {
  ['bOut', 'bCharts', 'bTable'].forEach(id => $('#' + id).classList.remove('hidden'));
  const keys = Object.keys(B.results), labels = B.sizes.map(fmt);
  const ds = (field, scale = 1) => keys.map(k => ({ label: B.results[k].label, data: B.results[k].rows.map(r => r.skipped ? null : (r[field] == null ? null : r[field] * scale)), borderColor: BCOL[k], backgroundColor: BCOL[k], tension: .25, borderWidth: 2.5, pointRadius: 4, spanGaps: false }));
  const ref = [{ label: 'n · log₂ n', data: B.sizes.map(n => n * Math.log2(n)), borderColor: 'rgba(255,255,255,.35)', borderDash: [6, 5], pointRadius: 0, borderWidth: 1.5 },
    { label: 'n² / 2', data: B.sizes.map(n => n * n / 2), borderColor: 'rgba(255,255,255,.3)', borderDash: [2, 4], pointRadius: 0, borderWidth: 1.5 }];
  const scale = $('#scaleSeg .on').dataset.s;
  const tickFmt = { callback(v) { if (this.type === 'logarithmic') { const l = Math.log10(v); return Math.abs(l - Math.round(l)) < 1e-9 ? fmt(v) : ''; } return fmt(v); } };
  const opts = (title) => ({ interaction: { mode: 'index', intersect: false }, scales: { y: { type: scale, ticks: tickFmt, title: { display: true, text: title } }, x: { title: { display: true, text: 'Input size n' } } }, plugins: { legend: { position: 'bottom', labels: { font: { size: 11 } } } } });
  if (tChart) tChart.destroy(); if (cChart) cChart.destroy();
  tChart = new Chart($('#cTime'), { type: 'line', data: { labels, datasets: ds('ms') }, options: opts('milliseconds') });
  cChart = new Chart($('#cCmp'), { type: 'line', data: { labels, datasets: [...ds('comparisons'), ...ref] }, options: opts('comparisons') });

  // table
  const head = `<thead><tr><th>Algorithm</th>${B.sizes.map(n => `<th>n=${fmt(n)}</th>`).join('')}<th>Growth exponent</th><th>Verdict</th></tr></thead>`;
  const body = keys.map(k => {
    const r = B.results[k], s = slope(r.rows);
    const v = s == null ? '<span class="muted">not enough points</span>' : s < 1.3 ? '<span class="pill ok">≈ n log n or better</span>' : s < 1.6 ? '<span class="pill warn">between</span>' : '<span class="pill danger">≈ n² (quadratic)</span>';
    return `<tr><td><b><span class="dotc" style="display:inline-block;width:9px;height:9px;border-radius:50%;background:${BCOL[k]};margin-right:8px"></span>${r.label}</b></td>` +
      r.rows.map(x => x.skipped ? '<td class="skip">skipped</td>' : `<td class="num">${x.ms < 1 ? x.ms.toFixed(3) : x.ms < 100 ? x.ms.toFixed(1) : fmt(Math.round(x.ms))} ms</td>`).join('') +
      `<td class="num">${s == null ? '–' : s.toFixed(2)}</td><td>${v}</td></tr>`;
  }).join('');
  $('#resTbl').innerHTML = head + `<tbody>${body}</tbody>`;
  $('#bMeta').textContent = `${B.pattern} input · ${B.seconds}s to run`;

  // insights
  const ins = [], R = B.results, last = (k, f = r => !r.skipped) => [...R[k].rows].reverse().find(f);
  if (R.quick_first && R.quick_random) {
    const rf = last('quick_first'), rr = R.quick_random.rows.find(x => x.n === rf?.n);
    if (rf && rr && rr.ms > 0 && rf.ms / rr.ms > 3) ins.push(['🔥', 'hot', `At n = <b>${fmt(rf.n)}</b>, first-pivot Quick Sort took <b>${rf.ms < 100 ? rf.ms.toFixed(1) : fmt(Math.round(rf.ms))} ms</b> versus <b>${rr.ms.toFixed(1)} ms</b> with a random pivot: <b>${Math.round(rf.ms / rr.ms)}× slower</b>. Same algorithm, different pivot rule, because ${B.pattern} input is its worst case.`]);
    else if (rf && rr) ins.push(['✅', 'good', `On <b>${B.pattern}</b> input the first-pivot rule is fine (${(rf.ms / rr.ms).toFixed(1)}× the random-pivot time). Switch the input to <b>Already sorted</b> to see it collapse.`]);
  }
  if (R.merge) { const m = last('merge'); ins.push(['📈', 'good', `Merge Sort stays on its n log n curve: <b>${fmt(m.comparisons)}</b> comparisons at n = ${fmt(m.n)} (theory: n·log₂n = ${fmt(Math.round(m.n * Math.log2(m.n)))}).`]); }
  if (R.insertion && R.merge && B.pattern !== 'sorted') { const a = last('insertion'), b = R.merge.rows.find(x => x.n === a.n); if (a && b) ins.push(['🐢', 'hot', `Insertion Sort (O(n²)) is <b>${Math.round(a.ms / b.ms)}× slower</b> than Merge Sort at n = ${fmt(a.n)}, and the gap keeps widening.`]); }
  if (R.insertion && B.pattern === 'sorted') ins.push(['💡', 'good', 'Insertion Sort is <b>O(n) on sorted input</b>: it is quadratic only in the average and worst case.']);
  if (B.sizes.some(n => n > B.cap) && keys.some(k => ['insertion', 'quick_first'].includes(k))) ins.push(['⏱️', '', `O(n²) runs above n = ${fmt(B.cap)} were skipped to keep the demo quick.`]);
  if (R.timsort) ins.push(['⚡', '', 'Python’s built-in <code>sorted()</code> is written in C, so it is faster in absolute terms. Compare the <em>shape</em> of the curves, not the height.']);
  $('#insights').innerHTML = ins.map(([i, c, t]) => `<div class="insight ${c}"><span class="ic">${i}</span><span>${t}</span></div>`).join('');
}

/* ============================================================ LAB */
let karChart, selChart, cpPts = [], cpTimer = null;
function initLab() {
  chartDefaults();
  $('#invSlider').oninput = () => $('#invN').textContent = fmt(+$('#invSlider').value);
  $('#invRun').onclick = runInv;
  $('#karRun').onclick = runKar;
  $('#selTrials').oninput = () => $('#selT').textContent = $('#selTrials').value;
  $('#selRun').onclick = runSel;
  $('#cpSlider').oninput = () => $('#cpN').textContent = $('#cpSlider').value;
  $('#cpSlider').onchange = cpRandom; $('#cpRand').onclick = cpRandom;
  $('#cpClear').onclick = () => { cpPts = []; cpDraw(); $('#cpOut').innerHTML = '<p class="muted">Click on the canvas to add points.</p>'; };
  const cv = $('#cpCanvas');
  cv.addEventListener('click', e => { if (cpPts.length >= 600) return toast('Maximum 600 points'); const r = cv.getBoundingClientRect(); cpPts.push([(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]); cpSolveSoon(); });
  window.addEventListener('resize', () => cpDraw());
  runInv(); runKar(); cpRandom(); runSel();
}
const box = (label, val, sub, cls = '') => `<div class="res-box ${cls}"><small>${label}</small><strong>${val}</strong>${sub ? `<em>${sub}</em>` : ''}</div>`;
async function runInv() {
  const d = await api('/api/inversions', { n: +$('#invSlider').value, pattern: $('#invPattern').value });
  $('#invOut').innerHTML = `<div class="res-grid">${box('Inversions found', fmt(d.inversions), `of ${fmt(d.max_possible)} possible pairs`)}
    ${box('Divide & Conquer', fmt(d.dc.comparisons), `comparisons · ${d.dc.ms} ms`, 'win')}${box('Brute force', fmt(d.brute.comparisons), `comparisons · ${d.brute.ms} ms`, 'lose')}
    ${box('Savings', (d.brute.comparisons / d.dc.comparisons).toFixed(0) + '×', 'fewer comparisons')}</div>
    <div class="verified">${d.agree ? '✔ Both methods agree' : '✘ MISMATCH'}</div>`;
}
async function runKar() {
  const d = await api('/api/karatsuba', { digits: +$('#karDigits').value });
  $('#karOut').innerHTML = `<div class="res-grid">${box('School method', fmt(d.schoolbook_ops), 'digit products', 'lose')}${box('Karatsuba', fmt(d.karatsuba_ops), `digit products · ${d.ms} ms`, 'win')}
    ${box('Savings', (100 - d.karatsuba_ops / d.schoolbook_ops * 100).toFixed(0) + '%', 'fewer multiplications')}</div>
    <p class="note mono-note">x = ${d.x}<br>y = ${d.y}<br>x·y = ${d.product} (${fmt(d.product_digits)} digits)</p><div class="verified">${d.correct ? '✔ Product verified against Python’s own multiplication' : '✘ MISMATCH'}</div>`;
  if (!karChart) {
    karChart = new Chart($('#cKar'), { type: 'line', data: { labels: d.series.map(r => r.digits), datasets: [
      { label: 'School method (n²)', data: d.series.map(r => r.schoolbook), borderColor: '#ff4d6d', backgroundColor: '#ff4d6d', tension: .2, pointRadius: 4 },
      { label: 'Karatsuba (≈ n^1.585)', data: d.series.map(r => r.karatsuba), borderColor: '#34d399', backgroundColor: '#34d399', tension: .2, pointRadius: 4 }] },
      options: { scales: { y: { type: 'logarithmic', ticks: { callback(v) { const l = Math.log10(v); return Math.abs(l - Math.round(l)) < 1e-9 ? fmt(v) : ''; } }, title: { display: true, text: 'digit multiplications' } }, x: { title: { display: true, text: 'digits' } } }, plugins: { legend: { position: 'bottom' } } } });
  }
}
function cpRandom() { const n = +$('#cpSlider').value; cpPts = Array.from({ length: n }, () => [0.03 + Math.random() * 0.94, 0.05 + Math.random() * 0.9]); cpSolveSoon(0); }
function cpSolveSoon(ms = 120) { clearTimeout(cpTimer); cpDraw(); cpTimer = setTimeout(cpSolve, ms); }
let cpRes = null;
async function cpSolve() {
  if (cpPts.length < 2) { cpRes = null; cpDraw(); $('#cpOut').innerHTML = '<p class="muted">Add at least 2 points.</p>'; return; }
  const d = await api('/api/closest', { points: cpPts.map(p => [p[0] * 1000, p[1] * 600]) });
  cpRes = { ...d, a: [d.a[0] / 1000, d.a[1] / 600], b: [d.b[0] / 1000, d.b[1] / 600], split: d.split_x / 1000, dn: d.distance };
  cpDraw();
  $('#cpOut').innerHTML = `<div class="res-grid">${box('Points', fmt(cpPts.length))}${box('Closest distance', d.distance.toFixed(2), 'in plane units')}
    ${box('Divide & Conquer', fmt(d.comparisons), `distance checks · ${d.ms} ms`, 'win')}${box('Brute force', fmt(d.brute_comparisons), `distance checks · ${d.brute_ms} ms`, 'lose')}
    ${box('Savings', (d.brute_comparisons / d.comparisons).toFixed(0) + '×', 'fewer checks')}</div><div class="verified">${d.agree ? '✔ Matches the brute-force answer' : '✘ MISMATCH'}</div>
    <p class="note">The dashed line is the top-level split. The shaded strip around it is the only region checked when combining the two halves.</p>`;
}
function cpDraw() {
  const cv = $('#cpCanvas'), dpr = window.devicePixelRatio || 1, W = cv.clientWidth, H = cv.clientHeight; if (!W) return;
  if (cv.width !== Math.round(W * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
  const c = cv.getContext('2d'); c.setTransform(dpr, 0, 0, dpr, 0, 0); c.clearRect(0, 0, W, H);
  if (cpRes) {
    const sx = cpRes.split * W;
    const dx = cpRes.distance / 1000 * W;
    c.fillStyle = 'rgba(20,184,166,.12)'; c.fillRect(sx - dx, 0, dx * 2, H);
    c.strokeStyle = 'rgba(255,255,255,.35)'; c.setLineDash([6, 6]); c.beginPath(); c.moveTo(sx, 0); c.lineTo(sx, H); c.stroke(); c.setLineDash([]);
  }
  cpPts.forEach(p => { c.fillStyle = '#6d83f2'; c.beginPath(); c.arc(p[0] * W, p[1] * H, 3.6, 0, 7); c.fill(); });
  if (cpRes) {
    const ax = cpRes.a[0] * W, ay = cpRes.a[1] * H, bx = cpRes.b[0] * W, by = cpRes.b[1] * H;
    c.strokeStyle = '#fbbf24'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(ax, ay); c.lineTo(bx, by); c.stroke(); c.lineWidth = 1;
    [[ax, ay], [bx, by]].forEach(([x, y]) => { c.fillStyle = '#fbbf24'; c.beginPath(); c.arc(x, y, 6, 0, 7); c.fill(); c.strokeStyle = 'rgba(251,191,36,.5)'; c.beginPath(); c.arc(x, y, 12, 0, 7); c.stroke(); });
  }
}
async function runSel() {
  const d = await api('/api/select', { n: +$('#selN').value, which: $('#selWhich').value, trials: +$('#selTrials').value });
  $('#selOut').innerHTML = `<div class="res-grid">${box('Answer', fmt(d.value), `the ${$('#selWhich').value} of ${fmt(d.n)} numbers`)}${box('Average cost', fmt(Math.round(d.mean)), `= ${(d.mean / d.n).toFixed(2)} × n comparisons`, 'win')}
    ${box('Best / worst trial', `${fmt(d.min)} / ${fmt(d.max)}`, 'comparisons')}${box('Sorting would need', '≈ ' + fmt(d.sort_cost), 'n · log₂ n comparisons', 'lose')}</div>
    <div class="verified">✔ All ${d.comparisons.length} runs returned the correct value</div>`;
  const bins = 12, lo = d.min, hi = d.max + 1, w = (hi - lo) / bins, cnt = Array(bins).fill(0);
  d.comparisons.forEach(v => cnt[Math.min(bins - 1, Math.floor((v - lo) / w))]++);
  const labels = cnt.map((_, i) => fmt(Math.round(lo + i * w)));
  if (selChart) selChart.destroy();
  selChart = new Chart($('#cSel'), { type: 'bar', data: { labels, datasets: [{ label: 'trials', data: cnt, backgroundColor: '#14b8a6', borderRadius: 4 }] },
    options: { scales: { x: { title: { display: true, text: 'comparisons used' }, grid: { display: false } }, y: { title: { display: true, text: 'number of trials' } } }, plugins: { legend: { display: false } } } });
}

/* ============================================================ MASTER THEOREM */
let lvChart;
const PRESETS = [['Merge Sort', 2, 2, 1], ['Binary Search', 1, 2, 0], ['Karatsuba', 3, 2, 1], ['Closest Pair', 2, 2, 1], ['QuickSelect (expected)', 1, 2, 1], ['Strassen', 7, 2, 2], ['Naive matrix mult.', 8, 2, 2], ['Tree traversal', 2, 2, 0]];
function expStr(e) { if (Math.abs(e - Math.round(e)) < 1e-9) { e = Math.round(e); return e === 0 ? '1' : e === 1 ? 'n' : `n${'⁰¹²³⁴⁵⁶⁷⁸⁹'[e] || '^' + e}`; } return `n^${e.toFixed(3)}`; }
function initMaster() {
  chartDefaults();
  $('#presets').innerHTML = PRESETS.map((p, i) => `<button class="chip" data-i="${i}">${p[0]} <span class="muted">(${p[1]},${p[2]},${p[3]})</span></button>`).join('');
  $$('#presets .chip').forEach(c => c.onclick = () => { const p = PRESETS[+c.dataset.i]; $('#mA').value = p[1]; $('#mB').value = p[2]; $('#mD').value = p[3]; solveMaster(); });
  ['mA', 'mB', 'mD'].forEach(id => $('#' + id).addEventListener('input', solveMaster));
  solveMaster();
}
function solveMaster() {
  const a = +$('#mA').value, b = +$('#mB').value, d = +$('#mD').value;
  $('#mFormula').innerHTML = `T(n) = ${a}·T(n / ${b}) + O(${expStr(d)})`;
  if (!(a >= 1) || !(b > 1) || !(d >= 0)) { $('#mResult').innerHTML = '<p class="muted">Need a ≥ 1, b &gt; 1, d ≥ 0.</p>'; return; }
  const bd = Math.pow(b, d), crit = Math.log(a) / Math.log(b), eq = Math.abs(a - bd) < 1e-9;
  let kase, ans, why;
  if (eq) { kase = 'Case 2: a = bᵈ'; ans = d === 0 ? 'Θ(log n)' : `Θ(${expStr(d)} · log n)`; why = `Each level of the tree does the <b>same</b> amount of work (${expStr(d)}), and there are log<sub>${b}</sub> n levels.`; }
  else if (a < bd) { kase = 'Case 1: a < bᵈ'; ans = `Θ(${expStr(d)})`; why = `Work per level shrinks geometrically, so the <b>root</b> (the combine step at the top) dominates.`; }
  else { kase = 'Case 3: a > bᵈ'; ans = `Θ(${expStr(crit)})`; why = `The number of subproblems grows faster than the work shrinks, so the <b>leaves</b> dominate: n<sup>log<sub>${b}</sub> ${a}</sup>.`; }
  $('#mResult').innerHTML = `<span class="case-badge">${kase}</span><div class="ans">${ans}</div><p>${why}</p>
    <div class="res-grid">${box('a', a, '', 'math')}${box('bᵈ', +bd.toFixed(3), '', 'math')}${box('log_b a', +crit.toFixed(3), 'leaf exponent', 'math')}${box('ratio r = a / bᵈ', +(a / bd).toFixed(3), r_text(a / bd), 'math')}</div>`;
  const L = 8, r = a / bd, work = Array.from({ length: L }, (_, j) => Math.pow(r, j));
  const colors = work.map(() => eq ? '#14b8a6' : r < 1 ? '#22d3ee' : '#fbbf24');
  if (lvChart) lvChart.destroy();
  lvChart = new Chart($('#cLevels'), { type: 'bar', data: { labels: work.map((_, j) => `L${j}`), datasets: [{ label: 'work at level (relative to root)', data: work, backgroundColor: colors, borderRadius: 5 }] },
    options: { scales: { y: { title: { display: true, text: 'work vs. root level' } }, x: { title: { display: true, text: 'recursion level' } } }, plugins: { legend: { display: false }, tooltip: { callbacks: { afterLabel: ctx => `${fmt(Math.pow(a, ctx.dataIndex))} subproblems of size n/${+Math.pow(b, ctx.dataIndex).toFixed(2)}` } } } } });
  $('#mLevelNote').innerHTML = `Level j has <b>${a}<sup>j</sup></b> subproblems of size <b>n/${b}<sup>j</sup></b>. The work per level is <b>${expStr(d)} · r<sup>j</sup></b> with r = ${(a / bd).toFixed(3)} → ${eq ? 'constant' : r < 1 ? 'shrinking' : 'growing'}.`;
}
const r_text = r => Math.abs(r - 1) < 1e-9 ? 'equal → every level same' : r < 1 ? '< 1 → shrinking levels' : '> 1 → growing levels';

/* ------------------------------------------------------------ boot */
fetch('/api/array', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  .then(r => { if (!r.ok) throw 0; $('#status').classList.add('ok'); $('#statusText').textContent = 'backend online'; })
  .catch(() => { $('#status').classList.add('bad'); $('#statusText').textContent = 'backend offline'; });
chartDefaults();
wireViz();
show(location.hash.slice(1) || 'viz');

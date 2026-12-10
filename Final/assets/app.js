/* Interactive figures for the project page. Needs data.js, stats.js, model.js, viz.js. */
(function () {
  'use strict';
  const D = window.DATA, S = window.Stats, M = window.Model, V = window.V;
  // Colours are CSS variables, so every chart follows the light / dark theme without redrawing.
  const C = { aln: 'var(--aln)', acc: 'var(--acc)', ppl: 'var(--ppl)', piqa: 'var(--acc)', top1: 'var(--acc)',
    ink: 'var(--ink)', ink2: 'var(--ink-2)', ink3: 'var(--ink-3)', line: 'var(--line)', soft: 'var(--surface-2)', neutral: 'var(--neutral)',
    ring: 'var(--surface)', panel: 'var(--bg)', band: 'var(--band)', row: 'var(--row)', ci: 'var(--ci)', both: 'var(--both)', neither: 'var(--neither)',
    alnSoft: 'var(--aln-soft)', violet: 'var(--violet)' };
  const $ = id => document.getElementById(id);
  const fmtP = p => !isFinite(p) ? 'n/a' : p >= 0.001 ? p.toFixed(3) : p.toExponential(1).replace('e-', '×10⁻').replace(/⁻(\d+)/, (_, d) => '⁻' + sup(d));
  const sup = d => d.split('').map(c => '⁰¹²³⁴⁵⁶⁷⁸⁹'[+c]).join('');
  const stepLabel = s => s >= 1000 ? (s / 1000) + 'k' : String(s);
  const scoreName = { acc: 'LAMBADA accuracy', nlppl: 'LAMBADA perplexity (lower is better, shown flipped)', piqa: 'PIQA accuracy', top1: 'ImageNet top-1 accuracy' };
  const scoreShort = { acc: 'accuracy', nlppl: 'perplexity', piqa: 'PIQA accuracy', top1: 'top-1 accuracy' };
  const safe = (name, fn) => { try { fn(); } catch (e) { console.error(name, e); const n = $(name); if (n) n.innerHTML = '<p class="hint">This figure could not be drawn in this browser.</p>'; } };

  // =================================================================== 2. CKA playground
  function ckaPlayground() {
    const n = 48, cats = 4, per = n / cats;
    let seed = 7; const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    const gauss = () => { let u = 0, v = 0; while (!u) u = rnd(); while (!v) v = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); };
    const centers = [[-1.5, 1.1], [1.5, 1.2], [-1.2, -1.3], [1.4, -1.1]];
    const base = [], noise = [], cat = [];
    for (let c = 0; c < cats; c++) for (let i = 0; i < per; i++) {
      base.push([centers[c][0] + 0.42 * gauss(), centers[c][1] + 0.42 * gauss()]); cat.push(c);
    }
    for (let i = 0; i < n; i++) noise.push([gauss(), gauss()]);
    const order = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    const colors = [C.aln, C.acc, C.ppl, C.violet], shapes = ['circle', 'square', 'triangle', 'diamond'];
    const catName = ['animals', 'vehicles', 'food', 'scenes'];

    const ctl = { rot: $('c-rot'), scale: $('c-scale'), noise: $('c-noise'), shuf: $('c-shuf'), sig: $('c-sig') };
    const defaults = { rot: 35, scale: 1.6, noise: 0.1, shuf: 0, sig: 1 };

    function modelPoints() {
      const th = +ctl.rot.value * Math.PI / 180, sc = +ctl.scale.value, nz = +ctl.noise.value, k = +ctl.shuf.value;
      let pts = base.map((p, i) => {
        const x = p[0] * sc + nz * noise[i][0], y = p[1] + nz * noise[i][1];   // noise in the model's own frame, so rotation is exactly invariant
        return [Math.cos(th) * x - Math.sin(th) * y, Math.sin(th) * x + Math.cos(th) * y];
      });
      if (k > 1) {                         // scramble: the first k photos (random order) swap places in a cycle
        const idx = order.slice(0, k), moved = pts.slice();
        idx.forEach((ii, j) => { moved[ii] = pts[idx[(j + 1) % k]]; });
        pts = moved;
      }
      return pts;
    }
    function kernel(P, c) {
      const d2 = [], all = [];
      for (let i = 0; i < n; i++) { d2.push(new Float64Array(n)); }
      for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
        const dx = P[i][0] - P[j][0], dy = P[i][1] - P[j][1]; d2[i][j] = dx * dx + dy * dy; if (j > i) all.push(Math.sqrt(d2[i][j]));
      }
      all.sort((a, b) => a - b); const med = all[Math.floor(all.length / 2)];
      const sig = c * med, K = d2.map(r => r.map(v => Math.exp(-v / (2 * sig * sig))));
      return K;
    }
    function center(K) {
      const rm = K.map(r => r.reduce((a, b) => a + b) / n), gm = rm.reduce((a, b) => a + b) / n;
      return K.map((r, i) => r.map((v, j) => v - rm[i] - rm[j] + gm));
    }
    const hsic = (A, B) => { let s = 0; for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) s += A[i][j] * B[i][j]; return s; };
    function cka(K, L) { const a = center(K), b = center(L); return hsic(a, b) / Math.sqrt(hsic(a, a) * hsic(b, b)); }

    function drawMat(canvas, K, rgb) {
      const ctx = canvas.getContext('2d'), cell = canvas.width / n, img = ctx.createImageData(canvas.width, canvas.height);
      for (let py = 0; py < canvas.height; py++) for (let px = 0; px < canvas.width; px++) {
        const v = K[Math.floor(py / cell)][Math.floor(px / cell)], o = (py * canvas.width + px) * 4;
        img.data[o] = 255 + (rgb[0] - 255) * v; img.data[o + 1] = 255 + (rgb[1] - 255) * v; img.data[o + 2] = 255 + (rgb[2] - 255) * v; img.data[o + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
    }
    function marker(g, shape, x, y, col) {
      const r = 4.6;
      if (shape === 'circle') return V.el('circle', { cx: x, cy: y, r, fill: col, stroke: C.ring, 'stroke-width': 1 }, g);
      if (shape === 'square') return V.el('rect', { x: x - r * .9, y: y - r * .9, width: r * 1.8, height: r * 1.8, fill: col, stroke: C.ring, 'stroke-width': 1 }, g);
      if (shape === 'triangle') return V.el('path', { d: `M${x},${y - r * 1.15} L${x + r * 1.1},${y + r * .85} L${x - r * 1.1},${y + r * .85} Z`, fill: col, stroke: C.ring, 'stroke-width': 1 }, g);
      return V.el('path', { d: `M${x},${y - r * 1.25} L${x + r * 1.1},${y} L${x},${y + r * 1.25} L${x - r * 1.1},${y} Z`, fill: col, stroke: C.ring, 'stroke-width': 1 }, g);
    }
    function scatter(node, P, title, sub) {
      const W = 240, H = 250, s = V.svg(node, W, H, title);
      const ext = Math.max(3.2, ...P.map(p => Math.max(Math.abs(p[0]), Math.abs(p[1])))) * 1.05;
      const x = V.linear(-ext, ext, 10, W - 10), y = V.linear(-ext, ext, H - 18, 34);
      V.el('rect', { x: 4, y: 26, width: W - 8, height: H - 38, rx: 10, fill: C.panel, stroke: C.line }, s);
      V.el('text', { x: 8, y: 16, text: title, class: 'title' }, s);
      V.el('text', { x: W - 6, y: 16, text: sub, 'text-anchor': 'end' }, s);
      P.forEach((p, i) => { const m = marker(s, shapes[cat[i]], x(p[0]), y(p[1]), colors[cat[i]]); V.hover(m, `photo ${i + 1} · <b>${catName[cat[i]]}</b>`); });
    }
    function legend() {
      const box = document.createElement('div'); box.className = 'hint legend';
      box.innerHTML = catName.map((c, i) => `<span style="white-space:nowrap;margin-right:14px"><svg width="12" height="12" style="vertical-align:-1px"><g></g></svg> ${c}</span>`).join('');
      box.querySelectorAll('svg').forEach((sv, i) => marker(sv.querySelector('g'), shapes[i], 6, 6, colors[i]));
      $('cka').querySelector('.cka-points').appendChild(box);
    }
    function update() {
      $('o-rot').textContent = ctl.rot.value + '°';
      $('o-scale').textContent = (+ctl.scale.value).toFixed(2) + '×';
      $('o-noise').textContent = (+ctl.noise.value).toFixed(2);
      $('o-shuf').textContent = ctl.shuf.value + ' of ' + n;
      $('o-sig').textContent = (+ctl.sig.value).toFixed(2) + '× median';
      const P = modelPoints(), c = +ctl.sig.value, K = kernel(P, c), L = kernel(base, c), v = cka(K, L);
      scatter($('cka-brain'), base, '"Brain"', 'fixed');
      scatter($('cka-model'), P, '"Model"', 'you control');
      drawMat($('cka-K'), K, [37, 125, 224]); drawMat($('cka-L'), L, [224, 88, 28]);
      $('cka-val').textContent = v.toFixed(3);
      $('cka-bar').style.width = Math.max(0, Math.min(1, v)) * 100 + '%';
      const d = { rot: +ctl.rot.value !== defaults.rot, scale: +ctl.scale.value !== defaults.scale, noise: +ctl.noise.value !== defaults.noise, shuf: +ctl.shuf.value !== defaults.shuf, sig: +ctl.sig.value !== defaults.sig };
      let msg;
      if (+ctl.shuf.value > 8) msg = 'Scrambling breaks which photos go together, so the score falls fast. This is what CKA really measures.';
      else if (+ctl.noise.value > 0.6) msg = 'Noise blurs the groups, so the two tables agree less.';
      else if (d.sig) msg = 'σ sets the scale. Small σ only counts near-identical photos as similar. Large σ also counts broad groups.';
      else if (d.scale) msg = 'Stretching one direction changes distances a little, so the score moves a little.';
      else if (d.rot) msg = 'Rotation does not change any distance, so CKA does not move at all.';
      else msg = 'Try rotating: the score will not change. Then try scrambling.';
      $('cka-msg').textContent = msg;
    }
    Object.values(ctl).forEach(i => i.addEventListener('input', update));
    $('c-reset').addEventListener('click', () => { for (const k in ctl) ctl[k].value = defaults[k]; update(); });
    legend(); update();
  }

  // =================================================================== 3. Granger lab
  const lab = { perf: '410m', aln: 'same', score: 'acc', window: 'paper', measure: 'cka_36', lag: 1, diff: false };
  const PRESETS = {
    paper: { perf: '410m', aln: 'same', score: 'acc', window: 'paper', measure: 'cka_36', lag: 1, diff: false },
    vision: { perf: 'mixnet_m', aln: 'same', score: 'top1', window: 'paper', measure: 'cka_36', lag: 1, diff: false },
    placebo: { perf: '410m', aln: '2.8b', score: 'acc', window: 'paper', measure: 'cka_36', lag: 1, diff: false },
    ppl: { perf: '410m', aln: 'same', score: 'nlppl', window: 'paper', measure: 'cka_36', lag: 1, diff: false },
  };

  function labInit() {
    const perfSel = $('l-perf');
    perfSel.innerHTML = `<optgroup label="Pythia (language)">${M.PYTHIA.map(m => `<option value="${m}">${M.NAME(m)}${M.PAPER6.includes(m) ? '' : ' (not in paper)'}</option>`).join('')}</optgroup>` +
      `<optgroup label="MixNet (vision)">${M.MIXNET.map(m => `<option value="${m}">${M.NAME(m)}</option>`).join('')}</optgroup>`;
    perfSel.addEventListener('change', () => { lab.perf = perfSel.value; if (M.isMix(lab.perf)) lab.score = 'top1'; else if (lab.score === 'top1') lab.score = 'acc'; lab.aln = 'same'; labRender(); });
    $('l-aln').addEventListener('change', e => { lab.aln = e.target.value; labRender(); });
    seg('l-score', v => { lab.score = v; labRender(); });
    seg('l-window', v => { lab.window = v; labRender(); });
    seg('l-measure', v => { lab.measure = v; labRender(); });
    seg('l-lag', v => { lab.lag = +v; labRender(); });
    $('l-diff').addEventListener('change', e => { lab.diff = e.target.checked; labRender(); });
    document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => { Object.assign(lab, PRESETS[b.dataset.preset]); labRender(); }));
    labRender();
  }
  function seg(id, fn) {
    $(id).querySelectorAll('button').forEach(b => b.addEventListener('click', () => { if (!b.disabled) fn(b.dataset.v); }));
  }
  function setSeg(id, v, disabledFn) {
    $(id).querySelectorAll('button').forEach(b => {
      b.classList.toggle('on', String(b.dataset.v) === String(v));
      b.setAttribute('aria-pressed', String(b.dataset.v) === String(v));
      b.disabled = disabledFn ? disabledFn(b.dataset.v) : false;
    });
  }

  function labRender() {
    const mix = M.isMix(lab.perf), fam = mix ? M.MIXNET : M.PYTHIA;
    $('l-perf').value = lab.perf;
    const alnSel = $('l-aln');
    alnSel.innerHTML = `<option value="same">the same model (true pair)</option>` +
      fam.filter(m => m !== lab.perf).map(m => `<option value="${m}">${M.NAME(m)} (placebo)</option>`).join('');
    alnSel.value = lab.aln;
    setSeg('l-score', mix ? 'acc' : lab.score, v => mix);
    if (mix) $('l-score').querySelector('[data-v=acc]').classList.add('on');
    setSeg('l-window', mix ? 'full' : lab.window, () => mix);
    setSeg('l-measure', lab.measure); setSeg('l-lag', lab.lag);
    $('l-diff').checked = lab.diff;
    document.querySelectorAll('[data-preset]').forEach(b => {
      const p = PRESETS[b.dataset.preset]; b.classList.toggle('on', Object.keys(p).every(k => p[k] === lab[k]));
    });

    const alnOf = lab.aln === 'same' ? lab.perf : lab.aln;
    const r = M.build({ perfOf: lab.perf, alnOf, score: mix ? 'top1' : lab.score, window: lab.window, measure: lab.measure, lag: lab.lag, differenced: lab.diff });
    labChart(r, alnOf, mix);
    labResult(r, alnOf, mix);
  }

  function labChart(r, alnOf, mix) {
    const W = 720, H = 360, m = { l: 56, r: 118, t: 22, b: 52 };
    const s = V.svg($('lab-chart'), W, H, 'Training curves for alignment and performance');
    const maxStep = mix ? 400 : 143000;
    const x = V.linear(0, Math.log1p(maxStep), m.l, W - m.r), y = V.linear(-0.04, 1.06, H - m.b, m.t);
    const ticks = mix ? [0, 1, 4, 16, 64, 256] : [0, 8, 64, 512, 4000, 32000, 128000];
    const xs = Object.assign(t => x(Math.log1p(t)), { range: x.range });
    V.xAxis(s, xs, H - m.b, ticks, stepLabel, { label: mix ? 'training epoch (log scale)' : 'training step (log scale)' });
    V.yAxis(s, y, m.l, [0, 0.5, 1], v => v, { grid: W - m.r, label: 'rescaled (0 = lowest, 1 = highest)', labelOffset: 40, noDomain: true });
    const score = mix ? 'top1' : lab.score, pc = score === 'nlppl' ? C.ppl : C.acc;
    const norm = v => { const lo = Math.min(...v), hi = Math.max(...v); return v.map(t => (t - lo) / (hi - lo || 1)); };
    // zero-accuracy band
    if (score === 'acc' || score === 'top1') {
      let k = 0; while (k < r.pAll.v.length && r.pAll.v[k] <= (score === 'top1' ? 0.002 : 0)) k++;
      if (k > 0) {
        const xe = x(Math.log1p(r.pAll.steps[k - 1]));
        V.el('rect', { x: m.l, y: m.t, width: xe - m.l, height: H - m.b - m.t, fill: C.band }, s);
        V.el('text', { x: m.l + 8, y: m.t + 16, text: score === 'top1' ? 'accuracy ≈ 0 (chance)' : 'accuracy is exactly 0', fill: C.ink3, 'font-size': 12 }, s);
      }
    }
    const pN = norm(r.pAll.v), aN = norm(r.aAll.v);
    const line = (steps, vals, col, dash) => V.el('path', { d: V.path(steps.map((st, i) => [x(Math.log1p(st)), y(vals[i])])), fill: 'none', stroke: col, 'stroke-width': 2.2, 'stroke-dasharray': dash || null, 'stroke-linejoin': 'round' }, s);
    line(r.pAll.steps, pN, pc); line(r.aAll.steps, aN, C.aln);
    // markers for checkpoints used in the test
    const plo = Math.min(...r.pAll.v), phi = Math.max(...r.pAll.v), alo = Math.min(...r.aAll.v), ahi = Math.max(...r.aAll.v);
    r.steps.forEach((st, i) => {
      const xx = x(Math.log1p(st));
      V.el('circle', { cx: xx, cy: y((r.p[i] - plo) / (phi - plo || 1)), r: 4.2, fill: C.ring, stroke: pc, 'stroke-width': 2 }, s);
      V.el('circle', { cx: xx, cy: y((r.a[i] - alo) / (ahi - alo || 1)), r: 4.2, fill: C.aln, stroke: C.ring, 'stroke-width': 1.2 }, s);
      V.el('line', { x1: xx, x2: xx, y1: H - m.b, y2: H - m.b - 6, stroke: C.ink, 'stroke-width': 1.5 }, s);
    });
    // direct labels
    const endY = (v) => y(v[v.length - 1]);
    let ya = endY(aN), yp = endY(pN); if (Math.abs(ya - yp) < 30) { const mid = (ya + yp) / 2; if (ya <= yp) { ya = mid - 15; yp = mid + 15; } else { ya = mid + 15; yp = mid - 15; } }
    const lx = W - m.r + 10;
    V.el('text', { x: lx, y: ya, text: 'alignment', fill: C.aln, class: 'lbl' }, s);
    V.el('text', { x: lx, y: ya + 14, text: M.NAME(alnOf), fill: C.ink3, 'font-size': 11 }, s);
    V.el('text', { x: lx, y: yp, text: scoreShort[score], fill: pc, class: 'lbl' }, s);
    V.el('text', { x: lx, y: yp + 14, text: M.NAME(lab.perf), fill: C.ink3, 'font-size': 11 }, s);
    V.el('text', { x: m.l, y: H - 6, text: `● ${r.steps.length} checkpoints enter the test (tick marks)`, fill: C.ink2, 'font-size': 11.5 }, s);
    // hover crosshair
    const hov = V.el('g', { opacity: 0 }, s);
    const vl = V.el('line', { y1: m.t, y2: H - m.b, stroke: C.ink3, 'stroke-dasharray': '3 3' }, hov);
    const hit = V.el('rect', { x: m.l, y: m.t, width: W - m.r - m.l, height: H - m.b - m.t, fill: 'transparent' }, s);
    hit.addEventListener('pointermove', e => {
      const pt = s.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const loc = pt.matrixTransform(s.getScreenCTM().inverse());
      const lx2 = x.inv(loc.x); let best = 0;
      r.aAll.steps.forEach((st, i) => { if (Math.abs(Math.log1p(st) - lx2) < Math.abs(Math.log1p(r.aAll.steps[best]) - lx2)) best = i; });
      const st = r.aAll.steps[best]; vl.setAttribute('x1', x(Math.log1p(st))); vl.setAttribute('x2', x(Math.log1p(st))); hov.setAttribute('opacity', 1);
      const pv = S.interp([Math.log1p(st)], r.pAll.steps.map(Math.log1p), r.pAll.v)[0];
      const pTxt = score === 'nlppl' ? `perplexity ${Math.exp(-pv).toFixed(1)}` : `${scoreShort[score]} ${(pv * 100).toFixed(1)}%`;
      V.showTip(e, `<b>${mix ? 'epoch' : 'step'} ${st.toLocaleString()}</b>${r.steps.includes(st) ? ' <span class="muted">· in the test</span>' : ''}<br>alignment ${r.aAll.v[best].toFixed(4)}<br>${pTxt}`);
    });
    hit.addEventListener('pointerleave', () => { hov.setAttribute('opacity', 0); V.hideTip(); });
  }

  function pbar(label, p, col) {
    const pos = v => Math.max(0, Math.min(1, -Math.log10(Math.max(v, 1e-8)) / 6)) * 100;
    const sig = p < 0.05;
    return `<div class="pbar"><div class="row"><span>${label}</span><b>p = ${fmtP(p)}</b></div>
      <div class="track"><div class="fill" style="width:${isFinite(p) ? pos(p) : 0}%;background:${col};opacity:${sig ? 1 : .35}"></div><div class="thr" style="left:${pos(0.05)}%"></div></div>
      <div class="cap">${!isFinite(p) ? 'too few checkpoints' : sig ? 'significant (past the 0.05 line)' : 'not significant'}</div></div>`;
  }
  // Forecast error with the other curve's past added, as a share of the error from the curve's own past alone.
  function errRatio(cause, effect, lag) {
    const n = effect.length, m = n - lag;
    if (m - (2 * lag + 1) < 1) return NaN;
    const Y = effect.slice(lag), ones = new Array(m).fill(1), own = [], other = [];
    for (let k = 1; k <= lag; k++) { own.push(effect.slice(lag - k, n - k)); other.push(cause.slice(lag - k, n - k)); }
    const rr = S.rss([ones, ...own], Y), rf = S.rss([ones, ...own, ...other], Y);
    return rr > 1e-30 ? rf / rr : 1;
  }
  function ferr(r, pc) {
    const f = errRatio(r.ta, r.tp, r.lag), b = errRatio(r.tp, r.ta, r.lag);
    const row = (label, v, col) => `<div class="ferr-row"><span>${label}</span><div class="ferr-track"><div class="ferr-base"></div><div class="ferr-fill" style="width:${isFinite(v) ? Math.max(1.5, v * 100) : 0}%;background:${col}"></div></div><b>${isFinite(v) ? Math.round(v * 100) + '%' : 'n/a'}</b></div>`;
    return `<div class="ferr"><div class="ferr-title">Forecast error of each curve once the other curve's past is added <span class="muted">(own past alone = 100%)</span></div>
      ${row('performance', f, C.aln)}${row('alignment', b, pc)}
      <div class="cap">A short bar means the other curve helped. The <i>p</i>-values above ask whether the drop is bigger than chance.</div></div>`;
  }
  function labResult(r, alnOf, mix) {
    const H = {
      lead: ['Alignment comes first', C.aln], reverse: ['Performance comes first', C.ppl],
      both: ['Both predict each other, so no order', C.ink], neither: ['Neither predicts the other', C.ink2], 'n/a': ['Too few checkpoints for this test', C.ink2] }[r.verdict];
    $('lab-verdict').innerHTML = `<small>The test says</small><span style="color:${H[1]}">${H[0]}</span>`;
    const pc = !mix && lab.score === 'nlppl' ? C.ppl : C.acc;
    $('lab-p').innerHTML = pbar('Alignment → performance', r.fwd, C.aln) + pbar('Performance → alignment', r.rev, pc) + ferr(r, pc);
    const st = [];
    const zeros = r.p.filter(v => v === 0).length;
    if (alnOf !== lab.perf) st.push(`This pairs ${M.NAME(lab.perf)}'s performance with <b>${M.NAME(alnOf)}'s</b> alignment. Nothing links the two models, ${r.verdict === 'lead' ? 'yet the test still says alignment comes first.' : 'and the test gives ' + H[0].toLowerCase() + '.'}`);
    if (!mix && lab.score === 'acc' && zeros > 0 && !lab.diff) st.push(`Accuracy is exactly 0 at ${zeros} of the ${r.p.length} checkpoints in the test${r.rev === 1 ? ', so past performance cannot forecast anything and the reverse test returns p = 1 by construction' : ''}.`);
    if (!mix && lab.score === 'nlppl') st.push('Perplexity is a smooth score from the same LAMBADA test. It improves from the first steps, and now performance predicts alignment instead.');
    if (mix && alnOf === lab.perf) st.push(`Only ${r.steps.length} checkpoints, and both curves jump between the same two. A lag-1 test cannot tell which moved first.`);
    if (lab.diff) st.push('Differencing tests the step-to-step changes, which removes the shared upward trend.');
    if (lab.measure !== 'cka_36') st.push('Mutual k-NN is another similarity measure the authors released (subjects 2 and 7).');
    if (!st.length) st.push(r.verdict === 'lead' ? 'This matches the paper. Now try the placebo or perplexity preset.' : 'Compare this with the paper\'s setting (preset ①).');
    $('lab-story').innerHTML = st.slice(0, 2).join(' ');
  }

  // =================================================================== 3b. reproduction table (paper's Table 6 vs ours, live)
  function repro() {
    const PAPER = { '70m': [1.1e-3, 1.000], '160m': [6.8e-4, 1.000], '410m': [4.1e-5, 1.000], '1b': [1.4e-3, 0.043], '1.4b': [2.5e-5, 1.000], '2.8b': [1.2e-5, 1.000],
      mixnet_s: [0.045, 0.277], mixnet_m: [0.025, 0.022], mixnet_l: [0.026, 0.014], mixnet_xl: [0.370, 0.442] };
    const f = p => p >= 0.01 ? p.toFixed(3) : p.toExponential(1).replace('e-', 'e−');
    const cell = p => `<td class="${p < 0.05 ? 'sig' : ''}">${f(p)}</td>`;
    let agree = 0, rows = '';
    [...M.PAPER6, ...M.MIXNET].forEach(m => {
      const r = M.build({ perfOf: m, alnOf: m, score: M.isMix(m) ? 'top1' : 'acc' }), [pf, pr] = PAPER[m];
      agree += ((pf < .05) === (r.fwd < .05)) + ((pr < .05) === (r.rev < .05));
      rows += `<tr${m === 'mixnet_s' ? ' class="sep"' : ''}><th scope="row">${M.NAME(m)}</th>${cell(pf)}${cell(r.fwd)}${cell(pr)}${cell(r.rev)}</tr>`;
    });
    $('repro').innerHTML = `<table class="rtable"><thead><tr><th></th><th colspan="2">alignment → perf.</th><th colspan="2">perf. → alignment</th></tr>
      <tr class="sub"><th>Run</th><th>paper</th><th>ours</th><th>paper</th><th>ours</th></tr></thead><tbody>${rows}</tbody></table>
      <p class="hint" style="margin:8px 0 0">Significance decisions that match the paper: <b>${agree} of 20</b>.</p>`;
  }

  // =================================================================== 4. stress-test bars
  function stress() {
    const own = (opts, models) => models.map(mm => ({ m: mm, r: M.build(Object.assign({ perfOf: mm, alnOf: mm, score: M.isMix(mm) ? 'top1' : (opts.score || 'acc') }, opts)) }));
    const pairs = [];
    M.PAPER6.forEach(p => M.PAPER6.forEach(a => { if (p !== a) pairs.push({ m: `${M.NAME(p)} acc × ${M.NAME(a)} aln`, r: M.build({ perfOf: p, alnOf: a, score: 'acc' }) }); }));
    const rows = [
      ["Paper's setting", own({}, M.PAPER6), 'base'],
      ['All 18 checkpoints', own({ window: 'full' }, M.PAPER6)],
      ['PIQA instead of LAMBADA', own({ window: 'full', score: 'piqa' }, M.PAPER6)],
      ['Remove the trend', own({ window: 'full', differenced: true }, M.PAPER6)],
      ['Lag 2 instead of 1', own({ window: 'full', lag: 2 }, M.PAPER6)],
      ['Mutual k-NN instead of CKA', own({ window: 'full', measure: 'mutual_knn_20' }, M.PAPER6)],
      ['Score by perplexity', own({ score: 'nlppl' }, M.PAPER6), 'key'],
      ['Placebo: wrong model', pairs, 'key'],
      ['MixNet (vision), paper\'s setting', own({}, M.MIXNET)],
    ];
    const W = 520, rowH = 34, m = { l: 210, r: 54, t: 26, b: 34 }, H = m.t + rows.length * rowH + m.b;
    const s = V.svg($('stress'), W, H, 'Share of runs where alignment comes first, per setting');
    const x = V.linear(0, 1, m.l, W - m.r);
    V.xAxis(s, x, H - m.b, [0, 0.25, 0.5, 0.75, 1], v => Math.round(v * 100) + '%', { grid: m.t - 6 });
    V.el('text', { x: m.l, y: 14, text: 'Pythia runs where "alignment comes first"', class: 'title' }, s);
    rows.forEach(([label, res, kind], i) => {
      const yy = m.t + i * rowH, k = res.filter(z => z.r.verdict === 'lead').length, share = k / res.length;
      const g = V.el('g', {}, s);
      V.el('text', { x: m.l - 10, y: yy + rowH / 2 + 4, 'text-anchor': 'end', text: label, fill: kind === 'key' ? C.ink : C.ink2, 'font-weight': kind === 'key' ? 700 : 400, 'font-size': 12.5 }, g);
      V.el('rect', { x: m.l, y: yy + 7, width: x(1) - m.l, height: rowH - 14, rx: 5, fill: C.soft }, g);
      V.el('rect', { x: m.l, y: yy + 7, width: Math.max(0, x(share) - m.l), height: rowH - 14, rx: 5, fill: C.aln, 'fill-opacity': kind === 'base' ? 0.55 : 1 }, g);
      V.el('text', { x: W - m.r + 8, y: yy + rowH / 2 + 4, text: `${k} / ${res.length}`, fill: C.ink, 'font-weight': 600, 'font-size': 12.5 }, g);
      V.hover(g, () => `<b>${label}</b><br>` + res.slice(0, 12).map(z => `${z.m.length < 12 ? M.NAME(z.m) : z.m}: ${z.r.verdict === 'lead' ? '<b>alignment first</b>' : z.r.verdict}`).join('<br>') + (res.length > 12 ? `<br><span class="muted">…and ${res.length - 12} more</span>` : ''));
    });
  }

  // =================================================================== 5. placebo grid
  let gridScore = 'acc';
  function placebo() {
    const host = $('placebo');
    host.innerHTML = `<div class="controls inline" style="margin-bottom:6px"><div class="seg-wrap"><span>Performance score</span><div class="seg" id="g-score"><button type="button" data-v="acc">Accuracy</button><button type="button" data-v="nlppl">Perplexity</button></div></div></div><div id="g-svg"></div><p class="hint" id="g-msg" style="margin:4px 0 0"></p>`;
    seg('g-score', v => { gridScore = v; drawGrid(); });
    drawGrid();
  }
  function drawGrid() {
    setSeg('g-score', gridScore);
    const ms = M.PAPER6, n = ms.length, cell = 50, m = { l: 96, t: 66, r: 10, b: 52 };
    const W = m.l + n * cell + m.r, H = m.t + n * cell + m.b;
    const s = V.svg($('g-svg'), W, H, 'Placebo grid of Granger verdicts');
    const col = { lead: C.aln, reverse: C.ppl, both: C.both, neither: C.neither, 'n/a': C.ring };
    V.el('text', { x: m.l + n * cell / 2, y: 14, 'text-anchor': 'middle', text: 'alignment of →', fill: C.ink2, 'font-size': 12 }, s);
    V.el('text', { x: 10, y: 14, text: 'performance of ↓', fill: C.ink2, 'font-size': 12 }, s);
    let tl = 0, tn = 0, ml = 0, mn = 0;
    ms.forEach((am, j) => V.el('text', { x: m.l + j * cell + cell / 2, y: m.t - 10, 'text-anchor': 'middle', text: am.toUpperCase(), 'font-size': 12 }, s));
    ms.forEach((pm, i) => {
      V.el('text', { x: m.l - 8, y: m.t + i * cell + cell / 2 + 4, 'text-anchor': 'end', text: M.NAME(pm), 'font-size': 12 }, s);
      ms.forEach((am, j) => {
        const r = M.build({ perfOf: pm, alnOf: am, score: gridScore });
        if (i === j) { tn++; if (r.verdict === 'lead') tl++; } else { mn++; if (r.verdict === 'lead') ml++; }
        const g = V.el('g', { tabindex: 0, role: 'button', 'aria-label': `${M.NAME(pm)} performance with ${M.NAME(am)} alignment: ${r.verdict}` }, s);
        V.el('rect', { x: m.l + j * cell + 2, y: m.t + i * cell + 2, width: cell - 4, height: cell - 4, rx: 6, fill: col[r.verdict], stroke: i === j ? C.ink : 'none', 'stroke-width': 2.2 }, g);
        V.el('text', { x: m.l + j * cell + cell / 2, y: m.t + i * cell + cell / 2 + 4, 'text-anchor': 'middle', text: r.verdict === 'lead' ? '✓' : r.verdict === 'reverse' ? '←' : r.verdict === 'both' ? '↔' : '·', fill: r.verdict === 'neither' ? C.ink3 : '#fff', 'font-size': 15, 'font-weight': 700 }, g);
        V.hover(g, `<b>${M.NAME(pm)}</b> ${scoreShort[gridScore]} × <b>${M.NAME(am)}</b> alignment${i === j ? ' <span class="muted">(true pair)</span>' : ''}<br>alignment → performance p = ${fmtP(r.fwd)}<br>performance → alignment p = ${fmtP(r.rev)}<br><span class="muted">click to open in the test above</span>`);
        g.style.cursor = 'pointer';
        const open = () => { Object.assign(lab, { perf: pm, aln: i === j ? 'same' : am, score: gridScore, window: 'paper', measure: 'cka_36', lag: 1, diff: false }); labRender(); $('lab').scrollIntoView({ behavior: 'smooth' }); };
        g.addEventListener('click', open); g.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      });
    });
    const items = [['lead', 'alignment first'], ['reverse', 'performance first'], ['both', 'both'], ['neither', 'neither']];
    let lx = 10; items.forEach(([k, t]) => { V.el('rect', { x: lx, y: H - 30, width: 12, height: 12, rx: 3, fill: col[k] }, s); V.el('text', { x: lx + 17, y: H - 20, text: t, 'font-size': 11.5 }, s); lx += 26 + t.length * 6.2; });
    $('g-msg').innerHTML = `True pairs: <b>${tl} of ${tn}</b> say alignment comes first. Mismatched pairs: <b>${ml} of ${mn}</b>.`;
  }

  // =================================================================== 6. timing
  function timing() {
    const T = D.timing, ms = M.PYTHIA, curves = [['alignment', C.aln, 'alignment'], ['log-perplexity', C.ppl, 'perplexity'], ['accuracy', C.acc, 'accuracy']];
    const W = 960, rowH = 40, m = { l: 112, r: 30, t: 40, b: 46 }, H = m.t + ms.length * rowH + m.b;
    const s = V.svg($('timing'), W, H, 'When each curve rises, per Pythia model');
    const x = V.linear(Math.log10(50), Math.log10(8000), m.l, W - m.r);
    const X = Object.assign(v => x(Math.log10(v)), { range: x.range });
    V.xAxis(s, X, H - m.b, [50, 100, 200, 500, 1000, 2000, 5000], v => v >= 1000 ? v / 1000 + 'k' : v, { grid: m.t - 6, label: 'training step (log scale): 10% of the rise (open) to 50% (filled)' });
    let lx = m.l; curves.forEach(([k, c, t]) => { V.el('line', { x1: lx, x2: lx + 22, y1: 16, y2: 16, stroke: c, 'stroke-width': 3, 'stroke-linecap': 'round' }, s); V.el('text', { x: lx + 28, y: 20, text: t, fill: c, class: 'lbl' }, s); lx += 50 + t.length * 8; });
    ms.forEach((mm, i) => {
      const yy = m.t + i * rowH;
      if (i % 2 === 0) V.el('rect', { x: 0, y: yy, width: W, height: rowH, fill: C.row }, s);
      V.el('text', { x: m.l - 12, y: yy + rowH / 2 + 4, 'text-anchor': 'end', text: M.NAME(mm), fill: M.PAPER6.includes(mm) ? C.ink : C.ink3, 'font-size': 12.5, 'font-style': M.PAPER6.includes(mm) ? null : 'italic' }, s);
      curves.forEach(([k, c, t], ci) => {
        const row = T.find(z => z.model === mm && z.curve === k), cy = yy + 10 + ci * 10;
        if (!row || row.onset == null || !isFinite(row.onset)) { V.el('text', { x: m.l + 4, y: cy + 4, text: 'alignment never rises above its value at step 0', fill: c, 'font-size': 11.5, 'font-weight': 600 }, s); return; }
        const g = V.el('g', {}, s);
        V.el('line', { x1: X(row.onset), x2: X(row.mid), y1: cy, y2: cy, stroke: c, 'stroke-width': 3, 'stroke-linecap': 'round' }, g);
        V.el('circle', { cx: X(row.onset), cy, r: 4.2, fill: C.ring, stroke: c, 'stroke-width': 2 }, g);
        V.el('circle', { cx: X(row.mid), cy, r: 4.2, fill: c }, g);
        V.hover(g, `<b>${M.NAME(mm)}, ${t}</b><br>10% of its rise at step ${Math.round(row.onset)}<br>50% at step ${Math.round(row.mid)}`);
      });
    });
    const sepY = m.t + 6 * rowH;
    V.el('line', { x1: 0, x2: W, y1: sepY, y2: sepY, stroke: C.ink3, 'stroke-dasharray': '4 4' }, s);
  }


  // =================================================================== 6b. toy: why accuracy lags (made-up numbers)
  const sig = z => 1 / (1 + Math.exp(-z));
  const TOY_N = 60, TOY_C = Array.from({ length: TOY_N }, (_, i) => 0.33 + 0.5 * i / (TOY_N - 1));   // when each test sentence is "learned"
  const pRight = (t, c) => 0.01 + 0.92 * sig(14 * (t - c));
  const TOY_TOP = 0.45;                                    // the right word is the top guess once it gets this much probability
  function toyCurves() {
    const ts = Array.from({ length: 101 }, (_, i) => i / 100);
    const acc = ts.map(t => TOY_C.filter(c => pRight(t, c) > TOY_TOP).length / TOY_N);
    const lp = ts.map(t => TOY_C.reduce((s2, c) => s2 + Math.log(pRight(t, c)), 0) / TOY_N);
    const lo = Math.min(...lp), hi = Math.max(...lp);
    return { ts, acc, lp: lp.map(v => (v - lo) / (hi - lo)) };
  }
  let toyTimer = null;
  function toy() {
    const sl = $('toy-t'), btn = $('toy-play'), cur = toyCurves();
    const stop = () => { if (toyTimer) { clearInterval(toyTimer); toyTimer = null; } btn.textContent = '▶ Play'; };
    sl.addEventListener('input', () => { stop(); drawToy(+sl.value / 100, cur); });
    btn.addEventListener('click', () => {
      if (toyTimer) { stop(); return; }
      if (+sl.value >= 100) sl.value = 0;
      btn.textContent = '❚❚ Pause';
      toyTimer = setInterval(() => { const v = Math.min(100, +sl.value + 1); sl.value = v; drawToy(v / 100, cur); if (v >= 100) stop(); }, 60);
    });
    drawToy(+sl.value / 100, cur);
  }
  function drawToy(t, cur) {
    $('o-toy').textContent = Math.round(t * 100) + '%';
    // one sentence: the right word "mat" against three rivals
    const pm = pRight(t, 0.55), rest = 1 - pm;
    const w = { floor: 0.35 + 0.9 * Math.exp(-((t - 0.45) ** 2) / 0.03), rug: 0.3 + 0.2 * t, the: 1.4 * (1 - t) + 0.05 };
    const tot = w.floor + w.rug + w.the;
    const words = [['mat', pm], ['floor', rest * w.floor / tot], ['rug', rest * w.rug / tot], ['the', rest * w.the / tot]];
    const top = words.reduce((a, b) => (b[1] > a[1] ? b : a))[0];
    const W = 330, H = 200, s = V.svg($('toy-word'), W, H, 'Probabilities the model gives to each next word');
    V.el('text', { x: 0, y: 18, text: 'The cat sat on the ___ .', class: 'title', 'font-size': 16 }, s);
    V.el('text', { x: 0, y: 38, text: 'right answer: mat', 'font-size': 12 }, s);
    const bx = 56, bw = W - bx - 50;
    words.forEach(([wd, p], i) => {
      const y = 54 + i * 26, isM = wd === 'mat';
      V.el('text', { x: bx - 8, y: y + 13, text: wd, 'text-anchor': 'end', class: isM ? 'lbl' : null }, s);
      V.el('rect', { x: bx, y, width: bw, height: 18, rx: 4, fill: C.soft }, s);
      V.el('rect', { x: bx, y, width: Math.max(2, bw * p), height: 18, rx: 4, fill: isM ? C.ppl : C.neutral }, s);
      V.el('text', { x: bx + Math.max(2, bw * p) + 6, y: y + 13, text: Math.round(p * 100) + '%', 'font-size': 11.5 }, s);
      if (wd === top) V.el('text', { x: W, y: y + 13, text: 'top guess', 'text-anchor': 'end', 'font-size': 11 }, s);
    });
    const ok = top === 'mat';
    V.el('text', { x: 0, y: 180, text: `Accuracy on this sentence: ${ok ? 1 : 0}`, class: 'lbl' }, s);
    V.el('text', { x: 0, y: 197, text: `Probability of the right word: ${Math.round(pm * 100)}%`, 'font-size': 12 }, s);

    // a test set of 60 such sentences
    const W2 = 430, H2 = 230, m = { l: 44, r: 92, t: 14, b: 40 };
    const s2 = V.svg($('toy-chart'), W2, H2, 'Accuracy and log-probability on a toy test set across training');
    const x = V.linear(0, 1, m.l, W2 - m.r), y = V.linear(0, 1, H2 - m.b, m.t);
    V.xAxis(s2, x, H2 - m.b, [0, 0.25, 0.5, 0.75, 1], v => Math.round(v * 100) + '%', { label: 'training progress' });
    V.yAxis(s2, y, m.l, [0, 0.5, 1], v => v, { grid: W2 - m.r, label: 'rescaled score', labelOffset: 32, noDomain: true });
    const k = Math.round(t * 100);
    const path = (vals, col, upto, op) => V.el('path', { d: V.path(cur.ts.slice(0, upto + 1).map((tt, i) => [x(tt), y(vals[i])])), fill: 'none', stroke: col, 'stroke-width': 2.4, 'stroke-linejoin': 'round', opacity: op }, s2);
    path(cur.lp, C.ppl, 100, 0.18); path(cur.acc, C.acc, 100, 0.18);
    path(cur.lp, C.ppl, k, 1); path(cur.acc, C.acc, k, 1);
    V.el('line', { x1: x(t), x2: x(t), y1: m.t, y2: H2 - m.b, stroke: C.ink3, 'stroke-dasharray': '3 3' }, s2);
    V.el('circle', { cx: x(t), cy: y(cur.lp[k]), r: 5, fill: C.ppl, stroke: C.ring, 'stroke-width': 1.5 }, s2);
    V.el('circle', { cx: x(t), cy: y(cur.acc[k]), r: 5, fill: C.acc, stroke: C.ring, 'stroke-width': 1.5 }, s2);
    V.el('text', { x: W2 - m.r + 8, y: y(cur.lp[100]) - 2, text: 'log-probability', fill: C.ppl, class: 'lbl' }, s2);
    V.el('text', { x: W2 - m.r + 8, y: y(cur.lp[100]) + 12, text: '(what perplexity', 'font-size': 11 }, s2);
    V.el('text', { x: W2 - m.r + 8, y: y(cur.lp[100]) + 25, text: 'tracks)', 'font-size': 11 }, s2);
    V.el('text', { x: W2 - m.r + 8, y: y(cur.acc[100]) + 40, text: 'accuracy', fill: C.acc, class: 'lbl' }, s2);
    const first = cur.acc.findIndex(v => v > 0);
    $('toy-msg').innerHTML = t * 100 < first
      ? `At ${k}% of training, accuracy on the 60 test sentences is still <b>0</b>, but the log-probability of the right words has already risen ${Math.round(cur.lp[k] * 100)}% of its way. Next to accuracy, any smooth curve looks like it comes first.`
      : `Accuracy left zero at ${first}% of training, when the first sentences crossed the top-guess line. Log-probability had been rising since the start.`;
  }

  // =================================================================== 7. untrained vs trained
  let playTimer = null;
  function untrained() {
    const slider = $('u-step'), steps = D.pythia_xs_steps.steps;
    slider.max = steps.length - 1;
    const stop = () => { if (playTimer) { clearInterval(playTimer); playTimer = null; } $('u-play').textContent = '▶ Play training'; };
    slider.addEventListener('input', () => { stop(); drawUntrained(+slider.value); });
    $('u-play').addEventListener('click', () => {
      if (playTimer) { clearInterval(playTimer); playTimer = null; $('u-play').textContent = '▶ Play training'; return; }
      if (+slider.value >= steps.length - 1) slider.value = 0;
      $('u-play').textContent = '❚❚ Pause';
      playTimer = setInterval(() => {
        const v = Math.min(steps.length - 1, +slider.value + 1); slider.value = v; drawUntrained(v);
        if (v >= steps.length - 1) stop();
      }, 550);
    });
    drawUntrained(0);
  }
  function drawUntrained(k) {
    const steps = D.pythia_xs_steps.steps;
    k = Math.max(0, Math.min(steps.length - 1, k | 0));
    const st = steps[k];
    $('o-step').textContent = st === 0 ? 'step 0 (untrained)' : 'step ' + st.toLocaleString();
    const W = 900, H = 380, m = { l: 66, r: 24, t: 18, b: 52 };
    const s = V.svg($('untrained'), W, H, 'Alignment against model size');
    const x = V.log(0.05, 100, m.l, W - m.r), y = V.log(0.004, 0.3, H - m.b, m.t);
    V.xAxis(s, x, H - m.b, [0.1, 0.3, 1, 3, 10, 30, 100], v => v < 1 ? v * 1000 + 'M' : v + 'B', { grid: m.t, label: 'model size (parameters, log scale)' });
    V.yAxis(s, y, m.l, [0.005, 0.01, 0.02, 0.05, 0.1, 0.2], v => v, { grid: W - m.r, label: 'brain alignment (CKA, log scale)', labelOffset: 50, noDomain: true });
    D.llms.forEach(l => {
      const c = V.el('circle', { cx: x(l.params), cy: y(l.aln), r: 6, fill: C.neutral, 'fill-opacity': .75, stroke: C.ring, 'stroke-width': 1 }, s);
      V.hover(c, `<b>${l.name.replace(/^[^_]+_/, '')}</b><br>${l.params}B parameters · trained<br>alignment ${l.aln.toFixed(4)}<br><span class="muted">Leaderboard score ${l.perf.toFixed(1)}</span>`);
    });
    const A = D.pythia_xs_steps.aln;
    M.PYTHIA.forEach(pm => {
      const p = D.pythia[pm].params, v = A[pm][k], lo = Math.min(...A[pm]), hi = Math.max(...A[pm]);
      V.el('line', { x1: x(p), x2: x(p), y1: y(lo), y2: y(hi), stroke: C.aln, 'stroke-opacity': .25, 'stroke-width': 6, 'stroke-linecap': 'round' }, s);
      const c = V.el('circle', { cx: x(p), cy: y(v), r: 7, fill: k === 0 ? C.ring : C.aln, stroke: C.aln, 'stroke-width': 2.4 }, s);
      V.hover(c, `<b>${M.NAME(pm)}</b> at ${st === 0 ? 'step 0 (random weights)' : 'step ' + st.toLocaleString()}<br>alignment ${v.toFixed(4)}<br><span class="muted">beats ${D.llms.filter(l => l.aln < v).length} of 36 trained models</span>`);
    });
    const p12 = A['12b'][k];
    V.el('text', { x: x(12) + 12, y: y(p12) + 4, text: 'Pythia-12B', fill: C.aln, class: 'lbl' }, s);
    V.el('text', { x: x(0.07) - 2, y: y(A['70m'][k]) + 22, text: 'Pythia-70M', fill: C.aln, 'font-size': 11.5 }, s);
    // legend
    V.el('circle', { cx: m.l + 16, cy: m.t + 12, r: 6, fill: C.neutral }, s); V.el('text', { x: m.l + 28, y: m.t + 16, text: '36 trained language models' }, s);
    V.el('circle', { cx: m.l + 16, cy: m.t + 32, r: 6, fill: k === 0 ? C.ring : C.aln, stroke: C.aln, 'stroke-width': 2.4 }, s); V.el('text', { x: m.l + 28, y: m.t + 36, text: 'Pythia at the chosen step (band = its range over training)' }, s);
    const beat = D.llms.filter(l => l.aln < p12).length;
    $('u-msg').innerHTML = st === 0
      ? `At step 0 the weights are random. Even so, <b>Pythia-12B scores higher than ${beat} of the 36 trained models</b>. Press play to watch training.`
      : `At step ${st.toLocaleString()}, Pythia-12B scores higher than <b>${beat} of 36</b> trained models. Smaller models roughly double their score during training. The two largest barely change.`;
  }

  // =================================================================== 8. regions
  let rMode = 'norm';
  function regions() {
    const R = D.regions, sel = $('r-model');
    const opts = [];
    Object.keys(R.extra).forEach(k => opts.push([`x:${k}`, k]));
    D.llms.forEach((l, i) => opts.push([`l:${i}`, l.name.replace(/^[^_]+_/, '') + (i === 0 ? ' (weakest)' : i === D.llms.length - 1 ? ' (strongest)' : '')]));
    sel.innerHTML = `<optgroup label="Unusual networks">${opts.filter(o => o[0][0] === 'x').map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</optgroup>` +
      `<optgroup label="Trained language models (weakest to strongest)">${opts.filter(o => o[0][0] === 'l').map(o => `<option value="${o[0]}">${o[1]}</option>`).join('')}</optgroup>`;
    sel.value = 'x:Untrained Pythia-70M';
    sel.addEventListener('change', drawRegions);
    seg('r-mode', v => { rMode = v; drawRegions(); });
    drawRegions();
  }
  function drawRegions() {
    setSeg('r-mode', rMode);
    const R = D.regions, nR = R.names.length, mean = a => a.reduce((s, v) => s + v, 0) / a.length;
    const normed = a => { const mu = mean(a); return a.map(v => v / mu); };
    const llmN = R.llm.map(normed);
    const avgProf = R.names.map((_, j) => mean(llmN.map(r => r[j])));
    const order = R.names.map((_, j) => j).sort((a, b) => avgProf[a] - avgProf[b]);
    const v = $('r-model').value, sel = v[0] === 'x' ? R.extra[v.slice(2)] : R.llm[+v.slice(2)];
    const label = v[0] === 'x' ? v.slice(2) : D.llms[+v.slice(2)].name.replace(/^[^_]+_/, '');
    const rows = rMode === 'norm' ? llmN : R.llm, selV = rMode === 'norm' ? normed(sel) : sel;
    const lo = order.map(j => Math.min(...rows.map(r => r[j]))), hi = order.map(j => Math.max(...rows.map(r => r[j])));
    const W = 900, H = 340, m = { l: 62, r: 20, t: 16, b: 46 };
    const s = V.svg($('regions'), W, H, 'Alignment in each of 180 brain regions');
    const all = [...lo, ...hi, ...selV];
    const ymax = Math.max(...all) * 1.05, ymin = Math.min(0, Math.min(...all));
    const x = V.linear(0, nR - 1, m.l, W - m.r), y = V.linear(ymin, ymax, H - m.b, m.t);
    V.xAxis(s, x, H - m.b, [0, 45, 90, 135, 179], v => v + 1, { label: 'brain region, sorted by the average language model (1 = lowest)' });
    V.yAxis(s, y, m.l, y.ticks(5), v => rMode === 'norm' ? v.toFixed(1) : v.toFixed(2), { grid: W - m.r, label: rMode === 'norm' ? 'alignment ÷ model average' : 'alignment (CKA)', labelOffset: 48, noDomain: true });
    V.el('path', { d: V.path([...lo.map((v2, i) => [x(i), y(v2)]), ...hi.map((v2, i) => [x(i), y(v2)]).reverse()]) + 'Z', fill: C.ci, stroke: 'none' }, s);
    V.el('path', { d: V.path(order.map((j, i) => [x(i), y(selV[j])])), fill: 'none', stroke: C.aln, 'stroke-width': 2, 'stroke-linejoin': 'round' }, s);
    V.el('text', { x: m.l + 10, y: m.t + 14, text: label, fill: C.aln, class: 'lbl' }, s);
    V.el('text', { x: m.l + 10, y: m.t + 32, text: 'gray band: all 36 trained language models', fill: C.ink3, 'font-size': 11.5 }, s);
    const hov = V.el('circle', { r: 5, fill: C.aln, stroke: C.ring, 'stroke-width': 1.5, opacity: 0 }, s);
    const hit = V.el('rect', { x: m.l, y: m.t, width: W - m.l - m.r, height: H - m.t - m.b, fill: 'transparent' }, s);
    hit.addEventListener('pointermove', e => {
      const pt = s.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY; const loc = pt.matrixTransform(s.getScreenCTM().inverse());
      const i = Math.max(0, Math.min(nR - 1, Math.round(x.inv(loc.x)))), j = order[i];
      hov.setAttribute('cx', x(i)); hov.setAttribute('cy', y(selV[j])); hov.setAttribute('opacity', 1);
      V.showTip(e, `<b>region ${R.names[j]}</b> <span class="muted">(${R.net[j]} network)</span><br>${label}: ${selV[j].toFixed(rMode === 'norm' ? 2 : 4)}<br><span class="muted">noise ceiling ${R.ceiling[j] != null ? R.ceiling[j].toFixed(4) : 'n/a'}</span>`);
    });
    hit.addEventListener('pointerleave', () => { hov.setAttribute('opacity', 0); V.hideTip(); });
    const rr = S.pearson(sel, R.names.map((_, j) => avgProf[j]));
    const weakest = mean(R.llm[0]), ratio = mean(sel) / weakest;
    $('r-msg').innerHTML = `This model's regional shape correlates with the average language model's at <b>r = ${rr.toFixed(3)}</b>. Its average score is <b>${ratio.toFixed(2)}×</b> the weakest trained model's. ` +
      (rMode === 'raw' ? 'Now switch to "Divided by model\'s average" to see every model collapse onto one shape.' : 'Switch to "Raw scores" to see how much the overall level differs.');
  }

  // =================================================================== 9. measures
  let mMode = 'r';
  function measures() { seg('m-mode', v => { mMode = v; drawMeasures(); }); drawMeasures(); }
  function drawMeasures() {
    setSeg('m-mode', mMode);
    const fams = [['RBF-CKA', 'CKA (the paper\'s family)'], ['Mutual k-NN', 'Mutual k-NN'], ['Cycle k-NN', 'Cycle k-NN'], ['CKNNA', 'CKNNA']];
    const pretty = mm => { const [f, k] = [mm.replace(/_\d+$/, ''), (mm.match(/_(\d+)$/) || [])[1]];
      return f === 'cka' ? `σ = ${k}` : f === 'cknna' ? (k ? `k = ${k}` : 'default') : `k = ${k}`; };
    const famOf = mm => mm.startsWith('cka') ? 'RBF-CKA' : mm.startsWith('mutual') ? 'Mutual k-NN' : mm.startsWith('cycle') ? 'Cycle k-NN' : 'CKNNA';
    const rowsAll = [];
    fams.forEach(([f, t]) => { rowsAll.push({ head: t }); D.measures.filter(z => famOf(z.measure) === f).forEach(z => rowsAll.push(z)); });
    const W = 900, rowH = 17, m = { l: 190, r: 30, t: 14, b: 44 }, H = m.t + rowsAll.length * rowH + m.b;
    const s = V.svg($('measures'), W, H, 'Correlation with performance for each similarity measure');
    const x = V.linear(-0.8, 1, m.l, W - m.r);
    V.xAxis(s, x, H - m.b, [-0.75, -0.5, -0.25, 0, 0.25, 0.5, 0.75, 1], v => v, { grid: m.t, label: mMode === 'r' ? 'correlation with Leaderboard score (r)' : 'partial correlation, controlling for log model size' });
    V.el('line', { x1: x(0), x2: x(0), y1: m.t, y2: H - m.b, stroke: C.ink3 }, s);
    rowsAll.forEach((z, i) => {
      const yy = m.t + i * rowH + rowH / 2;
      if (z.head) { V.el('text', { x: 10, y: yy + 4, text: z.head, fill: C.ink, 'font-weight': 700, 'font-size': 12.5 }, s); return; }
      const key = z.measure === 'cka_36', isCka = z.measure.startsWith('cka'), col = isCka ? C.aln : C.ink2;
      const v = mMode === 'r' ? z.r : z.partial, lo = mMode === 'r' ? z.lo : z.plo, hi = mMode === 'r' ? z.hi : z.phi;
      const g = V.el('g', {}, s);
      V.el('rect', { x: 0, y: yy - rowH / 2, width: W, height: rowH, fill: key ? C.alnSoft : 'transparent' }, g);
      V.el('text', { x: m.l - 12, y: yy + 4, 'text-anchor': 'end', text: pretty(z.measure) + (key ? '  ← paper' : ''), fill: key ? C.aln : C.ink2, 'font-weight': key ? 700 : 400, 'font-size': 12 }, g);
      if (lo != null && hi != null) V.el('line', { x1: x(lo), x2: x(hi), y1: yy, y2: yy, stroke: col, 'stroke-opacity': .45, 'stroke-width': 2 }, g);
      V.el('circle', { cx: x(v), cy: yy, r: key ? 5.5 : 4.2, fill: col, stroke: C.ring, 'stroke-width': 1 }, g);
      V.hover(g, `<b>${famOf(z.measure)}, ${pretty(z.measure)}</b><br>r = ${z.r.toFixed(2)} <span class="muted">[${z.lo.toFixed(2)}, ${z.hi.toFixed(2)}]</span><br>after removing size: ${z.partial.toFixed(2)}<br><span class="muted">r with model size: ${z.r_size.toFixed(2)}</span>`);
    });
  }

  // =================================================================== nav highlight
  function nav() {
    const links = [...document.querySelectorAll('.topnav .links a')];
    const secs = links.map(a => document.querySelector(a.getAttribute('href')));
    const io = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) links.forEach(a => a.classList.toggle('active', a.getAttribute('href') === '#' + e.target.id));
    }), { rootMargin: '-40% 0px -55% 0px' });
    secs.forEach(s2 => s2 && io.observe(s2));
  }

  if (!D || !S || !M || !V) { console.error('data or helpers missing'); return; }
  safe('repro', repro);
  safe('cka', ckaPlayground);
  safe('lab-chart', labInit);
  safe('stress', stress);
  safe('placebo', placebo);
  safe('toy-word', toy);
  safe('timing', timing);
  safe('untrained', untrained);
  safe('regions', regions);
  safe('measures', measures);
  safe('nav', nav);
})();

/* Light / dark toggle. The choice is saved; with no saved choice the site follows the system setting. */
(function () {
  'use strict';
  const root = document.documentElement, btn = document.getElementById('theme-toggle');
  const label = () => { if (btn) btn.setAttribute('aria-label', root.getAttribute('data-theme') === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'); };
  const set = (t, save) => { root.setAttribute('data-theme', t); if (save) { try { localStorage.setItem('theme', t); } catch (e) {} } label(); };
  if (btn) btn.addEventListener('click', () => set(root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark', true));
  const mq = window.matchMedia && matchMedia('(prefers-color-scheme: dark)');
  if (mq && mq.addEventListener) mq.addEventListener('change', e => { let saved = null; try { saved = localStorage.getItem('theme'); } catch (x) {} if (!saved) set(e.matches ? 'dark' : 'light', false); });
  label();
})();

/* Builds the (alignment, performance) series that enter a Granger test, exactly as the notebooks do.
   Needs window.DATA (data.js) and window.Stats (stats.js). */
(function (root) {
  'use strict';
  const S = root.Stats;
  const D = () => root.DATA;

  const PYTHIA = ['70m', '160m', '410m', '1b', '1.4b', '2.8b', '6.9b', '12b'];
  const PAPER6 = PYTHIA.slice(0, 6);
  const MIXNET = ['mixnet_s', 'mixnet_m', 'mixnet_l', 'mixnet_xl'];
  const NAME = m => m.startsWith('mixnet') ? 'MixNet-' + m.split('_')[1].toUpperCase() : 'Pythia-' + m.toUpperCase();
  const isMix = m => m.startsWith('mixnet');

  /**
   * opts: { perfOf, alnOf, score: 'acc'|'nlppl'|'piqa'|'top1', window: 'paper'|'full',
   *         measure: 'cka_36'|'mutual_knn_20', lag: 1|2, differenced: bool }
   * Returns { steps, a, p, pAll:{steps, v}, aAll:{steps, v}, usedSteps }.
   */
  function build(o) {
    const measure = o.measure || 'cka_36';
    if (isMix(o.perfOf)) {
      const P = D().mixnet[o.perfOf], A = D().mixnet[o.alnOf];
      const steps = P.steps.filter(s => A.steps.includes(s));
      const a = steps.map(s => A.aln[measure][A.steps.indexOf(s)]);
      const p = steps.map(s => P.top1[P.steps.indexOf(s)]);
      return finish(steps, a, p, { steps: P.steps, v: P.top1 }, { steps: A.steps, v: A.aln[measure] }, o);
    }
    const P = D().pythia[o.perfOf], A = D().pythia[o.alnOf];
    const pv = P[o.score || 'acc'], aAll = { steps: A.steps, v: A.aln[measure] };
    let steps, a, p;
    if ((o.window || 'paper') === 'paper') {
      steps = A.steps.filter(s => P.perf_steps.includes(s));
      a = steps.map(s => A.aln[measure][A.steps.indexOf(s)]);
      p = steps.map(s => pv[P.perf_steps.indexOf(s)]);
    } else {
      steps = A.steps.slice(); a = A.aln[measure].slice();
      p = S.interp(steps.map(Math.log1p), P.perf_steps.map(Math.log1p), pv);
    }
    return finish(steps, a, p, { steps: P.perf_steps, v: pv }, aAll, o);
  }

  function finish(steps, a, p, pAll, aAll, o) {
    let ta = a, tp = p;
    if (o.differenced) { ta = S.diff(a); tp = S.diff(p); }
    const lag = o.lag || 1;
    const fwd = S.granger(ta, tp, lag), rev = S.granger(tp, ta, lag);
    return { steps, a, p, pAll, aAll, fwd, rev, verdict: S.verdict(fwd, rev), n: ta.length, ta, tp, lag };
  }

  root.Model = { build, PYTHIA, PAPER6, MIXNET, NAME, isMix };
})(typeof window !== 'undefined' ? window : globalThis);

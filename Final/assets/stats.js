/* Small statistics engine for the site. No dependencies.
   granger(cause, effect, lag) reproduces the notebook's granger_p (restricted vs full OLS, F-test). */
(function (root) {
  'use strict';

  // ---- log-gamma and regularized incomplete beta (Numerical Recipes, Lentz continued fraction)
  function lgamma(x) {
    const c = [76.18009172947146, -86.50532032941677, 24.01409824083091,
      -1.231739572450155, 0.1208650973866179e-2, -0.5395239384953e-5];
    let y = x, t = x + 5.5; t -= (x + 0.5) * Math.log(t);
    let s = 1.000000000190015;
    for (let j = 0; j < 6; j++) s += c[j] / ++y;
    return -t + Math.log(2.5066282746310005 * s / x);
  }
  function betacf(a, b, x) {
    const MAXIT = 300, EPS = 3e-16, FPMIN = 1e-300;
    let qab = a + b, qap = a + 1, qam = a - 1, c = 1, d = 1 - qab * x / qap;
    if (Math.abs(d) < FPMIN) d = FPMIN; d = 1 / d; let h = d;
    for (let m = 1; m <= MAXIT; m++) {
      const m2 = 2 * m;
      let aa = m * (b - m) * x / ((qam + m2) * (a + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; h *= d * c;
      aa = -(a + m) * (qab + m) * x / ((a + m2) * (qap + m2));
      d = 1 + aa * d; if (Math.abs(d) < FPMIN) d = FPMIN;
      c = 1 + aa / c; if (Math.abs(c) < FPMIN) c = FPMIN;
      d = 1 / d; const del = d * c; h *= del;
      if (Math.abs(del - 1) < EPS) break;
    }
    return h;
  }
  function ibeta(x, a, b) {          // regularized I_x(a, b)
    if (x <= 0) return 0; if (x >= 1) return 1;
    const bt = Math.exp(lgamma(a + b) - lgamma(a) - lgamma(b) + a * Math.log(x) + b * Math.log(1 - x));
    return x < (a + 1) / (a + b + 2) ? bt * betacf(a, b, x) / a : 1 - bt * betacf(b, a, 1 - x) / b;
  }
  function fsf(F, d1, d2) {           // P(F_{d1,d2} > F)
    if (!(F > 0)) return 1;
    return ibeta(d2 / (d2 + d1 * F), d2 / 2, d1 / 2);
  }

  // ---- residual sum of squares of Y regressed on columns (least squares, rank-safe via Gram-Schmidt)
  function rss(cols, Y) {
    const basis = [];
    for (const c0 of cols) {
      let v = c0.slice();
      for (let pass = 0; pass < 2; pass++)            // re-orthogonalize for stability
        for (const q of basis) { const d = dot(v, q); for (let i = 0; i < v.length; i++) v[i] -= d * q[i]; }
      const n = Math.sqrt(dot(v, v)), n0 = Math.sqrt(dot(c0, c0));
      if (n > 1e-10 * Math.max(n0, 1e-300) && n > 1e-300) basis.push(v.map(t => t / n));
    }
    const r = Y.slice();
    for (let pass = 0; pass < 2; pass++)
      for (const q of basis) { const d = dot(r, q); for (let i = 0; i < r.length; i++) r[i] -= d * q[i]; }
    return dot(r, r);
  }
  function dot(a, b) { let s = 0; for (let i = 0; i < a.length; i++) s += a[i] * b[i]; return s; }

  /** Granger p-value: does `cause` (lags 1..lag) improve a forecast of `effect` beyond its own lags? */
  function granger(cause, effect, lag) {
    lag = lag || 1;
    const n = effect.length, m = n - lag;
    if (m - (2 * lag + 1) < 1) return NaN;
    const Y = effect.slice(lag), ones = new Array(m).fill(1);
    const ylags = [], xlags = [];
    for (let k = 1; k <= lag; k++) {
      ylags.push(effect.slice(lag - k, n - k));
      xlags.push(cause.slice(lag - k, n - k));
    }
    const rr = rss([ones, ...ylags], Y), rf = rss([ones, ...ylags, ...xlags], Y);
    const dfd = m - (2 * lag + 1);
    if (rf <= 1e-30) return rr > 1e-30 ? 0 : 1;
    return fsf(Math.max(rr - rf, 0) / lag / (rf / dfd), lag, dfd);
  }

  function verdict(f, r, a) {
    a = a || 0.05;
    if (isNaN(f) || isNaN(r)) return 'n/a';
    return f < a ? (r < a ? 'both' : 'lead') : (r < a ? 'reverse' : 'neither');
  }

  function diff(x) { const o = []; for (let i = 1; i < x.length; i++) o.push(x[i] - x[i - 1]); return o; }

  /** Linear interpolation of ys(xs) at points q (xs increasing). Clamps at the ends, like numpy.interp. */
  function interp(q, xs, ys) {
    return q.map(t => {
      if (t <= xs[0]) return ys[0];
      if (t >= xs[xs.length - 1]) return ys[ys.length - 1];
      let i = 1; while (xs[i] < t) i++;
      const w = (t - xs[i - 1]) / (xs[i] - xs[i - 1]);
      return ys[i - 1] + w * (ys[i] - ys[i - 1]);
    });
  }

  function pearson(x, y) {
    const n = x.length, mx = x.reduce((a, b) => a + b) / n, my = y.reduce((a, b) => a + b) / n;
    let sxy = 0, sxx = 0, syy = 0;
    for (let i = 0; i < n; i++) { const a = x[i] - mx, b = y[i] - my; sxy += a * b; sxx += a * a; syy += b * b; }
    return sxy / Math.sqrt(sxx * syy);
  }

  root.Stats = { rss, granger, verdict, diff, interp, pearson, fsf, ibeta, lgamma };
  if (typeof module !== 'undefined') module.exports = root.Stats;
})(typeof window !== 'undefined' ? window : globalThis);

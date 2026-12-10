/* Tiny SVG charting helpers. No dependencies. */
(function (root) {
  'use strict';
  const NS = 'http://www.w3.org/2000/svg';

  function el(tag, attrs, parent) {
    const e = document.createElementNS(NS, tag);
    if (attrs) for (const k in attrs) if (attrs[k] !== undefined && attrs[k] !== null) {
      const v = attrs[k];
      if (k === 'text') e.textContent = v;
      else if ((k === 'fill' || k === 'stroke') && typeof v === 'string' && v.startsWith('var(')) {
        if (tag !== 'text') e.style.setProperty(k, v);   // chart text colours come from the stylesheet
      } else e.setAttribute(k, v);
    }
    if (parent) parent.appendChild(e);
    return e;
  }

  /** Fresh responsive SVG inside a container. */
  function svg(container, w, h, label) {
    container.innerHTML = '';
    return el('svg', { viewBox: `0 0 ${w} ${h}`, width: '100%', role: 'img', 'aria-label': label || '',
      preserveAspectRatio: 'xMidYMid meet', class: 'chart' }, container);
  }

  function linear(d0, d1, r0, r1) {
    const f = v => r0 + (v - d0) / (d1 - d0 || 1) * (r1 - r0);
    f.inv = p => d0 + (p - r0) / (r1 - r0 || 1) * (d1 - d0);
    f.domain = [d0, d1]; f.range = [r0, r1];
    f.ticks = n => niceTicks(d0, d1, n || 5);
    return f;
  }
  function log(d0, d1, r0, r1) {
    const l0 = Math.log10(d0), l1 = Math.log10(d1);
    const f = v => r0 + (Math.log10(v) - l0) / (l1 - l0) * (r1 - r0);
    f.inv = p => Math.pow(10, l0 + (p - r0) / (r1 - r0) * (l1 - l0));
    f.domain = [d0, d1]; f.range = [r0, r1];
    return f;
  }
  function niceTicks(a, b, n) {
    const span = b - a; if (!(span > 0)) return [a];
    const step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const err = step0 / mag, step = (err >= 7.5 ? 10 : err >= 3.5 ? 5 : err >= 1.5 ? 2 : 1) * mag;
    const out = []; for (let v = Math.ceil(a / step - 1e-9) * step; v <= b + 1e-9 * span; v += step) out.push(+v.toFixed(12));
    return out;
  }

  /** Horizontal axis along y=yPix. ticks: array of values; fmt: v -> string. */
  function xAxis(g, x, yPix, ticks, fmt, opts) {
    opts = opts || {};
    const a = el('g', { class: 'axis' }, g);
    if (opts.grid) ticks.forEach(t => el('line', { x1: x(t), x2: x(t), y1: opts.grid, y2: yPix, class: 'grid' }, a));
    el('line', { x1: x.range[0], x2: x.range[1], y1: yPix, y2: yPix, class: 'domain' }, a);
    ticks.forEach(t => {
      el('line', { x1: x(t), x2: x(t), y1: yPix, y2: yPix + 4, class: 'tick' }, a);
      el('text', { x: x(t), y: yPix + 16, 'text-anchor': 'middle', text: fmt ? fmt(t) : t }, a);
    });
    if (opts.label) el('text', { x: (x.range[0] + x.range[1]) / 2, y: yPix + 34, 'text-anchor': 'middle', class: 'axis-label', text: opts.label }, a);
    return a;
  }
  function yAxis(g, y, xPix, ticks, fmt, opts) {
    opts = opts || {};
    const a = el('g', { class: 'axis' }, g);
    if (opts.grid) ticks.forEach(t => el('line', { x1: xPix, x2: opts.grid, y1: y(t), y2: y(t), class: 'grid' }, a));
    if (!opts.noDomain) el('line', { x1: xPix, x2: xPix, y1: y.range[0], y2: y.range[1], class: 'domain' }, a);
    ticks.forEach(t => {
      el('text', { x: xPix - 7, y: y(t) + 4, 'text-anchor': 'end', text: fmt ? fmt(t) : t }, a);
    });
    if (opts.label) {
      const cy = (y.range[0] + y.range[1]) / 2, cx = xPix - (opts.labelOffset || 44);
      el('text', { x: cx, y: cy, transform: `rotate(-90 ${cx} ${cy})`, 'text-anchor': 'middle', class: 'axis-label', text: opts.label }, a);
    }
    return a;
  }

  function path(points) {
    let d = '', pen = false;
    for (const [x, y] of points) {
      if (!isFinite(x) || !isFinite(y)) { pen = false; continue; }
      d += (pen ? 'L' : 'M') + x.toFixed(2) + ',' + y.toFixed(2); pen = true;
    }
    return d;
  }

  // ---- shared tooltip
  let tipEl = null;
  function tip() {
    if (!tipEl) { tipEl = document.createElement('div'); tipEl.className = 'tooltip'; tipEl.setAttribute('role', 'status'); document.body.appendChild(tipEl); }
    return tipEl;
  }
  function showTip(evt, html) {
    const t = tip(); t.innerHTML = html; t.style.opacity = 1;
    const pad = 14, r = t.getBoundingClientRect();
    let x = evt.clientX + pad, y = evt.clientY + pad;
    if (x + r.width > window.innerWidth - 8) x = evt.clientX - r.width - pad;
    if (y + r.height > window.innerHeight - 8) y = evt.clientY - r.height - pad;
    t.style.transform = `translate(${Math.max(4, x)}px, ${Math.max(4, y)}px)`;
  }
  function hideTip() { if (tipEl) tipEl.style.opacity = 0; }
  /** Attach hover tooltip to an element. html may be a function. */
  function hover(node, html) {
    node.addEventListener('pointermove', e => showTip(e, typeof html === 'function' ? html(e) : html));
    node.addEventListener('pointerleave', hideTip);
    node.style.cursor = 'default';
  }

  root.V = { el, svg, linear, log, niceTicks, xAxis, yAxis, path, showTip, hideTip, hover };
})(window);

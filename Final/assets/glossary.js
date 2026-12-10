/* Hover (or tap / focus) definitions for technical terms.
   The first use of each term in every section gets a dotted underline and a short plain-language definition. */
(function () {
  'use strict';
  const TERMS = [
    [['fMRI'], 'Functional MRI. A brain scanner that tracks changes in blood oxygen, a slow stand-in for neural activity.'],
    [['voxels', 'voxel'], 'A 3D pixel of the brain scan: a small cube of tissue (1.8 mm wide in NSD) that gives one activity number per image.'],
    [['Natural Scenes Dataset'], 'NSD. Eight volunteers each viewed thousands of everyday photos in a 7T scanner. The paper uses the four with complete data (subjects 1, 2, 5 and 7).'],
    [['COCO'], 'Common Objects in Context: a large collection of everyday photos, each with written captions.'],
    [['CKA'], 'Centered kernel alignment. Compares two image-by-image similarity tables: 1 means both systems agree on which images are alike, 0 means no shared structure.'],
    [['HSIC'], 'Multiply two centered similarity tables cell by cell and add everything up. Agreement pushes it up. CKA is its normalized version, like a correlation.'],
    [['RBF kernel', 'RBF'], 'Turns distance into similarity: close pairs score near 1, far pairs near 0. Its width σ is a zoom level, from nearest neighbours only (small) to the overall layout (large).'],
    [['Granger test', 'Granger tests'], 'Asks whether one curve\'s past helps forecast another curve\'s future, beyond that curve\'s own past. It shows timing, not cause.'],
    [['perplexity'], 'How surprised the model is by the right answer (lower is better). It improves gradually, even before the right word becomes the model\'s top guess.'],
    [['LAMBADA'], 'A test where the model must predict the exact last word of a passage. Accuracy only counts exact hits.'],
    [['PIQA'], 'A test of everyday physical common sense: pick the more sensible of two ways to do a task.'],
    [['Pythia'], 'Open language models (70M to 12B parameters) trained on the same text in the same order, with snapshots saved during training.'],
    [['MixNet'], 'Image-recognition networks (S, M, L, XL) that the authors trained on ImageNet, with snapshots saved along the way.'],
    [['checkpoints', 'checkpoint'], 'A saved snapshot of a model partway through training.'],
    [['placebo'], 'A deliberately wrong pairing: one model\'s performance with another model\'s alignment. A test that means something should fail it.'],
    [['differencing'], 'Testing step-to-step changes instead of raw values, which removes a shared upward trend.'],
    [['noise ceiling', 'noise-ceiling'], 'How well one person\'s brain predicts another person\'s. Usually read as the best score a model could reach.'],
    [['partial correlation'], 'The correlation that is left after removing the effect of a third variable, here model size.'],
    [['principal component'], 'The single pattern that explains the most variation in a table of numbers.'],
    [['Leaderboard'], 'LLM Leaderboard 2: an average of six tests (IFEval, BBH, MATH Lvl 5, GPQA, MuSR, MMLU-Pro).'],
    [['ImageNet'], 'About 1.2 million labelled photos in 1,000 categories. Top-1 accuracy is the share of photos whose first guess is right.'],
    [['visual-semantic'], 'People saw images while language models read the captions, so the match is about meaning that pictures and words share.'],
    [['convergent evolution'], 'In biology, unrelated species evolving similar solutions, like camera-like eyes in octopuses and humans. The paper\'s analogy for AI and brains.'],
    [['inter-subject reliability'], 'How consistent a region\'s responses are across the four people. Regions with noisy data are less reliable.'],
    [['nearest-neighbor', 'nearest neighbors'], 'Similarity measures that only ask whether two systems give each image the same closest neighbours.'],
  ];
  const SKIP = 'h1,h2,h3,h4,a,button,label,select,option,svg,canvas,code,.eq,.math,.term,.tldr,.presets,.controls,.refs,figure .img-frame,nav,footer,script,style';
  const SECTIONS = ['#intro', '#related', '#method', '#experiments', '#discussion'];
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

  function textNodes(root) {
    const out = [], w = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, {
      acceptNode: n => (!n.nodeValue.trim() || n.parentElement.closest(SKIP)) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
    while (w.nextNode()) out.push(w.currentNode);
    return out;
  }
  function wrapFirst(section, keys, def) {
    const acronym = keys.every(k => k === k.toUpperCase() || /[A-Z].*[A-Z]/.test(k));
    const re = new RegExp('(^|[^\\w-])(' + keys.map(esc).join('|') + ')(?![\\w-])', acronym ? '' : 'i');
    for (const n of textNodes(section)) {
      const m = re.exec(n.nodeValue);
      if (!m) continue;
      const start = m.index + m[1].length, word = m[2];
      const after = n.splitText(start); after.splitText(word.length);
      const span = document.createElement('span');
      span.className = 'term'; span.tabIndex = 0; span.dataset.def = def; span.setAttribute('role', 'button');
      span.setAttribute('aria-label', word + ': ' + def);
      span.textContent = word; after.replaceWith(span);
      return;
    }
  }

  let pop = null, owner = null;
  function show(el) {
    if (!pop) { pop = document.createElement('div'); pop.className = 'gloss-pop'; pop.setAttribute('role', 'tooltip'); document.body.appendChild(pop); }
    owner = el;
    pop.innerHTML = `<b>${el.textContent}</b> ${el.dataset.def}`;
    pop.classList.add('on');
    const r = el.getBoundingClientRect(), pw = Math.min(320, window.innerWidth - 16);
    pop.style.width = pw + 'px';
    let x = r.left + r.width / 2 - pw / 2; x = Math.max(8, Math.min(x, window.innerWidth - pw - 8));
    const ph = pop.offsetHeight; let y = r.bottom + 8; if (y + ph > window.innerHeight - 8) y = r.top - ph - 8;
    pop.style.transform = `translate(${x}px, ${y}px)`;
  }
  function hide(el) { if (pop && (!el || el === owner)) { pop.classList.remove('on'); owner = null; } }

  function init() {
    SECTIONS.forEach(sel => { const sec = document.querySelector(sel); if (sec) TERMS.forEach(([k, d]) => wrapFirst(sec, k, d)); });
    document.addEventListener('pointerover', e => { const t = e.target.closest && e.target.closest('.term'); if (t && e.pointerType !== 'touch') show(t); });
    document.addEventListener('pointerout', e => { const t = e.target.closest && e.target.closest('.term'); if (t && e.pointerType !== 'touch') hide(t); });
    document.addEventListener('focusin', e => { if (e.target.classList && e.target.classList.contains('term')) show(e.target); });
    document.addEventListener('focusout', e => { if (e.target.classList && e.target.classList.contains('term')) hide(e.target); });
    document.addEventListener('click', e => {           // tap on touch screens
      const t = e.target.closest && e.target.closest('.term');
      if (t) { if (owner === t) hide(); else show(t); } else hide();
    });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') hide(); });
    window.addEventListener('scroll', () => { if (owner) show(owner); }, { passive: true });   // follow the term while the page scrolls
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();
})();

// Shared UI helpers.
const UI = (() => {
  const COLORS = { H: 'var(--hit)', S: 'var(--stand)', D: 'var(--double)', P: 'var(--split)' };
  const fmt = (x) => (x >= 0 ? '+' : '') + x.toFixed(3);
  const pct = (x) => (x * 100).toFixed(1) + '%';

  function cardEl(card, hidden = false) {
    const el = document.createElement('div');
    if (hidden) { el.className = 'card back'; return el; }
    const red = card.suit === '♥' || card.suit === '♦';
    el.className = 'card' + (red ? ' red' : '');
    el.innerHTML = `<div class="c-tl">${card.rank}<small>${card.suit}</small></div><div class="c-mid">${card.suit}</div>`;
    return el;
  }

  // Write only when the value actually changed, so the DOM is not churned.
  const setText = (el, t) => { if (el.textContent !== t) el.textContent = t; };
  const setHTML = (el, h) => { if (el._html !== h) { el._html = h; el.innerHTML = h; } };

  // Animate a number from its previous value to `to` over ~300ms.
  function tween(el, to, format) {
    const from = el._v ?? to;
    el._v = to;
    cancelAnimationFrame(el._raf);
    if (from === to || !isFinite(from)) return setText(el, format(to));
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 300);
      const e = 1 - Math.pow(1 - k, 3);
      setText(el, format(from + (to - from) * e));
      if (k < 1) el._raf = requestAnimationFrame(step);
    };
    el._raf = requestAnimationFrame(step);
  }

  // Persistent EV panel: built once, then updated in place.
  function evPanel(barsEl, noteEl) {
    const ACTS = ['H', 'S', 'D', 'P'];
    barsEl.innerHTML = ACTS.map(
      (a) => `<div class="ev-row na" data-a="${a}"><span class="name">${BJ.ACTION_NAMES[a]}</span>
        <div class="ev-track"><div class="ev-fill" style="background:${COLORS[a]};left:50%;width:0"></div></div>
        <span class="num">—</span></div>`
    ).join('');
    noteEl.innerHTML = `
      <div>If you stand: win <b data-k="win">–</b> · push <b data-k="push">–</b> · lose <b data-k="lose">–</b></div>
      <div class="probs"><span data-p="win" style="background:var(--hit);width:0"></span><span data-p="push" style="background:#888;width:0"></span><span data-p="lose" style="background:var(--stand);width:0"></span></div>
      <div class="ev-line" data-k="bustLine">Bust chance on next card: <b data-k="bust">–</b></div>
      <div class="ev-line" data-k="chart">&nbsp;</div>
      <div class="ev-line" data-k="extra"></div>`;
    const q = (k) => noteEl.querySelector(`[data-k="${k}"]`);
    const rows = Object.fromEntries(ACTS.map((a) => [a, barsEl.querySelector(`[data-a="${a}"]`)]));

    return {
      update(r, chartAct, extraHtml = '') {
        this.idle(false);
        const vals = { H: r.hit, S: r.stand, D: r.double, P: r.split };
        for (const a of ACTS) {
          const row = rows[a], v = vals[a];
          const fill = row.querySelector('.ev-fill'), num = row.querySelector('.num');
          row.classList.toggle('na', v === null);
          row.classList.toggle('best', r.best === a);
          if (v === null) {
            fill.style.width = '0';
            fill.style.left = '50%';
            num._v = undefined;
            setText(num, '—');
            continue;
          }
          const w = (Math.min(Math.abs(v), 1.5) / 1.5) * 50;
          fill.style.left = (v >= 0 ? 50 : 50 - w) + '%';
          fill.style.width = w + '%';
          tween(num, v, fmt);
        }
        const sp = r.standProbs;
        for (const k of ['win', 'push', 'lose']) {
          tween(q(k), sp[k], pct);
          noteEl.querySelector(`[data-p="${k}"]`).style.width = sp[k] * 100 + '%';
        }
        q('bustLine').style.visibility = r.hit === null ? 'hidden' : 'visible';
        tween(q('bust'), r.bust, pct);
        if (chartAct) {
          const agree = chartAct === r.best;
          setHTML(q('chart'), `Printed chart says <b>${BJ.ACTION_NAMES[chartAct]}</b>` +
            (agree ? ' — matches.' : ` — EV prefers <b>${BJ.ACTION_NAMES[r.best]}</b> for this exact shoe.`));
        }
        setHTML(q('extra'), extraHtml);
      },
      // Keep last values on screen but fade them while there is no decision to make.
      idle(on) {
        barsEl.classList.toggle('idle', on);
        noteEl.classList.toggle('idle', on);
      },
    };
  }

  return { cardEl, evPanel, tween, setText, setHTML, fmt, pct, COLORS };
})();

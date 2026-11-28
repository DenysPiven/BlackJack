(() => {
  const $ = (id) => document.getElementById(id);
  const VALUES = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];
  const S = { up: 10, hand: [], decks: 6, h17: true, counts: BJ.fullCounts(6), unseen: false };

  // Load state passed from the table: #advisor?up=10&p=10,6&c=a,2,...,10
  function loadParams(q) {
    if (q.get('up')) S.up = +q.get('up');
    if (q.has('p')) S.hand = q.get('p').split(',').filter(Boolean).map(Number);
    if (q.get('c')) {
      const c = q.get('c').split(',').map(Number);
      if (c.length === 10) { S.counts = [0, ...c]; S.unseen = true; }
    }
  }

  // Composition the math draws from.
  const drawCounts = (up, hand) => (S.unseen ? S.counts : BJ.without(S.counts, [up, ...hand]));

  // ---------- Controls ----------
  function buildPickers() {
    $('upPicker').innerHTML = VALUES.map((v) => `<button class="pick" data-up="${v}">${BJ.valueLabel(v)}</button>`).join('');
    $('cardPicker').innerHTML = VALUES.map((v) => `<button class="pick dim" data-card="${v}">${BJ.valueLabel(v)}</button>`).join('');
    $('decks').innerHTML = [1, 2, 6, 8].map((d) => `<button data-decks="${d}">${d} ${d === 1 ? 'deck' : 'decks'}</button>`).join('');
    $('counts').innerHTML = VALUES.map(
      (v) => `<label class="count">${BJ.valueLabel(v)}<input type="number" min="0" inputmode="numeric" data-count="${v}" /></label>`
    ).join('');

    $('upPicker').onclick = (e) => { const b = e.target.closest('[data-up]'); if (b) { S.up = +b.dataset.up; update(); } };
    $('cardPicker').onclick = (e) => {
      const b = e.target.closest('[data-card]');
      if (b && BJ.handInfo(S.hand).hard < 21 && S.hand.length < 8) { S.hand.push(+b.dataset.card); update(); }
    };
    $('undo').onclick = () => { S.hand.pop(); update(); };
    $('clear').onclick = () => { S.hand = []; update(); };
    $('decks').onclick = (e) => {
      const b = e.target.closest('[data-decks]');
      if (b) { S.decks = +b.dataset.decks; S.counts = BJ.fullCounts(S.decks); S.unseen = false; update(); }
    };
    $('rule').onclick = (e) => { const b = e.target.closest('[data-h17]'); if (b) { S.h17 = b.dataset.h17 === '1'; update(); } };
    $('counts').oninput = (e) => {
      const i = e.target.dataset.count;
      if (i) { S.counts[+i] = Math.max(0, +e.target.value || 0); update(false); }
    };
    $('resetCounts').onclick = () => { S.counts = BJ.fullCounts(S.decks); S.unseen = false; update(); };
  }

  // ---------- Output ----------
  function update(syncInputs = true) {
    document.querySelectorAll('[data-up]').forEach((b) => b.classList.toggle('on', +b.dataset.up === S.up));
    document.querySelectorAll('[data-decks]').forEach((b) => b.classList.toggle('on', +b.dataset.decks === S.decks && !S.unseen));
    document.querySelectorAll('[data-h17]').forEach((b) => b.classList.toggle('on', (b.dataset.h17 === '1') === S.h17));
    if (syncInputs) document.querySelectorAll('[data-count]').forEach((i) => (i.value = S.counts[+i.dataset.count]));

    $('handView').innerHTML = S.hand.length
      ? S.hand.map((v) => `<div class="mini">${BJ.valueLabel(v)}</div>`).join('')
      : '<span class="mini-empty">Add at least two cards</span>';

    const rules = { h17: S.h17, das: true };
    const counts = drawCounts(S.up, S.hand);
    const ev = BJ.evaluator(S.up, counts, rules);
    renderDealer(ev.dealer);

    if (S.hand.length < 2) {
      UI.setHTML($('verdict'), '<span class="verdict-empty">Pick your cards</span><small>Choose the dealer\'s card and at least two of yours</small>');
      $('advEv').hidden = $('advEvNote').hidden = true;
    } else {
      const two = S.hand.length === 2;
      const canSplit = two && S.hand[0] === S.hand[1];
      const r = ev.analyze(S.hand, { canDouble: two, canSplit });
      const chart = BJ.chartAction(S.hand, S.up, { canDouble: two, canSplit });
      const info = r.info;
      const label = BJ.isBlackjack(S.hand) ? 'Blackjack' : `${info.soft ? 'soft ' : ''}${info.total}`;
      const edge = r.ranked.length > 1 ? r.ranked[0][1] - r.ranked[1][1] : 0;
      UI.setHTML($('verdict'), `<span style="color:${UI.COLORS[r.best]}">${BJ.ACTION_NAMES[r.best]}</span>
        <small>${label} vs ${BJ.valueLabel(S.up)} · EV ${UI.fmt(r.ranked[0][1])} · ${r.ranked.length > 1 ? `beats ${BJ.ACTION_NAMES[r.ranked[1][0]]} by ${edge.toFixed(3)}` : ''}</small>`);
      $('advEv').hidden = $('advEvNote').hidden = false;
      evPanel.update(r, chart, 'EV in units of the initial bet. Split math assumes no re-split.');
    }
    renderGrid(rules);
    // Keep the URL shareable while this tab is open (replaceState does not fire hashchange).
    if (location.hash.startsWith('#advisor'))
      history.replaceState(null, '', `#advisor?up=${S.up}&p=${S.hand.join(',')}` + (S.unseen ? `&c=${S.counts.slice(1).join(',')}` : ''));
  }

  function renderDealer(d) {
    const labels = ['17', '18', '19', '20', '21', 'Bust'];
    const colors = ['#2f6e58', '#3b8a6c', '#4fa582', '#79c29d', '#a9dcbc', 'var(--stand)'];
    $('dealerDist').innerHTML =
      `<div class="probs" style="height:22px">${d.map((x, i) => `<span title="${labels[i]} ${UI.pct(x)}" style="width:${x * 100}%;background:${colors[i]}"></span>`).join('')}</div>
       <div class="legend" style="flex-wrap:wrap">${d.map((x, i) => `<span><i style="display:inline-block;width:8px;height:8px;background:${colors[i]};margin-right:4px"></i>${labels[i]} ${UI.pct(x)}</span>`).join('')}</div>`;
  }

  // Strategy grid computed for the current shoe; representative two-card hands.
  const HARD_REP = { 8: [5, 3], 9: [5, 4], 10: [6, 4], 11: [6, 5], 12: [10, 2], 13: [10, 3], 14: [10, 4], 15: [10, 5], 16: [10, 6], 17: [10, 7] };
  function renderGrid(rules) {
    const evs = Object.fromEntries(VALUES.map((up) => [up, BJ.evaluator(up, S.unseen ? S.counts : BJ.without(S.counts, [up]), rules)]));
    const head = `<tr><th></th>${VALUES.map((v) => `<th>${BJ.valueLabel(v)}</th>`).join('')}</tr>`;
    const sections = [
      ['Hard', Object.keys(HARD_REP).map((t) => [t === '8' ? '≤8' : t === '17' ? '17+' : t, HARD_REP[t]])],
      ['Soft', [2, 3, 4, 5, 6, 7, 8, 9].map((x) => [`A,${x}`, [1, x]])],
      ['Pairs', [2, 3, 4, 5, 6, 7, 8, 9, 10, 1].map((x) => [`${BJ.valueLabel(x)},${BJ.valueLabel(x)}`, [x, x]])],
    ];
    const handKey = S.hand.slice(0, 2).join(',');
    let html = '';
    for (const [name, rows] of sections) {
      html += `<tr class="sec"><th colspan="11">${name}</th></tr>` + head;
      for (const [label, cards] of rows) {
        html += `<tr><th>${label}</th>`;
        for (const up of VALUES) {
          const canSplit = cards[0] === cards[1];
          const r = evs[up].analyze(cards, { canDouble: true, canSplit });
          const chart = BJ.chartAction(cards, up);
          const sel = S.hand.length === 2 && handKey === cards.join(',') && up === S.up ? ' sel' : '';
          html += `<td class="${r.best}${chart !== r.best ? ' diff' : ''}${sel}" data-cell="${cards.join(',')}|${up}" title="EV ${UI.fmt(r.ranked[0][1])}">${r.best}</td>`;
        }
        html += '</tr>';
      }
    }
    $('advGrid').innerHTML = html;
  }
  $('advGrid').onclick = (e) => {
    const td = e.target.closest('[data-cell]');
    if (!td) return;
    const [cards, up] = td.dataset.cell.split('|');
    S.hand = cards.split(',').map(Number);
    S.up = +up;
    update();
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const evPanel = UI.evPanel($('advEv'), $('advEvNote'));
  // The router calls this when the Advisor tab opens with parameters.
  window.Advisor = { load(q) { loadParams(q); update(); } };
  buildPickers();
  // Read parameters from the URL before the first render, which rewrites the hash.
  const [view, query] = location.hash.slice(1).split('?');
  if (view === 'advisor' && query) loadParams(new URLSearchParams(query));
  update();
})();

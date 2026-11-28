(() => {
  const $ = (id) => document.getElementById(id);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms * S.speed));
  const DECKS = 6;
  const RULES = { h17: true, das: true };
  const MAX_HANDS = 4;
  const KEY = 'shoe21.v2';
  const money = (x) => (x < 0 ? '−$' : x > 0 ? '+$' : '$') + Math.abs(Math.round(x * 10) / 10);

  const freshTrack = () => ({ exp: 0, act: 0, miss: 0, series: [] });
  const freshStats = () => ({ hands: 0, net: 0, good: 0, total: 0 });

  const S = {
    shoe: new BJ.Shoe(DECKS),
    phase: 'bet',
    bankroll: 1000,
    bet: 0,
    lastBet: 25,
    hands: [],
    active: 0,
    dealer: [],
    holeHidden: true,
    stats: freshStats(),
    track: freshTrack(),
    round: { exp: null, label: '' },
    log: [],
    busy: false,
    auto: false,
    strat: 'ev',
    speed: 1,
    betMode: 'flat',
    unit: 25,
  };

  // ---------- Persistence: full table state survives navigation/reload ----------
  function save() {
    if (S.busy) return;
    const { shoe, busy, ...rest } = S;
    localStorage.setItem(KEY, JSON.stringify({
      ...rest,
      shoe: { cards: shoe.cards, total: shoe.total, runningCount: shoe.runningCount },
    }));
  }
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (!d) return false;
      const { shoe, ...rest } = d;
      Object.assign(S, rest);
      Object.assign(S.shoe, shoe);
      if (S.phase !== 'bet' && S.phase !== 'play') S.phase = 'bet'; // interrupted animation
      S.auto = false; // never resume autoplay on page load
      return true;
    } catch { return false; }
  }

  // ---------- Rendering ----------
  let renderedDealer = 0, renderedHands = 0;
  function render() {
    // Dealer
    const dc = $('dealerCards');
    if (S.dealer.length < renderedDealer || S.dealer.length === 0) { dc.innerHTML = ''; renderedDealer = 0; }
    while (renderedDealer < S.dealer.length) {
      dc.appendChild(UI.cardEl(S.dealer[renderedDealer], renderedDealer === 1 && S.holeHidden));
      renderedDealer++;
    }
    if (S.dealer.length > 1 && !S.holeHidden && dc.children[1].classList.contains('back')) {
      const flipped = UI.cardEl(S.dealer[1]);
      flipped.classList.add('flip');
      dc.replaceChild(flipped, dc.children[1]);
    }
    const visible = S.holeHidden ? S.dealer.slice(0, 1) : S.dealer;
    $('dealerTotal').textContent = visible.length ? totalLabel(visible.map((c) => c.value)) : '–';

    // Player hands
    const wrap = $('hands');
    if (renderedHands !== S.hands.length) { wrap.innerHTML = ''; renderedHands = S.hands.length; }
    S.hands.forEach((h, i) => {
      let el = wrap.children[i];
      if (!el) {
        el = document.createElement('div');
        el.className = 'hand';
        el.innerHTML = '<div class="cards"></div><div class="meta"><span class="total"></span><span class="bet"></span><span class="outcome"></span></div>';
        wrap.appendChild(el);
      }
      const cardsEl = el.querySelector('.cards');
      if (cardsEl.children.length > h.cards.length) cardsEl.innerHTML = '';
      while (cardsEl.children.length < h.cards.length) cardsEl.appendChild(UI.cardEl(h.cards[cardsEl.children.length]));
      el.classList.toggle('active', S.phase === 'play' && i === S.active && S.hands.length > 1);
      el.querySelector('.total').textContent = totalLabel(h.cards.map((c) => c.value));
      el.querySelector('.bet').textContent = '$' + h.bet + (h.doubled ? ' ×2' : '');
      const o = el.querySelector('.outcome');
      o.className = 'outcome ' + (h.result || '');
      o.textContent = h.resultText || '';
    });

    // Controls
    $('betControls').classList.toggle('off', S.auto || S.phase !== 'bet');
    $('playControls').classList.toggle('off', !S.auto && S.phase === 'bet');
    UI.setText($('bankroll'), String(S.bankroll));
    UI.setText($('betAmount'), String(S.bet));
    $('deal').disabled = S.busy || S.bet <= 0;
    $('rebet').disabled = S.busy || S.lastBet > S.bankroll + S.bet;
    const avail = available();
    document.querySelectorAll('[data-act]').forEach((b) => (b.disabled = !avail[b.dataset.act]));

    // Stats
    const st = S.stats;
    UI.setText($('stHands'), String(st.hands));
    UI.setText($('stNet'), (st.net >= 0 ? '+' : '') + st.net);
    UI.setText($('stAcc'), st.total ? Math.round((st.good / st.total) * 100) + '%' : '–');
    const hole = S.holeHidden && S.dealer[1];
    const rc = S.shoe.runningCount - (hole ? BJ.hiLo(S.dealer[1].value) : 0);
    const decksLeft = (S.shoe.cards.length + (hole ? 1 : 0)) / 52;
    UI.setText($('stRc'), (rc > 0 ? '+' : '') + rc);
    UI.setText($('stTc'), (rc / Math.max(decksLeft, 0.25)).toFixed(1));
    UI.setText($('stShoe'), String(S.shoe.cards.length));

    const cs = countSuggestion();
    UI.setText($('countHint'), `True count ${fmtTc(cs.tc)} → ${cs.units} × $${S.unit} = $${cs.bet}`);
    $('countBetBtn').disabled = S.busy || cs.bet <= 0;
    UI.setText($('why'), S.auto
      ? `Bot: ${S.strat === 'ev' ? 'EV advisor' : 'printed chart'} · ${S.betMode === 'count' ? `bet by count (TC ${fmtTc(cs.tc)})` : 'flat bet'} · this hand $${S.hands[0]?.bet ?? S.unit} · bankroll $${S.bankroll}`
      : whyDisabled() || '\u00a0');
    renderShoe();
    renderTrack();
    UI.setHTML($('log'), S.log.map((l) => `<div class="${l.cls}">${l.text}</div>`).join(''));
    renderAdvisor();
    $('auto').checked = S.auto;
    document.querySelectorAll('[data-strat]').forEach((b) => b.classList.toggle('on', b.dataset.strat === S.strat));
    document.querySelectorAll('[data-speed]').forEach((b) => b.classList.toggle('on', +b.dataset.speed === S.speed));
    document.querySelectorAll('[data-betmode]').forEach((b) => b.classList.toggle('on', b.dataset.betmode === S.betMode));
    document.querySelectorAll('[data-unit]').forEach((b) => b.classList.toggle('on', +b.dataset.unit === S.unit));
    if (resetPending && !S.busy) return resetGame();
    save();
    scheduleAuto();
  }

  // ---------- Autoplay ----------
  let autoTimer = null;
  function scheduleAuto() {
    if (!S.auto || S.busy || autoTimer) return;
    const delay = (S.phase === 'bet' ? 1100 : 650) * S.speed;
    autoTimer = setTimeout(() => { autoTimer = null; autoStep(); }, delay);
  }
  function autoStep() {
    if (!S.auto || S.busy) return;
    if (S.phase === 'bet') {
      const b = S.betMode === 'count' ? countSuggestion().bet : Math.min(S.unit, S.bankroll);
      if (b <= 0) { S.auto = false; render(); return; }
      S.bet = b;
      deal();
    } else if (S.phase === 'play') {
      const a = autoChoice();
      const btn = document.querySelector(`[data-act="${a}"]`);
      btn.classList.add('pressed');
      autoTimer = setTimeout(() => {
        autoTimer = null;
        btn.classList.remove('pressed');
        if (S.auto) act(a);
        else render();
      }, 320 * S.speed);
    }
  }
  function autoChoice() {
    const avail = available();
    if (S.strat === 'chart') {
      const h = S.hands[S.active];
      return BJ.chartAction(h.cards.map((c) => c.value), S.dealer[0].value, { canDouble: avail.D, canSplit: avail.P });
    }
    return currentAnalysis().r.best;
  }
  const setAuto = (v) => { S.auto = v; render(); };

  // ---------- Hi-Lo bet sizing ----------
  // At betting time every card in play is visible. If the cut card is out, the next deal reshuffles: count resets.
  function countSuggestion() {
    // Never count the dealer's hidden card.
    const hole = S.holeHidden && S.dealer[1] ? S.dealer[1] : null;
    const rc = S.shoe.runningCount - (hole ? BJ.hiLo(hole.value) : 0);
    const tc = S.shoe.needsShuffle ? 0 : BJ.trueCount(rc, S.shoe.cards.length + (hole ? 1 : 0));
    const units = BJ.countBet(tc);
    return { tc, units, bet: Math.min(units * S.unit, S.bankroll) };
  }
  const fmtTc = (tc) => (tc >= 0 ? '+' : '') + tc.toFixed(1);

  // Explains why Double/Split are unavailable right now.
  function whyDisabled() {
    const h = S.hands[S.active];
    if (S.phase !== 'play' || S.busy || !h || h.cards.length < 2) return '';
    const out = [];
    if (h.cards.length > 2) out.push('Double and split are only allowed on your first two cards');
    else {
      if (h.splitAces) out.push('Split aces get one card each — no further moves');
      else if (S.bankroll < h.bet) out.push(`Need $${h.bet} more in bankroll to double or split`);
      else if (h.cards[0].value !== h.cards[1].value) out.push('Split needs two cards of the same value (10, J, Q, K all count as 10)');
      else if (S.hands.length >= MAX_HANDS) out.push(`Split limit: ${MAX_HANDS} hands`);
    }
    return out.join(' · ');
  }

  function renderShoe() {
    const total = S.shoe.total;
    const inShoe = S.shoe.cards.length;
    const onTable = S.dealer.length + S.hands.reduce((s, h) => s + h.cards.length, 0);
    const discard = total - inShoe - onTable;
    const cutLeft = Math.ceil(total * (1 - S.shoe.penetration));
    const w = (n) => (n / total) * 100 + '%';
    const order = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];
    if (!shoeUI) {
      $('shoebar').innerHTML =
        `<span style="background:var(--muted)"></span><span style="background:var(--brass)"></span><span style="background:var(--hit)"></span><i class="cut" title="Cut card"></i>`;
      $('shoeLegend').innerHTML = [['var(--muted)', 'discard'], ['var(--brass)', 'on table'], ['var(--hit)', 'in shoe'], ['var(--red)', 'reshuffle in']]
        .map(([c, l]) => `<span><i class="sw" style="background:${c}"></i>${l} <b></b></span>`).join('');
      $('ranks').innerHTML =
        `<tr><th></th>${order.map((v) => `<td>${BJ.valueLabel(v)}</td>`).join('')}</tr>` +
        `<tr><th>left</th>${order.map(() => '<td></td>').join('')}</tr>` +
        `<tr><th>out</th>${order.map(() => '<td></td>').join('')}</tr>`;
      shoeUI = {
        bars: $('shoebar').children,
        legend: $('shoeLegend').querySelectorAll('b'),
        left: $('ranks').rows[1].cells,
        out: $('ranks').rows[2].cells,
      };
    }
    const [bDisc, bTable, bShoe, cut] = shoeUI.bars;
    bDisc.style.width = w(discard);
    bTable.style.width = w(onTable);
    bShoe.style.width = w(inShoe);
    cut.style.left = `calc(${w(total - cutLeft)} - 1px)`;
    [discard, onTable, inShoe, Math.max(0, inShoe - cutLeft)].forEach((n, i) => UI.setText(shoeUI.legend[i], String(n)));
    const left = unseenCounts();
    const full = BJ.fullCounts(S.shoe.decks);
    order.forEach((v, i) => {
      UI.setText(shoeUI.left[i + 1], String(left[v]));
      UI.setText(shoeUI.out[i + 1], String(full[v] - left[v]));
    });
  }
  let shoeUI = null;

  function renderTrack() {
    const t = S.track;
    const setVal = (id, v) => { const el = $(id); UI.tween(el, v, money); el.style.color = v > 0 ? 'var(--hit)' : v < 0 ? 'var(--stand)' : ''; };
    setVal('stExp', t.exp);
    setVal('stAct', t.act);
    setVal('stLuck', t.act - t.exp);
    UI.tween($('stMiss'), -t.miss, money);

    const pts = [[0, 0], ...t.series];
    const all = pts.flat();
    const lo = Math.min(0, ...all), hi = Math.max(0, ...all);
    const span = hi - lo || 1;
    const x = (i) => (pts.length < 2 ? 0 : (i / (pts.length - 1)) * 300);
    const y = (v) => 104 - ((v - lo) / span) * 98;
    const line = (k) => pts.map((p, i) => `${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join(' ');
    UI.setHTML($('trend'),
      `<line x1="0" x2="300" y1="${y(0)}" y2="${y(0)}" stroke="rgba(255,255,255,.25)" stroke-dasharray="3 3" vector-effect="non-scaling-stroke"/>` +
      (pts.length > 1
        ? `<polyline points="${line(0)}" fill="none" stroke="var(--brass)" stroke-width="2" vector-effect="non-scaling-stroke"/>` +
          `<polyline points="${line(1)}" fill="none" stroke="var(--ink)" stroke-width="2" vector-effect="non-scaling-stroke"/>`
        : ''));
  }

  function totalLabel(values) {
    const info = BJ.handInfo(values);
    if (BJ.isBlackjack(values)) return 'BJ';
    if (info.hard > 21) return info.hard;
    return info.soft && info.total !== 21 ? `${info.hard}/${info.total}` : String(info.total);
  }

  // ---------- Advisor ----------
  function unseenCounts() {
    const c = S.shoe.counts();
    if (S.holeHidden && S.dealer[1]) c[S.dealer[1].value]++;
    return c;
  }
  function currentAnalysis() {
    if (S.phase !== 'play') return null;
    const h = S.hands[S.active];
    const avail = available();
    const values = h.cards.map((c) => c.value);
    const ev = BJ.evaluator(S.dealer[0].value, unseenCounts(), RULES);
    const r = ev.analyze(values, { canDouble: avail.D, canSplit: avail.P });
    const chart = BJ.chartAction(values, S.dealer[0].value, { canDouble: avail.D, canSplit: avail.P });
    return { r, chart, values };
  }
  function renderAdvisor() {
    const a = currentAnalysis();
    const show = $('showEv').checked;
    document.querySelectorAll('[data-act]').forEach((b) =>
      b.classList.toggle('suggest', !!a && $('showHint').checked && a.r.best === b.dataset.act)
    );
    const link = $('advisorLink');
    if (S.dealer[0]) {
      const pv = (a ? a.values : (S.hands[0]?.cards || []).map((c) => c.value)).join(',');
      link.href = `#advisor?up=${S.dealer[0].value}&p=${pv}&c=${unseenCounts().slice(1).join(',')}`;
    }
    if (a) evShown = true;
    $('evBox').hidden = !show || !evShown;
    $('evEmpty').hidden = !show || evShown;
    if (!show) return;
    if (!a) { evPanel.idle(true); return; }
    const h = S.hands[S.active];
    evPanel.update(a.r, a.chart,
      `EV is in units of your bet: best move here is worth <b>${money(a.r.ranked[0][1] * h.bet)}</b> on average at $${h.bet}. <a class="link" data-adv>Open in Advisor →</a> (the table keeps its state)`);
    $('evNote').querySelector('[data-adv]').href = link.href;
  }
  const evPanel = UI.evPanel($('ev'), $('evNote'));
  let evShown = false;

  // ---------- Rules ----------
  function available() {
    const none = { H: false, S: false, D: false, P: false };
    if (S.phase !== 'play') return none;
    const h = S.hands[S.active];
    if (!h) return none;
    const two = h.cards.length === 2;
    return {
      H: true,
      S: true,
      D: two && !h.splitAces && (!h.fromSplit || RULES.das) && S.bankroll >= h.bet,
      P: two && h.cards[0].value === h.cards[1].value && !h.splitAces && S.hands.length < MAX_HANDS && S.bankroll >= h.bet,
    };
  }

  // ---------- Flow ----------
  function banner(text) {
    const b = $('banner');
    b.textContent = text;
    b.classList.remove('pop');
    void b.offsetWidth;
    if (text) b.classList.add('pop');
  }

  async function deal() {
    if (S.busy || S.bet <= 0) return;
    S.busy = true;
    S.lastBet = S.bet;
    S.bankroll -= S.bet;
    if (S.shoe.needsShuffle) { S.shoe.shuffle(); banner('Shuffling'); await sleep(600); }
    banner('');
    S.hands = [{ cards: [], bet: S.bet, doubled: false, fromSplit: false, splitAces: false, done: false }];
    S.dealer = [];
    S.holeHidden = true;
    S.active = 0;
    S.round = { exp: null, label: '' };
    S.phase = 'deal';
    render();
    const h = S.hands[0];
    for (const target of ['p', 'd', 'p', 'd']) {
      (target === 'p' ? h.cards : S.dealer).push(S.shoe.draw());
      render();
      await sleep(260);
    }
    const dealerBJ = BJ.isBlackjack(S.dealer.map((c) => c.value));
    const playerBJ = BJ.isBlackjack(h.cards.map((c) => c.value));
    if (dealerBJ || playerBJ) {
      S.holeHidden = false;
      render();
      await sleep(350);
      if (dealerBJ && playerBJ) settleHand(h, 'push', 'Push', h.bet);
      else if (dealerBJ) settleHand(h, 'lose', 'Dealer BJ', 0);
      else settleHand(h, 'bj', 'Blackjack', h.bet * 2.5);
      return finishRound(dealerBJ && !playerBJ ? 'Dealer blackjack' : playerBJ && !dealerBJ ? 'Blackjack!' : 'Push');
    }
    S.phase = 'play';
    S.busy = false;
    render();
  }

  const valueOf = (r, a) => ({ H: r.hit, S: r.stand, D: r.double, P: r.split })[a];

  async function act(a) {
    if (S.busy || !available()[a]) return;
    const h = S.hands[S.active];
    const info = currentAnalysis();
    if (info) {
      const best = info.r.ranked[0][1];
      const chosen = valueOf(info.r, a);
      const good = best - chosen < 1e-9;
      S.stats.total++;
      if (good) S.stats.good++;
      S.track.miss += (best - chosen) * h.bet;
      if (S.round.exp === null) {
        S.round.exp = chosen * h.bet;
        S.round.label = `${handLabel(info)} vs ${BJ.valueLabel(S.dealer[0].value)} → ${BJ.ACTION_NAMES[a]}`;
      }
      pushLog(good ? 'good' : 'bad', `${handLabel(info)} vs ${BJ.valueLabel(S.dealer[0].value)}: ${BJ.ACTION_NAMES[a]}` +
        (good ? ' ✓' : ` ✗ best ${BJ.ACTION_NAMES[info.r.best]} (${money(-(best - chosen) * h.bet)})`));
    }
    S.busy = true;
    if (a === 'H') {
      h.cards.push(S.shoe.draw());
      if (BJ.handInfo(h.cards.map((c) => c.value)).total >= 21) h.done = true;
    } else if (a === 'S') {
      h.done = true;
    } else if (a === 'D') {
      S.bankroll -= h.bet;
      h.bet *= 2;
      h.doubled = true;
      h.cards.push(S.shoe.draw());
      h.done = true;
    } else if (a === 'P') {
      S.bankroll -= h.bet;
      const aces = h.cards[0].value === 1;
      const nh = { cards: [h.cards.pop()], bet: h.bet, doubled: false, fromSplit: true, splitAces: aces, done: false };
      h.fromSplit = true;
      h.splitAces = aces;
      S.hands.splice(S.active + 1, 0, nh);
      render();
      await sleep(200);
      h.cards.push(S.shoe.draw());
      render();
      await sleep(200);
      nh.cards.push(S.shoe.draw());
      if (aces) { h.done = true; nh.done = true; }
      for (const x of [h, nh]) if (BJ.handInfo(x.cards.map((c) => c.value)).total === 21) x.done = true;
    }
    render();
    await sleep(220);
    await advance();
  }

  async function advance() {
    while (S.active < S.hands.length && S.hands[S.active].done) S.active++;
    if (S.active < S.hands.length) {
      S.busy = false;
      render();
      return;
    }
    await dealerPlay();
  }

  async function dealerPlay() {
    S.phase = 'dealer';
    S.holeHidden = false;
    render();
    await sleep(500);
    const live = S.hands.some((h) => BJ.handInfo(h.cards.map((c) => c.value)).hard <= 21);
    while (live) {
      const info = BJ.handInfo(S.dealer.map((c) => c.value));
      const hits = info.total < 17 || (RULES.h17 && info.soft && info.total === 17);
      if (!hits) break;
      S.dealer.push(S.shoe.draw());
      render();
      await sleep(500);
    }
    const d = BJ.handInfo(S.dealer.map((c) => c.value));
    let net = 0;
    for (const h of S.hands) {
      const p = BJ.handInfo(h.cards.map((c) => c.value));
      if (p.hard > 21) settleHand(h, 'lose', 'Bust', 0);
      else if (d.total > 21) settleHand(h, 'win', 'Win', h.bet * 2);
      else if (p.total > d.total) settleHand(h, 'win', 'Win', h.bet * 2);
      else if (p.total === d.total) settleHand(h, 'push', 'Push', h.bet);
      else settleHand(h, 'lose', 'Lose', 0);
      net += h.payout - h.bet;
    }
    finishRound(d.total > 21 ? 'Dealer busts' : net > 0 ? `You win ${net}` : net < 0 ? `You lose ${-net}` : 'Push');
  }

  function settleHand(h, result, text, payout) {
    h.result = result;
    h.resultText = text;
    h.payout = payout;
    S.bankroll += payout;
  }

  function finishRound(msg) {
    const net = S.hands.reduce((s, h) => s + h.payout - h.bet, 0);
    S.stats.hands++;
    S.stats.net += net;
    if (S.round.exp !== null) {
      S.track.exp += S.round.exp;
      S.track.act += net;
      S.track.series.push([S.track.exp, S.track.act]);
      if (S.track.series.length > 500) S.track.series.shift();
      pushLog('round', `#${S.stats.hands} ${S.round.label} · expected ${money(S.round.exp)} · got ${money(net)}`);
    } else {
      pushLog('round', `#${S.stats.hands} ${msg} · ${money(net)} (no decision)`);
    }
    S.phase = 'bet';
    S.bet = Math.min(S.lastBet, S.bankroll);
    S.busy = false;
    banner(msg);
    if (S.bankroll <= 0) banner('Bankroll empty — reset to keep playing');
    render();
  }

  const handLabel = (info) =>
    info.values.length === 2 && info.values[0] === info.values[1]
      ? `${BJ.valueLabel(info.values[0])},${BJ.valueLabel(info.values[1])}`
      : (info.r.info.soft ? 'soft ' : '') + info.r.info.total;

  function pushLog(cls, text) {
    S.log.unshift({ cls, text });
    if (S.log.length > 80) S.log.pop();
  }

  // ---------- Input ----------
  document.querySelectorAll('[data-chip]').forEach((b) =>
    b.addEventListener('click', () => {
      if (S.phase !== 'bet' || S.busy) return;
      const v = +b.dataset.chip;
      if (S.bet + v <= S.bankroll) { S.bet += v; render(); }
    })
  );
  $('clearBet').onclick = () => { S.bet = 0; render(); };
  $('countBetBtn').onclick = () => { if (S.phase === 'bet' && !S.busy) { S.bet = countSuggestion().bet; render(); } };
  $('betMode').onclick = (e) => { const b = e.target.closest('[data-betmode]'); if (b) { S.betMode = b.dataset.betmode; render(); } };
  $('unitSel').onclick = (e) => { const b = e.target.closest('[data-unit]'); if (b) { S.unit = +b.dataset.unit; render(); } };
  $('rebet').onclick = () => { S.bet = Math.min(S.lastBet, S.bankroll); render(); };
  $('deal').onclick = deal;
  document.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => { if (!S.auto) act(b.dataset.act); }));
  $('auto').onchange = (e) => { e.target.blur(); setAuto(e.target.checked); };
  $('autoStrategy').onclick = (e) => { const b = e.target.closest('[data-strat]'); if (b) { S.strat = b.dataset.strat; render(); } };
  $('autoSpeed').onclick = (e) => { const b = e.target.closest('[data-speed]'); if (b) { S.speed = +b.dataset.speed; render(); } };
  $('showEv').onchange = render;
  $('showHint').onchange = render;
  // Fresh start: clean table, new shuffled shoe (count = 0), new bankroll and stats.
  let resetPending = false;
  function resetGame() {
    resetPending = false;
    clearTimeout(autoTimer);
    autoTimer = null;
    S.shoe.shuffle();
    Object.assign(S, {
      bankroll: 1000, bet: Math.min(S.unit, 1000), lastBet: S.unit, auto: false, phase: 'bet',
      hands: [], dealer: [], active: 0, holeHidden: true, round: { exp: null, label: '' },
      stats: freshStats(), track: freshTrack(), log: [],
    });
    banner('');
    render();
  }
  $('resetBank').onclick = () => {
    S.auto = false;
    // Mid-animation: finish the current step first, then reset (see render).
    if (S.busy) resetPending = true;
    else resetGame();
  };
  document.addEventListener('keydown', (e) => {
    // Ignore only text fields; checkboxes/buttons keep focus after a click and must not swallow shortcuts.
    if (e.metaKey || e.ctrlKey || e.altKey || (e.target.tagName === 'INPUT' && e.target.type !== 'checkbox')) return;
    if (document.querySelector('[data-view="table"]').hidden) return; // shortcuts only on the Table tab
    // Physical key codes, so shortcuts work with any keyboard layout (e.g. Ukrainian).
    const k = /^Key[A-Z]$/.test(e.code) ? e.code.slice(3) : '';
    if (k === 'A') { e.preventDefault(); return setAuto(!S.auto); }
    if (S.auto) return;
    if (S.phase === 'bet' && (e.code === 'Space' || e.code === 'Enter' || e.code === 'NumpadEnter')) {
      e.preventDefault();
      if (S.bet <= 0) S.bet = Math.min(S.lastBet, S.bankroll);
      deal();
    } else if (S.phase === 'play' && 'HSDP'.includes(k) && k.length === 1) act(k);
  });

  if (!load()) {
    // Migrate bankroll/stats from the first version if present.
    const old = JSON.parse(localStorage.getItem('shoe21') || '{}');
    if (old.bankroll != null) Object.assign(S, { bankroll: old.bankroll, lastBet: old.lastBet ?? 25, stats: old.stats ?? freshStats() });
    S.bet = Math.min(S.lastBet, S.bankroll);
  }
  render();
})();

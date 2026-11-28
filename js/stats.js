(() => {
  const $ = (id) => document.getElementById(id);

  // Aggregated from reports/summary.json (sim/simulate.js, 3 seeds per strategy).
  const RESULTS = [
    { name: 'Dealer mimic', how: 'Hit below 17, never double or split · flat bet', rounds: 6, ev: -6.228, ci: 0.078, sd: 0.978, bet: 1, wpl: '40.9 / 9.7 / 49.4' },
    { name: 'Printed chart', how: 'Basic strategy chart · flat bet', rounds: 12, ev: -0.684, ci: 0.065, sd: 1.155, bet: 1, wpl: '43.2 / 8.7 / 48.0' },
    { name: 'EV advisor', how: 'Exact EV from cards left in the shoe · flat bet', rounds: 12, ev: -0.462, ci: 0.066, sd: 1.159, bet: 1, wpl: '43.3 / 8.6 / 48.0' },
    { name: 'Chart + count', how: 'Basic strategy chart · Hi-Lo bets 1–8 units', rounds: 6, ev: 0.035, ci: 0.183, sd: 2.292, bet: 1.46, wpl: '43.2 / 8.7 / 48.0' },
    { name: 'EV advisor + count', how: 'Exact EV · Hi-Lo bets 1–8 units', rounds: 6, ev: 0.499, ci: 0.192, sd: 2.4, bet: 1.46, wpl: '43.3 / 8.7 / 48.0' },
  ];
  const pct = (x) => (x > 0 ? '+' : x < 0 ? '−' : '') + Math.abs(x).toFixed(2) + '%';
  const usd = (x) => (x > 0 ? '+$' : x < 0 ? '−$' : '$') + Math.abs(Math.round(x)).toLocaleString('en-US');

  // ---------- Diverging bar chart ----------
  const MIN = -7, MAX = 1;
  const xPos = (v) => ((v - MIN) / (MAX - MIN)) * 100;
  $('bars').innerHTML =
    RESULTS.map((r, i) => {
      const a = xPos(Math.min(0, r.ev)), b = xPos(Math.max(0, r.ev));
      const lo = xPos(r.ev - r.ci), hi = xPos(r.ev + r.ci);
      const neg = r.ev < 0;
      return `<div class="bar-row" data-i="${i}" tabindex="0">
        <span class="bar-name">${r.name}</span>
        <div class="bar-track">
          <div class="bar-fill ${neg ? 'neg' : 'pos'}" style="left:${a}%;width:${Math.max(b - a, 0.4)}%"></div>
          <div class="bar-ci" style="left:${lo}%;width:${hi - lo}%"></div>
        </div>
        <span class="bar-val">${pct(r.ev)}</span>
      </div>`;
    }).join('') +
    `<div class="bar-axis"><span></span><div class="bar-ticks">${[-7, -6, -5, -4, -3, -2, -1, 0, 1]
      .map((t) => `<i style="left:${xPos(t)}%">${t === 0 ? '0' : t > 0 ? '+' + t : '−' + -t}%</i>`).join('')}</div><span></span></div>`;
  const zero = xPos(0);
  document.querySelectorAll('.bar-track').forEach((t) => t.style.setProperty('--zero', zero + '%'));

  const tip = $('tip');
  const showTip = (row, x, y) => {
    const r = RESULTS[+row.dataset.i];
    tip.innerHTML = `<b>${r.name}</b><br>${r.how}<br>Result per round <b>${pct(r.ev)}</b> ± ${r.ci.toFixed(2)}%<br>Average bet ${r.bet.toFixed(2)} units · ${r.rounds}M rounds<br>Win / push / lose ${r.wpl}%`;
    tip.hidden = false;
    const box = $('bars').getBoundingClientRect();
    tip.style.left = Math.min(x - box.left + 12, box.width - 260) + 'px';
    tip.style.top = y - box.top + 14 + 'px';
  };
  $('bars').addEventListener('pointermove', (e) => {
    const row = e.target.closest('.bar-row');
    if (row) showTip(row, e.clientX, e.clientY); else tip.hidden = true;
  });
  $('bars').addEventListener('pointerleave', () => (tip.hidden = true));
  $('bars').addEventListener('focusin', (e) => {
    const row = e.target.closest('.bar-row');
    if (row) { const r = row.getBoundingClientRect(); showTip(row, r.left + r.width / 2, r.bottom); }
  });
  $('bars').addEventListener('focusout', () => (tip.hidden = true));

  // ---------- Money table ($25 base bet) ----------
  const BASE = 25;
  const phi = (z) => {
    const t = 1 / (1 + 0.2316419 * Math.abs(z));
    const d = 0.3989423 * Math.exp((-z * z) / 2);
    const p = d * t * (0.3193815 + t * (-0.3565638 + t * (1.781478 + t * (-1.821256 + t * 1.330274))));
    return z > 0 ? 1 - p : p;
  };
  const NS = [1000, 10000, 100000];
  $('money').innerHTML =
    `<tr><th>Strategy</th>${NS.map((n) => `<th>${n.toLocaleString('en-US')} rounds</th>`).join('')}</tr>` +
    RESULTS.map((r) => `<tr><th>${r.name}</th>${NS.map((n) => {
      const m = (r.ev / 100) * BASE * n, s = r.sd * BASE * Math.sqrt(n);
      const ahead = Math.round(phi(m / s) * 100);
      return `<td><span class="${m < 0 ? 'neg' : 'pos'}">${usd(m)}</span> <small>± ${usd(s).replace('+', '')}</small><br><small>ahead ${ahead}%</small></td>`;
    }).join('')}</tr>`).join('');

  // ---------- Strategy grid: printed chart vs exact EV ----------
  const UPS = [2, 3, 4, 5, 6, 7, 8, 9, 10, 1];
  const HARD = { 8: [5, 3], 9: [5, 4], 10: [6, 4], 11: [6, 5], 12: [10, 2], 13: [10, 3], 14: [10, 4], 15: [10, 5], 16: [10, 6], 17: [10, 7] };
  const full = BJ.fullCounts(6);
  const evs = Object.fromEntries(UPS.map((up) => [up, BJ.evaluator(up, BJ.without(full, [up]), { h17: true, das: true })]));
  const sections = [
    ['Hard', Object.keys(HARD).map((t) => [t === '8' ? '≤8' : t === '17' ? '17+' : t, HARD[t]])],
    ['Soft', [2, 3, 4, 5, 6, 7, 8, 9].map((x) => [`A,${x}`, [1, x]])],
    ['Pairs', [2, 3, 4, 5, 6, 7, 8, 9, 10, 1].map((x) => [`${BJ.valueLabel(x)},${BJ.valueLabel(x)}`, [x, x]])],
  ];
  const head = `<tr><th></th>${UPS.map((v) => `<th>${BJ.valueLabel(v)}</th>`).join('')}</tr>`;
  let html = '';
  for (const [name, rows] of sections) {
    html += `<tr class="sec"><th colspan="11">${name}</th></tr>` + head;
    for (const [label, cards] of rows) {
      html += `<tr><th>${label}</th>`;
      for (const up of UPS) {
        const chart = BJ.chartAction(cards, up);
        const r = evs[up].analyze(cards, { canDouble: true, canSplit: cards[0] === cards[1] });
        const val = { H: r.hit, S: r.stand, D: r.double, P: r.split };
        const diff = chart !== r.best;
        const title = diff
          ? `${label} vs ${BJ.valueLabel(up)}: chart ${BJ.ACTION_NAMES[chart]}, EV prefers ${BJ.ACTION_NAMES[r.best]} (+${(r.ranked[0][1] - val[chart]).toFixed(4)} per bet)`
          : `${label} vs ${BJ.valueLabel(up)}: ${BJ.ACTION_NAMES[chart]} (EV ${(val[chart] >= 0 ? '+' : '') + val[chart].toFixed(3)})`;
        html += `<td class="${chart}${diff ? ' diff' : ''}" title="${title}" style="cursor:help">${chart}</td>`;
      }
      html += '</tr>';
    }
  }
  $('stGrid').innerHTML = html;
})();

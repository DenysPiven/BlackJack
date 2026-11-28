// Shared blackjack engine: shoe, hand math, basic strategy chart, EV calculator.
// Card values: 1 = Ace, 2..9, 10 = any ten-value card.
const BJ = (() => {
  const SUITS = ['♠', '♥', '♦', '♣'];
  const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K'];
  const rankValue = (r) => (r === 'A' ? 1 : ['10', 'J', 'Q', 'K'].includes(r) ? 10 : +r);
  const valueLabel = (v) => (v === 1 ? 'A' : String(v));

  // ---------- Shoe ----------
  class Shoe {
    constructor(decks = 6, penetration = 0.75) {
      this.decks = decks;
      this.penetration = penetration;
      this.shuffle();
    }
    shuffle() {
      this.cards = [];
      for (let d = 0; d < this.decks; d++)
        for (const s of SUITS) for (const r of RANKS) this.cards.push({ rank: r, suit: s, value: rankValue(r) });
      for (let i = this.cards.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [this.cards[i], this.cards[j]] = [this.cards[j], this.cards[i]];
      }
      this.total = this.cards.length;
      this.runningCount = 0;
    }
    draw() {
      const c = this.cards.pop();
      this.runningCount += hiLo(c.value);
      return c;
    }
    get needsShuffle() {
      return this.cards.length < this.total * (1 - this.penetration);
    }
    counts() {
      const c = new Array(11).fill(0);
      for (const card of this.cards) c[card.value]++;
      return c;
    }
  }
  const hiLo = (v) => (v >= 2 && v <= 6 ? 1 : v === 1 || v === 10 ? -1 : 0);

  const fullCounts = (decks) => {
    const c = new Array(11).fill(0);
    for (let v = 1; v <= 9; v++) c[v] = 4 * decks;
    c[10] = 16 * decks;
    return c;
  };

  // ---------- Hand math ----------
  function handInfo(values) {
    let hard = 0, ace = false;
    for (const v of values) { hard += v; if (v === 1) ace = true; }
    const soft = ace && hard + 10 <= 21;
    return { hard, ace, soft, total: soft ? hard + 10 : hard };
  }
  const isBlackjack = (values) => values.length === 2 && handInfo(values).total === 21;

  // ---------- Basic strategy chart (from the printed card: H17, DAS) ----------
  // Actions: H hit, S stand, D double-or-hit, Ds double-or-stand, P split.
  // Dealer columns index: 0..9 => 2,3,4,5,6,7,8,9,10,A
  const row = (s) => s.split(' ');
  const CHART = {
    hard: {
      8: row('H H H H H H H H H H'),
      9: row('H D D D D H H H H H'),
      10: row('D D D D D D D D H H'),
      11: row('D D D D D D D D D H'),
      12: row('H H S S S H H H H H'),
      13: row('S S S S S H H H H H'),
      14: row('S S S S S H H H H H'),
      15: row('S S S S S H H H H H'),
      16: row('S S S S S H H H H H'),
      17: row('S S S S S S S S S S'),
    },
    soft: {
      13: row('H H H D D H H H H H'),
      14: row('H H H D D H H H H H'),
      15: row('H H D D D H H H H H'),
      16: row('H H D D D H H H H H'),
      17: row('H D D D D H H H H H'),
      18: row('S Ds Ds Ds Ds S S H H H'),
      19: row('S S S S S S S S S S'),
    },
    pair: {
      2: row('P P P P P P H H H H'),
      3: row('P P P P P P H H H H'),
      4: row('H H H P P H H H H H'),
      5: row('D D D D D D D D H H'),
      6: row('P P P P P H H H H H'),
      7: row('P P P P P P H H H H'),
      8: row('P P P P P P P P P P'),
      9: row('P P P P P S P P S S'),
      10: row('S S S S S S S S S S'),
      1: row('P P P P P P P P P P'),
    },
  };
  const colIndex = (up) => (up === 1 ? 9 : up - 2);

  // Returns the chart action for a hand, resolved against what is allowed now.
  function chartAction(values, up, { canDouble = true, canSplit = true } = {}) {
    const col = colIndex(up);
    const info = handInfo(values);
    let a;
    if (canSplit && values.length === 2 && values[0] === values[1]) a = CHART.pair[values[0]][col];
    if (!a || (a === 'P' && !canSplit)) {
      if (info.soft && info.total >= 13) a = CHART.soft[Math.min(info.total, 19)][col];
      else a = CHART.hard[Math.max(8, Math.min(info.total, 17))][col];
    }
    if (a === 'D') return canDouble ? 'D' : 'H';
    if (a === 'Ds') return canDouble ? 'D' : 'S';
    return a;
  }

  // ---------- EV engine ----------
  // Uses the given remaining-card composition as draw probabilities (no further removal).
  const probsFrom = (counts) => {
    const n = counts.slice(1, 11).reduce((a, b) => a + b, 0);
    const p = new Array(11).fill(0);
    if (n > 0) for (let v = 1; v <= 10; v++) p[v] = counts[v] / n;
    return p;
  };

  // Dealer final totals [17,18,19,20,21,bust], conditioned on dealer not having blackjack (peek).
  function dealerDist(up, p, h17 = true) {
    const res = [0, 0, 0, 0, 0, 0];
    const memo = new Map();
    // Returns distribution from (hard, ace) state; memoized.
    function from(hard, ace) {
      const key = hard * 2 + (ace ? 1 : 0);
      if (memo.has(key)) return memo.get(key);
      const out = [0, 0, 0, 0, 0, 0];
      if (hard > 21) out[5] = 1;
      else {
        const soft = ace && hard + 10 <= 21;
        const v = soft ? hard + 10 : hard;
        if (v >= 17 && !(h17 && soft && v === 17)) out[v - 17] = 1;
        else
          for (let c = 1; c <= 10; c++) {
            if (!p[c]) continue;
            const sub = from(hard + c, ace || c === 1);
            for (let i = 0; i < 6; i++) out[i] += p[c] * sub[i];
          }
      }
      memo.set(key, out);
      return out;
    }
    const excl = up === 1 ? 10 : up === 10 ? 1 : 0;
    const norm = 1 - (excl ? p[excl] : 0);
    for (let c = 1; c <= 10; c++) {
      if (c === excl || !p[c]) continue;
      const sub = from(up + c, up === 1 || c === 1);
      for (let i = 0; i < 6; i++) res[i] += (p[c] / norm) * sub[i];
    }
    return res;
  }

  function evaluator(up, counts, { h17 = true, das = true } = {}) {
    const p = probsFrom(counts);
    const d = dealerDist(up, p, h17);
    const val = (h, a) => (a && h + 10 <= 21 ? h + 10 : h);

    const standProbs = (v) => {
      if (v > 21) return { win: 0, push: 0, lose: 1 };
      let win = d[5], push = 0, lose = 0;
      for (let k = 17; k <= 21; k++) {
        if (v > k) win += d[k - 17];
        else if (v === k) push += d[k - 17];
        else lose += d[k - 17];
      }
      return { win, push, lose };
    };
    const standEV = (v) => { const s = standProbs(v); return s.win - s.lose; };

    const hitMemo = new Map();
    function hitEV(h, a) {
      const key = h * 2 + (a ? 1 : 0);
      if (hitMemo.has(key)) return hitMemo.get(key);
      let ev = 0;
      for (let c = 1; c <= 10; c++) {
        if (!p[c]) continue;
        const nh = h + c, na = a || c === 1;
        ev += p[c] * (nh > 21 ? -1 : Math.max(standEV(val(nh, na)), hitEV(nh, na)));
      }
      hitMemo.set(key, ev);
      return ev;
    }
    function doubleEV(h, a) {
      let ev = 0;
      for (let c = 1; c <= 10; c++) {
        if (!p[c]) continue;
        const nh = h + c;
        ev += p[c] * (nh > 21 ? -2 : 2 * standEV(val(nh, a || c === 1)));
      }
      return ev;
    }
    const bestEV = (h, a, canDbl) =>
      Math.max(standEV(val(h, a)), hitEV(h, a), canDbl ? doubleEV(h, a) : -Infinity);

    // Split once (no resplit in the math); split aces receive one card each.
    function splitEV(x) {
      let ev1 = 0;
      for (let c = 1; c <= 10; c++) {
        if (!p[c]) continue;
        ev1 += p[c] * (x === 1 ? standEV(val(1 + c, true)) : bestEV(x + c, x === 1 || c === 1, das));
      }
      return 2 * ev1;
    }
    function bustOnHit(h) {
      let b = 0;
      for (let c = 1; c <= 10; c++) if (h + c > 21) b += p[c];
      return b;
    }

    return {
      dealer: d,
      p,
      analyze(values, { canDouble = values.length === 2, canSplit = values.length === 2 && values[0] === values[1] } = {}) {
        const info = handInfo(values);
        const r = {
          info,
          stand: standEV(info.total),
          standProbs: standProbs(info.total),
          hit: info.hard >= 21 ? null : hitEV(info.hard, info.ace),
          bust: bustOnHit(info.hard),
          double: canDouble && info.hard < 21 ? doubleEV(info.hard, info.ace) : null,
          split: canSplit ? splitEV(values[0]) : null,
        };
        const opts = [['S', r.stand], ['H', r.hit], ['D', r.double], ['P', r.split]].filter((o) => o[1] !== null);
        opts.sort((a, b) => b[1] - a[1]);
        r.best = opts[0][0];
        r.ranked = opts;
        return r;
      },
    };
  }

  // Remove known cards (values) from a composition.
  const without = (counts, values) => {
    const c = counts.slice();
    for (const v of values) if (c[v] > 0) c[v]--;
    return c;
  };

  const ACTION_NAMES = { H: 'Hit', S: 'Stand', D: 'Double', P: 'Split' };

  // ---------- Hi-Lo betting ----------
  // True count = running count / decks remaining. Returns bet size in base units (1..8).
  const trueCount = (runningCount, cardsLeft) => runningCount / Math.max(cardsLeft / 52, 0.25);
  const BET_RAMP = [[5, 8], [4, 6], [3, 4], [2, 2]];
  function countBet(tc) {
    const t = Math.floor(tc);
    for (const [min, units] of BET_RAMP) if (t >= min) return units;
    return 1;
  }

  return { trueCount, countBet, BET_RAMP,SUITS, RANKS, Shoe, hiLo, fullCounts, handInfo, isBlackjack, CHART, chartAction, colIndex, evaluator, without, valueLabel, ACTION_NAMES, rankValue };
})();

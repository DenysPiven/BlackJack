// Headless blackjack simulator using the same engine as the table.
// Usage: node sim/simulate.js [rounds] [seed] [strategy...]
// Strategies: ev (composition-dependent EV advisor), chart (printed chart), mimic (hit below 17, never double/split)
// Append :count to bet by Hi-Lo true count (1-8 units), e.g. ev:count. Default is :flat (1 unit).
const fs = require('fs');
const path = require('path');
const vm = require('vm');

const ctx = { Math: Object.create(Math), console };
vm.createContext(ctx);
vm.runInContext(fs.readFileSync(path.join(__dirname, '../js/engine.js'), 'utf8') + ';this.BJ = BJ;', ctx);
const BJ = ctx.BJ;

const RULES = { h17: true, das: true };
const DECKS = 6, MAX_HANDS = 4;

function mulberry32(a) {
  return () => {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const STRATS = {
  ev: (values, up, shoe, holeValue, avail) => {
    const counts = shoe.counts();
    counts[holeValue]++; // hole card is unseen
    return BJ.evaluator(up, counts, RULES).analyze(values, { canDouble: avail.D, canSplit: avail.P }).best;
  },
  chart: (values, up, _s, _h, avail) => BJ.chartAction(values, up, { canDouble: avail.D, canSplit: avail.P }),
  mimic: (values) => (BJ.handInfo(values).total < 17 ? 'H' : 'S'),
};

function simulate(spec, rounds, seed) {
  ctx.Math.random = mulberry32(seed);
  const [stratName, betMode = 'flat'] = spec.split(':');
  const strat = STRATS[stratName];
  const shoe = new BJ.Shoe(DECKS, 0.75);
  const st = { rounds: 0, net: 0, sumSq: 0, wagered: 0, initial: 0, units: {}, win: 0, push: 0, lose: 0, bj: 0, doubles: 0, splits: 0, busts: 0, decisions: 0 };
  const val = (h) => h.cards.map((c) => c.value);

  for (let r = 0; r < rounds; r++) {
    if (shoe.needsShuffle) shoe.shuffle();
    const base = betMode === 'count' ? BJ.countBet(BJ.trueCount(shoe.runningCount, shoe.cards.length)) : 1;
    st.units[base] = (st.units[base] || 0) + 1;
    st.initial += base;
    const hand = { cards: [shoe.draw()], bet: base, fromSplit: false, splitAces: false };
    const dealer = [shoe.draw()];
    hand.cards.push(shoe.draw());
    dealer.push(shoe.draw());
    const up = dealer[0].value;
    let net = 0, wagered = base;
    const dBJ = BJ.isBlackjack(dealer.map((c) => c.value));
    const pBJ = BJ.isBlackjack(val(hand));

    if (dBJ || pBJ) {
      net = (dBJ && pBJ ? 0 : dBJ ? -1 : 1.5) * base;
      if (pBJ && !dBJ) st.bj++;
    } else {
      const hands = [hand];
      for (let i = 0; i < hands.length; i++) {
        const h = hands[i];
        if (h.splitAces) continue;
        while (true) {
          const v = val(h);
          if (BJ.handInfo(v).total >= 21) break;
          const two = v.length === 2;
          const avail = {
            D: two && (!h.fromSplit || RULES.das),
            P: two && v[0] === v[1] && hands.length < MAX_HANDS,
          };
          const a = strat(v, up, shoe, dealer[1].value, avail);
          st.decisions++;
          if (a === 'S') break;
          if (a === 'H') { h.cards.push(shoe.draw()); continue; }
          if (a === 'D') { wagered += h.bet; h.bet *= 2; st.doubles++; h.cards.push(shoe.draw()); break; }
          if (a === 'P') {
            st.splits++;
            wagered += base;
            const aces = v[0] === 1;
            const nh = { cards: [h.cards.pop()], bet: base, fromSplit: true, splitAces: aces };
            h.fromSplit = true;
            h.splitAces = aces;
            h.cards.push(shoe.draw());
            nh.cards.push(shoe.draw());
            hands.splice(i + 1, 0, nh);
            if (aces) break;
          }
        }
      }
      // Dealer plays if any hand is alive.
      const alive = hands.some((h) => BJ.handInfo(val(h)).hard <= 21);
      let d = BJ.handInfo(dealer.map((c) => c.value));
      while (alive && (d.total < 17 || (RULES.h17 && d.soft && d.total === 17))) {
        dealer.push(shoe.draw());
        d = BJ.handInfo(dealer.map((c) => c.value));
      }
      for (const h of hands) {
        const p = BJ.handInfo(val(h));
        if (p.hard > 21) { net -= h.bet; st.busts++; }
        else if (d.total > 21 || p.total > d.total) net += h.bet;
        else if (p.total < d.total) net -= h.bet;
      }
    }
    st.rounds++;
    st.net += net;
    st.sumSq += net * net;
    st.wagered += wagered;
    if (net > 0) st.win++; else if (net < 0) st.lose++; else st.push++;
  }
  return st;
}

function report(name, st, ms) {
  const n = st.rounds;
  const mean = st.net / n;
  const sd = Math.sqrt(st.sumSq / n - mean * mean);
  const ci = (1.96 * sd) / Math.sqrt(n);
  const pct = (x) => (x * 100).toFixed(2) + '%';
  return {
    strategy: name,
    rounds: n,
    'net (units)': st.net.toFixed(1),
    'EV / round': pct(mean),
    '95% CI': `${pct(mean - ci)} … ${pct(mean + ci)}`,
    'SD / round': sd.toFixed(3),
    'win / push / lose': `${pct(st.win / n)} / ${pct(st.push / n)} / ${pct(st.lose / n)}`,
    'blackjacks': pct(st.bj / n),
    'doubles / round': (st.doubles / n).toFixed(3),
    'splits / round': (st.splits / n).toFixed(3),
    'avg wager': (st.wagered / n).toFixed(3),
    'avg initial bet': (st.initial / n).toFixed(3),
    'edge per initial bet': pct(st.net / st.initial),
    'bet mix': Object.entries(st.units).map(([u, c]) => `${u}u ${pct(c / n)}`).join(', '),
    'time': (ms / 1000).toFixed(1) + 's',
  };
}

const rounds = +(process.argv[2] || 100000);
const seed = +(process.argv[3] || 12345);
const strats = process.argv.slice(4).length ? process.argv.slice(4) : ['ev', 'chart', 'mimic'];
const out = [];
for (const s of strats) {
  const t = Date.now();
  const st = simulate(s, rounds, seed);
  out.push(report(s, st, Date.now() - t));
}
console.log(JSON.stringify(out, null, 2));

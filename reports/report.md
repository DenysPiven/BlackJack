# Simulation report

Headless simulations with the same engine the table uses (`sim/simulate.js`).
Raw output is in [`data/`](data), the aggregate in [`summary.json`](summary.json).

## Setup

| | |
|---|---|
| Shoe | 6 decks, reshuffled at the cut card (75% dealt) |
| Dealer | hits soft 17 (H17), peeks for blackjack |
| Player | double on any first two cards, double after split, split up to 4 hands, split aces get one card |
| Payouts | blackjack 3:2, win 1:1, no surrender, no insurance |
| Volume | 6–12 million rounds per strategy, 3 independent seeds each |

## Strategies tested

| Strategy | How it plays | How it bets |
|---|---|---|
| Dealer mimic | Hit below 17, never double or split | Flat 1 unit |
| Printed chart | Basic strategy chart (H17, DAS) | Flat 1 unit |
| EV advisor | Exact EV of every move from the cards left in the shoe | Flat 1 unit |
| Printed chart + count | Basic strategy chart | Hi-Lo bet ramp 1–8 units |
| EV advisor + count | Exact EV from the shoe | Hi-Lo bet ramp 1–8 units |

Hi-Lo ramp: true count ≤ 1 → 1 unit, 2 → 2, 3 → 4, 4 → 6, 5+ → 8.

## Results

| Strategy | Rounds | Result per round | 95% CI | Per $ bet | Avg bet | Win / push / lose |
|---|---:|---:|---:|---:|---:|---|
| Dealer mimic | 6M | **−6.23%** | ±0.08% | −6.23% | 1.00 | 40.9 / 9.7 / 49.4 |
| Printed chart | 12M | **−0.68%** | ±0.07% | −0.68% | 1.00 | 43.2 / 8.7 / 48.0 |
| EV advisor | 12M | **−0.46%** | ±0.07% | −0.46% | 1.00 | 43.3 / 8.6 / 48.0 |
| Printed chart + count | 6M | **+0.04%** | ±0.18% | +0.02% | 1.46 | 43.2 / 8.7 / 48.0 |
| EV advisor + count | 6M | **+0.50%** | ±0.19% | +0.34% | 1.46 | 43.3 / 8.7 / 48.0 |

Result per round is in units of the base bet. With count betting the bot bets 1 unit in 85% of rounds and 8 units in only 2.6%.

## What it means in money

Base bet $25. "Ahead" = the chance your bankroll is above where it started.

| Strategy | 1,000 rounds (~12 h live) | 10,000 rounds | 100,000 rounds |
|---|---|---|---|
| Printed chart | −$171 ± $913 · ahead 43% | −$1,710 ± $2,888 · ahead 28% | −$17,100 · ahead 3% |
| EV advisor | −$115 ± $916 · ahead 45% | −$1,155 ± $2,898 · ahead 35% | −$11,550 · ahead 10% |
| Printed chart + count | +$9 ± $1,812 · ahead 50% | +$88 ± $5,730 · ahead 51% | +$875 · ahead 52% |
| EV advisor + count | +$125 ± $1,897 · ahead 53% | +$1,247 ± $6,000 · ahead 58% | +$12,475 · ahead 74% |

## Strategy chart (H17, DAS) — what we verified

Dealer up-card across, player hand down. H hit, S stand, D double (hit if not allowed), Ds double (stand if not allowed), P split.

| Hard | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | A |
|---|---|---|---|---|---|---|---|---|---|---|
| 4–8 | H | H | H | H | H | H | H | H | H | H |
| 9 | H | D | D | D | D | H | H | H | H | H |
| 10 | D | D | D | D | D | D | D | D | H | H |
| 11 | D | D | D | D | D | D | D | D | D | H* |
| 12 | H | H | S | S | S | H | H | H | H | H |
| 13–16 | S | S | S | S | S | H | H | H | H | H |
| 17+ | S | S | S | S | S | S | S | S | S | S |

| Soft | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | A |
|---|---|---|---|---|---|---|---|---|---|---|
| A,2–A,3 | H | H | H | D* | D | H | H | H | H | H |
| A,4–A,5 | H | H | D | D | D | H | H | H | H | H |
| A,6 | H | D | D | D | D | H | H | H | H | H |
| A,7 | S* | Ds | Ds | Ds | Ds | S | S | H | H | H |
| A,8+ | S | S | S | S | S* | S | S | S | S | S |

| Pairs | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | A |
|---|---|---|---|---|---|---|---|---|---|---|
| 2,2 / 3,3 | P | P | P | P | P | P | H | H | H | H |
| 4,4 | H | H | H | P | P | H | H | H | H | H |
| 5,5 | D | D | D | D | D | D | D | D | H | H |
| 6,6 | P | P | P | P | P | H | H | H | H | H |
| 7,7 | P | P | P | P | P | P | H | H | H | H |
| 8,8 / A,A | P | P | P | P | P | P | P | P | P | P |
| 9,9 | P | P | P | P | P | S | P | P | S | S |
| 10,10 | S | S | S | S | S | S | S | S | S | S |

\* Cells where the exact EV for a full 6-deck shoe picks another move. All gaps are tiny, in units of the bet:

| Hand | Chart | EV best | Gain |
|---|---|---|---|
| 11 vs A | Hit | Double | +0.0032 |
| A,2 vs 5 | Double | Hit | +0.0032 |
| A,7 vs 2 | Stand | Double | +0.0009 |
| A,8 vs 6 | Stand | Double | +0.0101 |

## Conclusion

- **Every flat-bet strategy loses.** The printed chart is already within 0.2% of perfect play; a computer that sees every discarded card only cuts the loss from 0.68% to 0.46%. The house still wins.
- **Playing badly is expensive.** Mimicking the dealer loses 6.2% — nine times more than the chart.
- **Only bet sizing can flip the sign.** Hi-Lo counting with a 1–8 spread turns the EV advisor into roughly +0.5% per round, and the printed chart into break-even.
- **That edge is tiny next to the swings.** With a $25 base bet a counter expects +$125 per 1,000 rounds while the typical swing is ±$1,900. After 1,000 rounds (about 12 hours at a live table) a winning counter is ahead only 53% of the time.
- **In practice it is not available.** Online games reshuffle every hand (counting is useless), continuous shuffling machines do the same live, and casinos ask bet-spreading players to leave.

Bottom line: no strategy makes blackjack a good bet. Basic strategy is the cheapest way to play; anything beyond it changes the result by fractions of a percent.

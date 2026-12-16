# Blackjack

A blackjack table in the browser, a best-move advisor that computes exact expected value from the cards left in the shoe, and a simulator that tests strategies over millions of rounds.

Static site — plain HTML, CSS and JavaScript, no build step. Works on GitHub Pages as is.

All three tabs live on one page (`index.html`) and switch without reloading, so a game — even autoplay — keeps running while you look at the other tabs.

| Tab | What it does |
|---|---|
| **Table** | Play blackjack. Live EV of every move, Hi-Lo count, discard tracker, expected-vs-actual chart, autoplay bot. |
| **Advisor** | Pick the dealer card and your hand — get the best move and the EV of each option, plus a full strategy chart computed for the current shoe. |
| **Stats** | Simulation results for every strategy we tested, in short. |

## Rules of blackjack (as played here)

**Goal.** Finish closer to 21 than the dealer without going over. You play only against the dealer, not other players.

**Card values.** 2–10 count as their number. J, Q, K count as 10. An ace counts as 11, or as 1 if 11 would take you over 21.
A hand with an ace counted as 11 is **soft** (A+6 = soft 17); otherwise it is **hard** (10+7 = hard 17).

**A round.**
1. Place a bet.
2. You get two cards face up. The dealer gets one face up and one face down (the hole card).
3. If the dealer shows an ace or a ten, the dealer peeks: with blackjack the round ends at once and you lose your bet (or push if you also have blackjack).
4. Ace + ten-value card in your first two cards is **blackjack** and pays 3:2 ($25 wins $37.50).
5. Otherwise you play your hand (moves below) until you stand or go over 21 (**bust** — you lose immediately, even if the dealer busts later).
6. The dealer reveals the hole card and must draw until 17 or more. The dealer **also draws on soft 17** (H17).
7. Higher total wins and pays 1:1. Equal totals **push** (bet returned). Dealer bust pays every hand still in play.

**Your moves.**

| Move | Meaning | When allowed |
|---|---|---|
| Hit | Take one more card | Any time before 21 |
| Stand | Keep your total, end your turn | Any time |
| Double | Double the bet, take exactly one more card | First two cards only (also after a split) |
| Split | Two cards of the same value become two separate hands, each with the original bet | First two cards of equal value (10, J, Q, K all count as 10). Up to 4 hands. Split aces get one card each |

No surrender and no insurance.

**The shoe.** 6 decks (312 cards). Used cards go to a discard tray and are not shuffled back after each round. The shoe is reshuffled when the cut card comes out, after 75% has been dealt. That is why remembering discarded cards (counting) changes the odds.

## Strategies

- **Printed chart** — standard basic strategy for these rules: a fixed table of the best move for every hand vs. every dealer card.
- **EV advisor** — computes the exact expected value of hit, stand, double and split from the cards still in the shoe (discards removed, hole card treated as unknown).
- **Hi-Lo count** — keep a running count: 2–6 = +1, 7–9 = 0, 10–A = −1. Divide by decks remaining to get the true count. A high count means many tens and aces are left, which favours the player.
- **Count betting** — bet 1 unit at true count ≤ 1, 2 at 2, 4 at 3, 6 at 4, 8 units at 5 or more.

## Results

42 million simulated rounds. Full report: [`reports/report.md`](reports/report.md), raw data: [`reports/data`](reports/data).

| Strategy | Result per round |
|---|---:|
| Copy the dealer (hit below 17) | −6.23% |
| Printed chart, flat bet | −0.68% |
| EV advisor, flat bet | −0.46% |
| Printed chart + count betting | +0.04% (break-even) |
| EV advisor + count betting | +0.50% |

**Conclusion: no strategy makes blackjack worth playing for money.** Correct play only cuts the house edge to about 0.5–0.7%. Card counting with bet spreading tips it to about +0.5%, but the swings are around forty times larger than the edge: a winning counter is ahead only 53% of the time after 1,000 rounds. Online games and shuffling machines reshuffle every hand, which makes counting useless, and casinos bar players who spread their bets.

## Run locally

Any static server works:

```bash
python3 -m http.server 5521
```

Open http://localhost:5521.

Run the simulator (rounds, seed, strategies; append `:count` for count betting):

```bash
node sim/simulate.js 2000000 11 chart ev ev:count
```

## Publish on GitHub Pages

Push the repository to GitHub, then **Settings → Pages → Deploy from a branch → `master` / root**. The site appears at `https://<user>.github.io/<repo>/`.

GitHub Pages caches files for up to 10 minutes. Before each commit run `node tools/stamp.js`: it adds a content hash (`?v=…`) to every CSS/JS link in `index.html`, so a new page never runs with stale assets.

## Files

```
index.html                             the app: Table, Advisor and Stats tabs
advisor.html, stats.html               redirects from old links to the tabs
img/logo.svg                           logo and favicon
css/style.css                          styles
js/engine.js                           shoe, hand math, strategy chart, EV engine, Hi-Lo
js/game.js, js/advisor.js, js/stats.js tab logic
js/app.js                              tab router (hash based, no reloads)
js/ui.js                               shared UI helpers
sim/simulate.js                        headless simulator
tools/stamp.js                         cache-busting asset versions for GitHub Pages
reports/                               simulation report and raw data
```

[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/imnotripper/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/imnotripper/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

An entry for make.fun's **token-radar-01** bounty: a program that reads the sealed DefiLlama
snapshot, ranks every protocol that records no token by what its launch would be worth times the
odds that it launches at all, and hands in a static dashboard that shows the board, the evidence
for the model behind it, a detail view for each protocol, and the steps to farm it — with a
verdict on whether farming it pays.

## Run it

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

`main.ts` (Node 22, standard library only) writes `board.json`, the dashboard's `data.js`, a copy
of `dashboard/` and `screenshots/`, and `dossier.json` — the summary the judge reads, written by
`vendor/makefun-board.ts`. The program is deterministic: two runs write the same bytes.

## The model

Implied value is a **fitted value times fitted odds**, both derived only from the snapshot's own
figures, and both tested held-out inside the program before either is trusted:

```
implied = launch value (fitted log-log size curve) × token odds (fitted logistic)
```

- **Universe.** Every protocol that records no token (no CoinGecko id, no symbol) and is not a
  wrapped, staked, bridged or exchange product of one that trades — the watchlist rule applied at
  every TVL level, not only above the $50M floor. Categories Bridge, Canonical Bridge, Liquid
  Staking, Liquid Restaking, Restaked BTC and CEX are excluded, as are names ending in a version
  marker, names carrying the whole word *wrapped*, *staked* or *staking*, and names beginning with
  an exchange's name. The snapshot's 40-protocol watchlist is a subset and is always covered.
  All 758 protocols are accounted for exactly once: 416 already record a token, 198 are ranked,
  144 are set aside by these rules.
- **Launch value.** A ridge regression of log market cap on log TVL. Version 4 runs the fit on
  **four comparable sets** — the 92 clean comps (tokenised peers that are not themselves
  versioned, wrapped or exchange products of another token), the clean comps deduplicated to
  one protocol per token ticker (91), the same deduplication over every peer (127), and all
  128 positive-cap peers — and ships the set with the lowest walk-forward miss as the primary:
  the clean comps, keeping size, momentum and chain count, missing ×2.96 (leave-one-out) and
  ×2.01 (walk-forward) against ×4.51 for the flat median multiple on the same peers. The
  deduplicated sets lost on both held-out tests (×3.19 / ×2.98 and ×3.50 / ×3.15), so they are
  printed on the dashboard as tested-and-rejected, not shipped. Terms are admitted one at a
  time and kept only when each lowers the held-out miss in **both** tests the program runs:
  leave-one-out over all peers, and a walk-forward that fits the older-listed dated peers and
  scores the newer. A seventh candidate stands in the list as a control: a **placebo term**,
  a deterministic hash of the protocol's own slug. It is evaluated against the final set like
  any term (×2.96 → ×3.32 leave-one-out: it would have hurt) and never admitted.
  After the primary is chosen, a third test the selection never saw: a seeded 70/30 **blind
  split** of the primary peers — terms admitted and the fit made on the 64 training peers only,
  the 28 held-out peers priced blind. Blind miss ×3.75, and the training fit's band held 54%
  of the blind caps.
- **Token odds.** A logistic fit over all 758 protocols — outcome: records a token — on size,
  age, 7-day growth, chain reach and each category's own smoothed token rate. Scored by Brier:
  0.2004 leave-one-out and 0.2055 walk-forward, against 0.2476 for always answering the base
  rate (54.9%). The dashboard also prints the record behind the fit by years listed: the share
  of each cohort that already records a token rises from 32% (under a year listed: 52 of 161)
  to 79% (three years or more: 129 of 163).
- **The bands.** Each row carries two bands from the value model's **walk-forward residuals**
  — the errors the fit made on peers it had never seen, each predicted from older-listed peers
  only: the tightest interval covering 75% of those residuals, and the tightest covering 90%.
  The 75% band held 67% of leave-one-out peers, 74% of walk-forward peers and 54% of blind
  peers, against the 75% it was calibrated to hold; the dashboard prints all three shares
  beside it. (Version 2's band was the leave-one-out interquartile range, which claims 50% by
  construction and held 50% / 54%.)
- **Farm economics.** Every plan is costed at 0.02% of the protocol's TVL (min $250, max
  $5,000). Assuming farmers supply a quarter of TVL between them and a launch gives 5% of its
  value to early users, the plan's expected share is valued at the board's own odds and launch
  value, netted against the plan's gas over its horizon. The verdict bar is stated, not
  implied: FARM requires the net to beat what the same capital earns at 4% a year over the
  same horizon **and** to pay at least $25 an hour; ROBUST adds a $250 net floor. At that bar:
  ROBUST 2, FARM 32, MARGINAL 88, SKIP 76 — 34 of 198 worth farming at this plan size, each
  row showing its net, its dollars per hour and its benchmark line.

Every contribution is quoted to 4 decimals before it is used and each value is rounded once, at
the end, so the arithmetic on each protocol's dashboard page — launch terms, odds factors,
economics — is the arithmetic that produced the board. No protocol name is ever special-cased.

A protocol shown here *records no token* in the snapshot's record; that is not proof it has none.
An implied value is this entry's own claim from that record — it does not predict whether or when
a token is issued.

## The dashboard

`dashboard/` is a hand-written static page (no framework, no network). Under the masthead sits
an **integrity strip** — the program's own verification lines as chips (ledger complete, ranks
in order, totals equal, the board's fnv1a seal, the band's held shares, the blind test, the
placebo's rejection) — then six stat cards, the board itself (tier tabs for Farm / Thin / Skip
/ Watchlist / Early / Off-list; search, chain, category and verdict filters; plan-size and
token-drop controls that recompute every row's net and verdict live by the stated bar; CSV and
JSON export), and below it the evidence: the comp-set tournament and term ladder as tables,
the odds cohorts, the range-honesty scores, and the segmented accounting ledger naming the
largest never-ranked protocols. A detail view per protocol at `#/p/<slug>` re-verifies the
row in the browser (launch × odds recomputed against board.json), works the launch value term
by term and the odds factor by factor, shows both bands, the farm economics with its benchmark
line and a drop × plan-size sensitivity matrix, the farm plan as a typed step table, and the
nearest priced peers beside the model's leave-one-out price for each — the model's own errors,
row by row.

## Layout

- `main.ts` — the program: snapshot in, board + dashboard + dossier out.
- `lib/model.ts` — the model: universe, the fitted value and odds models with their held-out
  tests, farm plans and economics, board validation.
- `vendor/makefun-board.ts` — make.fun's dossier library, vendored unchanged.
- `dashboard/` — the page: `index.html`, `app.css`, `app.js`; `data.js` is generated beside it.
- `screenshots/` — the board, a detail view and a filtered view, as the judge sees them.

## Verified locally

Against the sealed snapshot (758 protocols, as of 2026-11-14):

- Board: **198 rows**, watchlist coverage **40/40**, ranks 1..N, implied values non-increasing,
  every band bracketing its row's implied value, accounting 416 + 198 + 144 = 758.
- Rank 1: b14g at $16,809,701 implied (launch value $22,979,769 × token odds 0.7315) — it was
  rank 9 under version 2's all-peers fit. Veda, version 2's rank 1, sits at rank 6 here at
  $13,555,334: the clean-comp curve prices its launch at $30,022,888 rather than $67,302,080,
  because the peers that priced it that high were products of other protocols, and the clean
  comps never supported the multiple.
- Held-out evidence, computed by the program itself: value miss ×2.96 / ×2.01 for the
  clean-comp primary against ×3.38 / ×2.62 for the all-peers fit and ×4.51 flat (on the clean
  comps); blind miss ×3.75 on 28 held-out peers with the band holding 54% of them; odds Brier
  0.2004 / 0.2055 against 0.2476 base; band coverage 67% / 74% against the 75% it was
  calibrated to hold.
- Two consecutive runs of `main.ts` write byte-identical output, `dossier.json` included
  (1,635,833 bytes, its text 48,209 of the 65,536-byte cap, no file cut).
- Dashboard source totals 48,209 bytes of dossier text, so the judge reads it whole;
  screenshots are 401,413 / 445,534 / 342,481 bytes at 1440×1440, each within the caps,
  regenerated from this version's dashboard (board, the rank-1 protocol's page, and the
  board filtered to the Farm tier).


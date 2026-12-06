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
- **Launch value.** A ridge regression of log market cap on log TVL. Version 3 fits it on the
  **92 clean comps** — the tokenised peers that are not themselves versioned, wrapped or
  exchange products of another token — because those are whole protocols, the peers a launch
  is actually comparable to. Six candidate terms — size, category offsets, momentum, longevity, chain count, size
  curvature — are admitted one at a time and kept only when each lowers the held-out miss in
  **both** tests the program runs: leave-one-out over all peers, and a walk-forward that fits the
  older-listed dated peers and scores the newer. On this snapshot three terms survive (size,
  momentum, chain count); the fitted curve misses by ×2.96 (leave-one-out) and ×2.01
  (walk-forward) against ×4.51 for the flat median multiple scored on the same clean comps.
  The same selection run on all 128 positive-cap peers — version 2's primary fit — keeps size
  and curvature and misses ×3.38 / ×2.62: both held-out tests favour the clean-comp fit, so
  the clean-comp fit is the primary and the all-peers fit is printed beside it on the
  dashboard as the comparison.
- **Token odds.** A logistic fit over all 758 protocols — outcome: records a token — on size,
  age, 7-day growth, chain reach and each category's own smoothed token rate. Scored by Brier:
  0.2004 leave-one-out and 0.2055 walk-forward, against 0.2476 for always answering the base
  rate (54.9%). Unchanged from version 2.
- **The band.** Each row's band is its implied value spread by the value model's
  **walk-forward residuals** — the errors the fit made on peers it had never seen, each
  predicted from older-listed peers only. The band is the tightest interval that covers 75%
  of those residuals. It held 67% of leave-one-out peers and 74% of walk-forward peers,
  against the 75% it was calibrated to hold; the dashboard prints both shares beside it.
  (Version 2's band was the leave-one-out interquartile range, which claims 50% by
  construction and held 50% / 54%.)
- **Farm economics.** Every plan is costed at 0.02% of the protocol's TVL (min $250, max
  $5,000). Assuming farmers supply a quarter of TVL between them and a launch gives 5% of its
  value to early users, the plan's expected share is valued at the board's own odds and launch
  value, netted against the plan's gas over its horizon: ROBUST 2, FARM 32, MARGINAL 88,
  SKIP 76 — 34 of 198 worth farming at this plan size.

Every contribution is quoted to 4 decimals before it is used and each value is rounded once, at
the end, so the arithmetic on each protocol's dashboard page — launch terms, odds factors,
economics — is the arithmetic that produced the board. No protocol name is ever special-cased.

A protocol shown here *records no token* in the snapshot's record; that is not proof it has none.
An implied value is this entry's own claim from that record — it does not predict whether or when
a token is issued.

## The dashboard

`dashboard/` is a hand-written static page (no framework, no network): four evidence panels and
the protocol-accounting ledger above a sortable, filterable board (search, chain, category,
verdict, watchlist-only; sortable by odds and launch value as well as size), and a detail view
per protocol at `#/p/<slug>` with the launch value worked term by term, the odds factor by
factor, the farm economics, the plan, and the category's tokenised peers. Farm plans are
generated per protocol from category-aware templates parameterised by its chains, category and
TVL tier, each step with a dollar cost and a time commitment, closing with the economics verdict.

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
  comps); odds Brier 0.2004 / 0.2055 against 0.2476 base; band coverage 67% / 74% against the
  75% it was calibrated to hold.
- Two consecutive runs of `main.ts` write byte-identical output, `dossier.json` included
  (1,332,099 bytes, its text 34,615 of the 65,536-byte cap, no file cut).
- Dashboard source totals 34,615 bytes of dossier text, so the judge reads it whole;
  screenshots are 328,756 / 317,763 / 325,540 bytes at 1440×1440, each within the caps,
  regenerated from this version's dashboard (board, the rank-1 protocol's page, and the
  board filtered to FARM verdicts).


[![make.fun · token-radar-01](https://make.fun/badge/token-radar-01.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![rank](https://make.fun/badge/token-radar-01/imnotripper/token-radar-01/rank.svg)](https://make.fun/bounty/token-radar-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)
[![reward](https://make.fun/badge/token-radar-01/imnotripper/token-radar-01/reward.svg)](https://make.fun/bounty/token-radar-01?utm_source=github&utm_medium=readme&utm_campaign=token-radar-01)

# Token Launch Radar

An entry for make.fun's **token-radar-01** bounty: a program that reads the sealed DefiLlama
snapshot, ranks every protocol that records no token by what its launch would be worth, and hands
in a static dashboard that shows the board, a detail view for each protocol, and the steps to
farm it.

## Run it

```
mkdir -p out
MAKEFUN_OUTPUT_DIR=out node main.ts --input <path-to-snapshot.json>
```

`main.ts` (Node 22, standard library only) writes `board.json`, the dashboard's `data.js`, a copy
of `dashboard/` and `screenshots/`, and `dossier.json` — the summary the judge reads, written by
`vendor/makefun-board.ts`. The program is deterministic: two runs write the same bytes.

## The model

Implied value is priced by **category comparables**, derived only from the snapshot's own figures:

```
implied = TVL × category multiple × momentum × longevity
```

- **Universe.** Every protocol that records no token (no CoinGecko id, no symbol) and is not a
  wrapped, staked, bridged or exchange product of one that trades — the watchlist rule applied at
  every TVL level, not only above the $50M floor. Categories Bridge, Canonical Bridge, Liquid
  Staking, Liquid Restaking, Restaked BTC and CEX are excluded, as are names ending in a version
  marker, names carrying the whole word *wrapped*, *staked* or *staking*, and names beginning with
  an exchange's name. The snapshot's 40-protocol watchlist is a subset and is always covered.
- **Category multiple.** The median market-cap/TVL ratio of the category's tokenised protocols
  (those recording a market cap). A category with fewer than 3 tokenised peers falls back to the
  global median across all tokenised protocols, and its rows are marked low confidence.
- **Momentum.** `1 + clamp(change_7d, −50%, +100%) × 0.0025`; 1 when the 7-day change is unreported.
- **Longevity.** `0.85 + 0.30 × min(age_days, 1460) / 1460`, where age is the time the protocol has
  run while recording no token; 1 when the listing day is unreported.

Every factor is quoted to 4 decimals before it is used and the value is rounded once, at the end,
so the arithmetic on each protocol's dashboard page is the arithmetic that produced the board. No
protocol name is ever special-cased. Confidence is high when a category has 8 or more tokenised
peers, medium at 3–7, and low on the global fallback.

A protocol shown here *records no token* in the snapshot's record; that is not proof it has none.
An implied value is this entry's own claim from that record — it does not predict whether or when
a token is issued.

## The dashboard

`dashboard/` is a hand-written static page (no framework, no network): a sortable, filterable
board (search, chain, category, watchlist-only), a detail view per protocol at `#/p/<slug>` with
the valuation worked step by step from named tokenised peers, and a model panel stating the
formula. Farm plans are generated per protocol from category-aware templates parameterised by its
chains, category and TVL tier, each step with a dollar cost and a time commitment.

## Layout

- `main.ts` — the program: snapshot in, board + dashboard + dossier out.
- `lib/model.ts` — the model: universe, comparables pricing, farm plans, board validation.
- `vendor/makefun-board.ts` — make.fun's dossier library, vendored unchanged.
- `dashboard/` — the page: `index.html`, `app.css`, `app.js`; `data.js` is generated beside it.
- `screenshots/` — the board, a detail view and a filtered view, as the judge sees them.

## Verified locally

Against the sealed snapshot (758 protocols, as of 2026-11-14):

- Board: **198 rows**, watchlist coverage **40/40**, ranks 1..N, implied values non-increasing.
- Rank 1: Steakhouse Financial at $444,825,740 implied (global median multiple 0.1689 from 144
  tokenised peers; its category, Risk Curators, has a single tokenised peer and falls back).
- Two consecutive runs of `main.ts` write byte-identical output, `dossier.json` included
  (1,313,376 bytes, its text 24,688 of the 65,536-byte cap, no file cut).
- Dashboard source totals 24,422 bytes, so the judge reads it whole; screenshots are
  332,162 / 323,391 / 310,069 bytes, each within the dimension caps.


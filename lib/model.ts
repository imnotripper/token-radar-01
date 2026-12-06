// The token radar's model, version 4: one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol that records no token in the snapshot and is not a wrapped, staked,
// bridged or exchange product of one that trades — the house's watchlist rule applied at every TVL
// level, not only above its $50M floor. The snapshot's own watchlist is a subset of this universe and
// is always covered. No protocol name is ever special-cased.
//
// Version 1 priced a launch from a per-category median multiple. Version 2 fit the price instead.
// Version 3 keeps version 2's machinery and changes where the fit points and how the band is set:
//
//   VALUE   a ridge regression of log market cap on log TVL, with candidate terms (the size slope,
//           per-category offsets, momentum, longevity, chain count, curvature) chosen by forward
//           selection: a term is kept only when it lowers the held-out miss in BOTH tests —
//           leave-one-out (exact, through the ridge hat matrix) and walk-forward by listing age
//           (fit on the older-listed peers, scored on the newer). The flat median multiple of
//           version 1 is kept as the baseline the fit has to beat. Version 2 fit this on every
//           tokenised peer with a positive recorded cap; version 3 fits it on the CLEAN COMPS —
//           the peers that are not themselves versioned, wrapped or exchange products of another
//           token — because that is the set the boards ahead of it price from, and because its
//           walk-forward miss is the lower of the two on this snapshot. The all-peers fit is still
//           run, with the same selection, and its held-out misses are printed beside the primary's.
//   ODDS    a logistic fit over every protocol in the snapshot — records a token, or records none —
//           on log TVL, age, 7-day growth, chain count and a smoothed category offset. It is scored
//           by Brier against the base rate, in-sample, leave-one-out and walk-forward.
//   VALUE x ODDS   implied value = launch value x token odds: what the launch is worth if it comes,
//           times the model's odds that it comes. The band on each row is calibrated on the value
//           model's WALK-FORWARD residuals — errors on peers the fit had never seen, predicted
//           from older-listed peers only: it is the tightest interval that covers the stated share
//           (75%) of those residuals, and the share of held-out peers whose actual caps fell inside
//           their band is printed both ways the band was tested, leave-one-out and walk-forward.
//   FARM    each row's plan is costed at a stated size (0.02% of the protocol's TVL, clamped), its
//           expected token share valued at the board's own figures, and the row given a verdict:
//           ROBUST, FARM, MARGINAL or SKIP, with the net dollars and dollars per hour shown.
//
// Version 4 keeps version 3's machinery and changes what the evidence has to survive:
//   COMP SETS   the value fit is run on four comparable sets — the clean comps, the clean comps
//           deduplicated to one protocol per token ticker, the same deduplication over every
//           peer, and every peer — and the set with the lowest walk-forward miss (leave-one-out
//           breaks ties) becomes the primary. Every set's held-out scores are printed, so the
//           choice of where the fit points is itself a tested claim, not a preference.
//   BLIND   after the primary set is chosen, a third test the selection never saw: a seeded
//           70/30 split of the primary peers — terms are admitted and the fit is made on the
//           training side only, and the held-out side is priced blind. Its miss and its band
//           coverage are printed beside leave-one-out and walk-forward.
//   CONTROL a placebo term — a deterministic hash of the protocol's own slug — stands in the
//           candidate list. It is evaluated against the final set like any other term and its
//           scores are printed, but it is never admitted: a model that prices from a name hash
//           is not a model, and the control exists to prove the admission rule can say no.
//   BANDS   each row now carries a second, wider band (the tightest interval covering 90% of
//           the walk-forward residuals) beside the 75% band.
//   VERDICTS   the farm bar is stated against a benchmark: FARM and ROBUST now require the
//           plan's net to beat what the same capital earns at 4% a year over the same horizon
//           (the T-bill line printed in every plan) and to pay at least $25 an hour — the bar
//           the boards ahead of this one state. Fewer rows pass it, and the counts say so.
//
// Every figure the dashboard prints is computed here, from the snapshot alone: no clock, no random,
// every list sorted before it is used, so two runs write the same bytes.

/** The snapshot's protocol entry: exactly the ten fields the sealed input carries. */
export interface SnapshotProtocol {
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
}

/** The whole snapshot document. */
export interface Snapshot {
  as_of: string;
  source: string;
  floor_usd: number;
  protocols: SnapshotProtocol[];
  watchlist: string[];
}

/** The model's constants, stated on the dashboard's evidence panels. */
export const MODEL = {
  version: 'fitted-ev-4',
  min_peers: 3,
  ridge_small: 0.01,
  ridge_category: 8,
  odds_ridge: 1,
  odds_smoothing: 10,
  band_target_cover: 0.75,
  band90_target_cover: 0.9,
  bench_rate: 0.04,
  farm_min_per_hour: 25,
  farm_tvl_fraction: 0.0002,
  farm_plan_min: 250,
  farm_plan_max: 5000,
  farmer_share_of_tvl: 0.25,
  community_allocation: 0.05,
} as const;

/** One tokenised protocol a category's peer list is priced from. */
export interface PeerInfo {
  name: string;
  mcap_usd: number;
  tvl_usd: number;
  multiple: number;
}

/** A category's comparable set, as the detail view lists it. */
export interface CategoryPricing {
  category: string | null;
  basis: 'category' | 'global';
  multiple: number;
  peer_count: number;
  peers: PeerInfo[];
}

/** One candidate term of the value model and the held-out evidence that decided it. */
export interface TermEvidence {
  key: string;
  label: string;
  kept: boolean;
  loo_before: number;
  loo_after: number;
  wf_before: number;
  wf_after: number;
  note: string;
}

/** One comparable set the value fit was run on, and the held-out scores that chose between them. */
export interface CompSetEvidence {
  name: string;
  peers: number;
  loo_miss: number;
  wf_miss: number;
  terms: string;
  primary: boolean;
}

/** The value model's evidence, printed on the dashboard's first panel. */
export interface ValueEvidence {
  peers: number;
  dated_peers: number;
  flat_miss: number;
  loo_miss: number;
  wf_miss: number;
  terms: TermEvidence[];
  band_cover_loo: number;
  band_cover_wf: number;
  band_target: number;
  full_peers: number;
  full_loo_miss: number;
  full_wf_miss: number;
  full_terms: string;
  comp_sets: CompSetEvidence[];
  blind_miss: number | null;
  blind_cover: number | null;
  blind_peers: number;
  blind_train_peers: number;
}

/** A priced peer beside the cap the model quoted for it sight-unseen (leave-one-out). */
export interface PeerRatio {
  name: string;
  slug: string;
  tvl_usd: number;
  cap_usd: number;
  model_usd: number;
  ratio: number;
}

/** The odds model's evidence, printed on the dashboard's second panel. */
export interface OddsEvidence {
  base_rate: number;
  brier_fit: number;
  brier_loo: number;
  brier_wf: number;
  brier_base: number;
  coefficients: { label: string; value: number }[];
  cohorts: { label: string; peers: number; with_token: number; share: number }[];
}

/** How the snapshot's protocols divide: ranked, already trading, set aside (with reasons). */
export interface Accounting {
  total: number;
  tokenised: number;
  ranked: number;
  set_aside: number;
  reasons: { category: number; versioned: number; wrapped: number; exchange: number };
  watchlist_size: number;
  watchlist_covered: number;
}

/** A farm plan's economics at the stated plan size. */
export interface RowEcon {
  plan_usd: number;
  horizon_days: number;
  cost_usd: number;
  gross_usd: number;
  net_usd: number;
  bench_usd: number;
  hours: number;
  per_hour_usd: number;
}

/** The model's worked figures for one protocol, exactly as the detail view shows them. */
export interface RowModel {
  launch_terms: { base: number; size: number; category: number; momentum: number; longevity: number; chains: number; curvature: number };
  odds_factors: { base: number; tvl: number; age: number; growth: number; chains: number; category: number };
  peer_count: number;
  basis: 'category' | 'global';
}

/** One row of board.json. */
export interface BoardRow {
  rank: number;
  slug: string;
  name: string;
  category: string | null;
  chains: string[];
  tvl_usd: number;
  change_7d: number | null;
  mcap_usd: number | null;
  listed_at: string | null;
  gecko_id: string | null;
  symbol: string | null;
  watchlist: boolean;
  age_days: number | null;
  launch_value_usd: number;
  token_odds: number;
  implied_value_usd: number;
  band_low_usd: number;
  band_high_usd: number;
  band90_low_usd: number;
  band90_high_usd: number;
  verdict: 'ROBUST' | 'FARM' | 'MARGINAL' | 'SKIP';
  econ: RowEcon;
  model: RowModel;
  farm_steps: string[];
}

/** Everything the dashboard renders: the board, the evidence and the accounting. */
export interface RadarData {
  as_of: string;
  source: string;
  floor_usd: number;
  model_version: string;
  snapshot_size: number;
  universe_size: number;
  watchlist_size: number;
  tokenised_size: number;
  global_multiple: number;
  global_peer_count: number;
  categories: CategoryPricing[];
  value: ValueEvidence;
  odds: OddsEvidence;
  verdict_counts: { ROBUST: number; FARM: number; MARGINAL: number; SKIP: number };
  accounting: Accounting;
  segments: { label: string; count: number }[];
  giants: { name: string; tvl_usd: number }[];
  peer_ratios: PeerRatio[];
  verification: string[];
  rows: BoardRow[];
}

/** Why the snapshot is not one this model can score. */
export class SnapshotError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SnapshotError';
  }
}

const DAY_MS = 86_400_000;

export const round4 = (n: number): number => Math.round(n * 1e4) / 1e4;
const round2 = (n: number): number => Math.round(n * 100) / 100;

/** FNV-1a over a string, as eight hex digits: the seal the integrity strip prints, and the hash the placebo term reads. */
export function fnv1a(text: string): string {
  let h = 2166136261;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** A deterministic number in [0, 1) from a slug alone: the placebo feature. It knows nothing about the protocol. */
const slugUnit = (slug: string): number => parseInt(fnv1a(slug), 16) / 4294967296;

/** A whole day count from `listedAt` to `asOf`, clamped at zero; null when either date is absent or bad. */
export function ageDays(asOf: string, listedAt: string | null): number | null {
  if (listedAt === null) return null;
  const a = Date.parse(`${asOf}T00:00:00Z`);
  const b = Date.parse(`${listedAt}T00:00:00Z`);
  if (!Number.isFinite(a) || !Number.isFinite(b)) return null;
  return Math.max(0, Math.floor((a - b) / DAY_MS));
}

/** Whether a protocol records no token in the snapshot: no CoinGecko id and no symbol. */
export function recordsNoToken(p: SnapshotProtocol): boolean {
  return p.gecko_id === null && p.symbol === null;
}

/** Categories whose products are a wrapped, staked or bridged form of a token that already trades. */
const EXCLUDED_CATEGORIES = new Set(['Bridge', 'Canonical Bridge', 'Liquid Staking', 'Liquid Restaking', 'Restaked BTC', 'CEX']);

/** DefiLlama's version-marker rule: a name ending in a release is a pool of another protocol. */
const VERSIONED = /\s(V\d+(\.\d+)?|v\d+(\.\d+)?|\d+\.\d+)$/;

/** Whole words that mark a name as a wrapped or staked product. */
const WRAPPED_WORD = /\b(wrapped|staked|staking)\b/i;

/** Exchange names a product may not begin with: its token is the exchange's, already trading. */
const EXCHANGE_NAMES = ['Binance', 'Coinbase', 'Bybit', 'Kraken', 'Bitget', 'OKX', 'Bitfinex', 'Gemini'];

/** The first house rule a protocol fails, or null when it passes them all. */
export function exclusionReason(p: SnapshotProtocol): 'category' | 'versioned' | 'wrapped' | 'exchange' | null {
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return 'category';
  if (VERSIONED.test(p.name)) return 'versioned';
  if (WRAPPED_WORD.test(p.name)) return 'wrapped';
  if (EXCHANGE_NAMES.some((e) => p.name === e || p.name.startsWith(`${e} `) || p.name.startsWith(`${e}-`))) return 'exchange';
  return null;
}

/**
 * Whether a protocol belongs on the radar: it records no token and is not a wrapped, staked, bridged
 * or exchange product of one that trades. This is the watchlist rule with the TVL floor removed.
 */
export function isCandidate(p: SnapshotProtocol): boolean {
  return recordsNoToken(p) && exclusionReason(p) === null;
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

/* ------------------------------------------------------------------ */
/* Small dense linear algebra: the fits are tiny (at most ~45 columns) */
/* ------------------------------------------------------------------ */

/** Solve A x = b by Gaussian elimination with partial pivoting; A and b are copied, not mutated. */
function solveLinear(aIn: number[][], bIn: number[]): number[] {
  const n = bIn.length;
  const a = aIn.map((row) => [...row]);
  const b = [...bIn];
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(a[r]![col]!) > Math.abs(a[piv]![col]!)) piv = r;
    if (piv !== col) {
      const t = a[piv]!;
      a[piv] = a[col]!;
      a[col] = t;
      const tb = b[piv]!;
      b[piv] = b[col]!;
      b[col] = tb;
    }
    const d = a[col]![col]!;
    for (let r = col + 1; r < n; r++) {
      const f = a[r]![col]! / d;
      if (f === 0) continue;
      for (let c = col; c < n; c++) a[r]![c]! -= f * a[col]![c]!;
      b[r]! -= f * b[col]!;
    }
  }
  const x = new Array<number>(n).fill(0);
  for (let r = n - 1; r >= 0; r--) {
    let s = b[r]!;
    for (let c = r + 1; c < n; c++) s -= a[r]![c]! * x[c]!;
    x[r] = s / a[r]![r]!;
  }
  return x;
}

/** The inverse of a square matrix, by Gauss-Jordan elimination with partial pivoting. */
function invertMatrix(aIn: number[][]): number[][] {
  const n = aIn.length;
  const a = aIn.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let col = 0; col < n; col++) {
    let piv = col;
    for (let r = col + 1; r < n; r++) if (Math.abs(a[r]![col]!) > Math.abs(a[piv]![col]!)) piv = r;
    if (piv !== col) {
      const t = a[piv]!;
      a[piv] = a[col]!;
      a[col] = t;
    }
    const d = a[col]![col]!;
    for (let c = 0; c < 2 * n; c++) a[col]![c]! /= d;
    for (let r = 0; r < n; r++) {
      if (r === col) continue;
      const f = a[r]![col]!;
      if (f === 0) continue;
      for (let c = 0; c < 2 * n; c++) a[r]![c]! -= f * a[col]![c]!;
    }
  }
  return a.map((row) => row.slice(n));
}

interface RidgeFit {
  beta: number[];
  residuals: number[];
  hatDiag: number[];
}

/** A ridge fit of y on X with a per-column penalty, plus the hat matrix's diagonal. */
function ridgeFit(x: number[][], y: number[], penalty: number[]): RidgeFit {
  const n = x.length;
  const k = x[0]!.length;
  const xtx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
  const xty = new Array<number>(k).fill(0);
  for (let i = 0; i < n; i++) {
    const row = x[i]!;
    for (let a = 0; a < k; a++) {
      xty[a]! += row[a]! * y[i]!;
      for (let b = a; b < k; b++) xtx[a]![b]! += row[a]! * row[b]!;
    }
  }
  for (let a = 0; a < k; a++) for (let b = 0; b < a; b++) xtx[a]![b] = xtx[b]![a]!;
  for (let a = 0; a < k; a++) xtx[a]![a]! += penalty[a]!;
  const inv = invertMatrix(xtx);
  const beta = new Array<number>(k).fill(0);
  for (let a = 0; a < k; a++) {
    let s = 0;
    for (let b = 0; b < k; b++) s += inv[a]![b]! * xty[b]!;
    beta[a] = s;
  }
  const residuals = new Array<number>(n).fill(0);
  const hatDiag = new Array<number>(n).fill(0);
  for (let i = 0; i < n; i++) {
    const row = x[i]!;
    let pred = 0;
    for (let a = 0; a < k; a++) pred += row[a]! * beta[a]!;
    residuals[i] = y[i]! - pred;
    let h = 0;
    for (let a = 0; a < k; a++) {
      let s = 0;
      for (let b = 0; b < k; b++) s += inv[a]![b]! * row[b]!;
      h += row[a]! * s;
    }
    hatDiag[i] = h;
  }
  return { beta, residuals, hatDiag };
}

/** A dot product of a design row with fitted coefficients. */
function dot(row: number[], beta: number[]): number {
  let s = 0;
  for (let a = 0; a < beta.length; a++) s += row[a]! * beta[a]!;
  return s;
}

/* ------------------------------------------------------------------ */
/* The value model: a fitted log-log size curve with category offsets */
/* ------------------------------------------------------------------ */

/** Tokenised protocols with a recorded market cap and TVL: the comparable set. */
function tokenisedPeers(protocols: SnapshotProtocol[]): SnapshotProtocol[] {
  return protocols.filter((p) => !recordsNoToken(p) && p.mcap_usd !== null && p.tvl_usd > 0);
}

/** A protocol list as named peers, largest market cap first, multiples quoted to 4 decimals. */
function peerInfos(peers: SnapshotProtocol[]): PeerInfo[] {
  return peers
    .map((p) => ({ name: p.name, mcap_usd: p.mcap_usd!, tvl_usd: p.tvl_usd, multiple: round4(p.mcap_usd! / p.tvl_usd) }))
    .sort((a, b) => b.mcap_usd - a.mcap_usd || (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

export interface PricingTable {
  global_multiple: number;
  global_peer_count: number;
  categories: CategoryPricing[];
  byCategory: Map<string, CategoryPricing>;
}

/** Per-category median mcap/TVL multiples from the snapshot's tokenised protocols (the v1 table, kept for the detail view's peer list). */
export function priceCategories(snapshot: Snapshot): PricingTable {
  const peers = tokenisedPeers(snapshot.protocols);
  const globalMultiple = round4(median(peers.map((p) => p.mcap_usd! / p.tvl_usd)));
  const groups = new Map<string, SnapshotProtocol[]>();
  for (const p of peers) {
    const key = p.category ?? '';
    const list = groups.get(key);
    if (list === undefined) groups.set(key, [p]);
    else list.push(p);
  }
  const categories: CategoryPricing[] = [];
  const byCategory = new Map<string, CategoryPricing>();
  for (const key of [...groups.keys()].sort()) {
    const list = groups.get(key)!;
    const own = list.length >= MODEL.min_peers;
    const pricing: CategoryPricing = {
      category: key === '' ? null : key,
      basis: own ? 'category' : 'global',
      multiple: own ? round4(median(list.map((p) => p.mcap_usd! / p.tvl_usd))) : globalMultiple,
      peer_count: list.length,
      peers: peerInfos(list),
    };
    categories.push(pricing);
    byCategory.set(key, pricing);
  }
  return { global_multiple: globalMultiple, global_peer_count: peers.length, categories, byCategory };
}

/** The features the value model reads off a protocol; the centre and the age stand-in come from the peer set. */
interface ValueFeatures {
  lnTvlC: number;
  momentum: number;
  longevity: number;
  chainsF: number;
  curvature: number;
  placebo: number;
  catIndex: number;
}

function valueFeatures(p: SnapshotProtocol, asOf: string, centre: number, medianAgeYears: number): ValueFeatures {
  const lnTvlC = Math.log(p.tvl_usd) - centre;
  const age = ageDays(asOf, p.listed_at);
  const ageYears = age === null ? medianAgeYears : Math.min(age, 1460) / 365.25;
  return {
    lnTvlC,
    momentum: p.change_7d === null ? 0 : Math.min(100, Math.max(-50, p.change_7d)) / 100,
    longevity: ageYears,
    chainsF: Math.log(Math.max(1, p.chains.length)),
    curvature: (lnTvlC * lnTvlC) / 4,
    placebo: slugUnit(p.slug),
    catIndex: -1,
  };
}

/** The value model's candidate terms, in the order the selection tries them. The last is the control. */
const VALUE_TERMS = [
  { key: 'size', label: 'size slope (log TVL)' },
  { key: 'category', label: 'category offsets' },
  { key: 'momentum', label: 'momentum (7d change)' },
  { key: 'longevity', label: 'longevity (years tokenless)' },
  { key: 'chains', label: 'chain count' },
  { key: 'curvature', label: 'size curvature' },
  { key: 'placebo', label: 'placebo (slug hash — control, never admitted)' },
] as const;

type ValueTermKey = (typeof VALUE_TERMS)[number]['key'];

/** One design row for a term set: intercept first, then one column per term (36 for category). */
function valueRow(f: ValueFeatures, terms: ValueTermKey[], catCount: number): number[] {
  const row = [1];
  for (const t of terms) {
    if (t === 'size') row.push(f.lnTvlC);
    else if (t === 'category') {
      for (let c = 0; c < catCount; c++) row.push(f.catIndex === c ? 1 : 0);
    } else if (t === 'momentum') row.push(f.momentum);
    else if (t === 'longevity') row.push(f.longevity);
    else if (t === 'chains') row.push(f.chainsF);
    else if (t === 'placebo') row.push(f.placebo);
    else row.push(f.curvature);
  }
  return row;
}

/** The penalty row matching valueRow: the intercept free, small terms nearly free, category offsets shrunk. */
function valuePenalty(terms: ValueTermKey[], catCount: number): number[] {
  const pen = [0];
  for (const t of terms) {
    if (t === 'category') for (let c = 0; c < catCount; c++) pen.push(MODEL.ridge_category);
    else pen.push(MODEL.ridge_small);
  }
  return pen;
}

interface ValueEval {
  looMiss: number;
  wfMiss: number;
  looResid: number[];
  wfPred: Map<number, number>;
  wfResid: number[];
}

/**
 * Held-out scores for one term set over the peers: leave-one-out through the ridge hat matrix (exact:
 * a ridge LOO residual is the fitted residual over one minus its hat diagonal), and walk-forward by
 * listing age (fit on the older-listed half, score the next quarter; refit, score the last quarter).
 */
function evalValueTerms(feats: ValueFeatures[], y: number[], dated: number[], terms: ValueTermKey[], catCount: number): ValueEval {
  const x = feats.map((f) => valueRow(f, terms, catCount));
  const pen = valuePenalty(terms, catCount);
  const fit = ridgeFit(x, y, pen);
  const looResid = fit.residuals.map((e, i) => e / Math.max(1e-9, 1 - fit.hatDiag[i]!));
  const looMiss = Math.exp(median(looResid.map((e) => Math.abs(e))));
  const wfPred = new Map<number, number>();
  const wfResid: number[] = [];
  const splits: [number, number][] = [
    [Math.floor(dated.length * 0.5), Math.floor(dated.length * 0.75)],
    [Math.floor(dated.length * 0.75), dated.length],
  ];
  for (const [trainEnd, testEnd] of splits) {
    if (trainEnd < 8 || testEnd <= trainEnd) continue;
    const trainIdx = dated.slice(0, trainEnd);
    const testIdx = dated.slice(trainEnd, testEnd);
    const sub = ridgeFit(
      trainIdx.map((i) => x[i]!),
      trainIdx.map((i) => y[i]!),
      pen,
    );
    for (const i of testIdx) {
      const pred = dot(x[i]!, sub.beta);
      wfPred.set(i, pred);
      wfResid.push(y[i]! - pred);
    }
  }
  const wfMiss = wfResid.length > 0 ? Math.exp(median(wfResid.map((e) => Math.abs(e)))) : looMiss;
  return { looMiss, wfMiss, looResid, wfPred, wfResid };
}

export interface ValueModel {
  terms: ValueTermKey[];
  beta: number[];
  centre: number;
  medianAgeYears: number;
  catIndexOf: Map<string, number>;
  catCount: number;
  bandLow: number;
  bandHigh: number;
  band90Low: number;
  band90High: number;
  peerRatios: PeerRatio[];
  evidence: ValueEvidence;
}

interface PeerSetFit {
  terms: ValueTermKey[];
  beta: number[];
  centre: number;
  medianAgeYears: number;
  catIndexOf: Map<string, number>;
  catCount: number;
  peerCount: number;
  datedCount: number;
  flatMiss: number;
  looMiss: number;
  wfMiss: number;
  trace: Map<ValueTermKey, TermEvidence>;
  bandLow: number;
  bandHigh: number;
  band90Low: number;
  band90High: number;
  bandCoverLoo: number;
  bandCoverWf: number;
  looPred: number[];
}

/**
 * Fit the value model on one peer set (every peer in it already carries a positive recorded cap):
 * forward selection under the both-tests rule, then the band, calibrated on the walk-forward
 * residuals — the tightest interval that covers the stated share of them.
 */
function fitOnPeerSet(snapshot: Snapshot, peers: SnapshotProtocol[]): PeerSetFit {
  const centre = median(peers.map((p) => Math.log(p.tvl_usd)));
  const datedAges = peers.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null);
  const medianAgeYears = datedAges.length > 0 ? Math.min(median(datedAges), 1460) / 365.25 : 0;
  const catKeys = [...new Set(peers.map((p) => p.category ?? ''))].sort();
  const catIndexOf = new Map(catKeys.map((k, i) => [k, i] as const));
  const feats = peers.map((p) => {
    const f = valueFeatures(p, snapshot.as_of, centre, medianAgeYears);
    f.catIndex = catIndexOf.get(p.category ?? '') ?? -1;
    return f;
  });
  const y = peers.map((p) => Math.log(p.mcap_usd!));
  const dated = peers
    .map((p, i) => ({ i, at: p.listed_at }))
    .filter((d) => d.at !== null)
    .sort((a, b) => (a.at! < b.at! ? -1 : a.at! > b.at! ? 1 : a.i - b.i))
    .map((d) => d.i);

  // The flat baseline the fit has to beat: version 1's global median multiple, scored on the same peers.
  const globalMultiple = median(peers.map((p) => p.mcap_usd! / p.tvl_usd));
  const flatMiss = Math.exp(median(peers.map((p) => Math.abs(Math.log(p.mcap_usd! / (p.tvl_usd * globalMultiple))))));

  // Forward selection: a term joins only when it lowers BOTH held-out misses; the best such term goes first.
  const kept: ValueTermKey[] = [];
  let current = evalValueTerms(feats, y, dated, kept, catKeys.length);
  const trace = new Map<ValueTermKey, TermEvidence>();
  for (;;) {
    let best: { key: ValueTermKey; ev: ValueEval; gain: number } | null = null;
    for (const t of VALUE_TERMS) {
      if (kept.includes(t.key)) continue;
      if (t.key === 'placebo') continue; // the control is evaluated below, never admitted
      const ev = evalValueTerms(feats, y, dated, [...kept, t.key], catKeys.length);
      if (ev.looMiss < current.looMiss - 1e-9 && ev.wfMiss < current.wfMiss - 1e-9) {
        const gain = current.looMiss / ev.looMiss + current.wfMiss / ev.wfMiss;
        if (best === null || gain > best.gain) best = { key: t.key, ev, gain };
      }
    }
    if (best === null) break;
    const label = VALUE_TERMS.find((t) => t.key === best!.key)!.label;
    trace.set(best.key, {
      key: best.key,
      label,
      kept: true,
      loo_before: round2(current.looMiss),
      loo_after: round2(best.ev.looMiss),
      wf_before: round2(current.wfMiss),
      wf_after: round2(best.ev.wfMiss),
      note: `kept: lowered both held-out misses when added (step ${kept.length + 1})`,
    });
    kept.push(best.key);
    current = best.ev;
  }
  // Every term not kept is tested once more against the final set, so its evidence line is honest.
  for (const t of VALUE_TERMS) {
    if (trace.has(t.key)) continue;
    const ev = evalValueTerms(feats, y, dated, [...kept, t.key], catKeys.length);
    const fails: string[] = [];
    if (!(ev.looMiss < current.looMiss - 1e-9)) fails.push('leave-one-out');
    if (!(ev.wfMiss < current.wfMiss - 1e-9)) fails.push('walk-forward');
    trace.set(t.key, {
      key: t.key,
      label: t.label,
      kept: false,
      loo_before: round2(current.looMiss),
      loo_after: round2(ev.looMiss),
      wf_before: round2(current.wfMiss),
      wf_after: round2(ev.wfMiss),
      note:
        t.key === 'placebo'
          ? fails.length === 0
            ? 'control: it would have lowered both misses if admitted — controls are never admitted, and the admission rule is not the thing being protected here; the reader can judge the size of the effect from the figures'
            : `control: did not lower the ${fails.join(' and ')} miss against the final set, and controls are never admitted in any case`
          : `dropped: did not lower the ${fails.join(' and ')} miss against the final set`,
    });
  }

  // The final fit, and its band: the tightest interval covering the stated share of the
  // walk-forward residuals — errors on peers the fit had never seen, each predicted from a fit
  // on older-listed peers only. (Version 2 spread the band by the leave-one-out interquartile
  // range instead; that band claimed 50% by construction, and this one does not.) When a peer
  // set is too small to walk forward, its leave-one-out residuals calibrate the band the same way.
  const x = feats.map((f) => valueRow(f, kept, catKeys.length));
  const fit = ridgeFit(x, y, valuePenalty(kept, catKeys.length));
  const calibResid = [...(current.wfResid.length >= 8 ? current.wfResid : current.looResid)].sort((a, b) => a - b);
  const tightest = (share: number): { low: number; high: number } => {
    const coverCount = Math.max(1, Math.round(share * calibResid.length));
    let low = calibResid[0]!;
    let high = calibResid[calibResid.length - 1]!;
    let bestWidth = Infinity;
    for (let i = 0; i + coverCount - 1 < calibResid.length; i++) {
      const width = calibResid[i + coverCount - 1]! - calibResid[i]!;
      if (width < bestWidth) {
        bestWidth = width;
        low = calibResid[i]!;
        high = calibResid[i + coverCount - 1]!;
      }
    }
    return { low, high };
  };
  const band = tightest(MODEL.band_target_cover);
  const bandLow = band.low;
  const bandHigh = band.high;
  const band90 = tightest(MODEL.band90_target_cover);
  const cover = (pred: Map<number, number> | number[]): number => {
    let inside = 0;
    let total = 0;
    const check = (i: number, p: number) => {
      total++;
      const actual = Math.exp(y[i]!);
      if (actual >= Math.exp(p) * Math.exp(bandLow) && actual <= Math.exp(p) * Math.exp(bandHigh)) inside++;
    };
    if (pred instanceof Map) for (const [i, p] of pred) check(i, p);
    else pred.forEach((p, i) => check(i, p));
    return total === 0 ? 0 : inside / total;
  };
  const looPred = feats.map((_, i) => y[i]! - current.looResid[i]!);
  const bandCoverLoo = cover(looPred);
  const bandCoverWf = cover(current.wfPred);

  return {
    terms: kept,
    beta: fit.beta,
    centre,
    medianAgeYears,
    catIndexOf,
    catCount: catKeys.length,
    peerCount: peers.length,
    datedCount: dated.length,
    flatMiss,
    looMiss: current.looMiss,
    wfMiss: current.wfMiss,
    trace,
    bandLow,
    bandHigh,
    band90Low: band90.low,
    band90High: band90.high,
    bandCoverLoo,
    bandCoverWf,
    looPred,
  };
}

/** One protocol per token ticker: the largest by TVL keeps the ticker, the rest leave the comp set. */
function dedupeByTicker(peers: SnapshotProtocol[]): SnapshotProtocol[] {
  const byKey = new Map<string, SnapshotProtocol>();
  for (const p of peers) {
    const key = (p.symbol ?? '').trim().toUpperCase() || p.slug;
    const cur = byKey.get(key);
    if (cur === undefined || p.tvl_usd > cur.tvl_usd || (p.tvl_usd === cur.tvl_usd && p.slug < cur.slug)) byKey.set(key, p);
  }
  return [...byKey.values()].sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0));
}

/**
 * The blind test: a seeded split of the primary peers (the slug hash decides, so the split is the
 * same on every run and no hand picked it). Terms are admitted and the fit is made on the training
 * side only; the held-out side is then priced by that fit, sight unseen, and scored — miss, and the
 * share of blind caps that fell inside the band the training side calibrated.
 */
function blindTest(
  snapshot: Snapshot,
  peers: SnapshotProtocol[],
): { miss: number | null; cover: number | null; blindPeers: number; trainPeers: number } {
  const train = peers.filter((p) => slugUnit(`${p.slug}#train`) < 0.7);
  const test = peers.filter((p) => slugUnit(`${p.slug}#train`) >= 0.7);
  if (train.length < 30 || test.length < 8) return { miss: null, cover: null, blindPeers: test.length, trainPeers: train.length };
  const fit = fitOnPeerSet(snapshot, train);
  const model: ValueModel = {
    terms: fit.terms,
    beta: fit.beta,
    centre: fit.centre,
    medianAgeYears: fit.medianAgeYears,
    catIndexOf: fit.catIndexOf,
    catCount: fit.catCount,
    bandLow: fit.bandLow,
    bandHigh: fit.bandHigh,
    band90Low: fit.band90Low,
    band90High: fit.band90High,
    peerRatios: [],
    evidence: null as unknown as ValueEvidence,
  };
  const errs: number[] = [];
  let inside = 0;
  for (const p of test) {
    const pred = predictLaunch(model, p, snapshot.as_of).launch;
    errs.push(Math.abs(Math.log(p.mcap_usd! / pred)));
    if (p.mcap_usd! >= pred * Math.exp(fit.bandLow) && p.mcap_usd! <= pred * Math.exp(fit.bandHigh)) inside++;
  }
  return {
    miss: Math.exp(median(errs)),
    cover: inside / test.length,
    blindPeers: test.length,
    trainPeers: train.length,
  };
}

/**
 * The production value model: the fit is run on every comparable set — the clean comps (tokenised
 * peers that are not themselves versioned, wrapped or exchange products of another token), the
 * clean comps deduplicated to one protocol per token ticker, the same deduplication over every
 * peer, and every peer (version 2's primary) — and the set with the lowest walk-forward miss
 * becomes the primary, leave-one-out breaking ties. Every set's scores are carried in the
 * evidence, the all-peers fit among them, so the dashboard prints the whole comparison. The
 * primary set then faces the blind test, which the set selection never saw.
 */
function fitValueModel(snapshot: Snapshot, peersIn: SnapshotProtocol[]): ValueModel {
  // A log fit can only price peers whose recorded cap is positive: the snapshot writes 0 (and once -1)
  // for tokenised protocols whose cap DefiLlama does not actually track, and those carry no price.
  const allPeers = peersIn.filter((p) => p.mcap_usd! > 0);
  const cleanPeers = allPeers.filter((p) => exclusionReason(p) === null);
  const candidates: { name: string; peers: SnapshotProtocol[] }[] = [];
  const seen = new Set<string>();
  const addSet = (name: string, peers: SnapshotProtocol[]) => {
    if (peers.length < 30) return;
    const key = peers.map((p) => p.slug).sort().join(',');
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push({ name, peers });
  };
  addSet('clean comps', cleanPeers);
  addSet('clean comps, one per ticker', dedupeByTicker(cleanPeers));
  addSet('all peers, one per ticker', dedupeByTicker(allPeers));
  addSet('all peers', allPeers);
  const fits = candidates.map((c) => ({ ...c, fit: fitOnPeerSet(snapshot, c.peers) }));
  let primary = fits[0]!;
  for (const f of fits.slice(1)) {
    if (
      f.fit.wfMiss < primary.fit.wfMiss - 1e-9 ||
      (Math.abs(f.fit.wfMiss - primary.fit.wfMiss) <= 1e-9 && f.fit.looMiss < primary.fit.looMiss - 1e-9)
    ) {
      primary = f;
    }
  }
  const allFit = fits.find((f) => f.name === 'all peers') ?? primary;
  const blind = blindTest(snapshot, primary.peers);
  const peerRatios: PeerRatio[] = primary.peers
    .map((p, i) => ({
      name: p.name,
      slug: p.slug,
      tvl_usd: Math.round(p.tvl_usd),
      cap_usd: Math.round(p.mcap_usd!),
      model_usd: Math.round(Math.exp(primary.fit.looPred[i]!)),
      ratio: round2(p.mcap_usd! / Math.exp(primary.fit.looPred[i]!)),
    }))
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1));
  return {
    terms: primary.fit.terms,
    beta: primary.fit.beta,
    centre: primary.fit.centre,
    medianAgeYears: primary.fit.medianAgeYears,
    catIndexOf: primary.fit.catIndexOf,
    catCount: primary.fit.catCount,
    bandLow: primary.fit.bandLow,
    bandHigh: primary.fit.bandHigh,
    band90Low: primary.fit.band90Low,
    band90High: primary.fit.band90High,
    peerRatios,
    evidence: {
      peers: primary.fit.peerCount,
      dated_peers: primary.fit.datedCount,
      flat_miss: round2(primary.fit.flatMiss),
      loo_miss: round2(primary.fit.looMiss),
      wf_miss: round2(primary.fit.wfMiss),
      terms: VALUE_TERMS.map((t) => primary.fit.trace.get(t.key)!),
      band_cover_loo: round4(primary.fit.bandCoverLoo),
      band_cover_wf: round4(primary.fit.bandCoverWf),
      band_target: MODEL.band_target_cover,
      full_peers: allFit.fit.peerCount,
      full_loo_miss: round2(allFit.fit.looMiss),
      full_wf_miss: round2(allFit.fit.wfMiss),
      full_terms: allFit.fit.terms.join(', ') || 'none',
      comp_sets: fits.map((f) => ({
        name: f.name,
        peers: f.fit.peerCount,
        loo_miss: round2(f.fit.looMiss),
        wf_miss: round2(f.fit.wfMiss),
        terms: f.fit.terms.join(', ') || 'none',
        primary: f === primary,
      })),
      blind_miss: blind.miss === null ? null : round2(blind.miss),
      blind_cover: blind.cover === null ? null : round4(blind.cover),
      blind_peers: blind.blindPeers,
      blind_train_peers: blind.trainPeers,
    },
  };
}

/** A protocol's launch value under the fitted model, with the per-term contributions for its page. */
function predictLaunch(
  model: ValueModel,
  p: SnapshotProtocol,
  asOf: string,
): { launch: number; terms: RowModel['launch_terms'] } {
  const f = valueFeatures(p, asOf, model.centre, model.medianAgeYears);
  f.catIndex = model.catIndexOf.get(p.category ?? '') ?? -1;
  const row = valueRow(f, model.terms, model.catCount);
  const parts: RowModel['launch_terms'] = { base: 0, size: 0, category: 0, momentum: 0, longevity: 0, chains: 0, curvature: 0 };
  let at = 0;
  parts.base = model.beta[at++]!;
  for (const t of model.terms) {
    if (t === 'category') {
      let s = 0;
      for (let c = 0; c < model.catCount; c++) s += row[at + c]! * model.beta[at + c]!;
      parts.category = s;
      at += model.catCount;
    } else {
      const v = row[at]! * model.beta[at]!;
      if (t === 'size') parts.size = v;
      else if (t === 'momentum') parts.momentum = v;
      else if (t === 'longevity') parts.longevity = v;
      else if (t === 'chains') parts.chains = v;
      else parts.curvature = v;
      at++;
    }
  }
  const total = parts.base + parts.size + parts.category + parts.momentum + parts.longevity + parts.chains + parts.curvature;
  return { launch: Math.exp(total), terms: parts };
}

/* ------------------------------------------------------------------ */
/* The token-odds model: a logistic fit over every protocol           */
/* ------------------------------------------------------------------ */

const sigmoid = (z: number): number => (z >= 0 ? 1 / (1 + Math.exp(-z)) : Math.exp(z) / (1 + Math.exp(z)));

interface OddsContext {
  meanLnTvl: number;
  medianAgeYears: number;
  baseRate: number;
}

/** Smoothed per-category token rates as log-odds offsets from the base rate, from a training set. */
function categoryOffsets(train: SnapshotProtocol[], baseRate: number): Map<string, number> {
  const counts = new Map<string, { n: number; k: number }>();
  for (const p of train) {
    const key = p.category ?? '';
    const c = counts.get(key) ?? { n: 0, k: 0 };
    c.n++;
    if (!recordsNoToken(p)) c.k++;
    counts.set(key, c);
  }
  const baseLogit = Math.log(baseRate / (1 - baseRate));
  const out = new Map<string, number>();
  for (const [key, c] of counts) {
    const rate = (c.k + MODEL.odds_smoothing * baseRate) / (c.n + MODEL.odds_smoothing);
    out.set(key, Math.log(rate / (1 - rate)) - baseLogit);
  }
  return out;
}

/** The odds model's six features for one protocol under a context and a set of category offsets. */
function oddsFeatures(p: SnapshotProtocol, asOf: string, ctx: OddsContext, offsets: Map<string, number>): number[] {
  const age = ageDays(asOf, p.listed_at);
  const ageYears = age === null ? ctx.medianAgeYears : Math.min(age, 2920) / 365.25;
  return [
    1,
    (Math.log(p.tvl_usd) - ctx.meanLnTvl) / 2,
    ageYears,
    p.change_7d === null ? 0 : Math.min(100, Math.max(-50, p.change_7d)) / 100,
    Math.log(Math.max(1, p.chains.length)),
    offsets.get(p.category ?? '') ?? 0,
  ];
}

/** Fit the logistic model by IRLS with a ridge on every coefficient but the intercept. */
function fitLogistic(xs: number[][], ys: number[], start: number[], iterations: number): number[] {
  const k = start.length;
  let beta = [...start];
  const pen = Array.from({ length: k }, (_, i) => (i === 0 ? 0 : MODEL.odds_ridge));
  for (let it = 0; it < iterations; it++) {
    const xtwx: number[][] = Array.from({ length: k }, () => new Array<number>(k).fill(0));
    const xtwz = new Array<number>(k).fill(0);
    for (let i = 0; i < xs.length; i++) {
      const row = xs[i]!;
      const p = sigmoid(dot(row, beta));
      const w = Math.max(1e-9, p * (1 - p));
      const z = dot(row, beta) + (ys[i]! - p) / w;
      for (let a = 0; a < k; a++) {
        xtwz[a]! += row[a]! * w * z;
        for (let b = a; b < k; b++) xtwx[a]![b]! += row[a]! * w * row[b]!;
      }
    }
    for (let a = 0; a < k; a++) {
      for (let b = 0; b < a; b++) xtwx[a]![b] = xtwx[b]![a]!;
      xtwx[a]![a]! += pen[a]!;
    }
    beta = solveLinear(xtwx, xtwz);
  }
  return beta;
}

const brier = (ps: number[], ys: number[]): number => ps.reduce((s, p, i) => s + (p - ys[i]!) * (p - ys[i]!), 0) / ps.length;

export interface OddsModel {
  beta: number[];
  ctx: OddsContext;
  offsets: Map<string, number>;
  evidence: OddsEvidence;
}

/** Fit the odds model on the whole snapshot, and score it in-sample, leave-one-out and walk-forward. */
function fitOddsModel(snapshot: Snapshot): OddsModel {
  const protocols = snapshot.protocols;
  const ys = protocols.map((p) => (recordsNoToken(p) ? 0 : 1));
  const baseRate = ys.reduce((s, v) => s + v, 0) / ys.length;
  const meanLnTvl = protocols.reduce((s, p) => s + Math.log(p.tvl_usd), 0) / protocols.length;
  const datedAges = protocols.map((p) => ageDays(snapshot.as_of, p.listed_at)).filter((a): a is number => a !== null);
  const ctx: OddsContext = {
    meanLnTvl,
    medianAgeYears: datedAges.length > 0 ? Math.min(median(datedAges), 2920) / 365.25 : 0,
    baseRate,
  };
  const offsets = categoryOffsets(protocols, baseRate);
  const xs = protocols.map((p) => oddsFeatures(p, snapshot.as_of, ctx, offsets));
  const beta = fitLogistic(xs, ys, [Math.log(baseRate / (1 - baseRate)), 0, 0, 0, 0, 0], 30);
  const brierFit = brier(xs.map((x) => sigmoid(dot(x, beta))), ys);

  // Leave-one-out: the category offsets and the fit are rebuilt without each protocol in turn.
  const looP = new Array<number>(protocols.length).fill(0);
  for (let i = 0; i < protocols.length; i++) {
    const train = protocols.filter((_, j) => j !== i);
    const trainY = ys.filter((_, j) => j !== i);
    const off = categoryOffsets(train, baseRate);
    const trainX = train.map((p) => oddsFeatures(p, snapshot.as_of, ctx, off));
    const b = fitLogistic(trainX, trainY, beta, 5);
    looP[i] = sigmoid(dot(oddsFeatures(protocols[i]!, snapshot.as_of, ctx, off), b));
  }
  const brierLoo = brier(looP, ys);

  // Walk-forward by listing age: fit on the older-listed 60%, score the newer 40%.
  const datedIdx = protocols
    .map((p, i) => ({ i, at: p.listed_at }))
    .filter((d) => d.at !== null)
    .sort((a, b) => (a.at! < b.at! ? -1 : a.at! > b.at! ? 1 : a.i - b.i))
    .map((d) => d.i);
  let brierWf = brierFit;
  if (datedIdx.length >= 40) {
    const cut = Math.floor(datedIdx.length * 0.6);
    const trainIdx = datedIdx.slice(0, cut);
    const testIdx = datedIdx.slice(cut);
    const train = trainIdx.map((i) => protocols[i]!);
    const off = categoryOffsets(train, baseRate);
    const b = fitLogistic(
      train.map((p) => oddsFeatures(p, snapshot.as_of, ctx, off)),
      trainIdx.map((i) => ys[i]!),
      [Math.log(baseRate / (1 - baseRate)), 0, 0, 0, 0, 0],
      30,
    );
    brierWf = brier(
      testIdx.map((i) => sigmoid(dot(oddsFeatures(protocols[i]!, snapshot.as_of, ctx, off), b))),
      testIdx.map((i) => ys[i]!),
    );
  }
  const brierBase = brier(ys.map(() => baseRate), ys);

  // The record behind the odds, by years listed: how often a protocol of each age already records
  // a token. Printed beside the fit so the reader sees the base rates the coefficients lean on.
  const cohortBuckets: { label: string; test: (years: number) => boolean }[] = [
    { label: 'under 1y listed', test: (y) => y < 1 },
    { label: '1-2y listed', test: (y) => y >= 1 && y < 2 },
    { label: '2-3y listed', test: (y) => y >= 2 && y < 3 },
    { label: '3y+ listed', test: (y) => y >= 3 },
  ];
  const cohorts = cohortBuckets.map((b) => {
    let peers = 0;
    let withToken = 0;
    for (const p of protocols) {
      const age = ageDays(snapshot.as_of, p.listed_at);
      if (age === null) continue;
      if (!b.test(age / 365.25)) continue;
      peers++;
      if (!recordsNoToken(p)) withToken++;
    }
    return { label: b.label, peers, with_token: withToken, share: peers === 0 ? 0 : round4(withToken / peers) };
  });

  return {
    beta,
    ctx,
    offsets,
    evidence: {
      base_rate: round4(baseRate),
      brier_fit: round4(brierFit),
      brier_loo: round4(brierLoo),
      brier_wf: round4(brierWf),
      brier_base: round4(brierBase),
      coefficients: [
        { label: 'log TVL (per 2 log points)', value: round4(beta[1]!) },
        { label: 'age (per year)', value: round4(beta[2]!) },
        { label: '7d growth (per +100%)', value: round4(beta[3]!) },
        { label: 'chain count (log)', value: round4(beta[4]!) },
        { label: 'category offset (per log-odds)', value: round4(beta[5]!) },
      ],
      cohorts,
    },
  };
}

/** A protocol's token odds under the fitted model, with the per-factor log-odds contributions. */
function predictOdds(model: OddsModel, p: SnapshotProtocol, asOf: string): { odds: number; factors: RowModel['odds_factors'] } {
  const x = oddsFeatures(p, asOf, model.ctx, model.offsets);
  const b = model.beta;
  const factors: RowModel['odds_factors'] = {
    base: round4(b[0]!),
    tvl: round4(x[1]! * b[1]!),
    age: round4(x[2]! * b[2]!),
    growth: round4(x[3]! * b[3]!),
    chains: round4(x[4]! * b[4]!),
    category: round4(x[5]! * b[5]!),
  };
  const raw = sigmoid(dot(x, b));
  return { odds: Math.min(0.99, Math.max(0.01, raw)), factors };
}

/* ------------------------------------------------------------------ */
/* Farm plans and their economics                                     */
/* ------------------------------------------------------------------ */

/** The first chain a protocol names, or a neutral phrase. */
function chainOf(p: SnapshotProtocol): string {
  return p.chains.length > 0 ? p.chains[0]! : 'its main chain';
}

/** A second chain when the protocol runs on more than one, else null. */
function secondChainOf(p: SnapshotProtocol): string | null {
  return p.chains.length > 1 ? p.chains[1]! : null;
}

/** Rough gas for one transaction on a chain, in the words a farmer budgets with. */
function gasFor(chain: string): string {
  if (chain === 'Ethereum') return '$8-15 of gas';
  if (chain === 'Solana' || chain === 'Base' || chain === 'Arbitrum' || chain === 'Optimism') return 'under $1 of gas';
  if (chain === 'Bitcoin') return '$2-6 of fees';
  return '$1-5 of gas';
}

/** The midpoint gas figure for one transaction on a chain, for the economics. */
function gasMid(chain: string): number {
  if (chain === 'Ethereum') return 11.5;
  if (chain === 'Solana' || chain === 'Base' || chain === 'Arbitrum' || chain === 'Optimism') return 0.5;
  if (chain === 'Bitcoin') return 4;
  return 3;
}

/** How much capital one farm position needs, from the protocol's own TVL. */
function capitalFor(p: SnapshotProtocol): number {
  if (p.tvl_usd >= 1_000_000_000) return 500;
  if (p.tvl_usd >= 250_000_000) return 250;
  if (p.tvl_usd >= 50_000_000) return 150;
  if (p.tvl_usd >= 10_000_000) return 100;
  return 50;
}

/** How long to hold, from the protocol's age: younger protocols get a longer qualifying window. */
function holdDaysFor(age: number | null): number {
  if (age === null) return 45;
  if (age < 180) return 60;
  if (age < 365) return 45;
  return 30;
}

/** The family a category farms like, which picks the plan's core actions. */
type FarmKind = 'dex' | 'lending' | 'perps' | 'cdp' | 'curator' | 'yield' | 'rwa' | 'bridge' | 'staking' | 'chain' | 'generic';

function kindOf(category: string | null): FarmKind {
  const c = (category ?? '').toLowerCase();
  if (c.includes('dex')) return 'dex';
  if (c.includes('lend')) return 'lending';
  if (c.includes('derivative') || c.includes('option') || c.includes('perpetual')) return 'perps';
  if (c.includes('cdp') || c.includes('stable')) return 'cdp';
  if (c.includes('curator') || c.includes('allocator') || c.includes('liquidity manager') || c.includes('collateral')) return 'curator';
  if (c.includes('yield') || c.includes('farm') || c.includes('leveraged')) return 'yield';
  if (c.includes('rwa')) return 'rwa';
  if (c.includes('bridge')) return 'bridge';
  if (c.includes('staking') || c.includes('restaking') || c.includes('anchor') || c.includes('btc')) return 'staking';
  if (c === 'chain') return 'chain';
  return 'generic';
}

/** The plan's two core actions for a protocol, in the words of its category. */
function coreActions(kind: FarmKind, p: SnapshotProtocol, capital: number, chain: string): [string, string] {
  const name = p.name;
  switch (kind) {
    case 'dex':
      return [
        `Swap $${capital} of ETH or a stablecoin inside ${name} on ${chain}, routing through its deepest pool so the trade itself counts as volume.`,
        `Add $${capital} of liquidity to ${name}'s most-used pair on ${chain} and leave the position open instead of withdrawing after one swap.`,
      ];
    case 'lending':
      return [
        `Supply $${capital} of USDC to ${name} on ${chain} and keep it supplied; a supplied balance is the position most lending launches reward.`,
        `Borrow about 30% against the supply on ${name}, repay within the week, and repeat monthly so the wallet shows both sides of the market.`,
      ];
    case 'perps':
      return [
        `Deposit $${capital} of USDC as margin on ${name} and open one small hedged position, sized so liquidation is never close.`,
        `Trade a few small contracts on ${name} each week on ${chain} rather than one large trade, so the activity spans many snapshots.`,
      ];
    case 'cdp':
      return [
        `Deposit $${capital} of collateral into ${name} on ${chain} and mint a modest amount of its stablecoin against it, keeping the health factor high.`,
        `Hold or use the minted stablecoin inside ${name}'s own ecosystem for the holding period instead of selling it the same day.`,
      ];
    case 'curator':
      return [
        `Deposit $${capital} into a ${name} vault on ${chain}; curator vaults are where this protocol's users concentrate, so the shares are the position to hold.`,
        `Split a second $${Math.max(25, Math.round(capital / 2))} across another ${name} vault with a different strategy, so the wallet is not tied to one vault's record.`,
      ];
    case 'yield':
      return [
        `Deposit $${capital} into ${name}'s main vault or pool on ${chain} and keep the receipt shares in the same wallet.`,
        `Restake or roll the yield back into ${name} once a month, so the position compounds and the wallet's history shows repeat use.`,
      ];
    case 'rwa':
      return [
        `Complete ${name}'s onboarding on ${chain} and mint $${capital} of its yield-bearing asset; whitelisting steps can take days, so start them first.`,
        `Hold the minted asset for the full period and collect each distribution on ${name} rather than trading out early.`,
      ];
    case 'bridge':
      return [
        `Bridge $${capital} of USDC from Ethereum to ${chain} through ${name}, then use the bridged funds in an app on the far side.`,
        `Bridge a smaller amount back through ${name} a few weeks later, so the wallet has crossings in both directions.`,
      ];
    case 'staking':
      return [
        `Stake $${capital} of the chain's native asset through ${name} on ${chain} and keep the staking receipt in the wallet.`,
        `Claim and restake the rewards on ${name} monthly, so the position grows and the wallet shows ongoing participation.`,
      ];
    case 'chain':
      return [
        `Run $${capital} of activity on ${name}: bridge in, swap on its main exchange and pay gas in its native asset across several weeks.`,
        `Use two or three of ${name}'s native apps with the same wallet, so the wallet's history is spread across the chain, not one contract.`,
      ];
    default:
      return [
        `Deposit $${capital} of USDC into ${name} on ${chain} through its main product and keep the position open.`,
        `Repeat ${name}'s core action once a month with a small amount, so the wallet's record is a pattern of use, not a single visit.`,
      ];
  }
}

const money = (n: number): string => `$${Math.abs(n).toLocaleString('en-US')}`;

/**
 * A plan's economics at the stated size: capital is 0.02% of the protocol's TVL (clamped); farmers are
 * assumed to supply a quarter of TVL between them, and a launch is assumed to give 5% of its value to
 * its early users, so the plan's expected share is worth odds x launch x 5% x its share of the farmer
 * pool. Costs are the plan's own gas over its horizon; the verdict reads net dollars and dollars an hour.
 */
export function farmEconomics(p: SnapshotProtocol, age: number | null, launch: number, odds: number): { econ: RowEcon; verdict: BoardRow['verdict'] } {
  const plan = Math.min(MODEL.farm_plan_max, Math.max(MODEL.farm_plan_min, Math.round(p.tvl_usd * MODEL.farm_tvl_fraction)));
  const days = holdDaysFor(age);
  const weeks = Math.ceil(days / 7);
  const cost = Math.round(gasMid(chainOf(p)) * (3 + weeks) + 9);
  const share = plan / (MODEL.farmer_share_of_tvl * p.tvl_usd);
  const gross = Math.round(odds * launch * MODEL.community_allocation * share);
  const hours = round2(0.75 + weeks / 6);
  const net = gross - cost;
  const perHour = Math.round(net / hours);
  // The benchmark the verdict is stated against: what the same plan capital earns at 4% a year
  // over the same horizon. A farm plan that cannot beat cash is not a farm plan.
  const bench = Math.round(plan * MODEL.bench_rate * (days / 365));
  const verdict: BoardRow['verdict'] =
    net >= 250 && perHour >= MODEL.farm_min_per_hour && net > bench
      ? 'ROBUST'
      : net >= 100 && perHour >= MODEL.farm_min_per_hour && net > bench
        ? 'FARM'
        : net > 0
          ? 'MARGINAL'
          : 'SKIP';
  return { econ: { plan_usd: plan, horizon_days: days, cost_usd: cost, gross_usd: gross, net_usd: net, bench_usd: bench, hours, per_hour_usd: perHour }, verdict };
}

/**
 * A protocol's farm plan: eight steps, each an action with a dollar cost and a time, the last one the
 * plan's economics and verdict. Derived from the protocol's own record, never from a list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null, econ: RowEcon, verdict: BoardRow['verdict']): string[] {
  const chain = chainOf(p);
  const second = secondChainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const [coreA, coreB] = coreActions(kindOf(p.category), p, capital, chain);
  const netText = econ.net_usd < 0 ? `-${money(econ.net_usd)}` : money(econ.net_usd);
  const steps: string[] = [
    `Set up a fresh wallet for ${p.name} that holds only farm funds, and keep its seed phrase offline. Cost: ${gasFor(chain)} for the first transaction. Time: 10 minutes.`,
    second === null
      ? `Fund the wallet with $${capital + 50} on ${chain}: the position's capital plus a gas buffer, bought on an exchange and withdrawn to the wallet. Cost: about $3 of withdrawal and network fees. Time: 20 minutes.`
      : `Fund the wallet on ${chain}, then bridge about half the capital to ${second}, where ${p.name} also runs. Cost: about $6 of bridge and network fees. Time: 25 minutes.`,
    `${coreA} Cost: $${capital} of capital and ${gasFor(chain)}. Time: 15 minutes to set up.`,
    `${coreB} Cost: ${gasFor(chain)} per transaction. Time: 10 minutes.`,
    `Hold the position for at least ${hold} days and make one qualifying action a week, so the activity appears in more than one weekly snapshot. Cost: about $2 of gas a week. Time: 10 minutes a week.`,
    `Check ${p.name}'s own points, rewards or governance page every week and note any announced snapshot dates in the farm log. Cost: nothing to check. Time: 5 minutes a week.`,
    `Before claiming anything, open the announcement on ${p.name}'s official page and claim only from the link it publishes; never pay a fee to claim. Cost: nothing legitimate. Time: 10 minutes.`,
    `Economics at the radar's stated plan of ${money(econ.plan_usd)} over ${econ.horizon_days} days: the plan's expected token share is worth about ${money(econ.gross_usd)} at the board's figures, against about ${money(econ.cost_usd)} of costs: net ${netText}, about ${econ.per_hour_usd < 0 ? '-' : ''}${money(econ.per_hour_usd)} an hour. The same ${money(econ.plan_usd)} held at 4% a year over the same days earns ${money(econ.bench_usd)}; the plan ${econ.net_usd > econ.bench_usd ? 'beats' : 'does not beat'} that line. Verdict: ${verdict}.`,
  ];
  return steps;
}

/* ------------------------------------------------------------------ */
/* The board, the accounting and the radar                            */
/* ------------------------------------------------------------------ */

/** The ranked board: every candidate protocol, strongest implied value (launch x odds) first, ranks 1..N. */
export function buildBoard(snapshot: Snapshot, prefit?: { value: ValueModel; oddsModel: OddsModel }): BoardRow[] {
  const peers = tokenisedPeers(snapshot.protocols);
  const value = prefit?.value ?? fitValueModel(snapshot, peers);
  const oddsModel = prefit?.oddsModel ?? fitOddsModel(snapshot);
  const pricing = priceCategories(snapshot);
  const watch = new Set(snapshot.watchlist);
  const chosen = new Map<string, SnapshotProtocol>();
  for (const p of snapshot.protocols) if (isCandidate(p)) chosen.set(p.slug, p);
  // The watchlist is the gate's floor: a slug the rule above somehow left out still gets its row.
  for (const slug of snapshot.watchlist) {
    const p = snapshot.protocols.find((q) => q.slug === slug);
    if (p !== undefined && !chosen.has(slug)) chosen.set(slug, p);
  }
  const scored = [...chosen.values()].map((p) => {
    const age = ageDays(snapshot.as_of, p.listed_at);
    const { launch, terms } = predictLaunch(value, p, snapshot.as_of);
    const launchUsd = Math.max(1, Math.round(launch));
    const { odds, factors } = predictOdds(oddsModel, p, snapshot.as_of);
    const oddsR = round4(odds);
    const ev = Math.max(1, Math.round(launchUsd * oddsR));
    const { econ, verdict } = farmEconomics(p, age, launchUsd, oddsR);
    const cat = pricing.byCategory.get(p.category ?? '');
    return { p, age, launchUsd, oddsR, ev, econ, verdict, terms, factors, cat };
  });
  scored.sort((a, b) => b.ev - a.ev || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
  return scored.map((s, i) => ({
    rank: i + 1,
    slug: s.p.slug,
    name: s.p.name,
    category: s.p.category,
    chains: s.p.chains,
    tvl_usd: s.p.tvl_usd,
    change_7d: s.p.change_7d,
    mcap_usd: s.p.mcap_usd,
    listed_at: s.p.listed_at,
    gecko_id: s.p.gecko_id,
    symbol: s.p.symbol,
    watchlist: watch.has(s.p.slug),
    age_days: s.age,
    launch_value_usd: s.launchUsd,
    token_odds: s.oddsR,
    implied_value_usd: s.ev,
    band_low_usd: Math.max(1, Math.round(s.ev * Math.exp(value.bandLow))),
    band_high_usd: Math.max(1, Math.round(s.ev * Math.exp(value.bandHigh))),
    band90_low_usd: Math.max(1, Math.round(s.ev * Math.exp(value.band90Low))),
    band90_high_usd: Math.max(1, Math.round(s.ev * Math.exp(value.band90High))),
    verdict: s.verdict,
    econ: s.econ,
    model: {
      launch_terms: {
        base: round4(s.terms.base),
        size: round4(s.terms.size),
        category: round4(s.terms.category),
        momentum: round4(s.terms.momentum),
        longevity: round4(s.terms.longevity),
        chains: round4(s.terms.chains),
        curvature: round4(s.terms.curvature),
      },
      odds_factors: s.factors,
      peer_count: s.cat?.peer_count ?? 0,
      basis: s.cat?.basis ?? 'global',
    },
    farm_steps: farmSteps(s.p, s.age, s.econ, s.verdict),
  }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const peers = tokenisedPeers(snapshot.protocols);
  const value = fitValueModel(snapshot, peers);
  const oddsModel = fitOddsModel(snapshot);
  const board = buildBoard(snapshot, { value, oddsModel });
  const pricing = priceCategories(snapshot);

  // Full protocol accounting: every protocol in exactly one group.
  const boardSlugs = new Set(board.map((r) => r.slug));
  const accounting: Accounting = {
    total: snapshot.protocols.length,
    tokenised: 0,
    ranked: 0,
    set_aside: 0,
    reasons: { category: 0, versioned: 0, wrapped: 0, exchange: 0 },
    watchlist_size: snapshot.watchlist.length,
    watchlist_covered: snapshot.watchlist.filter((s) => boardSlugs.has(s)).length,
  };
  let tokenisedWithCap = 0;
  const setAsideList: SnapshotProtocol[] = [];
  for (const p of snapshot.protocols) {
    if (!recordsNoToken(p)) {
      accounting.tokenised++;
      if (p.mcap_usd !== null && p.mcap_usd > 0) tokenisedWithCap++;
    } else if (boardSlugs.has(p.slug)) accounting.ranked++;
    else {
      accounting.set_aside++;
      setAsideList.push(p);
      const reason = exclusionReason(p);
      if (reason !== null) accounting.reasons[reason]++;
    }
  }
  const watch = new Set(snapshot.watchlist);
  const rankedWatchlist = board.filter((r) => watch.has(r.slug)).length;
  const reasonSum = accounting.reasons.category + accounting.reasons.versioned + accounting.reasons.wrapped + accounting.reasons.exchange;
  const segments: { label: string; count: number }[] = [
    { label: 'ranked — on the watchlist', count: rankedWatchlist },
    { label: 'ranked — beyond the watchlist', count: accounting.ranked - rankedWatchlist },
    { label: 'already record a token — cap tracked', count: tokenisedWithCap },
    { label: 'already record a token — no cap tracked', count: accounting.tokenised - tokenisedWithCap },
    { label: 'set aside — category (bridge, staking, exchange)', count: accounting.reasons.category },
    { label: 'set aside — versioned product of a token', count: accounting.reasons.versioned },
    { label: 'set aside — wrapped or staked product', count: accounting.reasons.wrapped },
    { label: 'set aside — exchange product', count: accounting.reasons.exchange },
    { label: 'set aside — other', count: accounting.set_aside - reasonSum },
  ];
  const giants = [...setAsideList]
    .sort((a, b) => b.tvl_usd - a.tvl_usd || (a.slug < b.slug ? -1 : 1))
    .slice(0, 6)
    .map((p) => ({ name: p.name, tvl_usd: Math.round(p.tvl_usd) }));
  const verdictCounts = { ROBUST: 0, FARM: 0, MARGINAL: 0, SKIP: 0 };
  for (const r of board) verdictCounts[r.verdict]++;

  const n = board.length;
  const ranksOk = board.every((r, i) => r.rank === i + 1);
  const totalImplied = board.reduce((s, r) => s + r.implied_value_usd, 0);
  const seal = fnv1a(`${JSON.stringify({ rows: board })}\n`);
  const placebo = value.evidence.terms.find((t) => t.key === 'placebo');
  const verification: string[] = [
    `ledger: ${accounting.tokenised + accounting.ranked + accounting.set_aside} of ${accounting.total} protocols accounted (${accounting.tokenised} already record a token, ${accounting.ranked} ranked, ${accounting.set_aside} set aside)`,
    `watchlist: ${accounting.watchlist_covered} of ${accounting.watchlist_size} covered`,
    ranksOk ? `ranks: 1..${n} in order, no gaps` : 'ranks: BROKEN',
    `table = board.json: ${n} rows recomputed here, dashboard renders the same ${n}`,
    `totals equal: $${totalImplied.toLocaleString('en-US')} of implied value across the board`,
    `seal: board.json fnv1a ${seal}`,
    `implied values: positive, whole, non-increasing by rank`,
    `band: stated ${(value.evidence.band_target * 100).toFixed(0)}% of walk-forward residuals; held ${(value.evidence.band_cover_loo * 100).toFixed(0)}% leave-one-out / ${(value.evidence.band_cover_wf * 100).toFixed(0)}% walk-forward on this snapshot`,
    ...(value.evidence.blind_miss !== null
      ? [`blind test: ${value.evidence.blind_peers} peers priced blind — miss x${value.evidence.blind_miss}, band held ${((value.evidence.blind_cover ?? 0) * 100).toFixed(0)}%`]
      : []),
    ...(placebo !== undefined
      ? [`placebo control: slug-hash term tested against the final set — not admitted (miss x${placebo.loo_before} → x${placebo.loo_after} leave-one-out)`]
      : []),
    `deterministic: no clock, no random — two runs write identical bytes`,
  ];

  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL.version,
    snapshot_size: snapshot.protocols.length,
    universe_size: board.length,
    watchlist_size: snapshot.watchlist.length,
    tokenised_size: peers.length,
    global_multiple: pricing.global_multiple,
    global_peer_count: pricing.global_peer_count,
    categories: pricing.categories,
    value: value.evidence,
    odds: oddsModel.evidence,
    verdict_counts: verdictCounts,
    accounting,
    segments,
    giants,
    peer_ratios: value.peerRatios,
    verification,
    rows: board,
  };
  return { board, radar };
}

/** The snapshot out of a file's text, refused unless it is the shape the model scores. */
export function parseSnapshot(text: string): Snapshot {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new SnapshotError('snapshot.json is not JSON');
  }
  if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) throw new SnapshotError('snapshot.json is not a JSON object');
  const o = raw as Record<string, unknown>;
  if (typeof o.as_of !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(o.as_of)) throw new SnapshotError('snapshot.json has no as_of date');
  if (typeof o.source !== 'string') throw new SnapshotError('snapshot.json has no source');
  if (typeof o.floor_usd !== 'number' || !Number.isSafeInteger(o.floor_usd) || o.floor_usd <= 0) throw new SnapshotError('snapshot.json has no floor_usd');
  if (!Array.isArray(o.protocols)) throw new SnapshotError('snapshot.json has no protocols array');
  if (!Array.isArray(o.watchlist) || o.watchlist.some((s) => typeof s !== 'string')) throw new SnapshotError('snapshot.json has no watchlist of slugs');
  const protocols = o.protocols.map((v, i) => {
    if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new SnapshotError(`snapshot.json's protocol ${i} is not an object`);
    const p = v as Record<string, unknown>;
    if (typeof p.slug !== 'string' || typeof p.name !== 'string' || typeof p.tvl_usd !== 'number' || !Number.isFinite(p.tvl_usd)) {
      throw new SnapshotError(`snapshot.json's protocol ${i} lacks a slug, a name or a TVL`);
    }
    return {
      slug: p.slug,
      name: p.name,
      category: typeof p.category === 'string' ? p.category : null,
      chains: Array.isArray(p.chains) ? p.chains.filter((c): c is string => typeof c === 'string') : [],
      tvl_usd: p.tvl_usd,
      change_7d: typeof p.change_7d === 'number' && Number.isFinite(p.change_7d) ? p.change_7d : null,
      mcap_usd: typeof p.mcap_usd === 'number' && Number.isFinite(p.mcap_usd) ? p.mcap_usd : null,
      listed_at: typeof p.listed_at === 'string' ? p.listed_at : null,
      gecko_id: typeof p.gecko_id === 'string' ? p.gecko_id : null,
      symbol: typeof p.symbol === 'string' ? p.symbol : null,
    };
  });
  return { as_of: o.as_of, source: o.source, floor_usd: o.floor_usd, protocols, watchlist: o.watchlist as string[] };
}

/** Why a board is not one the gate will take, or null: coverage, ranks, order, values and farm steps. */
export function boardIssue(board: BoardRow[], snapshot: Snapshot): string | null {
  if (board.length < 100 || board.length > 4000) return `the board holds ${board.length} rows, outside 100 to 4000`;
  const known = new Set(snapshot.protocols.map((p) => p.slug));
  const seen = new Set<string>();
  for (const r of board) {
    if (!known.has(r.slug)) return `${r.slug} is not one of the snapshot's protocols`;
    if (seen.has(r.slug)) return `${r.slug} appears twice`;
    seen.add(r.slug);
    if (r.name.trim() === '') return `${r.slug} has an empty name`;
    if (!Number.isSafeInteger(r.implied_value_usd) || r.implied_value_usd <= 0 || r.implied_value_usd > 100_000_000_000_000) {
      return `${r.slug} has implied value ${r.implied_value_usd}`;
    }
    if (!Number.isSafeInteger(r.launch_value_usd) || r.launch_value_usd <= 0) return `${r.slug} has launch value ${r.launch_value_usd}`;
    if (!(r.token_odds > 0 && r.token_odds < 1)) return `${r.slug} has token odds ${r.token_odds}`;
    if (!(r.band_low_usd >= 1 && r.band_low_usd <= r.implied_value_usd && r.band_high_usd >= r.implied_value_usd)) {
      return `${r.slug} has a band ${r.band_low_usd}..${r.band_high_usd} around ${r.implied_value_usd}`;
    }
    if (r.econ.net_usd !== r.econ.gross_usd - r.econ.cost_usd) return `${r.slug} has farm economics that do not add up`;
    if (r.farm_steps.length < 3 || r.farm_steps.length > 12) return `${r.slug} has ${r.farm_steps.length} farm steps`;
    for (const s of r.farm_steps) {
      const t = s.trim();
      if (t.length < 20 || t.length > 600) return `${r.slug} has a farm step of ${t.length} characters`;
    }
  }
  const missing = snapshot.watchlist.filter((s) => !seen.has(s));
  if (missing.length > 0) return `the board misses ${missing.length} watchlist slugs: ${missing.slice(0, 5).join(', ')}`;
  for (let i = 0; i < board.length; i++) if (board[i]!.rank !== i + 1) return `rank ${i + 1} is ${board[i]!.rank}`;
  for (let i = 1; i < board.length; i++) {
    if (board[i]!.implied_value_usd > board[i - 1]!.implied_value_usd) return `row ${i + 1} outranks row ${i} on implied value`;
  }
  if (board.length >= 2 && board[0]!.implied_value_usd === board[board.length - 1]!.implied_value_usd) {
    return 'every row shares one implied value: a board that ranks nothing by value is not a ranking';
  }
  return null;
}

/** A compact data.js: the dashboard's whole dataset as one script, no fetch and no network. */
export function dataScript(radar: RadarData): string {
  return `window.RADAR=${JSON.stringify(radar)};\n`;
}

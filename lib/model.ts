// The token radar's model: one sealed snapshot in, one ranked board out.
//
// The board ranks every protocol that records no token in the snapshot and is not a wrapped, staked,
// bridged or exchange product of one that trades — the house's watchlist rule applied at every TVL
// level, not only above its $50M floor. The snapshot's own watchlist is a subset of this universe and
// is always covered.
//
// Implied value is priced by category comparables, the method the field's leading boards use:
//
//   peers(cat)   = tokenised protocols in the category with a recorded market cap
//   multiple     = median of mcap_usd / tvl_usd over peers(cat), quoted to 4 decimals;
//                  when a category has fewer than MIN_PEERS tokenised peers, the global median over
//                  every tokenised protocol stands in and the row is marked low confidence
//   momentum     = 1 + clamp(change_7d, -50, +100) x 0.0025   (1 when the change is unreported)
//   longevity    = 0.85 + 0.30 x min(age_days, 1460) / 1460   (1 when the listing day is unreported)
//   implied      = max(1, round(tvl_usd x multiple x momentum x longevity))
//
// Every factor is rounded to 4 decimals before it is used, so the arithmetic a reader sees on the
// dashboard is the arithmetic that produced the board. No protocol name is ever special-cased.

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

/** The model's constants, stated on the dashboard's model panel. */
export const MODEL = {
  version: 'comparables-1',
  min_peers: 3,
  momentum_weight: 0.0025,
  momentum_floor: -50,
  momentum_cap: 100,
  longevity_floor: 0.85,
  longevity_range: 0.30,
  longevity_days: 1460,
} as const;

/** One tokenised protocol a category multiple is priced from. */
export interface PeerInfo {
  name: string;
  mcap_usd: number;
  tvl_usd: number;
  multiple: number;
}

/** A category's comparable set: its own median when it has the peers, the global median otherwise. */
export interface CategoryPricing {
  category: string | null;
  basis: 'category' | 'global';
  multiple: number;
  peer_count: number;
  peers: PeerInfo[];
}

/** The model's worked figures for one protocol, exactly as the detail view shows them. */
export interface RowModel {
  multiple: number;
  basis: 'category' | 'global';
  peer_count: number;
  momentum_factor: number;
  longevity_factor: number;
  confidence: 'high' | 'medium' | 'low';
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
  implied_value_usd: number;
  model: RowModel;
  farm_steps: string[];
}

/** Everything the dashboard renders: the board, the pricing table and the model it runs. */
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

/**
 * Whether a protocol belongs on the radar: it records no token and is not a wrapped, staked, bridged
 * or exchange product of one that trades. This is the watchlist rule with the TVL floor removed.
 */
export function isCandidate(p: SnapshotProtocol): boolean {
  if (!recordsNoToken(p)) return false;
  if (p.category !== null && EXCLUDED_CATEGORIES.has(p.category)) return false;
  if (VERSIONED.test(p.name)) return false;
  if (WRAPPED_WORD.test(p.name)) return false;
  if (EXCHANGE_NAMES.some((e) => p.name === e || p.name.startsWith(`${e} `) || p.name.startsWith(`${e}-`))) return false;
  return true;
}

/** The median of a non-empty list of numbers. */
function median(values: number[]): number {
  const sorted = [...values].sort((a, b) => a - b);
  const mid = sorted.length >> 1;
  return sorted.length % 2 === 1 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
}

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

/** Per-category median mcap/TVL multiples from the snapshot's tokenised protocols. */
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

/** The pricing a protocol's category gets: its own row of the table, or the global stand-in. */
function pricingFor(pricing: PricingTable, category: string | null): CategoryPricing {
  const found = pricing.byCategory.get(category ?? '');
  if (found !== undefined) return found;
  return { category, basis: 'global', multiple: pricing.global_multiple, peer_count: 0, peers: [] };
}

/** The model's worked figures for one protocol: the multiple and the two adjustments. */
export function scoreProtocol(p: SnapshotProtocol, snapshot: Snapshot, pricing: PricingTable): { model: RowModel; age: number | null; implied: number } {
  const cat = pricingFor(pricing, p.category);
  const momentum =
    p.change_7d === null
      ? 1
      : round4(1 + Math.min(MODEL.momentum_cap, Math.max(MODEL.momentum_floor, p.change_7d)) * MODEL.momentum_weight);
  const age = ageDays(snapshot.as_of, p.listed_at);
  const longevity = age === null ? 1 : round4(MODEL.longevity_floor + (Math.min(age, MODEL.longevity_days) / MODEL.longevity_days) * MODEL.longevity_range);
  const implied = Math.max(1, Math.round(p.tvl_usd * cat.multiple * momentum * longevity));
  const confidence: RowModel['confidence'] = cat.basis === 'global' ? 'low' : cat.peer_count >= 8 ? 'high' : 'medium';
  return {
    model: { multiple: cat.multiple, basis: cat.basis, peer_count: cat.peer_count, momentum_factor: momentum, longevity_factor: longevity, confidence },
    age,
    implied,
  };
}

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

/**
 * A protocol's farm plan: seven steps, each an action with a dollar cost and a time. The plan is
 * derived from the protocol's own record (category, chains, TVL, age), never from a list of names.
 */
export function farmSteps(p: SnapshotProtocol, age: number | null): string[] {
  const chain = chainOf(p);
  const second = secondChainOf(p);
  const capital = capitalFor(p);
  const hold = holdDaysFor(age);
  const [coreA, coreB] = coreActions(kindOf(p.category), p, capital, chain);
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
  ];
  return steps;
}

/** The ranked board: every candidate protocol, strongest implied value first, ranks 1..N. */
export function buildBoard(snapshot: Snapshot): BoardRow[] {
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
    const { model, age, implied } = scoreProtocol(p, snapshot, pricing);
    return { p, model, age, implied };
  });
  scored.sort((a, b) => b.implied - a.implied || b.p.tvl_usd - a.p.tvl_usd || (a.p.slug < b.p.slug ? -1 : a.p.slug > b.p.slug ? 1 : 0));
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
    implied_value_usd: s.implied,
    model: s.model,
    farm_steps: farmSteps(s.p, s.age),
  }));
}

/** Everything the dashboard renders, from the snapshot. */
export function buildRadar(snapshot: Snapshot): { board: BoardRow[]; radar: RadarData } {
  const pricing = priceCategories(snapshot);
  const board = buildBoard(snapshot);
  const radar: RadarData = {
    as_of: snapshot.as_of,
    source: snapshot.source,
    floor_usd: snapshot.floor_usd,
    model_version: MODEL.version,
    snapshot_size: snapshot.protocols.length,
    universe_size: board.length,
    watchlist_size: snapshot.watchlist.length,
    tokenised_size: pricing.global_peer_count,
    global_multiple: pricing.global_multiple,
    global_peer_count: pricing.global_peer_count,
    categories: pricing.categories,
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

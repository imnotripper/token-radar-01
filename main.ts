// Token launch radar (token-radar-01): a Node 22 program, standard library only.
//
// It reads the sealed snapshot (/input/snapshot.json, or --input <file|dir>), prices every pre-token
// protocol with the fitted model in lib/model.ts (a held-out-tested value curve times a fitted token-
// odds model, with a farm-economics verdict per row), writes the ranked board to /output/board.json,
// writes the dashboard's data file beside the copied page, copies this repository's dashboard/ and
// screenshots/ into the output, and finishes with /output/dossier.json from the vendored library —
// the summary the judge reads. The program writes the same bytes on every run: no clock, no random,
// every list sorted before it is written.
//
// Outside the grader's container, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input ../input/snapshot.json

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, buildRadar, dataScript, parseSnapshot } from './lib/model.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The dossier's text cap, and the scorer's caps for screenshots and dashboard files. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const DASHBOARD_CAPS = { max_files: 400, max_bytes: 4_194_304 };
const PLAIN_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** The value of `--name <value>` or `--name=<value>` in the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const eq = process.argv.find((a) => a.startsWith(`--${name}=`));
  return eq === undefined ? fallback : eq.slice(name.length + 3);
}

/** Fail with a message on stderr and a non-zero exit, the way the harness expects. */
function fail(message: string, code: number): never {
  process.stderr.write(`token radar: ${message}\n`);
  process.exit(code);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  fail(`no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input`, 2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { board, radar } = buildRadar(snapshot);
const issue = boardIssue(board, snapshot);
if (issue !== null) fail(`the model wrote a board the gate refuses: ${issue}`, 1);

mkdirSync(out, { recursive: true });
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows: board })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(radar));

/** Copy one directory's regular files into `to`, skipping dot names; returns the names copied. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from).sort()) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const pageFiles = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
if (!pageFiles.includes('index.html')) {
  fail('dashboard/ holds no index.html: the page is what the judge reads', 1);
}
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  fail(`screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view`, 1);
}
for (const name of shots) {
  if (!PLAIN_NAME.test(name)) fail(`screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters`, 1);
}

// The dossier is written last: the scorer rebuilds it from this same output and compares bytes.
const dossier = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: DASHBOARD_CAPS });
writeFileSync(join(out, 'dossier.json'), dossier);

const top = board[0]!;
const keptTerms = radar.value.terms.filter((t) => t.kept).map((t) => t.key).join(', ') || 'none';
process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols read, ${snapshot.watchlist.length} on the watchlist, ${board.length} pre-token rows ranked\n` +
    `token radar: value model on ${radar.value.peers} peers keeps ${keptTerms}; held-out miss x${radar.value.loo_miss} (leave-one-out) / x${radar.value.wf_miss} (walk-forward)${radar.value.blind_miss !== null ? ` / x${radar.value.blind_miss} (blind, ${radar.value.blind_peers} peers)` : ''} against x${radar.value.flat_miss} for the flat median\n` +
    `token radar: odds model Brier ${radar.odds.brier_loo} leave-one-out against ${radar.odds.brier_base} for the base rate; band held ${(radar.value.band_cover_loo * 100).toFixed(0)}% / ${(radar.value.band_cover_wf * 100).toFixed(0)}% of held-out peers\n` +
    `token radar: rank 1 is ${top.name} at $${top.implied_value_usd.toLocaleString('en-US')} implied (launch $${top.launch_value_usd.toLocaleString('en-US')} x odds ${top.token_odds}); verdicts ROBUST ${radar.verdict_counts.ROBUST}, FARM ${radar.verdict_counts.FARM}, MARGINAL ${radar.verdict_counts.MARGINAL}, SKIP ${radar.verdict_counts.SKIP}\n` +
    `token radar: wrote board.json, data.js, dashboard/ (${pageFiles.length} files), screenshots/ (${shots.length} images) and dossier.json (${dossier.length} bytes) under ${out}\n`,
);

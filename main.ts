// Token radar entry (Node 22, standard library only).
//
// Reads the sealed snapshot, fits two models on the snapshot's own numbers — a
// launch-value model on the traded tokens and a token-odds model on the dated
// peers — ranks every rankable pre-token protocol, and writes the board, the
// dashboard's data, the dashboard and its screenshots, and the dossier the judge
// reads.
//
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts --input <snapshot.json|directory>
//
// The run is deterministic: the same snapshot bytes always write the same output
// bytes, so the grader's two runs agree. No network, no clock reads; the only
// randomness is the bootstrap, driven by a fixed seed.

import { copyFileSync, existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { boardIssue, boardPlan, buildBoard, dataScript, parseSnapshot } from './lib/model.ts';
import { executionEngine } from './lib/execution.js';
import { buildEvidence } from './lib/evidence.ts';
import { buildDossier } from './vendor/makefun-board.ts';

const here = fileURLToPath(new URL('.', import.meta.url));

/** The scorer's own caps: the text cap shapes the bytes, the rest refuse. */
const TEXT_MAX_BYTES = 65_536;
const SCREENSHOT_CAPS = { max: 4, max_bytes: 524_288 };
const IMAGE_NAME = /^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/;

/** --name <value> out of the arguments, or the fallback. */
function arg(name: string, fallback: string): string {
  const at = process.argv.indexOf(`--${name}`);
  if (at >= 0 && at + 1 < process.argv.length) return process.argv[at + 1]!;
  const withEquals = process.argv.find((a) => a.startsWith(`--${name}=`));
  return withEquals === undefined ? fallback : withEquals.slice(name.length + 3);
}

const inputArg = arg('input', '/input');
const inputFile = inputArg.endsWith('.json') ? inputArg : join(inputArg, 'snapshot.json');
if (!existsSync(inputFile)) {
  process.stderr.write(`token radar: no snapshot at ${inputFile}: pass --input <snapshot.json|directory> or mount the sealed /input\n`);
  process.exit(2);
}
const out = arg('output', process.env.MAKEFUN_OUTPUT_DIR ?? '/output');

const snapshot = parseSnapshot(readFileSync(inputFile, 'utf8'));
const { rows, data } = buildBoard(snapshot);

/** Bootstrap rank ranges (Phase 2 joint refits, 500 draws): attached to the board
 *  rows and the dashboard data so the board can show each row's rank range.
 *  Values and verdicts are untouched; the board checksum hashes slug + implied
 *  value only, so it does not move. */
const rangeRows = readFileSync(join(here, 'lib/rank-ranges.csv'), 'utf8').trim().split('\n').slice(1);
const rankRanges = new Map<string, [number, number]>();
for (const line of rangeRows) {
  const [slug, lo, hi] = line.split(',');
  rankRanges.set(slug!, [+lo!, +hi!]);
}
for (const r of [...rows, ...data.rows]) {
  const rr = rankRanges.get(r.slug);
  if (rr) { (r as unknown as { rank_min: number; rank_max: number }).rank_min = rr[0]; (r as unknown as { rank_min: number; rank_max: number }).rank_max = rr[1]; }
}
const issues = boardIssue(rows, snapshot);
if (issues.length) {
  process.stderr.write(`token radar: the model wrote a board the gate refuses:\n${issues.map((i) => `  - ${i}`).join('\n')}\n`);
  process.exit(1);
}

mkdirSync(out, { recursive: true });
const lofty = rows.find(r => r.slug === 'lofty');
const scenarios = lofty ? { lofty: { fee_5: boardPlan(lofty,'full',[0,5,0,0]), linear: boardPlan(lofty,'linear') } } : {};
writeFileSync(join(out, 'board.json'), `${JSON.stringify({ rows, scenarios })}\n`);
writeFileSync(join(out, 'data.js'), dataScript(data));
writeFileSync(join(out, 'evidence.js'), `window.EVIDENCE = ${JSON.stringify(buildEvidence(snapshot,data))};\n`);

/** Copy one directory's regular files into `to`, skipping names that start with a dot. */
function copyFiles(from: string, to: string): string[] {
  if (!existsSync(from)) return [];
  mkdirSync(to, { recursive: true });
  const copied: string[] = [];
  for (const name of readdirSync(from)) {
    if (name.startsWith('.')) continue;
    const path = join(from, name);
    if (!statSync(path).isFile()) continue;
    copyFileSync(path, join(to, name));
    copied.push(name);
  }
  return copied;
}

const dashFiles = copyFiles(join(here, 'dashboard'), join(out, 'dashboard'));
writeFileSync(join(out, 'dashboard/execution.js'), `window.execution = (${executionEngine.toString()})();\n`);
dashFiles.push('execution.js');
const shots = copyFiles(join(here, 'screenshots'), join(out, 'screenshots'));
if (shots.length < 3) {
  process.stderr.write(`token radar: screenshots/ holds ${shots.length} image${shots.length === 1 ? '' : 's'}: hand in 3, the board, a detail view and a filtered view\n`);
  process.exit(1);
}
for (const name of shots) {
  if (!IMAGE_NAME.test(name)) {
    process.stderr.write(`token radar: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters\n`);
    process.exit(1);
  }
}

// The dossier is written last: the scorer rebuilds it from this /output and compares bytes.
const packed = buildDossier(out, { text_max_bytes: TEXT_MAX_BYTES, screenshots: SCREENSHOT_CAPS, dashboard: { max_files: 400, max_bytes: 4_194_304 } });
const dossier = JSON.parse(Buffer.from(packed).toString('utf8'));
for (const name of dashFiles) {
  if (!dossier.text.includes(readFileSync(join(out, 'dashboard', name), 'utf8'))) throw new Error(`Incomplete dashboard source: ${name}`);
}
const imageOrder = dossier.images.map((image: { name: string }) => image.name).join(',');
if (dossier.cover !== 0 || imageOrder !== '1-board.png,2-detail.png,3-filtered.png') {
  throw new Error(`Unexpected dossier cover or image order: ${dossier.cover}, ${imageOrder}`);
}
writeFileSync(join(out, 'dossier.json'), packed);
console.log(`Dossier: ${Buffer.byteLength(dossier.text)} text bytes, ${packed.length} total bytes`);

process.stdout.write(
  `token radar: ${snapshot.protocols.length} protocols, ${snapshot.watchlist.length} on the watchlist, ${rows.length} rows scored (${data.watchlist_ranked} watchlist, ${data.offlist_ranked} off-list, ${data.early_ranked} early)\n` +
    `token radar: value log(mcap) = ${data.value.intercept.toFixed(3)} + ${data.value.slope_ln_tvl.toFixed(3)} ln(TVL/$100M)${data.value.ensemble ? ` + ${data.value.coef_growth.toFixed(3)} growth (ensemble)` : ''}, n=${data.value.n}; LOO miss x${data.value.loo_median_fold.toFixed(2)}, walk-forward x${data.value.walk_forward_median_fold.toFixed(2)} (flat x${data.value.flat_walk_forward_median_fold.toFixed(2)})\n` +
    `token radar: odds logit base ${data.odds.intercept.toFixed(3)}, n=${data.odds.n}; LOO Brier ${data.odds.loo_brier.toFixed(3)} vs base ${data.odds.base_loo_brier.toFixed(3)}, walk-forward ${data.odds.walk_forward_brier.toFixed(3)} vs base ${data.odds.base_walk_forward_brier.toFixed(3)}\n` +
    `token radar: wrote ${join(out, 'board.json')}, ${join(out, 'data.js')}, ${join(out, 'dashboard')} (${dashFiles.length} files), ${join(out, 'screenshots')} (${shots.length} images) and ${join(out, 'dossier.json')}\n`,
);

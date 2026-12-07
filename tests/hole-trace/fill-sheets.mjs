// Step 138 5단계 (docs/hole-trace-20261206.md 4절), no AI call: the blind fill sheets. One sheet per
// side answer the app fills (saved 92 and new app-path answers): product photo | as received · the app's
// fill now · X · Y, shuffled (tests/limits-ideas/sheet.mjs: ½, 1:1 crop around the differences, ×4,
// plus -swap). Sheet numbers are shuffled too; which answer and which method only in key.json.
// Back answers go to back/ the same way (received · now · X); T6 answers to fill-ai/ (below).
//   node tests/hole-trace/fill-sheets.mjs
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { PREP } from '../sanitary-guides/paths.mjs';

const RUNS = 'test-results/basin-side-20261204/runs/cf';
const Q = 'test-results/hole-trace/quick';
const PICS = 'docs/plans/pictures/hole-trace';
const manifest = JSON.parse(readFileSync(join(PREP, 'manifest.json'), 'utf8'));
const quick = JSON.parse(readFileSync('test-results/hole-trace/quick.json', 'utf8'));
let s = 138;
const rand = () => (s = (s * 1103515245 + 12345) % 2147483648) / 2147483648;
const shuffle = (xs) => {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
};
const received = (r) =>
  r.set === 'saved'
    ? join(RUNS, `${r.answer}.png`)
    : join('test-results/hole-trace/app', r.answer.split('/')[0], `raw-${r.answer.split('/n')[1]}.png`);
const photo = (r) => {
  const cls = r.answer.split(/[/-]/)[0];
  const who = r.set === 'saved' ? r.answer.split('/')[1] : 'other';
  return manifest[cls][who].photo;
};
for (const [dir, side, methods] of [
  ['fill', true, ['X', 'Y']],
  ['back', false, ['X']],
]) {
  const rows = shuffle(quick.trace.filter((r) => r.side === side));
  const places = rows.map((r, i) => ({
    id: `${side ? 's' : 'b'}${String(i + 1).padStart(2, '0')}`,
    design: photo(r),
    designLabel: '제품 사진',
    answers: {
      received: received(r),
      now: join(Q, 'now', `${r.answer}.png`),
      ...Object.fromEntries(methods.map((m) => [m, join(Q, m, `${r.answer}.png`)])),
    },
    answer: r.answer,
  }));
  const cfg = `test-results/hole-trace/${dir}-sheets.json`;
  writeFileSync(cfg, JSON.stringify({ seed: side ? 1381 : 1382, places }, null, 1));
  execFileSync(process.execPath, ['tests/limits-ideas/sheet.mjs', cfg, join(PICS, dir)], {
    stdio: 'inherit',
  });
  const keyFile = join(PICS, dir, 'key.json');
  const key = JSON.parse(readFileSync(keyFile, 'utf8'));
  for (const p of places) key[p.id] = { order: key[p.id], answer: p.answer };
  writeFileSync(keyFile, JSON.stringify(key, null, 1));
  console.log(`${dir}: ${places.length} sheets`);
}

// T6 (the one Cloudflare idea): the saved side answers sent once more. product photo | as received ·
// now · T6, the 1:1 and ×4 crops on H1's hole (T6 redraws the whole picture).
const touched = quick.trace.filter((r) => r.set === 'saved' && r.side);
const aiPlaces = shuffle(touched).map((r, i) => {
  const box = quick.miss.find((m) => m.answer === r.answer).now[0];
  return {
    id: `t${String(i + 1).padStart(2, '0')}`,
    design: photo(r),
    designLabel: '제품 사진',
    box,
    answers: {
      received: received(r),
      now: join(Q, 'now', `${r.answer}.png`),
      T6: join(Q, 'T6', `${r.answer}.png`),
    },
    answer: r.answer,
  };
});
const aiCfg = 'test-results/hole-trace/fill-ai-sheets.json';
writeFileSync(aiCfg, JSON.stringify({ seed: 1383, places: aiPlaces }, null, 1));
execFileSync(process.execPath, ['tests/limits-ideas/sheet.mjs', aiCfg, join(PICS, 'fill-ai')], {
  stdio: 'inherit',
});
const aiKeyFile = join(PICS, 'fill-ai', 'key.json');
const aiKey = JSON.parse(readFileSync(aiKeyFile, 'utf8'));
for (const p of aiPlaces) aiKey[p.id] = { order: aiKey[p.id], answer: p.answer };
writeFileSync(aiKeyFile, JSON.stringify(aiKey, null, 1));
console.log(`fill-ai: ${aiPlaces.length} sheets`);

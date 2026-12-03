// Backlog item 7, step 66: where a basin the AI redrew is kept. For each 0° scene answer (no AI call):
// in a box around the basin, the design basin (D: the design picture differs from the room drawn
// without fixtures, behind.png), the pixels the AI changed (R: the answer differs from the design), and
// how many of R outside D (the AI's new shape: a column, a tap, a trap) are still changed after each
// refine stage (REFINE_STAGES=1: joints, colour) and in the final picture. A wall box away from the
// fixtures gives the noise of the same measure. Metal-like = grey (max − min channel < 18) and mid
// (60–170) outside D.
//   node tests/basin-photo/stages.mjs
// Output: test-results/basin-photo/stages.json (and a table on stdout)
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import sharp from 'sharp';
import { ROOT } from '../side-tile-ai/paths.mjs';

const APP = join(ROOT, 'test-results', 'basin-photo', 'app');
const W = 992,
  H = 672;
/** Boxes (in the 992 × 672 answer) around each basin at 0°, and a plain wall box. */
const BOX = {
  z: { left: 200, top: 380, width: 240, height: 270 },
  l: { left: 140, top: 270, width: 280, height: 300 },
};
const CONTROL = { left: 560, top: 140, width: 200, height: 150 };
const SCENES = ['z-white-0', 'z-olive-0', 'l-white-0', 'l-beige-0'];
const SEEDS = [424242, 777001];
const CHANGED = 30;

const rgb = async (file, resize) => {
  const img = resize ? sharp(file).resize(W, H, { fit: 'fill' }) : sharp(file);
  return (await img.removeAlpha().raw().toBuffer({ resolveWithObject: true })).data;
};
const diff = (a, b, i) =>
  Math.max(Math.abs(a[i] - b[i]), Math.abs(a[i + 1] - b[i + 1]), Math.abs(a[i + 2] - b[i + 2]));
const metal = (a, i) => {
  const max = Math.max(a[i], a[i + 1], a[i + 2]),
    min = Math.min(a[i], a[i + 1], a[i + 2]);
  return max - min < 18 && max >= 60 && max <= 170;
};

const rows = [];
for (const scene of SCENES)
  for (const seed of SEEDS) {
    const file = `${scene}-${seed}.png`;
    const design = await rgb(join(APP, 'scenes', scene, 'input.png'), true);
    const behind = await rgb(join(APP, 'scenes', scene, 'behind.png'), true);
    const raw = await rgb(join(APP, 'raw', file));
    const joints = await rgb(join(APP, 'refined-joints', file));
    const colour = await rgb(join(APP, 'refined-colour', file));
    const final = await rgb(join(APP, 'refined', file));
    const measure = (box) => {
      let d = 0,
        rOut = 0,
        kept = { joints: 0, colour: 0, final: 0 },
        metalRaw = 0,
        metalFinal = 0,
        metalDesign = 0,
        inRaw = 0,
        inFinal = 0;
      for (let y = box.top; y < box.top + box.height; y++)
        for (let x = box.left; x < box.left + box.width; x++) {
          const i = (y * W + x) * 3;
          const inDesign = diff(design, behind, i) > 12;
          if (inDesign) {
            d++;
            if (diff(raw, design, i) > CHANGED) inRaw++;
            if (diff(final, design, i) > CHANGED) inFinal++;
            continue;
          }
          if (metal(design, i)) metalDesign++;
          if (metal(raw, i)) metalRaw++;
          if (metal(final, i)) metalFinal++;
          if (diff(raw, design, i) <= CHANGED) continue;
          rOut++;
          if (diff(joints, design, i) > CHANGED) kept.joints++;
          if (diff(colour, design, i) > CHANGED) kept.colour++;
          if (diff(final, design, i) > CHANGED) kept.final++;
        }
      return { d, rOut, kept, metalDesign, metalRaw, metalFinal, inRaw, inFinal };
    };
    const box = measure(BOX[scene[0]]),
      control = measure(CONTROL);
    const pct = (n, of) => (of ? Math.round((100 * n) / of) : 0);
    rows.push({
      scene,
      seed,
      designBasinPx: box.d,
      aiNewPx: box.rOut,
      aiNewVsBasin: pct(box.rOut, box.d),
      insideChangedAi: pct(box.inRaw, box.d),
      insideChangedFinal: pct(box.inFinal, box.d),
      keptJoints: pct(box.kept.joints, box.rOut),
      keptColour: pct(box.kept.colour, box.rOut),
      keptFinal: pct(box.kept.final, box.rOut),
      metal: { design: box.metalDesign, ai: box.metalRaw, final: box.metalFinal },
      control: { aiNewPx: control.rOut, keptFinal: pct(control.kept.final, control.rOut) },
    });
  }
writeFileSync(join(ROOT, 'test-results', 'basin-photo', 'stages.json'), JSON.stringify(rows, null, 1));
console.log(
  'scene            seed    D_px  AI_new  new/D%  kept: joints colour final  inside D ai/final  metal d/ai/final  control new/kept%',
);
for (const r of rows)
  console.log(
    `${r.scene.padEnd(12)} ${r.seed}  ${String(r.designBasinPx).padStart(5)} ${String(r.aiNewPx).padStart(6)} ${String(r.aiNewVsBasin).padStart(6)}%   ${String(r.keptJoints).padStart(5)}% ${String(r.keptColour).padStart(5)}% ${String(r.keptFinal).padStart(4)}%   ${r.insideChangedAi}%/${r.insideChangedFinal}%   ${r.metal.design}/${r.metal.ai}/${r.metal.final}   ${r.control.aiNewPx}/${r.control.keptFinal}%`,
  );

import { labToRgb, rgbToLab, type Pixels } from './color';

/**
 * Step 181 (backlog 51, docs/shower-body-20261223.md 2절): a standard shower's thick parts (head, handle, mixer)
 * the model drew elsewhere or in another shape end as wall in the finished picture. Trial candidates, not the
 * app's (`tuning.hose` 'body1'–'body4': 'paste5' with this step before other fixtures are put back):
 *   body1  a thick piece (8-connected) that lost more than half of its core takes the render's pixels, whole
 *   body2  when one piece did, every thick piece of that shower does
 *   body3  when one piece did, the whole shower does (hose and rail too), and what the picture still shows on
 *          the wall within `reach` px around it goes to wall
 *   body4  body3, but the design's lines (grout, vein) stay: a leftover starts and runs on off them only, and a
 *          line's pixel goes to wall only within `lineReach` px of one (5.1; body3 painted sound grout)
 * A shower whose pieces all show stays as it is.
 */
export type BodyMode = 'body1' | 'body2' | 'body3' | 'body4';

export const SHOWER_BODY = {
  /** A render pixel this far (Lab) off the wall behind it is judged; the picture shows it at `keep` of that. */
  clear: 10,
  keep: 0.5,
  /** A piece goes back when more than `lost` of its judged core (at least `min` px) is not shown. */
  lost: 0.5,
  min: 8,
  /** The wall's own offset (picture − design, median) comes from wall pixels every 3 px this near. */
  near: 24,
  far: 48,
  samples: 8,
  /** body3: around the render's shower; a leftover starts at `clear` off its wall and takes in `edge`. */
  reach: 24,
  edge: 6,
  /** Its wall's offset is read on wall pixels as light as its own design pixel (grout with grout): L* ±, at least. */
  alike: 4,
  alikeSamples: 4,
  /** body4: a design line is this far (L*) off the median 7–15 px around; its pixels and 1 px beside it. */
  line: 4,
  lineReach: 2,
} as const;

type Lab = [number, number, number];

export function pasteShowerBody(input: {
  mode: BodyMode;
  /** The finished picture (written in place). */
  out: Uint8ClampedArray;
  width: number;
  height: number;
  /** The 3D input and the design without fixtures, moved by the model's shift (alpha 0 outside). */
  render: Pixels;
  design: Pixels;
  /** The render's shower (no other fixture), and its thick part. */
  body: Uint8Array;
  thick: Uint8Array;
  /** body3: all the 3D input draws of that shower, the hose's pixels the mask misses too. */
  whole: Uint8Array;
  /** Every pixel the 3D input draws something on (fixtures and their edges). */
  drawn: Uint8Array;
  /** A wall of the design. */
  isWall: (i: number) => boolean;
}): { pasted: number; erased: number } {
  const { mode, out, width: w, height: h, render, design, body, thick, whole, drawn } = input;
  const S = SHOWER_BODY;
  const none = { pasted: 0, erased: 0 };
  let x0 = w,
    y0 = h,
    x1 = -1,
    y1 = -1;
  for (let i = 0; i < body.length; i++)
    if (body[i]) {
      x0 = Math.min(x0, i % w);
      x1 = Math.max(x1, i % w);
      y0 = Math.min(y0, (i / w) | 0);
      y1 = Math.max(y1, (i / w) | 0);
    }
  if (x1 < 0) return none;
  const around = (i: number, reach: number, step: number, visit: (j: number) => void) => {
    const x = i % w,
      y = (i / w) | 0;
    for (let dy = -reach; dy <= reach; dy += step)
      for (let dx = -reach; dx <= reach; dx += step) {
        const nx = x + dx,
          ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < w && ny < h) visit(ny * w + nx);
      }
  };
  const lab = (d: ArrayLike<number>, i: number): Lab => rgbToLab(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]);
  // Wall pixels: off everything the 3D input draws by 2 px.
  const wallAt = new Int8Array(w * h);
  const wall = (i: number) => {
    if (!wallAt[i]) {
      let ok = input.isWall(i) && design.data[i * 4 + 3] > 0;
      if (ok)
        around(i, 2, 1, (j) => {
          if (drawn[j]) ok = false;
        });
      wallAt[i] = ok ? 1 : -1;
    }
    return wallAt[i] === 1;
  };
  // How far a picture's wall lies off the design's around i (Lab): one value per 3 × 3 px.
  const offsetOf = (picture: ArrayLike<number>) => {
    const cells = new Map<number, Lab>(),
      samples = new Map<number, Lab>();
    return (i: number): Lab => {
      const x = i % w,
        y = (i / w) | 0;
      const cell = (y - (y % 3)) * w + x - (x % 3);
      const was = cells.get(cell);
      if (was) return was;
      let v: number[][] = [[], [], []];
      for (const reach of [S.near, S.far]) {
        v = [[], [], []];
        around(cell, reach, 3, (j) => {
          if (!wall(j)) return;
          let s = samples.get(j);
          if (!s) {
            const p = lab(picture, j),
              d = lab(design.data, j);
            samples.set(j, (s = [p[0] - d[0], p[1] - d[1], p[2] - d[2]]));
          }
          for (let c = 0; c < 3; c++) v[c].push(s[c]);
        });
        if (v[0].length >= S.samples) break;
      }
      const m = v.map((a) => (a.length ? a.sort((p, q) => p - q)[a.length >> 1] : 0)) as Lab;
      cells.set(cell, m);
      return m;
    };
  };
  // The picture is read as it came: every decision before the first write.
  const picture = Uint8ClampedArray.from(out);
  const shift = offsetOf(picture),
    renderShift = offsetOf(render.data);
  const off = (d: ArrayLike<number>, i: number, s: Lab) => {
    const p = lab(d, i),
      q = lab(design.data, i);
    return Math.hypot(p[0] - q[0] - s[0], p[1] - q[1] - s[1], p[2] - q[2] - s[2]);
  };
  // Thick pieces that lost more than half of their core (their pixels with all four neighbours in them).
  const pieces: number[][] = [];
  const seen = new Uint8Array(w * h);
  for (let s = 0; s < thick.length; s++) {
    if (!thick[s] || seen[s]) continue;
    const piece = [s];
    seen[s] = 1;
    for (let k = 0; k < piece.length; k++)
      around(piece[k], 1, 1, (j) => {
        if (thick[j] && !seen[j]) {
          seen[j] = 1;
          piece.push(j);
        }
      });
    pieces.push(piece);
  }
  const gone = pieces.filter((piece) => {
    let judged = 0,
      lost = 0;
    for (const i of piece) {
      const x = i % w,
        y = (i / w) | 0;
      if (!x || !y || x === w - 1 || y === h - 1) continue;
      if (!body[i - 1] || !body[i + 1] || !body[i - w] || !body[i + w]) continue;
      const c = off(render.data, i, renderShift(i));
      if (c < S.clear) continue;
      judged++;
      if (off(picture, i, shift(i)) < S.keep * c) lost++;
    }
    return judged >= S.min && lost > S.lost * judged;
  });
  if (!gone.length) return none;
  const paste = new Uint8Array(w * h);
  if (mode === 'body3' || mode === 'body4') paste.set(whole);
  else for (const piece of mode === 'body1' ? gone : pieces) for (const i of piece) paste[i] = 1;
  const write = (i: number, d: ArrayLike<number>, s: Lab) => {
    const p = lab(d, i);
    const [r, g, b] = labToRgb(Math.max(0, Math.min(100, p[0] + s[0])), p[1] + s[1], p[2] + s[2]);
    out[i * 4] = r;
    out[i * 4 + 1] = g;
    out[i * 4 + 2] = b;
  };
  let pasted = 0,
    erased = 0;
  for (let i = 0; i < paste.length; i++)
    if (paste[i]) {
      // The shower keeps its own colour, moved in lightness as the wall around it is.
      write(i, render.data, [shift(i)[0] - renderShift(i)[0], 0, 0]);
      pasted++;
    }
  if (mode !== 'body3' && mode !== 'body4') return { pasted, erased };
  const R = S.reach;
  const zone = new Uint8Array(w * h);
  // The wall's offset for a pixel of the design: from the pixels around as light as it (the design's grout is
  // put back in another tone than its tiles).
  const alike = (i: number): Lab | undefined => {
    const L = lab(design.data, i)[0];
    const v: number[][] = [[], [], []];
    around(i, S.near, 3, (j) => {
      if (!wall(j)) return;
      const d = lab(design.data, j);
      if (Math.abs(d[0] - L) > S.alike) return;
      const p = lab(picture, j);
      for (let c = 0; c < 3; c++) v[c].push(p[c] - d[c]);
    });
    if (v[0].length < S.alikeSamples) return undefined;
    return v.map((a) => a.sort((p, q) => p - q)[a.length >> 1]) as Lab;
  };
  const offsets = new Map<number, Lab>();
  // body4: the design's lines, and the pixels beside them.
  const lineAt = new Int8Array(w * h);
  const isLine = (i: number) => {
    if (!lineAt[i]) {
      const v: number[] = [];
      around(i, 15, 3, (j) => {
        const far = Math.max(Math.abs((j % w) - (i % w)), Math.abs(((j / w) | 0) - ((i / w) | 0)));
        if (far >= 7) v.push(lab(design.data, j)[0]);
      });
      const mid = v.sort((p, q) => p - q)[v.length >> 1];
      lineAt[i] = Math.abs(lab(design.data, i)[0] - mid) > S.line ? 1 : -1;
    }
    return lineAt[i] === 1;
  };
  const nearLine = (i: number) => {
    let near = false;
    around(i, 1, 1, (j) => {
      if (!near && isLine(j)) near = true;
    });
    return near;
  };
  // Within R px of the shower: grown along the rows, then along the columns.
  const wide = new Uint8Array(w * h);
  for (let i = 0; i < body.length; i++)
    if (body[i])
      for (let x = Math.max(0, (i % w) - R); x <= Math.min(w - 1, (i % w) + R); x++)
        wide[i - (i % w) + x] = 1;
  for (let x = Math.max(0, x0 - R); x <= Math.min(w - 1, x1 + R); x++) {
    let last = -Infinity;
    const down = new Uint8Array(h);
    for (let y = 0; y < h; y++) {
      if (wide[y * w + x]) last = y;
      if (y - last <= R) down[y] = 1;
    }
    last = Infinity;
    for (let y = h - 1; y >= 0; y--) {
      if (wide[y * w + x]) last = y;
      const i = y * w + x;
      if (!(down[y] || last - y <= R)) continue;
      if (drawn[i] || !input.isWall(i) || !design.data[i * 4 + 3]) continue;
      if (off(picture, i, shift(i)) < S.edge) continue;
      const held = mode === 'body4' && nearLine(i);
      const s = alike(i) ?? (held ? undefined : shift(i));
      if (!s) continue;
      const d = off(picture, i, s);
      zone[i] = d < S.edge ? 0 : held ? 3 : d >= S.clear ? 2 : 1;
      if (zone[i]) offsets.set(i, s);
    }
  }
  const left: number[] = [];
  for (let i = 0; i < zone.length; i++) if (zone[i] === 2) left.push(i);
  // body4: a line's pixels beside a leftover (not running on along the line).
  for (const i of [...left])
    around(i, S.lineReach, 1, (j) => {
      if (zone[j] !== 3) return;
      zone[j] = 0;
      write(j, design.data, offsets.get(j)!);
      erased++;
    });
  for (let k = 0; k < left.length; k++) {
    around(left[k], 1, 1, (j) => {
      if (zone[j] === 1) {
        zone[j] = 2;
        left.push(j);
      }
    });
    write(left[k], design.data, offsets.get(left[k])!);
    erased++;
  }
  return { pasted, erased };
}

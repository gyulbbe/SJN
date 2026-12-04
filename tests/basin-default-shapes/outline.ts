/**
 * Step 97's outline of a registered photo's cut-out (docs/basin-default-shapes-20261205.md 7절): a few
 * numbers the M3 rule reads, from the alpha mask alone (alpha ≥ 128 is the product). Pure apart from
 * `readOutline`, which decodes a PNG.
 *
 * - The body: rows from the first one at least 35% as wide as the widest row (a tap on top is thinner)
 *   to the last product row.
 * - `widthAt(f)`: the body's width at fraction f of its height, over its widest row.
 * - `neck`: the narrowest body row between 30% and 85% of its height, over the widest row (a pedestal).
 * - `straight`: how much of the body's convex hull is long straight edges (segments of at least 8% of
 *   the hull's perimeter after a 1% simplification), 0–1: a box or a square bowl is high, a round one low.
 * - `holes`: background enclosed by the product (not reachable from the picture's edge), over the
 *   body's bounding box area (an open shelf under a basin).
 * - `topSegments`: the body's top edge (the first product pixel of each column, 8–92% across) as
 *   straight pieces after a simplification of 1% of the body's width: a square rim seen from the
 *   front or the front left is 1–3 pieces, a round one more.
 */
import sharp from 'sharp';

export type Mask = { width: number; height: number; on: Uint8Array };
export type Outline = {
  aspect: number;
  widthAt: (f: number) => number;
  neck: number;
  straight: number;
  holes: number;
  topSegments: number;
};

export async function readOutline(file: string): Promise<Outline> {
  const { data, info } = await sharp(file).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const on = new Uint8Array(info.width * info.height);
  for (let i = 0; i < on.length; i++) on[i] = data[i * 4 + 3] >= 128 ? 1 : 0;
  return outlineOf({ width: info.width, height: info.height, on });
}

type P = [number, number];
const cross = (o: P, a: P, b: P) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
function hull(points: P[]): P[] {
  const pts = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const lower: P[] = [],
    upper: P[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower.at(-2)!, lower.at(-1)!, p) <= 0) lower.pop();
    lower.push(p);
  }
  for (const p of pts.reverse()) {
    while (upper.length >= 2 && cross(upper.at(-2)!, upper.at(-1)!, p) <= 0) upper.pop();
    upper.push(p);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}
const dist = (a: P, b: P) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function simplify(points: P[], eps: number): P[] {
  if (points.length < 3) return points;
  const [a, b] = [points[0], points.at(-1)!];
  let far = 0,
    at = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const p = points[i];
    const len = dist(a, b) || 1;
    const d = Math.abs(cross(a, b, p)) / len;
    if (d > far) [far, at] = [d, i];
  }
  if (far <= eps) return [a, b];
  return [...simplify(points.slice(0, at + 1), eps).slice(0, -1), ...simplify(points.slice(at), eps)];
}

export function outlineOf({ width, height, on }: Mask): Outline {
  const rows: { left: number; right: number; count: number }[] = [];
  for (let y = 0; y < height; y++) {
    let left = -1,
      right = -1,
      count = 0;
    for (let x = 0; x < width; x++)
      if (on[y * width + x]) {
        if (left < 0) left = x;
        right = x;
        count++;
      }
    rows.push({ left, right, count });
  }
  const span = (r: (typeof rows)[number]) => (r.left < 0 ? 0 : r.right - r.left + 1);
  const widest = Math.max(...rows.map(span));
  if (!widest) throw new Error('empty cut-out');
  const top = rows.findIndex((r) => span(r) >= 0.35 * widest);
  let bottom = height - 1;
  while (bottom > top && !span(rows[bottom])) bottom--;
  const bodyH = bottom - top + 1;
  const widthAt = (f: number) =>
    span(rows[Math.min(bottom, Math.max(top, Math.round(top + f * (bodyH - 1))))]) / widest;
  let neck = 1;
  for (let f = 0.3; f <= 0.85; f += 0.01) neck = Math.min(neck, widthAt(f));
  // The body's hull: each body row's ends.
  const points: P[] = [];
  let x0 = width,
    x1 = 0;
  for (let y = top; y <= bottom; y++) {
    const r = rows[y];
    if (r.left < 0) continue;
    points.push([r.left, y], [r.right + 1, y]);
    x0 = Math.min(x0, r.left);
    x1 = Math.max(x1, r.right + 1);
  }
  const h = hull(points);
  const perimeter = h.reduce((s, p, i) => s + dist(p, h[(i + 1) % h.length]), 0);
  const diag = Math.hypot(x1 - x0, bodyH);
  // The closed hull simplified in two halves, split at the point farthest from its first one.
  let far = 0;
  for (let i = 1; i < h.length; i++) if (dist(h[0], h[i]) > dist(h[0], h[far])) far = i;
  const ring = [
    ...simplify(h.slice(0, far + 1), 0.01 * diag).slice(0, -1),
    ...simplify([...h.slice(far), h[0]], 0.01 * diag),
  ];
  let longEdges = 0;
  for (let i = 0; i + 1 < ring.length; i++) {
    const d = dist(ring[i], ring[i + 1]);
    if (d >= 0.08 * perimeter) longEdges += d;
  }
  // Holes: background in the body's box not reachable from the box's edge.
  const bw = x1 - x0,
    seen = new Uint8Array(bw * bodyH),
    stack: number[] = [];
  const push = (x: number, y: number) => {
    if (x < 0 || y < 0 || x >= bw || y >= bodyH) return;
    const i = y * bw + x;
    if (seen[i] || on[(y + top) * width + x + x0]) return;
    seen[i] = 1;
    stack.push(i);
  };
  for (let x = 0; x < bw; x++) {
    push(x, 0);
    push(x, bodyH - 1);
  }
  for (let y = 0; y < bodyH; y++) {
    push(0, y);
    push(bw - 1, y);
  }
  while (stack.length) {
    const i = stack.pop()!,
      x = i % bw,
      y = (i - x) / bw;
    push(x + 1, y);
    push(x - 1, y);
    push(x, y + 1);
    push(x, y - 1);
  }
  let holes = 0;
  for (let y = 0; y < bodyH; y++)
    for (let x = 0; x < bw; x++) if (!seen[y * bw + x] && !on[(y + top) * width + x + x0]) holes++;
  const tops: P[] = [];
  const a = x0 + Math.round(0.08 * bw),
    b = x1 - 1 - Math.round(0.08 * bw);
  for (let x = a; x <= b; x++)
    for (let y = top; y <= bottom; y++)
      if (on[y * width + x]) {
        tops.push([x, y]);
        break;
      }
  const topSegments = Math.max(0, simplify(tops, 0.01 * bw).length - 1);
  return {
    aspect: bodyH / widest,
    topSegments,
    widthAt,
    neck,
    straight: perimeter ? longEdges / perimeter : 0,
    holes: holes / (bw * bodyH),
  };
}

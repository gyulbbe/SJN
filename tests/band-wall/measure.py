"""Step 188 3절 (docs/band-wall-20261224.md), fixed before any new picture: how far the walls are from the design.
Usage: python tests/band-wall/measure.py <picture folder under each tree: raw | final-app | final-R1 | final-R2>  <tree>…
A wall is cut into 16 px cells (992 px wide); d = the mean Lab of the cell less the design's (soft.png).
  painted  share of the walls' own cells painted with another tile: |dL|>30 or |dab|>20, or (over 10) nearer the
           region's design colour than their own
  lost     the same for the region's cells, against the wall's colour
  flat     wall faces (regions too, 20 cells and more) whose fine detail (L less its blur) is under half the design's
  blotch   share of wall cells whose dL is over 6 from the face's median
  line     pixels within 3 px of a wall face's edge to the backdrop, darker than the design by over 25 L*
"""
import glob, json, os, sys
import numpy as np
from PIL import Image
from scipy.ndimage import binary_dilation, binary_erosion, uniform_filter
from skimage.color import rgb2lab

ROOT = 'test-results/band-wall/'
C = 16

def load(p, size):
    return rgb2lab(np.asarray(Image.open(p).convert('RGB').resize(size, Image.BILINEAR)) / 255.0)

def project(img, layout, size, mode):
    """The capture inside the model input's padding, at the answer's size."""
    k = size[0] / layout['width']
    w, h = round(layout['contentWidth'] * k), round(layout['contentHeight'] * k)
    out = Image.new(img.mode, size, 255 if img.mode == 'L' and mode == 'outside' else (0 if img.mode == 'L' else 'white'))
    out.paste(img.resize((w, h), Image.NEAREST if img.mode == 'L' else Image.BOX), (round(layout['x'] * k), round(layout['y'] * k)))
    return np.asarray(out)

def cells(v, m):
    H, W = m.shape
    gh, gw = H // C, W // C
    n = m[:gh * C, :gw * C].reshape(gh, C, gw, C).sum((1, 3))
    s = (v[:gh * C, :gw * C] * m[:gh * C, :gw * C, None]).reshape(gh, C, gw, C, 3).sum((1, 3))
    ok = n >= C * C * 0.75
    return s[ok] / n[ok][:, None]

def shift_of(tree, f):
    p = f'{ROOT}{tree}/refine-frames.json'
    return json.load(open(p)).get(f, [0, 0]) if os.path.exists(p) else [0, 0]

def one(tree, folder, f):
    s = f[:-11] if f[-11] == '-' else f.rsplit('-', 1)[0]
    d = f'{ROOT}{tree}/scenes/{s}/'
    im = Image.open(f'{ROOT}{tree}/{folder}/{f}').convert('RGB')
    size = im.size
    lab = rgb2lab(np.asarray(im) / 255.0)
    layout = json.load(open(d + 'layout.json'))['layout']
    ref = rgb2lab(project(Image.open(d + 'soft.png').convert('RGB'), layout, size, '') / 255.0)
    mask = project(Image.open(d + 'mask.png').convert('L'), layout, size, 'mask')
    out = project(Image.open(d + 'mask-outside.png').convert('L'), layout, size, 'outside') > 0
    faces = json.load(open(d + 'grounding.json'))['faces']
    dx, dy = shift_of(tree, f)
    if dx or dy:
        ref, mask, out = (np.roll(a, (dy, dx), (0, 1)) for a in (ref, mask, out))
    walls, region = [], None
    for i, r in enumerate(json.load(open(d + 'regions.json'))['regions']):
        g = faces.get(r['key'], {})
        if g.get('face') == 'floor':
            continue
        (walls.append((i + 1, False)) if not g.get('region') else walls.append((i + 1, True)))
        if g.get('region'):
            region = i + 1
    mean = lambda label: ref[mask == label].mean(0) if (mask == label).any() else None
    other = mean(region) if region else None
    row = dict(tree=tree, id=f[:-4], painted=0, own=0, lost=0, band=0, flat=0, blotch=0, line=0)
    for label, is_region in walls:
        m = mask == label
        if m.sum() < 200:
            continue
        a, b = cells(lab, m), cells(ref, m)
        if len(a):
            e = a - b
            far = (abs(e[:, 0]) > 30) | (np.hypot(e[:, 1], e[:, 2]) > 20)
            host = other if not is_region else None
            if is_region:
                # The wall around it: the largest wall face.
                big = max((w for w, r in walls if not r), key=lambda w: (mask == w).sum())
                host = mean(big)
            if host is not None:
                near = np.linalg.norm(a - host, axis=1) + 10 < np.linalg.norm(e, axis=1)
                far |= near
            if is_region:
                row['lost'] += int(far.sum()); row['band'] += len(a)
            else:
                row['painted'] += int(far.sum()); row['own'] += len(a)
                row['blotch'] += int((abs(e[:, 0] - np.median(e[:, 0])) > 6).sum())
        # Away from the face's edges, where a line or a neighbour is no detail of its tile.
        m2 = binary_erosion(m, iterations=6, border_value=1)
        w = m2.astype(float)
        cover = np.maximum(uniform_filter(w, 25), 1e-6)
        fine = lambda v: (v[..., 0] - uniform_filter(v[..., 0] * w, 25) / cover)[m2 & (cover > 0.6)]
        if m2.sum() > 20 * C * C and fine(ref).std() > 0.8 and fine(lab).std() < 0.5 * fine(ref).std():
            row['flat'] += 1
        edge = m & binary_dilation(out, iterations=3)
        row['line'] += int((edge & (lab[..., 0] < ref[..., 0] - 25)).sum())
    row['paintedShare'] = round(row['painted'] / max(1, row['own']), 3)
    row['lostShare'] = round(row['lost'] / row['band'], 3) if row['band'] else None
    row['blotchShare'] = round(row['blotch'] / max(1, row['own']), 3)
    return row

if __name__ == '__main__':
    folder = sys.argv[1]
    result = []
    for tree in sys.argv[2:]:
        rows = [one(tree, folder, os.path.basename(p)) for p in sorted(glob.glob(f'{ROOT}{tree}/{folder}/*.png'))]
        result += rows
        for part, pick in (('dev', lambda r: not r['id'].startswith('n')), ('new', lambda r: r['id'].startswith('n'))):
            q = [r for r in rows if pick(r)]
            if not q:
                continue
            lost = [r['lostShare'] for r in q if r['lostShare'] is not None]
            print(f"{tree:4} {folder:10} {part} n={len(q):2} painted {np.mean([r['paintedShare'] for r in q]):.3f}"
                  f" (over .1: {sum(r['paintedShare'] > .1 for r in q)}) lost {np.mean(lost):.3f} (over .5: {sum(x > .5 for x in lost)}/{len(lost)})"
                  f" flat {sum(r['flat'] for r in q)} in {sum(r['flat'] > 0 for r in q)} blotch {np.mean([r['blotchShare'] for r in q]):.3f} line {sum(r['line'] for r in q)}")
    json.dump(result, open(f'{ROOT}measure-{folder}.json', 'w'), indent=0)

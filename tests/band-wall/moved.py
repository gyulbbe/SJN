"""Step 189 (docs/band-wall-20261224.md 7.2): numbers and pictures of moved.ts's output.
Usage: python tests/band-wall/moved.py <out> [sheet folder]"""
import glob, json, os, sys
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

OUT = sys.argv[1]
SHEET = sys.argv[2] if len(sys.argv) > 2 else None
MODES = ('now', 'M1', 'M1s', 'M2')
PIECE, FAR = 30, 15


def lab(a):
    a = np.asarray(a, np.float32) / 255
    a = np.where(a <= .04045, a / 12.92, ((a + .055) / 1.055) ** 2.4)
    m = np.array([[.4124564, .3575761, .1804375], [.2126729, .7151522, .072175], [.0193339, .119192, .9503041]])
    xyz = a @ m.T / np.array([.95047, 1, 1.08883])
    f = np.where(xyz > .008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack([116 * f[..., 1] - 16, 500 * (f[..., 0] - f[..., 1]), 200 * (f[..., 1] - f[..., 2])], -1)


def rgb(p):
    return np.array(Image.open(p).convert('RGB'))


def project(d, name, W, H, dx, dy, nearest=False):
    """A capture-sized picture of the scene at the result's size, moved by the model's shift."""
    L = json.load(open(d + 'layout.json'))['layout']
    im = Image.open(d + name)
    im = im.convert('L' if nearest else 'RGB')
    w, h = im.size
    x = ((np.arange(W) - dx + .5) / W * L['width'] - L['x']) / L['contentWidth'] * w - .5
    y = ((np.arange(H) - dy + .5) / H * L['height'] - L['y']) / L['contentHeight'] * h - .5
    a = np.array(im)
    if nearest:
        return a[np.ix_(np.clip(np.round(y).astype(int), 0, h - 1), np.clip(np.round(x).astype(int), 0, w - 1))]
    g = np.meshgrid(y, x, indexing='ij')
    return np.stack([ndimage.map_coordinates(a[..., c].astype(np.float32), g, order=1, mode='nearest') for c in range(3)], -1)


def move(m, dx, dy):
    out = np.zeros_like(m)
    H, W = m.shape
    out[max(0, dy):H + min(0, dy), max(0, dx):W + min(0, dx)] = m[max(0, -dy):H - max(0, dy), max(0, -dx):W - max(0, dx)]
    return out


def main():
    rows = [r for f in sorted(glob.glob(OUT + '/rows-*.json')) for r in json.load(open(f))]
    table = []
    for r in rows:
        if not r['groups']:
            continue
        d = f"{OUT}/{r['root'].replace('test-results/', '').replace('/', '~')}/{r['id']}/"
        s = f"{r['root']}/scenes/{r['id'].rsplit('-', 1)[0]}/"
        fx = json.load(open(s + 'grounding.json', encoding='utf-8'))['scene']['fixtures']
        W, H = Image.open(d + 'raw.png').size
        sx, sy = r['frame']['dx'], r['frame']['dy']
        fixture = project(s, 'mask.png', W, H, sx, sy, True) == 255
        behind = project(s, 'behind.png', W, H, sx, sy)
        shown3d = project(s, 'capture.png', W, H, sx, sy)
        blab = lab(behind)
        for gi, g in enumerate(r['groups']):
            box, wide = np.zeros((H, W), bool), np.zeros((H, W), bool)
            for k in g['fixtures']:
                l, t, rr, b = fx[k]['box']
                bw, bh = rr - l, b - t
                cut = lambda e: (slice(max(0, int((t - bh * e) * H) + sy), int((b + bh * e) * H) + sy + 1),
                                 slice(max(0, int((l - bw * e) * W) + sx), int((rr + bw * e) * W) + sx + 1))
                box[cut(0)] = 1
                wide[cut(.3)] = 1
            render = fixture & box
            row = dict(root=r['root'], id=r['id'], group=g['fixtures'], kind=fx[g['fixtures'][0]]['kind'],
                       dx=g['dx'], dy=g['dy'], before=g['before'], after=g['after'], ratio=g['ratio'])
            for m in MODES:
                if not os.path.exists(d + m + '.png'):
                    continue
                far = np.linalg.norm(lab(rgb(d + m + '.png')) - blab, axis=-1) > FAR
                # Not a piece of wall: the other fixtures, the model's own fixtures as used, the render's when pasted.
                info = r.get(m) or {}
                product = fixture & ~render | (np.array(Image.open(d + f'drawn-{m}.png').convert('L')) > 0)
                if set(info.get('pasted', [])) & set(g['fixtures']):
                    product |= move(render, g['dx'], g['dy']) if m == 'M2' else render
                product = ndimage.binary_dilation(product, iterations=3)
                # A piece is over 4 px wide: thinner are the grout's brightness and the picture's border, on every picture.
                piece = ndimage.binary_opening(far & wide & ~product, np.ones((5, 5)))
                lab_, n = ndimage.label(piece, np.ones((3, 3)))
                sizes = np.bincount(lab_.ravel())[1:]
                left = int(sizes[sizes >= PIECE].sum())
                o = np.array(Image.open(d + f'outline-{m}.png').convert('L')) > 0 if os.path.exists(d + f'outline-{m}.png') else fixture
                o = o & ndimage.binary_dilation(box, iterations=60) & wide
                ref = move(render, g['dx'], g['dy']) if m == 'M2' else render
                others = fixture & ~render
                o &= ~others
                info = r.get(m) or {}
                gm = (info.get('groups') or [None] * 9)[gi] if info.get('groups') else None
                row[m] = dict(left=left, iou=round(float((o & ref).sum() / (o | ref).sum()), 3),
                              pasted=bool(set(info.get('pasted', [])) & set(g['fixtures'])),
                              size=gm and gm['size'], sized=gm and round(gm['sized'], 3))
            table.append(row)
            print(row['kind'], row['id'], row['root'][13:35], f"({g['dx']},{g['dy']}) {g['before']:.2f}->{g['after']:.2f} r{g['ratio']:.2f}",
                  *(f"| {m} left {row[m]['left']} iou {row[m]['iou']}{' pasted' if row[m]['pasted'] else ''}{' x%s %s' % (row[m]['size'], row[m]['sized']) if m == 'M1s' else ''}"
                    for m in MODES if m in row))
            if SHEET:
                ys, xs = np.nonzero(wide)
                c = (max(0, xs.min() - 20), max(0, ys.min() - 20), min(W, xs.max() + 20), min(H, ys.max() + 20))
                tiles = [Image.fromarray(shown3d.astype(np.uint8)), Image.open(d + 'raw.png').convert('RGB')] + [
                    Image.open(d + m + '.png').convert('RGB') for m in MODES if m in row]
                tiles = [t.crop(c) for t in tiles]
                w, h = tiles[0].size
                sheet = Image.new('RGB', ((w + 6) * len(tiles), h + 16), 'white')
                ImageDraw.Draw(sheet).text((2, 2), f"{row['root'][13:]} {row['id']} {g['dx']},{g['dy']} {g['before']:.2f}>{g['after']:.2f}  3D | AI | " + ' | '.join(m for m in MODES if m in row), fill='red')
                for i, t in enumerate(tiles):
                    sheet.paste(t, (i * (w + 6), 16))
                os.makedirs(SHEET, exist_ok=True)
                sheet.save(f"{SHEET}/{len(table):02d}-{row['id']}.png")
    json.dump(table, open(OUT + '/table.json', 'w'), indent=1)
    for m in MODES:
        print(m, 'left', sum(t[m]['left'] for t in table if m in t), 'min iou', min([t[m]['iou'] for t in table if m in t] or [0]))


main()

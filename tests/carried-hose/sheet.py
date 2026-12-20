"""Step 173 (docs/carried-hose-20261220.md), no AI call: blind sheet 20 from tests/carried-hose/rows.ts's json.
Per row: 3D input | left · right 1:1 (400 x 336 around the change) | left · right x4 of the change (100 x 84)
| left · right x4 of the render fixture's nearest edge (64 x 84). Which side is the candidate is drawn per row
(seeded) and kept only in <name>-key.json; -swap sheets put every row the other way. At most 8 rows a sheet.
  python tests/carried-hose/sheet.py rows.json docs/plans/pictures/hose-3d/20 c2-app "설명" [seed]
"""
import json, os, random, sys
from PIL import Image, ImageDraw, ImageFont

rows_file, out_dir, name, title = sys.argv[1:5]
seed = int(sys.argv[5]) if len(sys.argv) > 5 else 173
rows = json.load(open(rows_file, encoding='utf-8'))
rng = random.Random(seed)
font = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 18)
WIN, CH, ED = (400, 336), (100, 84), (64, 84)
Z = 4


def crop(img, cx, cy, w, h, z=1):
    W, H = img.size
    l = max(0, min(W - w, round(cx - w / 2)))
    t = max(0, min(H - h, round(cy - h / 2)))
    c = img.crop((l, t, l + w, t + h))
    return c.resize((w * z, h * z), Image.NEAREST) if z > 1 else c


def input_of(r, size):
    scene = r['file'][:-4]
    scene = scene[: scene.rfind('-')]
    cap = Image.open(os.path.join(r['root'], 'scenes', scene, 'capture.png')).convert('RGB')
    lay = r['layout']
    W, H = size
    placed = Image.new('RGB', (W // 2, H // 2), 'white')
    placed.paste(cap.resize((round(cap.width * lay['scale']), round(cap.height * lay['scale']))), (round(lay['x']), round(lay['y'])))
    return placed.resize((W, H), Image.NEAREST)


built, key = [], {}
for n, r in enumerate(rows, 1):
    app = Image.open(os.path.join(r['root'], r['app'], r['file'])).convert('RGB')
    cand = Image.open(os.path.join(r['root'], r['cand'], r['file'])).convert('RGB')
    cx, cy = r['centre']
    ex, ey = r['edge']
    inp = crop(input_of(r, app.size), cx, cy, *WIN)
    cells = lambda im: [crop(im, cx, cy, *WIN), crop(im, cx, cy, *CH, Z), crop(im, ex, ey, *ED, Z)]
    a, c = cells(app), cells(cand)
    cand_left = rng.random() < 0.5
    key[str(n)] = {'scene': r['file'], 'tree': r['tree'], 'candidate': '왼쪽' if cand_left else '오른쪽', 'changed': r['changed']}
    built.append((n, r['file'], inp, (c, a) if cand_left else (a, c)))

labels = ['3D 입력', '왼쪽 1:1', '오른쪽 1:1', '왼쪽 바뀐 곳 ×4', '오른쪽 바뀐 곳 ×4', '왼쪽 설비 가장자리 ×4', '오른쪽 설비 가장자리 ×4']


def sheet(part, swap):
    tiles_rows = []
    for n, file, inp, (left, right) in part:
        if swap:
            left, right = right, left
        tiles_rows.append((f'{n}. {file}', [inp, left[0], right[0], left[1], right[1], left[2], right[2]]))
    gap, head = 10, 26
    widths = [t.width for t in tiles_rows[0][1]]
    W = sum(widths) + gap * (len(widths) + 1)
    rowh = max(t.height for t in tiles_rows[0][1]) + head * 2
    out = Image.new('RGB', (W, 40 + rowh * len(tiles_rows)), 'white')
    d = ImageDraw.Draw(out)
    d.text((gap, 8), title + (' (좌우 반대)' if swap else ''), fill='black', font=font)
    y = 40
    for label, tiles in tiles_rows:
        d.text((gap, y + 2), label, fill='black', font=font)
        x = gap
        for t, lab in zip(tiles, labels):
            d.text((x, y + head + 2), lab, fill='#444', font=font)
            out.paste(t, (x, y + head * 2))
            x += t.width + gap
        y += rowh
    return out


os.makedirs(out_dir, exist_ok=True)
for k in range(0, len(built), 8):
    part = built[k:k + 8]
    idx = k // 8 + 1
    sheet(part, False).save(os.path.join(out_dir, f'{name}-{idx}.png'))
    sheet(part, True).save(os.path.join(out_dir, f'{name}-swap-{idx}.png'))
json.dump({'sheet': title, 'rows': key}, open(os.path.join(out_dir, f'{name}-key.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(built), 'rows')

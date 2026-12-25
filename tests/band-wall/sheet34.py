"""Step 191 (docs/first-frame-20261226.md 4절): the blind sheet 34, the app of step 190 (saved answers) against the
fixed first picture (new answers, same sentence and seed), both finished by today's app.
Usage: python tests/band-wall/sheet34.py [out]   (seed 191034 orders the rows and the sides; key.json keeps both)
Each row: the 3D with the products in their right place, left and right whole (1:1), then the toilet x3.
"""
import json, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont

T = 'test-results/first-frame/'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'docs/plans/pictures/first-frame/34'
Z, B, SEED = 3, 176, 191034
rgb = lambda p: Image.open(p).convert('RGB')

rows = []
for f in sorted(os.listdir(T + 'cf/raw')):
    room = f.rsplit('-', 1)[0]
    d = f'{T}cf/scenes/{room}'
    fixtures = json.load(open(d + '/grounding.json', encoding='utf-8'))['scene']['fixtures']
    layout = json.load(open(d + '/layout.json'))['layout']
    x0, y0, x1, y1 = next(v['box'] for v in fixtures if v['kind'] == 'toilet')
    rows.append(dict(id=f[:-4], design=d + '/input.png', app=f'{T}was/final-app/{f}', fixed=f'{T}cf/final-app/{f}',
                     at=[(layout['x'] + (x0 + x1) / 2 * layout['contentWidth']) / layout['width'],
                         (layout['y'] + (y0 + y1) / 2 * layout['contentHeight']) / layout['height']]))
same = [r['id'] for r in rows if (np.asarray(rgb(r['app'])) == np.asarray(rgb(r['fixed']))).all()]
rows = [r for r in rows if r['id'] not in same]
print(len(rows), 'rows; same to the byte:', same)
rnd = random.Random(SEED)
rnd.shuffle(rows)
assert not os.path.exists(OUT + '/ready.txt'), 'already judged or being judged'
os.makedirs(OUT, exist_ok=True)
font = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 20)
key = {}
for n, r in enumerate(rows, 1):
    a, b = rgb(r['app']), rgb(r['fixed'])
    W, H = a.size
    d3 = rgb(r['design']).resize(a.size, Image.LANCZOS)
    x, y = (int(np.clip(s * size - B / 2, 0, size - B)) for s, size in zip(r['at'], (W, H)))
    left = rnd.random() < 0.5
    key[n] = dict(id=r['id'], fixed='왼쪽' if left else '오른쪽', place=[x, y, B])
    for swap in (False, True):
        pair = [b, a] if left != swap else [a, b]
        S = Image.new('RGB', (3 * W + 16, H + Z * B + 72), 'white')
        g = ImageDraw.Draw(S)
        for i, (im, name) in enumerate(zip([d3] + pair, ('3D', '왼쪽', '오른쪽'))):
            px = i * (W + 8)
            g.text((px + 4, 2), f'{n}줄  {name}', fill='black', font=font)
            S.paste(im, (px, 32))
            g.text((px + 4, H + 38), f'{name} ×3', fill='black', font=font)
            S.paste(im.crop((x, y, x + B, y + B)).resize((Z * B, Z * B), Image.LANCZOS), (px, H + 72))
        S.save(f"{OUT}/row{'-swap' if swap else ''}-{n:02}.png")
json.dump(dict(sheet='34: 190 앱(저장 답) 대 고친 첫 장면(새 답), 다듬기는 같음, -swap은 좌우 반대', seed=SEED, rows=key),
          open(OUT + '/key.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
# The last file: the supervisor looks only once it is there, and nothing here is written over after it.
open(OUT + '/ready.txt', 'w').write('ready\n')

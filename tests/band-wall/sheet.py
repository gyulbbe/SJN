"""Step 189 5절 (docs/band-wall-20261224.md 7.5): the blind sheet 28, today's app against P3 + R2 + M1s.
Usage: python tests/band-wall/sheet.py [out]   [--first | --again]   (seed 189028 orders the rows and the sides; key.json keeps both)
Rows: 6 of the new 12 band rooms (the 4 whose two pictures differ most, the 2 least), 7 with a product put back,
3 put back nearest the threshold. Each: the 3D, left and right whole (1:1), then the place they differ most, x3.
"""
import json, os, random, sys
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy.ndimage import uniform_filter

R = 'test-results/band-wall/'
OUT = sys.argv[1] if len(sys.argv) > 1 else 'docs/plans/pictures/band-wall/28'
FIX = 'final-R2+M1s'
Z, B = 3, 176

def rgb(p):
    return Image.open(p).convert('RGB')

def design(root, id, size):
    s = id.rsplit('-', 1)[0]
    p = f'{root}/scenes/{s}/input.png'
    return rgb(p).resize(size, Image.LANCZOS)

def diff(a, b):
    return np.abs(np.asarray(a, int) - np.asarray(b, int)).max(2)

def share(a, b):
    return float((diff(a, b) > 12).mean())

def new12():
    rows = []
    for t_app, t_fix in ((R + 'app', R + 'P3'), (R + 'cf-app', R + 'cf')):
        for f in sorted(os.listdir(t_app + '/raw')):
            if f[0] == 'n' and os.path.exists(f'{t_fix}/{FIX}/{f}'):
                a, b = f'{t_app}/final-app/{f}', f'{t_fix}/{FIX}/{f}'
                rows.append(dict(part='band', id=f[:-4], root=t_fix, app=a, fixed=b, changed=share(rgb(a), rgb(b))))
    rows.sort(key=lambda r: -r['changed'])
    for r in rows:
        print(round(r['changed'], 3), r['id'])
    return rows[:4] + rows[-2:]

def saved(part, root, id, sheet):
    d = f"{R}{sheet}/{root.replace('test-results/', '').replace('/', '~')}/{id}/"
    return dict(part=part, id=id, root=root, app=d + 'now.png', fixed=d + 'M1s.png')

def tree(part, name, id):
    return dict(part=part, id=id, root=R + name, app=f'{R}{name}/final-app/{id}.png', fixed=f'{R}{name}/{FIX}/{id}.png')

T = 'test-results/'
# None of the ten new rooms was changed. Answers whose two pictures are the same to the eye (basins the paste
# replaces anyway: under 0.1% of the pixels) are left out.
MOVED = [
    tree('moved', 'path', '13-pair-black-right-189001'),
    saved('moved', T + 'olive-name-20261124/cur', 'olive-90-424242', 'm80'),
    tree('moved', 'cf', 'n10-square-near-beige-beigeStone-right-188188'),
    tree('moved', 'cf', '13-pair-black-right-187187'),
    saved('moved', T + 'basin-photo-c1/app', 'l-beige-90-777001', 'm80'),
]
s17 = json.load(open(R + 'm17/table.json'))
MOVED += [saved('moved', r['root'], r['id'], 'm17') for r in s17]
assert len(MOVED) == 7
if '--first' in sys.argv:
    # The sheet as first made and as the supervisor judged it (verdict.md), before three rows were changed.
    T7 = [('basin-photo-c1/app', 'l-beige-90-777001'), ('basin-photo/app', 'l-beige-90-424242'),
          ('hose-3d-20261222/app', 'photo-stone-right-basin-173173'), ('hose-3d-20261220/app', 'photo-white-right-basin-170170')]
    MOVED = [MOVED[0], saved('moved', T + 'olive-name-20261124/cur', 'olive-90-424242', 'm80'),
             *(saved('moved', T + r, i, 'm80') for r, i in T7), saved('moved', s17[0]['root'], s17[0]['id'], 'm17')]
NEAR = [
    saved('near', T + 'hose-3d-20261216/app', 'photo-beige-left-toilet-162162', 'm80'),
    saved('near', T + 'hose-3d-20261227/app', 'basin-black-back-u60-179179', 'm80'),
    tree('near', 'P3', '13-pair-black-right-187187'),
]

SEED, NAME = 189028, '28: 지금 앱 대 P3+R2+M1s, -swap은 좌우 반대'
if '--again' in sys.argv:
    # 28b (step 190): the six rooms made after M1s was chosen, seed 190190; only those whose two pictures differ.
    SEED, NAME = 190028, '28b: 지금 앱 대 새 기본(R2+M1s, 같은 AI 답), -swap은 좌우 반대'
    rows = [tree('again', 'again', f[:-4]) for f in sorted(os.listdir(R + 'again/raw'))]
    same = [r['id'] for r in rows if not diff(rgb(r['app']), rgb(r['fixed'])).any()]
    rows = [r for r in rows if r['id'] not in same]
    print('same to the byte:', len(same))
else:
    rows = new12() + MOVED + NEAR
rnd = random.Random(SEED)
rnd.shuffle(rows)
assert not os.path.exists(OUT + '/ready.txt'), 'already judged or being judged'
os.makedirs(OUT, exist_ok=True)
font = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 20)
key = {}
for n, r in enumerate(rows, 1):
    a, b = rgb(r['app']), rgb(r['fixed'])
    d3 = design(r['root'], r['id'], a.size)
    e = diff(a, b).astype(float)
    m = uniform_filter(e, B, mode='constant')
    cy, cx = np.unravel_index(m.argmax(), m.shape)
    W, H = a.size
    x, y = int(np.clip(cx - B // 2, 0, W - B)), int(np.clip(cy - B // 2, 0, H - B))
    left = rnd.random() < 0.5
    r['changed'] = share(a, b)
    key[n] = dict(part=r['part'], id=r['id'], root=r['root'], fixed='왼쪽' if left else '오른쪽', changedShare=round(r['changed'], 4), place=[x, y, B])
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
json.dump(dict(sheet=NAME, seed=SEED, rows=key), open(OUT + '/key.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
print(len(key), 'rows')
# The last file: the supervisor looks only once it is there, and nothing here is written over after it.
open(OUT + '/ready.txt', 'w').write('ready\n')

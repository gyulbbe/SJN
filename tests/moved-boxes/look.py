# Step 187 나: `3D input | app now | moved boxes` crops around the changed box. python look.py <place> <out> <scale> <index>…
import glob, json, sys
from PIL import Image, ImageDraw, ImageFont
place, out, scale = sys.argv[1], sys.argv[2], int(sys.argv[3])
rows = {}
for f in glob.glob('test-results/moved-boxes/rows-*.json'):
    for r in json.load(open(f)):
        rows[r['index']] = r
font = ImageFont.truetype('C:/Windows/Fonts/malgun.ttf', 18)
cells = []
for i in map(int, sys.argv[4:]):
    r = rows[i]
    x0, y0, x1, y1 = r['places'][place]['box']
    a = Image.open(f'test-results/moved-boxes/pictures/app/{i}.png').convert('RGB')
    b = Image.open(f'test-results/moved-boxes/pictures/{place}/{i}.png').convert('RGB')
    s = Image.open(r['root'] + '/scenes/' + r['id'].rsplit('-', 1)[0] + '/capture.png').convert('RGB').resize(a.size, 3)
    x0, y0, x1, y1 = max(0, x0 - 25), max(0, y0 - 25), min(a.width, x1 + 25), min(a.height, y1 + 25)
    w, h = (x1 - x0) * scale, (y1 - y0) * scale
    c = Image.new('RGB', (w * 3 + 16, h + 28), 'white')
    ImageDraw.Draw(c).text((4, 2), f'{i} {r["id"]}   3D | 지금 앱 | 옮긴 상자', fill='black', font=font)
    for k, p in enumerate((s, a, b)):
        c.paste(p.crop((x0, y0, x1, y1)).resize((w, h), 3), (k * (w + 8), 28))
    cells.append(c)
cols = 2
W = max(c.width for c in cells) + 16
pairs = [cells[k:k + cols] for k in range(0, len(cells), cols)]
S = Image.new('RGB', (W * cols, sum(max(c.height for c in p) + 10 for p in pairs)), 'white')
y = 0
for p in pairs:
    for k, c in enumerate(p):
        S.paste(c, (k * W, y))
    y += max(c.height for c in p) + 10
S.save(out)
print(S.size)

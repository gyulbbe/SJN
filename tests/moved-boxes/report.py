# Step 187 나: the table of docs/real-scenes-20261223.md 5절 from test-results/moved-boxes/rows-*.json.
import glob, json, statistics
rows = {}
for f in glob.glob('test-results/moved-boxes/rows-*.json'):
    for r in json.load(open(f)):
        rows[r['index']] = r
EXTRA = 'set-black-back-toilet'
extra = [r for r in rows.values() if r['id'].startswith(EXTRA)]
use = [r for r in rows.values() if not r['id'].startswith(EXTRA)]
moved = [r for r in use if 'places' in r]
print('answers', len(use), 'not aligned', sum(not r['aligned'] for r in use), 'shift', len(moved))
saved = [r['asSaved'] for r in moved if 'asSaved' in r]
print('same as saved', sum(v == 0 for v in saved), '/', len(saved), 'missing cuts', sum('missingCut' in r for r in moved))
for p in ['metalScores', 'recolouredCeramics', 'restoreFixtureLightness', 'finishFixtureBodies', 'trimProtrusions', 'trimCarried', 'trimBasinTaps', 'outlineScores', 'rare', 'all']:
    h = [(r, r['places'][p]) for r in moved if p in r['places']]
    px = [v['px'] for _, v in h]
    seen = [v['seen'] for _, v in h]
    flip = [(r['index'], r['id'], r['metal'], v['metal']) for r, v in h if 'metal' in v]
    print(p, 'changed', len(h), 'px', sum(px), 'med', statistics.median(px) if px else 0, 'max', max(px, default=0),
          'seen>=8', sum(seen), 'pics seen>=200', sum(s >= 200 for s in seen), 'flips', len(flip), 'used', sum('used' in v for _, v in h))
    for x in flip[:12]:
        print('   ', x)
    for r, v in sorted(h, key=lambda t: -t[1]['seen'])[:5]:
        print('    top', r['index'], r['id'], r['dx'], r['dy'], v)
for r in extra + [r for r in use if 'u72' in r['id']]:
    print(r)

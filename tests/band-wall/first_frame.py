"""Step 191 (docs/first-frame-20261226.md), no AI call: the rooms capture.ts drew with two versions of the app.
Usage: python tests/band-wall/first_frame.py <old tree> <new tree> [<old tree> <new tree> …]
Per room: which files are the same to the byte, and how far the fixtures of capture.png stand from mask.png's
(best shift of the mask's silhouette onto where the capture differs from the room without fixtures, px).
"""
import json, os, sys
import cv2
import numpy as np

FILES = ['capture.png', 'input.png', 'joints.png', 'behind.png', 'soft.png', 'mask.png', 'mask-outside.png',
         'mask-behind.png', 'mask-behind-outside.png', 'request-on.json', 'layout.json', 'regions.json']

def shift(d):
    cap, beh = (cv2.imread(f'{d}/{n}.png')[:, :, :3].astype(int) for n in ('capture', 'behind'))
    mask = cv2.imread(f'{d}/mask.png', 0) == 255
    shows = np.abs(cap - beh).max(2) > 10
    if not mask.any():
        return None
    a, b = np.fft.rfft2(shows.astype(np.float32)), np.fft.rfft2(mask.astype(np.float32))
    c = np.fft.irfft2(a * np.conj(b), s=mask.shape)
    y, x = np.unravel_index(np.argmax(c), c.shape)
    h, w = mask.shape
    # The share of the mask the capture shows nothing of: 0 when both stand at one place.
    return [int(x - w if x > w // 2 else x), int(y - h if y > h // 2 else y), round(float((mask & ~shows).sum() / mask.sum()), 3)]

rows = []
trees = sys.argv[1:]
for old, new in zip(trees[::2], trees[1::2]):
    for room in sorted(os.listdir(f'{old}/scenes')):
        o, n = f'{old}/scenes/{room}', f'{new}/scenes/{room}'
        differ = [f for f in FILES if open(f'{o}/{f}', 'rb').read() != open(f'{n}/{f}', 'rb').read()]
        rows.append(dict(room=room, differ=differ, old=shift(o), new=shift(n)))
print(len(rows), 'rooms;', sum(not r['differ'] for r in rows), 'same to the byte')
for r in rows:
    if r['differ'] or max(map(abs, (r['new'] or [0, 0])[:2])) > 1:
        print(r['room'], '| old', r['old'], '| new', r['new'], '|', ' '.join(r['differ']))
json.dump(rows, open(f'{trees[1]}/first-frame.json', 'w'))

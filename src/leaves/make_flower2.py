# お花2の線画から、花ぜんたい（viola.png）と、2枚の葉を横に並べた絵（viola_leaf.png）を作る
import os, numpy as np
from PIL import Image
from scipy import ndimage as nd
here = os.path.dirname(os.path.abspath(__file__)); K = 6; PAD = 4
def step(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def grow(m): return nd.gaussian_filter(nd.zoom(nd.gaussian_filter(m.astype(float), .55), K, order=3, mode='nearest', grid_mode=True), 3)
a = np.array(Image.open(f'{here}/flower2_drawing.png').convert('RGB')).astype(int); a = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), constant_values=255)
pick = lambda *c: (np.abs(a - np.array(c)).sum(2) < 4)
petal, leaf, mark, vein = pick(184, 202, 210), pick(102, 131, 145), pick(219, 218, 216), pick(207, 219, 219)
def region(line, x, y, what):
    lab, _ = nd.label(~line); v = lab[y + PAD, x + PAD]; r = lab == v; print(what, r.sum(), 'もれ' if v == lab[0, 0] or v == 0 else 'ok'); return r
near = lambda line, body, n=3: line & nd.binary_dilation(body, iterations=n)
def paint(base, layers):                                               # layers: [(マスク, 色, しきい値)] を順に重ねる
    c = np.ones(grow(petal).shape + (3,)) * base
    for m, col, lo, hi in layers: k = step(grow(m), lo, hi)[..., None]; c = c * (1 - k) + np.array(col) * k
    return c
def save(c, B, line, name=None):
    B = step(grow(B), .36, .58); e = (1 - step(B, .5, .95))[..., None]; c = c * (1 - e) + np.array(line) * e
    return Image.fromarray(np.dstack([c, B * 255]).clip(0, 255).astype('uint8'))
def clean(im, line): r = np.array(im).astype(float); r[r[..., 3] < 8, :3] = line; return Image.fromarray(r.astype('uint8'))
# 花
lab, _ = nd.label(~(petal | mark)); body = nd.binary_fill_holes(petal | mark); body = nd.binary_opening(body, iterations=1)
inner, eye = region(petal | mark, 87, 66, '模様'), region(mark, 86, 54, 'まん中')
edge = (184, 202, 210); im = save(paint((146, 166, 222), [(inner | near(mark, inner, 2), (98, 92, 172), .4, .6), (eye, (244, 208, 112), .4, .6), (mark, (219, 218, 216), .2, .42), (petal, edge, .22, .44)]), body, edge)
box = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox(); im = clean(im.crop(box), edge)
print('花', im.size, 'まん中', ((87 + PAD) * K - box[0]) / im.width, 1 - ((54 + PAD) * K - box[1]) / im.height); im.thumbnail((512, 512)); im.save(f'{here}/viola.png', optimize=True)
# 葉2枚
dark = (78, 106, 118); sheet = Image.new('RGBA', (560, 512), dark + (0,)); x = 0
for what, seed, base, tip in (('左の葉', (50, 150), (84, 122), (2, 169)), ('右の葉', (130, 152), (104, 145), (176, 172))):
    r = region(petal | leaf, *seed, what); ln = near(leaf | petal, r); im = save(paint((124, 164, 130), [(near(vein, r, 1) | vein & r, (200, 220, 196), .2, .42), (ln, dark, .22, .44)]), nd.binary_opening(nd.binary_fill_holes(r | ln), iterations=1), dark)
    bx, by, tx, ty = [(v + PAD) * K for v in (*base, *tip)]; w = Image.new('RGBA', (2400, 2400), dark + (0,)); w.paste(im, (1200 - bx, 1200 - by)); w = w.rotate(np.degrees(np.arctan2(tx - bx, by - ty)), Image.BICUBIC)
    box = w.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox(); w = w.crop(box); s = 512 / w.height; ax = (1200 - box[0]) / w.width; w = w.resize((round(w.width * s), 512), Image.LANCZOS)
    sheet.paste(w, (x, 0)); print(what, 'u', x, x + w.width, '軸', round(ax, 3)); x += w.width + 12
sheet = clean(sheet.crop((0, 0, x - 12, 512)), dark); print(sheet.size); sheet.save(f'{here}/viola_leaf.png', optimize=True)
v = Image.new('RGB', (1120, 540), (40, 40, 70)); f = Image.open(f'{here}/viola.png'); v.paste(f, (5, 5), f); v.paste(sheet, (540, 5), sheet); v.save(os.path.join(os.environ['OUT'], 'both.png'))

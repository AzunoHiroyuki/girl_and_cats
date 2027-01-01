# 花の線画から、手前の花びら（petal.png）と、手前の葉（blade.png）を取り出す
import os, numpy as np
from PIL import Image
from scipy import ndimage as nd
here = os.path.dirname(os.path.abspath(__file__)); K = 6; PAD = 4
def step(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def grow(m): return nd.gaussian_filter(nd.zoom(nd.gaussian_filter(m.astype(float), .55), K, order=3, mode='nearest', grid_mode=True), 3)
a = np.array(Image.open(f'{here}/flower_drawing.png').convert('RGB')).astype(int)
a = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), constant_values=255); g = a.sum(2) / 3
line, vein = g < 150, (g >= 150) & (g < 240); lab, n = nd.label(~line)
for name, seed, fill, dark, base, tip in (                            # base と tip は、絵の中の根元と先。根元が下になるように回す
    ('petal', (40, 50), (250, 246, 240), (214, 208, 206), (73, 42), (29, 61)),
    ('blade', (110, 75), (126, 168, 120), (200, 218, 184), (126, 138), (100, 12))):
    body = lab == lab[seed[1] + PAD, seed[0] + PAD]; print(name, body.sum(), 'leak' if lab[0, 0] == lab[seed[1] + PAD, seed[0] + PAD] else 'ok')
    near = line & nd.binary_dilation(body, iterations=3); B = nd.binary_opening(nd.binary_fill_holes(body | near), iterations=1)
    L, V, B = step(grow(line & B), .22, .44), step(grow(vein & B), .2, .42), step(grow(B), .36, .58)
    c = np.ones(L.shape + (3,)) * fill; c = c * (1 - V[..., None]) + np.array(dark) * V[..., None]
    L = np.maximum(L, 1 - step(B, .5, .95)); c = c * (1 - L[..., None]) + np.array((68, 94, 94)) * L[..., None]
    im = Image.fromarray(np.dstack([c, B * 255]).clip(0, 255).astype('uint8'))
    bx, by, tx, ty = [(v + PAD) * K for v in (*base, *tip)]; turn = np.degrees(np.arctan2(tx - bx, by - ty))
    im = im.rotate(turn, Image.BICUBIC, center=(bx, by), translate=(im.width // 2 - bx, im.height - 130 - by) if name == 'blade' else (im.width // 2 - bx, im.height // 2 - by))
    box = im.getchannel('A').point(lambda v: 255 if v > 20 else 0).getbbox(); cx = im.width // 2; im = im.crop(box)
    r = np.array(im).astype(float); r[r[..., 3] < 8, :3] = (68, 94, 94); im = Image.fromarray(r.astype('uint8'))
    im.thumbnail((640, 640)); im.save(f'{here}/{name}.png', optimize=True); print(im.size, 'axis', (cx - box[0]) / (box[2] - box[0]))
    o = Image.new('RGB', (660, 660), (40, 40, 70)); o.paste(im, (10, 10), im); o.save(os.path.join(os.environ['OUT'], name + '_view.png'))

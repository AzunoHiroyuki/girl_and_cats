# 描いてもらった葉の線画から、ふちのなめらかな色つきの葉の絵（big.png, fern.png）を作る
import os, numpy as np
from PIL import Image
from scipy import ndimage as nd
here = os.path.dirname(os.path.abspath(__file__)); K = 5; PAD = 3
def step(x, a, b): t = np.clip((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t)
def grow(m): return nd.gaussian_filter(nd.zoom(nd.gaussian_filter(m.astype(float), .55), K, order=3, mode='nearest', grid_mode=True), 3)
for name, fill, turn in (('big', (118, 160, 112), True), ('fern', (142, 178, 104), False)):
    a = np.array(Image.open(f'{here}/{name}_drawing.png').convert('RGB')).astype(int)
    a = np.pad(a, ((PAD, PAD), (PAD, PAD), (0, 0)), constant_values=255); g = a.sum(2) / 3
    line, vein = g < 150, (g >= 150) & (g < 240)
    lab, _ = nd.label(~line); body = lab != lab[0, 0]                 # 線の外がわとつながっていない所が、葉の中
    L, V, B = step(grow(line), .22, .44), step(grow(vein), .2, .42), step(grow(body), .36, .58)
    c = np.ones(L.shape + (3,)) * fill
    if name == 'fern':                                                # 葉のまん中ほど少し明るく
        d = nd.distance_transform_edt(B > .5); c = c * (.9 + .14 * np.clip(d / 22, 0, 1))[..., None]
    c = c * (1 - V[..., None]) + np.array((196, 214, 176)) * V[..., None]
    L = np.maximum(L, 1 - step(B, .5, .95)); c = c * (1 - L[..., None]) + np.array((68, 94, 94)) * L[..., None]
    im = Image.fromarray(np.dstack([c, B * 255]).clip(0, 255).astype('uint8'))
    if turn: im = im.transpose(Image.ROTATE_270)                       # 軸が下、葉先が上になるように立てる
    im.save(f'{here}/{name}.png', optimize=True); print(name, im.size, os.path.getsize(f'{here}/{name}.png'))
    o = Image.new('RGBA', im.size, (30, 30, 50, 255)); o.alpha_composite(im); o.save(os.path.join(os.environ['OUT'], name + '_view.png'))

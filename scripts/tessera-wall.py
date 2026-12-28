# The wall of Tessera's page (Tessera, 2026-12-27). Nothing here draws a tile. It scatters points,
# lets them push each other into rows that run around each work (Lloyd's relaxation with square cells turned along the flow, after
# Hausner, "Simulating Decorative Mosaics", 2001), breaks the glass where they meet, sets each piece a little crooked in rough
# mortar, and wears it. What comes out is a surface (which way every point faces, how high it stands, what it is made of); the page
# only brings the flame.   python3 scripts/tessera-wall.py wide|tall <folder of the three drawings> <out folder>
import sys, numpy as np
from PIL import Image
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter as blur, map_coordinates
kind, art, out = sys.argv[1:4]
rng = np.random.default_rng(1015)
wide = kind == "wide"
W, H = (2000, 1200) if wide else (960, 1920)
SIZE, FINE = (27, 12.5) if wide else (31, 15.5)
R = 178 if wide else 176
SITES = ({"two-halves": (330, 360), "tessera": (800, 820), "standing-in-the-water": (1080, 330), "the-place-kept": (1330, 850), "horus": (1690, 440)} if wide else
         {"standing-in-the-water": (660, 290), "two-halves": (270, 620), "tessera": (690, 940), "the-place-kept": (280, 1270), "horus": (670, 1600)})
FALL = .55
KEPT = (300, 900) if wide else (255, 1690)          # the place kept empty
names = list(SITES); C = np.array([SITES[n] for n in names], float)

def octaves(shape, *sig):
    z = np.zeros(shape)
    for s, a in sig:
        n = blur(rng.standard_normal(shape), s, mode="wrap"); z += a * n / n.std()
    return z

# the flow: how far each point is from the nearest work, softly joined, stirred a little
def field(x, y):
    d = np.stack([np.hypot(x - a, y - b) - R for a, b in C] + [np.hypot(x - KEPT[0], y - KEPT[1]) - 46])
    k = 70.0; s = -k * np.log(np.exp(-np.clip(d, -200, 3000) / k).sum(0))
    return d, s + 26 * np.sin(x * .0052 + 1.1) * np.sin(y * .0047 + .4)
q = 4; gy, gx = np.mgrid[0:H + 80:q, 0:W + 80:q].astype(float); gx -= 40; gy -= 40
d_, s_ = field(gx, gy); fy, fx = np.gradient(blur(s_, 3)); ANG = np.arctan2(fy, fx)
def look(a, p, order=0): return map_coordinates(a, [(p[:, 1] + 40) / q, (p[:, 0] + 40) / q], order=order, mode="nearest")
ins = d_[:len(C)].min(0)                              # <0 inside a work
sz = np.where(ins < -4, FINE, np.where(ins < 26, FINE * 1.35, SIZE * np.clip(.82 + ins / 700, .82, 1.12)))
which = d_[:len(C)].argmin(0)
ANG = np.where((ins < -4) & (which != names.index("horus")), 0.0, ANG)

n = int((q * q / sz ** 2).sum()); w = (1 / sz ** 2).ravel(); pick = rng.choice(w.size, n, replace=False, p=w / w.sum())
P = np.c_[gx.ravel()[pick], gy.ravel()[pick]] + rng.uniform(-2, 2, (n, 2))
# The Place Kept is a mosaic already, so it is laid as itself: thirty-six pieces and one of them away, set first and not moved
pk = C[names.index("the-place-kept")]; big = R * 1.36 / 6
P = P[np.abs(P - pk).max(1) > big * 3.12]; six = np.stack(np.meshgrid(np.arange(6), np.arange(6)), -1).reshape(-1, 2)
P = np.r_[pk + (six - 2.5) * big, P]; n = len(P); BA, BS = rng.normal(0, .035, 36), big * rng.uniform(.96, 1.0, 36); fixed = np.arange(n) < 36
def own_(pts=None):
    a, s = look(ANG, P), look(sz, P); a[:36], s[:36] = BA, BS; return a, s
def nearest(pts, k):
    a, s = own_(); t = cKDTree(P); _, i = t.query(pts, k=k, workers=-1)
    v = pts[:, None] - P[i]; ca, sa = np.cos(a[i]), np.sin(a[i])
    m = np.maximum(abs(v[..., 0] * ca + v[..., 1] * sa), abs(-v[..., 0] * sa + v[..., 1] * ca)) / s[i]
    return i, m
G = np.c_[gx.ravel(), gy.ravel()]
for it in range(34):
    i, m = nearest(G, 14); own = i[np.arange(len(G)), m.argmin(1)]
    c = np.bincount(own, minlength=n); keep = (c > 0) & ~fixed
    P[keep] = np.c_[np.bincount(own, G[:, 0], n), np.bincount(own, G[:, 1], n)][keep] / c[keep, None]
print(kind, n, "pieces")

# break the glass where two pieces meet; no cut is quite straight
Y, X = np.mgrid[0:H, 0:W].astype(float)
wob = lambda s, a: octaves((H, W), (s, a))
fine = blur(np.where(np.min([np.hypot(X - a, Y - b) for a, b in C], 0) < R - 4, .5, 1.0), 3)      # small pieces are cut with more care
Q = np.c_[(X + (wob(9, 1.0) + wob(2.2, .45)) * fine).ravel(), (Y + (wob(9, 1.0) + wob(2.2, .45)) * fine).ravel()]
i, m = nearest(Q, 14); o = np.argsort(m, 1)[:, :2]; r = np.arange(len(Q))
ID = i[r, o[:, 0]].reshape(H, W); S = own_()[1][ID]
edge = ((m[r, o[:, 1]] - m[r, o[:, 0]]).reshape(H, W)) * S / 2                        # how far inside its piece, in pixels
grout = (.045 * S + .5 * fine) * (1 + .35 * octaves((H, W), (14, 1)).clip(-1.5, 1.5) * .5)
chip = octaves((H, W), (1.6, .35), (4, .55)); inn = edge - grout + chip * np.clip(S / 22, .25, 1.2) * .9

# what each piece is made of
D, _ = field(P[:, 0], P[:, 1]); near = D[:len(C)].min(0); who = D[:len(C)].argmin(0); hole = D[-1]
u = rng.random(n); col = np.zeros((n, 3)); gold = np.zeros(n)
GLASS = np.array([(14, 44, 58), (18, 62, 70), (10, 30, 48), (26, 78, 80), (20, 40, 66), (38, 92, 88), (12, 22, 32)], float)
band = np.sin(_ * .021 + 1.2) * .5 + .5; pickc = np.clip((band * 5 + rng.normal(0, 1.1, n)).round(), 0, 6).astype(int)
col[:] = GLASS[pickc] * rng.uniform(.72, 1.3, (n, 1)) * rng.uniform(.93, 1.07, (n, 3))
GOLD = np.array((224, 158, 62.)); gd = lambda k: GOLD * rng.uniform(.72, 1.12, (k, 1)) * rng.uniform(.95, 1.05, (k, 3))
def gild(mask): gold[mask] = 1; col[mask] = gd(mask.sum())
gild((near > 0) & (u < .05 + .5 * np.exp(-((near - 34) / 16) ** 2) + .13 * np.exp(-near / 120)))   # sparks, thicker close to the works
gild((near >= -4) & (near < 15))                                                          # the ring
gild((hole < 14) & (hole > 0))
pics = {k: np.asarray(Image.open(f"{art}/{f}.png").convert("RGB"), float) for k, f in (("two-halves", "halves"), ("the-place-kept", "place"), ("standing-in-the-water", "water"))}
box = {"two-halves": (62, 62, 938), "the-place-kept": (90, 90, 910), "standing-in-the-water": (130, 90, 1130)}
for j, nm in enumerate(names):
    I = (who == j) & (near < -4); p = (P[I] - C[j]) / R; k = I.sum(); jit = rng.uniform(.8, 1.16, (k, 1))
    if nm in pics:
        im = pics[nm]; im = np.stack([blur(im[..., c], 7) for c in range(3)], -1); x0, y0, x1 = box[nm]; s = x1 - x0
        xy = np.clip(np.c_[x0 + (p[:, 0] + 1) / 2 * s, y0 + (p[:, 1] + 1) / 2 * s].astype(int), 0, [im.shape[1] - 1, im.shape[0] - 1]); c = im[xy[:, 1], xy[:, 0]]
        lum = c.mean(1); sat = c.max(1) - c.min(1)
        if nm == "standing-in-the-water": g = lum > 44 + rng.normal(0, 9, k); c = np.array((9, 17, 30)) + (lum ** .9)[:, None] * np.array((3.6, 3.3, 2.7)); 
        elif nm == "two-halves": g = np.zeros(k, bool); dark = sat < 60; c = np.where(dark[:, None], (30, 36, 40), np.minimum(c * 1.35, 255)); edgec = (lum < 105) & ~dark; c[edgec] = (38, 14, 8)
        else:
            c = np.tile(np.array((14, 18, 22.)), (k, 1)); g = np.zeros(k, bool); me = np.where(I)[0]; b36 = me < 36
            GL = np.array([(60, 132, 124), (84, 160, 150), (44, 104, 108), (110, 172, 158), (58, 104, 128)], float); c[b36] = GL[rng.integers(0, 5, b36.sum())]; g[me == 25] = True
        cc = c * jit; cc[g] = gd(g.sum()); col[I] = cc; q_ = np.zeros(k); q_[g] = 1; gold[I] = q_
    elif nm == "horus":
        rr = np.hypot(*p.T); c = np.tile(np.array((10, 14, 18.)), (k, 1)) * jit; g = (rr > .36) & (rr < .80); c[g] = gd(g.sum()); col[I] = c; gold[I] = g * 1.
    else:                                            # one token, broken in two: each half another colour
        brk = .10 * np.sin(p[:, 1] * 7) + .07 * np.sin(p[:, 1] * 17 + 1); t = p[:, 0] - brk; rr = np.hypot(*p.T)
        c = np.tile(np.array((12, 16, 20.)), (k, 1)) * jit; left = (t < -.09) & (rr < .82); right = (t > .09) & (rr < .82)
        c[right] = np.array((70, 158, 148.)) * rng.uniform(.75, 1.2, (right.sum(), 1)); c[left] = gd(left.sum()); col[I] = c; gold[I] = left * 1.

gone = (np.arange(n) == 15) | (hole < 0) | ((rng.random(n) < .004) & (near > 40))
for j in np.where((near > 30) & (rng.random(n) < .0009))[0]: gone |= (np.hypot(*(P - P[j]).T) < SIZE * 1.1) & (near > 25)
# where the wall has come down: whole pieces, never near a work, and what is behind it shows (the page puts an older wall there)
big_ = octaves((H, W), (74, 1), (30, .45)); at_ = big_[np.clip(P[:, 1], 0, H - 1).astype(int), np.clip(P[:, 0], 0, W - 1).astype(int)]
fell = (near > 44) & (hole > 40) & (at_ - np.clip((95 - near) / 60, 0, 1) * .9 > FALL); gone |= fell
tilt = rng.normal(0, .115, (n, 2)); tilt[near < -4] *= .75; tilt[:36] *= .55; tilt[gold > 0] *= 1.25; up = rng.normal(0, .9, n); up[gone] = -99

# the surface: a piece stands proud, rounded at its broken edges, crooked, its face not quite flat
cover = np.clip(inn / 1.1, 0, 1) * ~gone[ID]; bev = np.clip(inn / (S * (.05 + .12 * fine)), 0, 1); rise = np.sqrt(1 - (1 - bev) ** 2)
face = octaves((H, W), (6, .55), (1.3, .11)) + octaves((H, W), (22, .9))
tile = 6.5 * rise + up[ID] + tilt[ID, 0] * (X - P[ID, 0]) + tilt[ID, 1] * (Y - P[ID, 1]) + face * .55
bed = -2.2 + octaves((H, W), (1.3, .32), (3, .6), (11, .7))
bed = np.where(gone[ID], bed - 1.2 * np.clip(inn / 3, 0, 1), bed)
h = np.where(cover > 0, np.maximum(bed, bed + (tile - bed) * cover), bed)
from scipy.ndimage import distance_transform_edt
deep = distance_transform_edt(fell[ID]) + octaves((H, W), (2.2, 1.3), (7, 2.2))                 # a broken lip of mortar, then nothing
h = np.where(fell[ID], h - 7 * np.clip((deep - 4) / 5, 0, 1), h)
ny, nx = np.gradient(h); ln = np.sqrt(nx ** 2 + ny ** 2 + 1); nx, ny = -nx / ln, -ny / ln
ao = np.clip(1 - np.clip(blur(h, 5) - h, 0, 9) / 8, .18, 1)
mort = np.array((92, 80, 66.)) * (1 + .13 * octaves((H, W), (1.1, .6), (16, .8)))[..., None]
grime = np.clip(.86 + .12 * octaves((H, W), (30, 1)), .55, 1.08) * (1 - .35 * np.clip(1 - inn / 3, 0, 1) * cover)
streak = 1 + .10 * octaves((H, W), (3.5, 1)); A = np.where(cover[..., None] > .5, col[ID] * (grime * streak)[..., None], mort) * ao[..., None]
M = np.where(cover > .5, gold[ID] * np.clip(.8 + .35 * octaves((H, W), (2.5, .5), (9, .7)), .15, 1), 0); glass = cover
Image.fromarray(np.clip(A, 0, 255).astype(np.uint8)).save(f"{out}/{kind}-colour.webp", quality=84, method=6)
b = lambda a: np.clip(a * 127.5 + 127.5, 0, 255); hh = np.clip((h + 6) / 18, 0, 1) * 255; mm = np.where(cover > .5, 90 + 165 * M, 0)   # 0 mortar, 90 glass, up to 255 gold
# each map is made smaller alone, so none bleeds into the next; light enough for a phone
small = lambda m: np.asarray(Image.fromarray(m.astype(np.uint8)).resize((int(m.shape[1] * .6), int(m.shape[0] * .6)), Image.LANCZOS))
Image.fromarray(np.block([[small(b(nx)), small(b(ny))], [small(hh), small(mm)]])).save(f"{out}/{kind}-surface.webp", quality=30, method=4)

# a still, for a page without WebGL: one flame, held near the middle
lx, ly, lz = W * .47, H * .42, 260.; vx, vy = lx - X, ly - Y; dist = np.sqrt(vx ** 2 + vy ** 2 + lz ** 2); L = (vx / dist, vy / dist, lz / dist); nz = np.sqrt(1 - np.clip(nx ** 2 + ny ** 2, 0, 1))
dif = np.clip(nx * L[0] + ny * L[1] + nz * L[2], 0, 1); hz_ = L[2] + 1; hl = np.sqrt(L[0] ** 2 + L[1] ** 2 + hz_ ** 2); spec = np.clip((nx * L[0] + ny * L[1] + nz * hz_) / hl, 0, 1)
fall = 1 / (1 + (dist / 520) ** 2) * 1.9; a = (A / 255) ** 2.2; fl = np.array((1, .72, .42)); gl = (cover * (1 - M))[..., None]
img = a * fl * (dif * fall)[..., None] * 1.5 + a * fl * (M * spec ** 26 * fall * 9)[..., None] + (a + .02) * fl * gl * (spec ** 60 * fall * 1.6)[..., None] + a * .02
img = img / (1 + img * .35); Image.fromarray((np.clip(img, 0, 1) ** (1 / 2.2) * 255).astype(np.uint8)).save(f"{out}/{kind}-still.webp", quality=62, method=6)
print({k: (round(v[0] / W, 4), round(v[1] / H, 4)) for k, v in SITES.items()}, "R", R, "kept", KEPT, W, H)

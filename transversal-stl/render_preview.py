"""Render a shaded 3D preview PNG of the assembled model (no GPU needed).

    python3 render_preview.py preview_3d.png
"""
import sys
from pathlib import Path

import numpy as np
sys.path.insert(0, str(Path(__file__).parent))
import make_stl as m
from PIL import Image, ImageFilter

meshes = [(m.diagram, (0.80, 0.80, 0.78))]
for k in m.show:
    meshes.append((m.extrude(m.to_mm(m.angles[k][0]), m.WEDGE_THICK),
                   (0.91, 0.40, 0.24) if m.is_acute(k) else (0.22, 0.52, 0.85)))

W, H, SS = 1600, 1100, 2
w, h = W * SS, H * SS
def normalize(v): return v / np.linalg.norm(v)

eye = np.array([-70.0, -190.0, 185.0]); target = np.array([0.0, 0.0, 0.0])
fwd = normalize(target - eye); right = normalize(np.cross(fwd, [0, 0, 1])); up = np.cross(right, fwd)
f = 2.6 * w / 2
light = normalize(np.array([-0.45, -0.25, 1.0]))

def proj_cam(P):
    d = P - eye
    x, y, z = d @ right, d @ up, d @ fwd
    return np.stack([w / 2 + f * x / z, h / 2 - f * y / z, z], -1)

# light-space orthographic projection for shadow map
lr = normalize(np.cross(light, [0, 1, 0])); lu = np.cross(lr, light)
SM, SR = 2048, 110.0
def proj_light(P):
    return np.stack([(P @ lr / SR + 1) * SM / 2, (1 - P @ lu / SR) * SM / 2, -(P @ light)], -1)

def raster(tris2d, ids, W_, H_):
    depth = np.full((H_, W_), np.inf); idb = np.full((H_, W_), -1)
    for t, i in zip(tris2d, ids):
        (x0, y0, z0), (x1, y1, z1), (x2, y2, z2) = t
        xmin, xmax = int(max(0, np.floor(min(x0, x1, x2)))), int(min(W_ - 1, np.ceil(max(x0, x1, x2))))
        ymin, ymax = int(max(0, np.floor(min(y0, y1, y2)))), int(min(H_ - 1, np.ceil(max(y0, y1, y2))))
        if xmin > xmax or ymin > ymax: continue
        X, Y = np.meshgrid(np.arange(xmin, xmax + 1) + 0.5, np.arange(ymin, ymax + 1) + 0.5)
        den = (y1 - y2) * (x0 - x2) + (x2 - x1) * (y0 - y2)
        if abs(den) < 1e-12: continue
        a = ((y1 - y2) * (X - x2) + (x2 - x1) * (Y - y2)) / den
        b = ((y2 - y0) * (X - x2) + (x0 - x2) * (Y - y2)) / den
        c = 1 - a - b
        ins = (a >= 0) & (b >= 0) & (c >= 0)
        z = 1 / (a / z0 + b / z1 + c / z2)
        sub = depth[ymin:ymax + 1, xmin:xmax + 1]; sid = idb[ymin:ymax + 1, xmin:xmax + 1]
        upd = ins & (z < sub)
        sub[upd] = z[upd]; sid[upd] = i
    return depth, idb

tris, cols, norms = [], [], []
for mesh, col in meshes:
    for tri, n in zip(mesh.triangles, mesh.face_normals):
        tris.append(tri); cols.append(col); norms.append(n)
# ground plane
G = 220
ground = np.array([[-G, -G, 0], [G, -G, 0], [G, G, 0], [-G, G, 0]], float) - [0, 0, 0.01]
tris += [ground[[0, 1, 2]], ground[[0, 2, 3]]]; cols += [(0.96, 0.965, 0.975)] * 2; norms += [np.array([0, 0, 1.0])] * 2
tris = np.array(tris); cols = np.array(cols); norms = np.array(norms)
N = len(tris)

depth, idb = raster(proj_cam(tris), range(N), w, h)

# reconstruct world positions per pixel
ys, xs = np.nonzero(idb >= 0)
z = depth[ys, xs]
P = eye + (((xs + 0.5 - w / 2) / f)[:, None] * right - ((ys + 0.5 - h / 2) / f)[:, None] * up + fwd) * z[:, None]
fid = idb[ys, xs]
n = norms[fid]
# soft contact shadow from the footprint, nudged away from the light
from PIL import ImageDraw
from shapely.ops import unary_union
foot = unary_union([m.to_mm(m.diagram_2d)] + [m.to_mm(m.angles[k][0]) for k in m.show])
RES, EXT = 4.0, 110.0
mask = Image.new("L", (int(2 * EXT * RES), int(2 * EXT * RES)), 0)
dr = ImageDraw.Draw(mask)
for g in getattr(foot, "geoms", [foot]):
    dr.polygon([((x + EXT) * RES, (EXT - y) * RES) for x, y in g.exterior.coords], fill=255)
soft = np.asarray(mask.filter(ImageFilter.GaussianBlur(3.5 * RES)), float) / 255
tight = np.asarray(mask.filter(ImageFilter.GaussianBlur(0.8 * RES)), float) / 255
off = -light[:2] / light[2] * 4.0
gx = np.clip(((P[:, 0] - off[0] + EXT) * RES).astype(int), 0, mask.size[0] - 1)
gy_ = np.clip(((EXT - (P[:, 1] - off[1])) * RES).astype(int), 0, mask.size[1] - 1)
gx2 = np.clip(((P[:, 0] + EXT) * RES).astype(int), 0, mask.size[0] - 1)
gy2 = np.clip(((EXT - P[:, 1]) * RES).astype(int), 0, mask.size[1] - 1)
lit = 1 - 0.55 * soft[gy_, gx] - 0.25 * tight[gy2, gx2]
diff = np.clip(n @ light, 0, 1)
view = normalize(eye - P.mean(0))
hvec = normalize(light + view)
spec = np.clip(n @ hvec, 0, 1) ** 40 * 0.18 * (fid < N - 2)
isg = fid >= N - 2
shade = np.where(isg, 0.97 * lit, 0.42 + 0.58 * diff)
img = np.ones((h, w, 3))
# background gradient
gy = np.linspace(0, 1, h)[:, None, None]
img[:] = np.array([0.93, 0.94, 0.96]) * (1 - (1 - gy) * 0.06)
c = cols[fid] * shade[:, None] + spec[:, None]
# ground fades into background with distance
fade = np.clip((np.hypot(P[:, 0], P[:, 1]) - 100) / 110, 0, 1)[:, None] * isg[:, None]
c = c * (1 - fade) + img[ys, xs] * fade
img[ys, xs] = np.clip(c, 0, 1)

# edge lines where face id/normal changes (crisp CAD look)
nid = np.zeros((h, w, 3)); nid[ys, xs] = n
dz = np.zeros((h, w), bool)
for a, b in [(np.s_[1:, :], np.s_[:-1, :]), (np.s_[:, 1:], np.s_[:, :-1])]:
    e = (np.abs(np.nan_to_num(nid[a] - nid[b])).sum(-1) > 0.3) | (np.abs(depth[a] - depth[b]) > 3)
    e &= (idb[a] < N - 2) | (idb[b] < N - 2)
    dz[a] |= e
img[dz] *= 0.55


out = Image.fromarray((img * 255).astype(np.uint8)).resize((W, H), Image.LANCZOS)
out.save(sys.argv[1])

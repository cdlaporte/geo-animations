"""Build printable STLs for a 3D transversal diagram with angle wedges.

The diagram is two parallel bars crossed by a transversal bar. Two acute and
two obtuse sector-shaped wedges lie flat on the table and nest into any of the
eight angles, snug against the bars. Print the acute pair in one color and the
obtuse pair in another.

Dimensions below are in inches; the STLs are written in millimeters.

    pip install trimesh shapely manifold3d mapbox_earcut matplotlib
    python3 make_stl.py
"""

import math
from pathlib import Path

import numpy as np
import trimesh
from shapely import affinity
from shapely.geometry import Point, Polygon, box
from shapely.ops import unary_union

IN = 25.4  # mm per inch

SCALE = 1.2             # grows every size below; clearance and engraving stay fixed
LENGTH = 5.0 * SCALE    # parallel lines run the full length
HEIGHT = 4.0 * SCALE    # transversal is trimmed to this height
BAR_WIDTH = 0.25 * SCALE
BAR_THICK = 5 / 16 * SCALE
LINE_Y = 0.95 * SCALE   # parallel line centers at y = +/-LINE_Y
ANGLE_DEG = 55          # acute angle between transversal and parallel lines
WEDGE_R = 0.75 * SCALE  # small enough that no two wedges ever collide
WEDGE_THICK = 0.25 * SCALE  # a bit thinner than the bars so the lines stand proud
CLEARANCE = 0.015       # gap between wedge and bar, per side
CHEVRON_DEPTH = 0.04    # engraved ">" parallel marks

OUT = Path(__file__).parent

theta = math.radians(ANGLE_DEG)
u = np.array([math.cos(theta), math.sin(theta)])   # along the transversal
n = np.array([-math.sin(theta), math.cos(theta)])  # normal to the transversal


def half_plane(normal, offset, big=50.0):
    """Polygon approximating {p : normal . p >= offset}."""
    normal = np.asarray(normal, float)
    tangent = np.array([-normal[1], normal[0]])
    base = normal * offset
    pts = [base + tangent * big, base + tangent * big + normal * big,
           base - tangent * big + normal * big, base - tangent * big]
    return Polygon(pts)


def extrude(poly, height):
    pieces = getattr(poly, "geoms", [poly])
    return trimesh.util.concatenate(
        [trimesh.creation.extrude_polygon(p, height * IN) for p in pieces])


def to_mm(poly):
    return affinity.scale(poly, IN, IN, origin=(0, 0))


# --- Diagram -----------------------------------------------------------------
parallel = [box(-LENGTH / 2, y - BAR_WIDTH / 2, LENGTH / 2, y + BAR_WIDTH / 2)
            for y in (-LINE_Y, LINE_Y)]
transversal = affinity.rotate(box(-10, -BAR_WIDTH / 2, 10, BAR_WIDTH / 2),
                              ANGLE_DEG, origin=(0, 0))
transversal = transversal.intersection(box(-10, -HEIGHT / 2, 10, HEIGHT / 2))
diagram_2d = unary_union(parallel + [transversal])


def chevron(cx, cy, size=0.16 * SCALE, stroke=0.05 * SCALE):
    """A '>' shape centered on (cx, cy), used to mark the lines as parallel."""
    from shapely.geometry import LineString
    pts = [(cx - size / 2, cy + size * 0.6), (cx + size / 2, cy), (cx - size / 2, cy - size * 0.6)]
    return LineString(pts).buffer(stroke / 2, cap_style=2, join_style=2)


marks = unary_union([chevron(LENGTH / 2 - 0.35 * SCALE, y) for y in (-LINE_Y, LINE_Y)])
diagram = extrude(to_mm(diagram_2d), BAR_THICK)
cut = extrude(to_mm(marks), CHEVRON_DEPTH + 0.05)
cut.apply_translation([0, 0, (BAR_THICK - CHEVRON_DEPTH) * IN])
diagram = diagram.difference(cut)


# --- Wedges ------------------------------------------------------------------
def wedge_at(line_y, side_par, side_trans):
    """Sector in the angle above/below (side_par=+/-1) a parallel line and on
    one side (side_trans=+/-1) of the transversal, apex in the bars' corner."""
    off = BAR_WIDTH / 2 + CLEARANCE
    a = half_plane((0, side_par), side_par * line_y + off)
    b = half_plane(side_trans * n, off)
    # Apex: y = line_y + side_par*off and n.p = side_trans*off
    y = line_y + side_par * off
    x = (side_trans * off - n[1] * y) / n[0]
    apex = (x, y)
    region = a.intersection(b)
    sector = region.intersection(Point(apex).buffer(WEDGE_R, quad_segs=96))
    return sector, apex


# Name the eight angles at the two intersections. side_trans=+1 is the left
# side of the transversal (n points up-left).
angles = {}
for line_name, ly in (("top", LINE_Y), ("bottom", -LINE_Y)):
    for vert, sp in (("above", 1), ("below", -1)):
        for horiz, st in (("left", 1), ("right", -1)):
            angles[(line_name, vert, horiz)] = wedge_at(ly, sp, st)


def is_acute(key):
    _, vert, horiz = key
    # Transversal rises to the right, so above-right and below-left are acute.
    return (vert, horiz) in (("above", "right"), ("below", "left"))


def canonical(poly, apex):
    return affinity.translate(poly, -apex[0], -apex[1])


acute_shape = canonical(*angles[("top", "above", "right")])
obtuse_shape = canonical(*angles[("top", "above", "left")])

# Sanity: every angle's wedge is congruent to one of the two shapes, overlaps
# no bar, stays inside the diagram's footprint, and no two wedges collide (so
# all eight angles can hold a wedge at once).
footprint = box(-LENGTH / 2, -HEIGHT / 2, LENGTH / 2, HEIGHT / 2)
for key, (poly, apex) in angles.items():
    ref = acute_shape if is_acute(key) else obtuse_shape
    assert abs(poly.area - ref.area) < 1e-6, key
    assert poly.intersection(diagram_2d).area < 1e-9, key
    assert footprint.contains(poly), key
keys = list(angles)
for i, a in enumerate(keys):
    for b in keys[i + 1:]:
        assert angles[a][0].distance(angles[b][0]) > 0.1, (a, b)


def wedge_mesh(shape):
    return extrude(to_mm(shape), WEDGE_THICK)


def layout_pair(shape):
    """Two copies of a wedge side by side, ready to print."""
    m1 = wedge_mesh(shape)
    m2 = m1.copy()
    w = m1.bounds[1][0] - m1.bounds[0][0]
    m2.apply_translation([w + 6, 0, 0])
    return trimesh.util.concatenate([m1, m2])


diagram.export(OUT / "transversal_diagram.stl")
wedge_mesh(acute_shape).export(OUT / "wedge_acute.stl")
wedge_mesh(obtuse_shape).export(OUT / "wedge_obtuse.stl")
layout_pair(acute_shape).export(OUT / "wedges_acute_x2.stl")
layout_pair(obtuse_shape).export(OUT / "wedges_obtuse_x2.stl")

# Assembled preview: a same-side interior pair (top-below-right obtuse and
# bottom-above-right acute), each with a congruent partner: corresponding for
# the acute pair, alternate interior for the obtuse pair.
show = [("top", "above", "right"), ("bottom", "above", "right"),
        ("top", "below", "right"), ("bottom", "above", "left")]
parts = [diagram]
for key in show:
    poly, _ = angles[key]
    parts.append(extrude(to_mm(poly), WEDGE_THICK))
trimesh.util.concatenate(parts).export(OUT / "assembled_preview.stl")

for p in sorted(OUT.glob("*.stl")):
    m = trimesh.load(p)
    ext = (m.bounds[1] - m.bounds[0]) / IN
    print(f"{p.name:28s} watertight={m.is_watertight}  "
          f"{ext[0]:.2f} x {ext[1]:.2f} x {ext[2]:.3f} in")

if __name__ == "__main__":
    import matplotlib
    matplotlib.use("Agg")
    import matplotlib.pyplot as plt
    from shapely.plotting import plot_polygon

    fig, ax = plt.subplots(figsize=(8, 6.5))
    plot_polygon(diagram_2d, ax=ax, add_points=False, color="#555", alpha=1)
    for key in show:
        poly, _ = angles[key]
        plot_polygon(poly, ax=ax, add_points=False,
                     color="#e4572e" if is_acute(key) else "#2e86de", alpha=0.85)
    for key, (poly, _) in angles.items():
        if key not in show:
            plot_polygon(poly, ax=ax, add_points=False, facecolor="none",
                         edgecolor="#bbb", linestyle="--", linewidth=0.8)
    plot_polygon(footprint, ax=ax, add_points=False, facecolor="none",
                 edgecolor="#ddd", linewidth=0.8)
    ax.set_aspect("equal")
    ax.set_title(f"Transversal at {ANGLE_DEG}°: acute wedges (orange) {ANGLE_DEG}°, "
                 f"obtuse (blue) {180 - ANGLE_DEG}°\n(dashed = other spots a wedge fits; inches)")
    fig.savefig(OUT / "preview.png", dpi=110, bbox_inches="tight")

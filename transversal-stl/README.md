# 3D transversal diagram (printable)

Two parallel lines crossed by a transversal at 55°, plus two pairs of angle wedges
that nest into the angles. The acute wedges (55°) are one pair and the obtuse
wedges (125°) are the other. Each wedge fits snugly into any of the four angles
of its size, so students can carry one onto another to check corresponding,
alternate interior, alternate exterior, and vertical angles.

![3D preview](preview_3d.png)

![Layout](preview.png)

| File | What it is | Size (in) |
| --- | --- | --- |
| `transversal_diagram.stl` | The lines, 0.3" wide bars, 3/8" tall, with an engraved ">" on each parallel line | 6 × 4.8 × 3/8 |
| `wedges_acute_x2.stl` | Two 55° wedges, radius 0.9", ready to print in color A | 0.3" thick |
| `wedges_obtuse_x2.stl` | Two 125° wedges, radius 0.9", ready to print in color B | 0.3" thick |
| `wedge_acute.stl`, `wedge_obtuse.stl` | Single wedges, if you'd rather place copies yourself | |
| `assembled_preview.stl` | Everything in place, just for looking at (don't print) | |

STL units are **millimeters** (the slicer should show the diagram as 152.4 × 121.9 mm).
Everything prints flat with no supports. Wedges leave 0.015" (~0.4 mm) clearance
against each bar; change `CLEARANCE` if yours come out tight or loose.

The wedges lie on the table next to the diagram, a little thinner than the bars so
the lines stand out. They stay inside the diagram's 6" × 4.8" footprint, and no two
wedges ever collide (there's about 0.6" between the two same-side interior wedges),
so wedges can sit in any combination of angles at once.

`python3 render_preview.py preview_3d.png` re-renders the 3D preview.

To change the angle, sizes, or clearance (or scale everything with `SCALE`), edit the constants at the top of
`make_stl.py` and run it:

```sh
pip install trimesh shapely manifold3d mapbox_earcut matplotlib
python3 make_stl.py
```

# Geometry Animations

Interactive Three.js visualizations for geometry class. Open `index.html` for the
landing page, which links to each animation.

| Animation | What it shows |
| --- | --- |
| [Side-Angle-Side](sas/) | A side, an angle, and a second side lock the third side in place: only one triangle. |
| [Side-Side-Side](sss/) | Three hinged sides can only close up one way: only one triangle. |
| [Special Right Triangles](special-right/) | 45°-45°-90° and 30°-60°-90°: type any side, then send it through a portal (× √2, ÷ √3, × 2, ...) to get the neighbouring side in simplest radical form. The slider rotates the triangle. |

## Using an animation

- **Scroll** over the scene, **drag the slider**, or press **Play** (or the space bar)
  to move the animation forward and backward. Arrow keys step through it.
- **Drag** to orbit the camera, right-drag to pan, and **pinch** or **Ctrl + scroll** to zoom.
- **Reset view** returns to the default camera.

## Running it

It's a plain static site with no build step. Three.js loads from a CDN through an
import map, so it needs an internet connection. Browsers block ES modules from
`file://` pages, so serve the folder:

```sh
python3 -m http.server 8000
# then open http://localhost:8000
```

It also works as-is on GitHub Pages.

## Adding an animation

1. Make a folder (e.g. `asa/`) with an `index.html` like `sas/index.html` and a `main.js`.
2. In `main.js`, call `createStage({ title, captions, update })` from `shared/stage.js`.
   `update(t)` receives the timeline position `t` from 0 to 1 and poses the scene.
3. Reuse the pieces in `shared/pieces.js` (prism sides, pizza-slice angles, arcs, labels).
4. Add a card for it to the landing page.

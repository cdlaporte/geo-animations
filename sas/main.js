// Side-Angle-Side: a side, then an angle at its end, then a second side along
// the angle's other ray. The two free ends are now fixed, so only one segment
// can close the triangle. A second copy built from the same parts (even as a
// mirror image) lands exactly on the first.

import * as THREE from 'three';
import { createStage } from '../shared/stage.js';
import {
  COLORS, BAR, DEG, phase, lerp, at, angleOf,
  makeBar, poseBar, makeWedge, poseWedge, makeJoint, makeFill,
  makeLabel, showLabel, fade,
} from '../shared/pieces.js';

// ---------- the triangle ----------
const SIDE_1 = 5;
const SIDE_2 = 3.8;
const ANGLE = 55 * DEG;

const A = new THREE.Vector3(0, 0, 0);
const B = at(A, 0, SIDE_1);
const C = at(A, ANGLE, SIDE_2);
const SIDE_3 = B.distanceTo(C);
const centroid = A.clone().add(B).add(C).divideScalar(3);

// ---------- timeline (fractions of the whole animation) ----------
const T = {
  side1: [0.02, 0.14],
  angle: [0.16, 0.28],
  side2: [0.30, 0.42],
  ghost: [0.46, 0.54],   // the "invisible" third side appears
  solid: [0.56, 0.62],   // ...and becomes real
  fill: [0.60, 0.66],
  copyIn: [0.69, 0.80],  // a second copy assembles from the same parts
  copyFly: [0.82, 0.98], // ...and is moved onto the first
};

const captions = [
  { at: 0, text: 'Scroll or press &#9654; to build a triangle from <b>Side-Angle-Side</b>.' },
  { at: T.side1[0], text: 'Start with a <b style="color:#2f6fdb">side</b>.' },
  { at: T.angle[0], text: 'Attach an <b style="color:#c98a0a">angle</b> at one end of that side.' },
  { at: T.side2[0], text: 'Lay a second <b style="color:#1fa37a">side</b> along the other ray of the angle.' },
  { at: T.ghost[0], text: 'The two free ends are now locked in place&hellip;' },
  { at: T.solid[0], text: '&hellip;so only <b>one</b> segment can connect them. The <b style="color:#e0663a">third side</b> has no choice.' },
  { at: T.copyIn[0], text: 'Build another triangle from the same side, angle and side, even a mirror image&hellip;' },
  { at: T.copyFly[0], text: '&hellip;and it lands exactly on the first. <b>SAS: the triangles are congruent.</b>' },
];

// ---------- scene ----------
const { scene } = createStage({
  title: 'Side-Angle-Side (SAS)',
  captions,
  update,
  cameraPosition: [0.4, 7.5, 8.5],
  cameraTarget: [0.6, 0.4, 0.5],
});

const root = new THREE.Group();
root.position.set(-centroid.x, 0, -centroid.z);
scene.add(root);

/** One full set of pieces. The copy is slightly fatter and see-through. */
function buildSet(parent, { scale = 1, opacity = 1, y = 0 } = {}) {
  const thickness = BAR * scale;
  const set = {
    side1: makeBar(COLORS.side1, { thickness, opacity }),
    side2: makeBar(COLORS.side2, { thickness, opacity }),
    side3: makeBar(COLORS.side3, { thickness, opacity }),
    wedge: makeWedge(COLORS.angle, { radius: 1.4 * (scale > 1 ? 1.04 : 1), height: 0.14 * scale, opacity }),
    joints: [A, B, C].map((p) => {
      const j = makeJoint({ radius: BAR * 0.85 * scale });
      j.position.set(p.x, y, p.z);
      return j;
    }),
  };
  set.side1.position.y = set.side2.position.y = set.side3.position.y = y;
  set.wedge.position.y = y;
  parent.add(set.side1, set.side2, set.side3, set.wedge, ...set.joints);
  return set;
}

// The original rests on the ground.
const main = buildSet(root, { y: BAR / 2 });
const fill = makeFill(A, B, C);
root.add(fill);

// The copy pivots about the triangle's centre so it can tumble into place.
const copyPivot = new THREE.Group();
const copyInner = new THREE.Group();
copyInner.position.set(-centroid.x, 0, -centroid.z);
copyPivot.add(copyInner);
root.add(copyPivot);
const copy = buildSet(copyInner, { scale: 1.2, opacity: 0.5, y: 0 });
copyInner.traverse((o) => {
  if (o.material) Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
});

const copyStart = {
  position: new THREE.Vector3(centroid.x + 5.2, 1.6, centroid.z - 1.2),
  quaternion: new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI, -0.9, 0.25)),
};
const copyEnd = {
  position: new THREE.Vector3(centroid.x, BAR / 2, centroid.z),
  quaternion: new THREE.Quaternion(),
};

// Labels live directly on the root (not on pieces) so they hide reliably.
const outward = (p, d = 0.75) => {
  const v = p.clone().sub(centroid).setY(0).normalize().multiplyScalar(d);
  return p.clone().add(v).setY(0.45);
};
const labels = {
  side1: makeLabel(`${SIDE_1}`, COLORS.side1),
  angle: makeLabel(`${Math.round(ANGLE / DEG)}°`, 0xc98a0a),
  side2: makeLabel(`${SIDE_2}`, COLORS.side2),
  side3: makeLabel('?', COLORS.side3),
};
labels.side1.position.copy(outward(A.clone().lerp(B, 0.5)));
labels.angle.position.copy(at(A, ANGLE * 0.42, 1.9).setY(0.45));
labels.side2.position.copy(outward(A.clone().lerp(C, 0.5)));
labels.side3.position.copy(outward(B.clone().lerp(C, 0.5)));
root.add(...Object.values(labels));

// ---------- per-frame pose ----------
function poseSet(set, p) {
  poseBar(set.side1, A, 0, SIDE_1 * p.side1);
  poseWedge(set.wedge, A, 0, ANGLE * p.angle);
  poseBar(set.side2, A, ANGLE, SIDE_2 * p.side2);
  poseBar(set.side3, B, angleOf(B, C), SIDE_3 * p.side3);
  set.joints[0].visible = p.side1 > 0;
  set.joints[1].visible = p.side1 >= 1;
  set.joints[2].visible = p.side2 >= 1;
}

function update(t) {
  const side1 = phase(t, ...T.side1);
  const angle = phase(t, ...T.angle);
  const side2 = phase(t, ...T.side2);
  const ghost = phase(t, ...T.ghost);
  const solid = phase(t, ...T.solid);

  // Original triangle
  poseSet(main, { side1, angle, side2, side3: ghost > 0 ? 1 : 0 });
  fade(main.side3, lerp(0.25 * ghost, 1, solid));
  fade(fill, phase(t, ...T.fill), 0.3);

  showLabel(labels.side1, side1);
  showLabel(labels.angle, angle);
  showLabel(labels.side2, side2);
  showLabel(labels.side3, ghost);
  labels.side3.userData.el.textContent = solid > 0.5 ? SIDE_3.toFixed(1) : '?';

  // The copy: assembles in SAS order, then tumbles onto the original.
  const cin = (t - T.copyIn[0]) / (T.copyIn[1] - T.copyIn[0]);
  const part = (a, b) => phase(cin, a, b);
  poseSet(copy, {
    side1: part(0, 0.25),
    angle: part(0.25, 0.5),
    side2: part(0.5, 0.75),
    side3: part(0.75, 1),
  });
  copyPivot.visible = t > T.copyIn[0];

  const fly = phase(t, ...T.copyFly);
  copyPivot.position.lerpVectors(copyStart.position, copyEnd.position, fly);
  copyPivot.position.y += Math.sin(fly * Math.PI) * 0.8;
  copyPivot.quaternion.slerpQuaternions(copyStart.quaternion, copyEnd.quaternion, fly);
}

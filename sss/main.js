// Side-Side-Side: three given sides. Lay one down as the base and hinge the
// other two at its ends. Each free end can only travel along a circle; the
// circles cross at one point above the base (and its mirror image below), so
// the sides can close up in only one way. Flipping the mirror image over the
// base shows it is the very same triangle.

import * as THREE from 'three';
import { createStage } from '../shared/stage.js';
import {
  COLORS, BAR, phase, lerp, at, angleOf,
  makeBar, poseBar, makeJoint, makeArc, poseArc, makeFill,
  makeLabel, showLabel, fade,
} from '../shared/pieces.js';

// ---------- the triangle ----------
const BASE = 6;      // AB
const LEFT = 4.5;    // AC, hinged at A
const RIGHT = 5;     // BC, hinged at B

const A = new THREE.Vector3(0, 0, 0);
const B = new THREE.Vector3(BASE, 0, 0);
const cx = (LEFT ** 2 + BASE ** 2 - RIGHT ** 2) / (2 * BASE);
const C = new THREE.Vector3(cx, 0, -Math.sqrt(LEFT ** 2 - cx ** 2)); // away from camera
const Cmirror = C.clone().setZ(-C.z);
const ALPHA = angleOf(A, C);   // direction of AC
const BETA = angleOf(B, C);    // direction of BC

// ---------- timeline ----------
const T = {
  kit: [0.04, 0.18],      // pieces slide from the "kit" into hinge position
  circles: [0.22, 0.38],  // the free ends' circles are traced out
  cross: [0.40, 0.46],    // the crossing points light up
  swing: [0.48, 0.64],    // both sides swing up to meet
  close: [0.64, 0.70],
  mirror: [0.73, 0.80],   // the mirror-image triangle at the other crossing
  flip: [0.82, 0.98],     // ...flipped over the base onto the first
};

const captions = [
  { at: 0, text: 'Three sides: <b style="color:#2f6fdb">6</b>, <b style="color:#1fa37a">4.5</b> and <b style="color:#e0663a">5</b>. How many triangles can they make?' },
  { at: T.kit[0], text: 'Lay one side down as the base and hinge the other two at its ends.' },
  { at: T.circles[0], text: 'As a hinged side swings, its free end can only travel along a <b>circle</b>.' },
  { at: T.cross[0], text: 'The two circles cross at just two points, mirror images across the base.' },
  { at: T.swing[0], text: 'Swing both sides up until their ends meet at the crossing point&hellip;' },
  { at: T.close[0], text: '&hellip;and the triangle closes. There was nowhere else for the ends to go.' },
  { at: T.mirror[0], text: 'The other crossing point gives a mirror-image triangle&hellip;' },
  { at: T.flip[0], text: '&hellip;but flip it over the base and it lands exactly on the first. <b>SSS: three sides make only one triangle.</b>' },
];

// ---------- scene ----------
const { scene } = createStage({
  title: 'Side-Side-Side (SSS)',
  captions,
  update,
  cameraPosition: [0, 14, 11.5],
  cameraTarget: [0, 0, 1.6],
});

const root = new THREE.Group();
root.position.set(-BASE / 2, 0, -0.6);
scene.add(root);

const base = makeBar(COLORS.side1);
const left = makeBar(COLORS.side2);
const right = makeBar(COLORS.side3);
for (const b of [base, left, right]) b.position.y = BAR / 2;
root.add(base, left, right);

const jointA = makeJoint();
const jointB = makeJoint();
const jointC = makeJoint();
jointA.position.copy(A).setY(BAR / 2);
jointB.position.copy(B).setY(BAR / 2);
jointC.position.copy(C).setY(BAR / 2);
root.add(jointA, jointB, jointC);

const arcA = makeArc(COLORS.arcA, LEFT);
const arcB = makeArc(COLORS.arcB, RIGHT);
root.add(arcA, arcB);

const crossMarks = [C, Cmirror].map((p) => {
  const m = new THREE.Mesh(
    new THREE.SphereGeometry(0.22, 24, 16),
    new THREE.MeshStandardMaterial({ color: 0xd63a5a, emissive: 0xd63a5a, emissiveIntensity: 0.4 }),
  );
  m.position.copy(p).setY(0.05);
  root.add(m);
  return m;
});

const fill = makeFill(A, B, C);
root.add(fill);

// Mirror-image triangle, pivoting about the base line so it can flip over.
const mirrorPivot = new THREE.Group();
mirrorPivot.position.y = BAR / 2;
root.add(mirrorPivot);
const mirror = {
  base: makeBar(COLORS.side1, { thickness: BAR * 1.2, opacity: 0.5 }),
  left: makeBar(COLORS.side2, { thickness: BAR * 1.2, opacity: 0.5 }),
  right: makeBar(COLORS.side3, { thickness: BAR * 1.2, opacity: 0.5 }),
  fill: makeFill(A, B, Cmirror, COLORS.fill, 0),
};
poseBar(mirror.base, A, 0, BASE);
poseBar(mirror.left, A, -ALPHA, LEFT);
poseBar(mirror.right, B, -BETA, RIGHT);
mirrorPivot.add(...Object.values(mirror));
mirrorPivot.traverse((o) => {
  if (o.material) Object.assign(o.material, { polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
});

// Labels follow the middle of each side.
const labels = {
  base: makeLabel(`${BASE}`, COLORS.side1),
  left: makeLabel(`${LEFT}`, COLORS.side2),
  right: makeLabel(`${RIGHT}`, COLORS.side3),
};
root.add(...Object.values(labels));

function placeLabel(label, start, theta, length) {
  label.position.copy(at(start, theta, length / 2)).setY(0.6);
}

// Where each piece lies in the starting "kit", in front of the base line.
const kit = {
  base: { start: new THREE.Vector3(0, 0, 1.8), theta: 0 },
  left: { start: new THREE.Vector3(LEFT + 0.3, 0, 2.7), theta: Math.PI },
  right: { start: new THREE.Vector3(0.6, 0, 3.6), theta: 0 },
};

// ---------- per-frame pose ----------
function update(t) {
  const k = phase(t, ...T.kit);
  const swing = phase(t, ...T.swing);

  // Base: slides from the kit to A-B.
  const baseStart = kit.base.start.clone().lerp(A, k);
  poseBar(base, baseStart, 0, BASE);

  // Left side: slides to hinge at A (pointing left), then swings up to C.
  const leftStart = kit.left.start.clone().lerp(A, k);
  const leftTheta = lerp(Math.PI, ALPHA, swing);
  poseBar(left, leftStart, leftTheta, LEFT);

  // Right side: slides to hinge at B (pointing right), then swings up to C.
  const rightStart = kit.right.start.clone().lerp(B, k);
  const rightTheta = lerp(0, BETA, swing);
  poseBar(right, rightStart, rightTheta, RIGHT);

  placeLabel(labels.base, baseStart, 0, BASE);
  placeLabel(labels.left, leftStart, leftTheta, LEFT);
  placeLabel(labels.right, rightStart, rightTheta, RIGHT);
  for (const l of Object.values(labels)) showLabel(l, 1);

  jointA.visible = jointB.visible = k >= 1;
  jointC.visible = swing >= 1;

  // Circles: traced from where each free end starts, all the way round.
  const trace = phase(t, ...T.circles);
  const arcFade = 1 - 0.6 * phase(t, ...T.close);
  poseArc(arcA, A, Math.PI, Math.PI * 2 * trace);
  poseArc(arcB, B, 0, Math.PI * 2 * trace);
  fade(arcA, trace > 0 ? arcFade : 0, 0.85);
  fade(arcB, trace > 0 ? arcFade : 0, 0.85);

  const cross = phase(t, ...T.cross);
  for (const m of crossMarks) {
    m.visible = cross > 0;
    m.scale.setScalar(Math.max(cross, 1e-3));
  }

  fade(fill, phase(t, ...T.close), 0.3);

  // Mirror triangle appears, then flips over the base onto the original.
  const flip = phase(t, ...T.flip);
  fade(mirror.base, phase(t, ...T.mirror), 0.5);
  fade(mirror.left, phase(t, ...T.mirror), 0.5);
  fade(mirror.right, phase(t, ...T.mirror), 0.5);
  fade(mirror.fill, phase(t, ...T.mirror), 0.35);
  mirrorPivot.rotation.x = -Math.PI * flip;
  crossMarks[1].visible = cross > 0 && flip === 0;
}

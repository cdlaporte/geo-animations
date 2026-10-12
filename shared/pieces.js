// Building blocks shared by the triangle animations: prism "sides",
// pizza-slice "angles", vertex balls, compass arcs, labels and easing helpers.
//
// Everything lies on the ground (the xz-plane). An angle θ in that plane points
// along dir(θ) = (cos θ, 0, -sin θ), so positive angles open away from the
// default camera, counter-clockwise when seen from above.

import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';

export const COLORS = {
  side1: 0x2f6fdb,   // blue
  side2: 0x1fa37a,   // green
  side3: 0xe0663a,   // orange
  angle: 0xf2b134,   // amber
  joint: 0x3a4255,
  fill: 0x8f7be8,    // triangle interior
  arcA: 0x1fa37a,
  arcB: 0xe0663a,
};

export const BAR = 0.26;             // cross-section of a side
export const DEG = Math.PI / 180;

// ---------- math helpers ----------

export const clamp01 = (x) => Math.min(1, Math.max(0, x));
export const smooth = (x) => { x = clamp01(x); return x * x * (3 - 2 * x); };
/** Eased progress of t through the window [a, b]. */
export const phase = (t, a, b) => smooth((t - a) / (b - a));
export const lerp = (a, b, k) => a + (b - a) * k;

export const dir = (theta) => new THREE.Vector3(Math.cos(theta), 0, -Math.sin(theta));
export const at = (origin, theta, length) => origin.clone().add(dir(theta).multiplyScalar(length));
export const angleOf = (from, to) => Math.atan2(-(to.z - from.z), to.x - from.x);

// ---------- materials ----------

export function material(color, { opacity = 1 } = {}) {
  return new THREE.MeshStandardMaterial({
    color,
    roughness: 0.45,
    metalness: 0.05,
    transparent: opacity < 1,
    opacity,
    depthWrite: opacity >= 1,
  });
}

/** Sets opacity on a mesh's material, toggling visibility at zero. */
export function fade(obj, opacity, full = 1) {
  obj.visible = opacity > 0.001;
  obj.traverse((o) => {
    if (o.material) {
      o.material.transparent = true;
      o.material.opacity = opacity * full;
      o.material.depthWrite = opacity * full > 0.99;
    }
  });
}

// ---------- a side (long skinny rectangular prism) ----------

/**
 * A prism that starts at its local origin and runs along +x.
 * Pose it with poseBar(bar, start, theta, length).
 */
export function makeBar(color, { thickness = BAR, opacity = 1 } = {}) {
  const geo = new THREE.BoxGeometry(1, thickness, thickness);
  geo.translate(0.5, 0, 0);
  const mesh = new THREE.Mesh(geo, material(color, { opacity }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return mesh;
}

export function poseBar(bar, start, theta, length) {
  bar.position.set(start.x, bar.position.y, start.z);
  bar.rotation.set(0, theta, 0);
  bar.scale.x = Math.max(length, 1e-4);
  bar.visible = length > 1e-3;
}

// ---------- an angle (a 3D pizza slice) ----------

export function makeWedge(color, { radius = 1.4, height = 0.14, opacity = 1 } = {}) {
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), material(color, { opacity }));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.userData = { radius, height, sweep: null };
  return mesh;
}

/** Re-shape the wedge to open from angle `start` through `sweep` radians. */
export function poseWedge(wedge, vertex, start, sweep) {
  wedge.position.set(vertex.x, wedge.position.y, vertex.z);
  wedge.rotation.set(0, start, 0);
  wedge.visible = sweep > 1e-3;
  if (!wedge.visible || Math.abs(sweep - wedge.userData.sweep) < 1e-5) return;
  const { radius, height } = wedge.userData;
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(radius, 0);
  shape.absarc(0, 0, radius, 0, sweep, false);
  shape.lineTo(0, 0);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: height,
    bevelEnabled: false,
    curveSegments: 48,
  });
  geo.rotateX(-Math.PI / 2);        // shape (x, y) -> ground (x, -y)
  geo.translate(0, -height / 2, 0);
  wedge.geometry.dispose();
  wedge.geometry = geo;
  wedge.userData.sweep = sweep;
}

// ---------- joints, arcs, fills, labels ----------

export function makeJoint({ radius = BAR * 0.85, color = COLORS.joint } = {}) {
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 16), material(color));
  mesh.castShadow = true;
  return mesh;
}

/** A thin tube tracing part of a circle on the ground: the compass arc. */
export function makeArc(color, radius, { tube = 0.04 } = {}) {
  const mat = material(color, { opacity: 0.85 });
  mat.side = THREE.DoubleSide;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat);
  mesh.userData = { radius, tube, sweep: null };
  return mesh;
}

export function poseArc(arc, center, start, sweep) {
  arc.position.set(center.x, 0.02, center.z);
  arc.rotation.set(0, start, 0);
  arc.visible = Math.abs(sweep) > 1e-3;
  if (!arc.visible || Math.abs(sweep - arc.userData.sweep) < 1e-5) return;
  const { radius, tube } = arc.userData;
  const geo = new THREE.TorusGeometry(radius, tube, 8, 160, Math.abs(sweep));
  geo.rotateX(-Math.PI / 2);
  if (sweep < 0) geo.scale(1, 1, -1);
  arc.geometry.dispose();
  arc.geometry = geo;
  arc.userData.sweep = sweep;
}

/** A flat translucent triangle just above the ground. */
export function makeFill(a, b, c, color = COLORS.fill, y = 0.01) {
  const geo = new THREE.BufferGeometry().setFromPoints([
    new THREE.Vector3(a.x, y, a.z),
    new THREE.Vector3(b.x, y, b.z),
    new THREE.Vector3(c.x, y, c.z),
  ]);
  geo.computeVertexNormals();
  const mat = material(color, { opacity: 0.28 });
  mat.side = THREE.DoubleSide;
  return new THREE.Mesh(geo, mat);
}

export function makeLabel(text, color) {
  const el = document.createElement('div');
  el.className = 'label';
  el.textContent = text;
  el.style.color = '#' + new THREE.Color(color).getHexString();
  const obj = new CSS2DObject(el);
  obj.userData.el = el;
  return obj;
}

export function showLabel(label, opacity) {
  label.userData.el.style.opacity = String(opacity);
  label.visible = opacity > 0.01;
}

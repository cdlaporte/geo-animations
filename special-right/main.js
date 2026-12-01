// Special right triangles: 45°-45°-90° and 30°-60°-90°.
//
// Type a length on any side. At every corner sits a portal between the two
// sides that meet there; sending a length through it carries out the
// arithmetic (× √2, ÷ √3, × 2, ...) and lands the answer, in simplest radical
// form, on the neighbouring side. The slider (or Play, or the scroll wheel)
// spins the triangle to any orientation.

import * as THREE from 'three';
import { CSS2DObject } from 'three/addons/renderers/CSS2DRenderer.js';
import { createStage } from '../shared/stage.js';
import {
  COLORS, BAR, DEG, smooth, at, angleOf,
  makeBar, poseBar, makeJoint, makeArc, poseArc, makeFill, material,
} from '../shared/pieces.js';
import { rad, mul, div, value, toHTML, toText, rawHTML, parse } from './radical.js';

const css = (c) => '#' + new THREE.Color(c).getHexString();
const R2 = rad(1, 1, 2);
const R3 = rad(1, 1, 3);
const TWO = rad(2);
const ONE = rad(1);

// ---------- the two triangles ----------
// C is the right angle. Side a runs C -> A along +x, side b runs C -> B,
// and the hypotenuse h runs A -> B. Each portal lists one operation chain per
// direction; the steps are what a student would do by hand.
const TYPES = {
  45: {
    title: '45°-45°-90°',
    a: 4.4, b: 4.4,
    sides: {
      a: { name: 'Leg', short: 'Leg', color: COLORS.side1 },
      b: { name: 'Leg', short: 'Leg', color: COLORS.side2 },
      h: { name: 'Hypotenuse', short: 'Hyp', color: COLORS.side3 },
    },
    angles: { A: '45°', B: '45°' },
    portals: [
      { at: 'C', from: 'a', to: 'b', steps: [['mul', ONE]] },
      { at: 'C', from: 'b', to: 'a', steps: [['mul', ONE]] },
      { at: 'A', from: 'a', to: 'h', steps: [['mul', R2]] },
      { at: 'A', from: 'h', to: 'a', steps: [['div', R2]] },
      { at: 'B', from: 'b', to: 'h', steps: [['mul', R2]] },
      { at: 'B', from: 'h', to: 'b', steps: [['div', R2]] },
    ],
  },
  30: {
    title: '30°-60°-90°',
    a: 3 * Math.sqrt(3), b: 3,
    sides: {
      a: { name: 'Long leg', short: 'Long', color: COLORS.side1 },
      b: { name: 'Short leg', short: 'Short', color: COLORS.side2 },
      h: { name: 'Hypotenuse', short: 'Hyp', color: COLORS.side3 },
    },
    angles: { A: '30°', B: '60°' },
    portals: [
      { at: 'C', from: 'b', to: 'a', steps: [['mul', R3]] },
      { at: 'C', from: 'a', to: 'b', steps: [['div', R3]] },
      { at: 'B', from: 'b', to: 'h', steps: [['mul', TWO]] },
      { at: 'B', from: 'h', to: 'b', steps: [['div', TWO]] },
      { at: 'A', from: 'a', to: 'h', steps: [['div', R3], ['mul', TWO]] },
      { at: 'A', from: 'h', to: 'a', steps: [['div', TWO], ['mul', R3]] },
    ],
  },
};

const opText = (op, k) => `${op === 'mul' ? '×' : '÷'} ${toHTML(k)}`;
const chainText = (steps) => steps.map(([op, k]) => opText(op, k)).join(', then ');

// ---------- stage ----------
const INTRO = 'Click a side and type its length. Then send it through a <b class="portal-word">portal</b> to find the side next to it.';

const { scene, setCaption } = createStage({
  title: 'Special Right Triangles',
  captions: [{ at: 0, text: INTRO }],
  update,
  cameraPosition: [0, 19.5, 5.2],
  cameraTarget: [0, 0, 1.4],
  duration: 12,
  hint: `Drag the slider, press &#9654; or scroll to rotate the triangle.
    Drag the scene to look around; pinch or Ctrl + scroll to zoom.`,
  sliderLabel: 'Rotate the triangle',
});

// Spinning the triangle turns this pivot; the inner group holds the triangle
// with its centroid on the pivot's axis.
const pivot = new THREE.Group();
scene.add(pivot);
let inner = null;

// ---------- page controls ----------
document.body.insertAdjacentHTML('beforeend', `
  <div class="srt-panel">
    <div class="srt-toggle" role="group" aria-label="Triangle">
      <button data-type="45">45°-45°-90°</button>
      <button data-type="30">30°-60°-90°</button>
    </div>
    <div class="srt-row">
      <button class="srt-root" title="Type a square root in the side you're editing">Insert √</button>
      <button class="srt-clear">Clear</button>
      <span class="srt-angle">Rotated 0°</span>
    </div>
  </div>
`);
const toggleBtns = [...document.querySelectorAll('.srt-toggle button')];
const angleEl = document.querySelector('.srt-angle');

// ---------- portal swirl texture ----------
function swirlTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(128, 128, 8, 128, 128, 128);
  grad.addColorStop(0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.35, 'rgba(170,150,255,0.75)');
  grad.addColorStop(1, 'rgba(90,60,200,0.35)');
  g.fillStyle = grad;
  g.beginPath(); g.arc(128, 128, 128, 0, Math.PI * 2); g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.55)';
  g.lineWidth = 6;
  for (let arm = 0; arm < 4; arm++) {
    g.beginPath();
    for (let i = 0; i <= 60; i++) {
      const r = 10 + i * 1.9;
      const th = arm * Math.PI / 2 + i * 0.075;
      const x = 128 + r * Math.cos(th);
      const y = 128 + r * Math.sin(th);
      i ? g.lineTo(x, y) : g.moveTo(x, y);
    }
    g.stroke();
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
const SWIRL = swirlTexture();

function makePortalMesh() {
  const group = new THREE.Group();
  const ringMat = material(0x6b4fd8);
  ringMat.emissive = new THREE.Color(0x4a2fc0);
  ringMat.emissiveIntensity = 0.5;
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.09, 16, 64), ringMat);
  ring.rotation.x = -Math.PI / 2;
  ring.castShadow = true;
  const disc = new THREE.Mesh(
    new THREE.CircleGeometry(0.6, 48),
    new THREE.MeshBasicMaterial({ map: SWIRL, transparent: true, depthWrite: false }),
  );
  disc.rotation.x = -Math.PI / 2;
  disc.position.y = 0.01;
  group.add(ring, disc);
  group.userData = { ring, disc, ringMat, boost: 0 };
  return group;
}

function css2d(el, pos) {
  const obj = new CSS2DObject(el);
  obj.position.copy(pos);
  return obj;
}

// ---------- state ----------
let type = '45';
let values = { a: null, b: null, h: null };
let tags = {};       // side key -> { el, valEl, pos }
let portals = [];    // { mesh, pos, vertex }
let busy = false;
let editing = null;  // side key being typed in

function build(newType) {
  type = newType;
  const T = TYPES[type];
  values = { a: null, b: null, h: null };
  busy = false;
  editing = null;
  if (inner) {
    // CSS2D labels only leave the page when removed from their own parent.
    const labels = [];
    inner.traverse((o) => { if (o.isCSS2DObject) labels.push(o); });
    labels.forEach((o) => o.removeFromParent());
    pivot.remove(inner);
  }
  flight = null;
  document.body.classList.remove('srt-busy');
  inner = new THREE.Group();
  pivot.add(inner);
  toggleBtns.forEach((b) => b.classList.toggle('on', b.dataset.type === type));

  const C = new THREE.Vector3(0, 0, 0);
  const A = at(C, 0, T.a);
  const B = at(C, 90 * DEG, T.b);
  const V = { A, B, C };
  const centroid = A.clone().add(B).add(C).divideScalar(3);
  inner.position.set(-centroid.x, 0, -centroid.z);

  // Sides, joints and fill
  const y = BAR / 2;
  const segs = { a: [C, A], b: [C, B], h: [A, B] };
  for (const [k, [p, q]] of Object.entries(segs)) {
    const bar = makeBar(T.sides[k].color);
    bar.position.y = y;
    poseBar(bar, p, angleOf(p, q), p.distanceTo(q));
    inner.add(bar);
  }
  for (const p of [A, B, C]) {
    const j = makeJoint();
    j.position.set(p.x, y, p.z);
    inner.add(j);
  }
  inner.add(makeFill(A, B, C));

  // Right-angle box at C
  const s = 0.7;
  for (const [start, theta] of [[at(C, 0, s), 90 * DEG], [at(C, 90 * DEG, s), 0]]) {
    const bar = makeBar(COLORS.joint, { thickness: 0.07 });
    bar.position.y = 0.05;
    poseBar(bar, start, theta, s);
    inner.add(bar);
  }

  // Angle arcs and measures at A and B
  const arcColor = 0xc98a0a;
  const arcAt = (P, Q1, Q2, text) => {
    let t1 = angleOf(P, Q1);
    let t2 = angleOf(P, Q2);
    let sweep = t2 - t1;
    while (sweep > Math.PI) sweep -= 2 * Math.PI;
    while (sweep < -Math.PI) sweep += 2 * Math.PI;
    if (sweep < 0) { t1 = t2; sweep = -sweep; }
    const arc = makeArc(arcColor, 1.0, { tube: 0.05 });
    poseArc(arc, P, t1, sweep);
    inner.add(arc);
    const el = document.createElement('div');
    el.className = 'srt-angle-label';
    el.textContent = text;
    inner.add(css2d(el, at(P, t1 + sweep / 2, 1.75).setY(0.3)));
  };
  arcAt(A, C, B, T.angles.A);
  arcAt(B, C, A, T.angles.B);

  // Side tags, just outside each side's midpoint
  tags = {};
  for (const [k, [p, q]] of Object.entries(segs)) {
    const mid = p.clone().lerp(q, 0.5);
    const out = mid.clone().sub(centroid).setY(0);
    const along = q.clone().sub(p).normalize();
    out.sub(along.multiplyScalar(out.dot(along))).normalize();
    const pos = mid.clone().add(out.multiplyScalar(1.35)).setY(0.3);
    const side = T.sides[k];
    const el = document.createElement('div');
    el.className = 'srt-side';
    el.style.setProperty('--c', css(side.color));
    el.innerHTML = `
      <div class="srt-name">${side.name}</div>
      <button class="srt-val" title="Click to type a length"></button>
      <input class="srt-input" type="text" inputmode="decimal" autocomplete="off"
        spellcheck="false" aria-label="${side.name} length" hidden>
      <div class="srt-approx"></div>`;
    inner.add(css2d(el, pos));
    tags[k] = {
      el, pos,
      valEl: el.querySelector('.srt-val'),
      input: el.querySelector('.srt-input'),
      approx: el.querySelector('.srt-approx'),
    };
    wireSide(k);
  }

  // Portals: just outside each corner, along the outside angle bisector
  portals = [];
  for (const key of ['A', 'B', 'C']) {
    const P = V[key];
    const others = Object.values(V).filter((v) => v !== P);
    const u = others.map((o) => o.clone().sub(P).normalize());
    const outDir = u[0].add(u[1]).multiplyScalar(-1).normalize();
    const ringPos = P.clone().add(outDir.clone().multiplyScalar(1.1));
    const mesh = makePortalMesh();
    mesh.position.set(ringPos.x, 0.05, ringPos.z);
    inner.add(mesh);

    const el = document.createElement('div');
    el.className = 'srt-portal';
    for (const pt of T.portals.filter((x) => x.at === key)) {
      const btn = document.createElement('button');
      const f = T.sides[pt.from];
      const t = T.sides[pt.to];
      btn.innerHTML = `
        <span class="who"><i style="background:${css(f.color)}"></i>${f.short}
        <span class="arrow">&#10140;</span>
        <i style="background:${css(t.color)}"></i>${t.short}</span>
        <span class="op">${pt.steps.map(([op, k]) => opText(op, k)).join(' ')}</span>`;
      btn.title = `Send the ${f.name.toLowerCase()} through: ${chainText(pt.steps).replace(/<[^>]+>/g, '')} gives the ${t.name.toLowerCase()}`;
      btn.addEventListener('click', () => send(pt, mesh, ringPos));
      el.appendChild(btn);
    }
    inner.add(css2d(el, P.clone().add(outDir.clone().multiplyScalar(2.7)).setY(0.3)));
    portals.push({ mesh });
  }

  refresh();
  setCaption(INTRO);
}

// ---------- side tags: show / edit ----------
function refresh() {
  for (const [k, tag] of Object.entries(tags)) {
    const v = values[k];
    tag.valEl.innerHTML = v ? toHTML(v) : '<span class="placeholder">type a length</span>';
    tag.valEl.classList.toggle('empty', !v);
    const plain = v && v.r === 1 && v.d === 1;
    tag.approx.textContent = v && !plain ? `≈ ${+value(v).toFixed(3)}` : '';
  }
}

function wireSide(k) {
  const tag = tags[k];
  tag.valEl.addEventListener('click', () => startEdit(k));
  tag.input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') { e.preventDefault(); commit(k); }
    if (e.key === 'Escape') { e.preventDefault(); stopEdit(k); }
  });
  tag.input.addEventListener('blur', () => { if (editing === k) commit(k); });
}

function startEdit(k) {
  if (busy) return;
  if (editing && editing !== k) commit(editing);
  editing = k;
  const tag = tags[k];
  tag.valEl.hidden = true;
  tag.input.hidden = false;
  tag.input.value = values[k] ? toText(values[k]) : '';
  tag.input.focus();
  tag.input.select();
  setCaption('Type a number like <b>6</b>, <b>4√3</b> or <b>5√2/2</b>. Type <b>r</b> (or press Insert √) for √. Press Enter when done.');
}

function stopEdit(k) {
  const tag = tags[k];
  if (editing === k) editing = null;
  tag.input.hidden = true;
  tag.valEl.hidden = false;
  tag.el.classList.remove('bad');
}

function commit(k) {
  const tag = tags[k];
  const text = tag.input.value.trim();
  if (!text) {
    values[k] = null;
    stopEdit(k);
    refresh();
    setCaption(INTRO);
    return;
  }
  const v = parse(text);
  if (!v) {
    tag.el.classList.add('bad');
    setCaption(`I couldn't read <b>${escapeHTML(text)}</b> as a length. Try something like <b>6</b>, <b>2.5</b>, <b>4√3</b> or <b>5√2/2</b>.`);
    // keep the box open so it can be fixed
    requestAnimationFrame(() => tag.input.focus());
    return;
  }
  const changed = !values[k] || toText(values[k]) !== toText(v);
  // A new starting length makes the other sides unknown again.
  if (changed) values = { a: null, b: null, h: null };
  values[k] = v;
  stopEdit(k);
  refresh();
  const T = TYPES[type];
  const name = T.sides[k].name.toLowerCase();
  setCaption(`The ${name} is ${toHTML(v)}. Now click a <b class="portal-word">portal</b> next to it to carry it to another side.`);
}

const escapeHTML = (s) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

// ---------- Insert √ / Clear / toggle ----------
const rootBtn = document.querySelector('.srt-root');
rootBtn.addEventListener('mousedown', (e) => e.preventDefault());   // keep focus in the box
rootBtn.addEventListener('click', () => {
  if (!editing) {
    setCaption('Click a side first, then press Insert √ to type a square root.');
    return;
  }
  const inp = tags[editing].input;
  const { selectionStart: s0, selectionEnd: s1, value: v } = inp;
  inp.value = v.slice(0, s0) + '√' + v.slice(s1);
  inp.setSelectionRange(s0 + 1, s0 + 1);
  inp.focus();
});
document.querySelector('.srt-clear').addEventListener('click', () => build(type));
toggleBtns.forEach((b) => b.addEventListener('click', () => { if (b.dataset.type !== type) build(b.dataset.type); }));

// ---------- sending a length through a portal ----------
const token = document.createElement('div');
token.className = 'srt-token';
const tokenObj = new CSS2DObject(token);
tokenObj.visible = false;

let flight = null;

function send(pt, mesh, ringPos) {
  if (busy) return;
  if (editing) commit(editing);
  const T = TYPES[type];
  const src = values[pt.from];
  if (!src) {
    const tag = tags[pt.from];
    tag.el.classList.remove('shake');
    void tag.el.offsetWidth;
    tag.el.classList.add('shake');
    setCaption(`Type a length on the <b style="color:${css(T.sides[pt.from].color)}">${T.sides[pt.from].name.toLowerCase()}</b> first, then send it through.`);
    return;
  }

  // Work out each step, and what to show while it happens.
  const shown = [];
  let cur = src;
  for (const [op, k] of pt.steps) {
    const next = op === 'mul' ? mul(cur, k) : div(cur, k);
    if (!next) {
      setCaption('That number is too big to keep exact. Try a smaller one.');
      return;
    }
    const raw = rawHTML(cur, op, k);
    shown.push({
      ask: `${toHTML(cur)} ${opText(op, k)}`,
      answer: `${toHTML(cur)} ${opText(op, k)} = ${raw ? raw + ' = ' : ''}${toHTML(next)}`,
    });
    cur = next;
  }

  busy = true;
  document.body.classList.add('srt-busy');
  const from = tags[pt.from].pos.clone();
  const to = tags[pt.to].pos.clone();
  const mid = ringPos.clone().setY(0.3);
  inner.add(tokenObj);
  tokenObj.position.copy(from);
  tokenObj.visible = true;
  token.innerHTML = toHTML(src);
  token.classList.remove('land');

  const fromSide = T.sides[pt.from];
  const toSide = T.sides[pt.to];
  setCaption(`<b style="color:${css(fromSide.color)}">${fromSide.name}</b> ${chainText(pt.steps)} = <b style="color:${css(toSide.color)}">${toSide.name.toLowerCase()}</b>`);

  // Timeline (seconds): fly in, one beat per step, fly out.
  const FLY = 0.8;
  const STEP = 1.9;
  flight = {
    start: performance.now(),
    from, to, mid, mesh, shown, src, result: cur, pt,
    total: FLY * 2 + STEP * shown.length,
    FLY, STEP,
    lastHTML: null,
  };
}

function tickFlight(now) {
  for (const p of portals) {
    const u = p.mesh.userData;
    u.disc.rotation.z += 0.012 + u.boost * 0.12;
    const s = 1 + u.boost * 0.25;
    p.mesh.scale.setScalar(s);
    u.ringMat.emissiveIntensity = 0.5 + u.boost * 1.2;
    u.boost = Math.max(0, u.boost - 0.03);
  }
  if (!flight) return;
  const f = flight;
  const time = (now - f.start) / 1000;
  const inEnd = f.FLY;
  const outStart = f.FLY + f.STEP * f.shown.length;
  let html;

  if (time < inEnd) {
    tokenObj.position.lerpVectors(f.from, f.mid, smooth(time / f.FLY));
    html = toHTML(f.src);
  } else if (time < outStart) {
    tokenObj.position.copy(f.mid);
    f.mesh.userData.boost = 1;
    const i = Math.floor((time - inEnd) / f.STEP);
    const within = (time - inEnd) / f.STEP - i;
    html = within < 0.4 ? f.shown[i].ask : f.shown[i].answer;
  } else if (time < f.total) {
    tokenObj.position.lerpVectors(f.mid, f.to, smooth((time - outStart) / f.FLY));
    html = toHTML(f.result);
  } else {
    // Land it.
    values[f.pt.to] = f.result;
    refresh();
    const tag = tags[f.pt.to];
    tag.el.classList.remove('land');
    void tag.el.offsetWidth;
    tag.el.classList.add('land');
    tokenObj.visible = false;
    inner.remove(tokenObj);
    flight = null;
    busy = false;
    document.body.classList.remove('srt-busy');
    const T = TYPES[type];
    const fs = T.sides[f.pt.from];
    const ts = T.sides[f.pt.to];
    const work = f.shown.map((s) => s.answer).join(',&nbsp; then ');
    setCaption(`<b style="color:${css(fs.color)}">${fs.name}</b> to <b style="color:${css(ts.color)}">${ts.name.toLowerCase()}</b>: ${work}`);
    return;
  }
  if (html !== f.lastHTML) {
    token.innerHTML = html;
    f.lastHTML = html;
  }
}

(function loop(now) {
  tickFlight(now);
  requestAnimationFrame(loop);
})(performance.now());

// ---------- rotation (the slider) ----------
function update(t) {
  pivot.rotation.y = t * Math.PI * 2;
  angleEl.textContent = `Rotated ${Math.round(t * 360) % 360}°`;
}

build(type);

// For automated checks / screenshots.
window.__srt = {
  build,
  set: (k, text) => { values = { ...values, [k]: parse(text) }; refresh(); },
  send: (title) => [...document.querySelectorAll('.srt-portal button')].find((b) => b.title.includes(title)).click(),
};

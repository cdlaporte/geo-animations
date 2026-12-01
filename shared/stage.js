// Shared setup for every animation page: renderer, lights, ground, camera,
// orbit controls, 3D labels, and the timeline scrubber (slider + scroll wheel).
//
// A page calls createStage({...}) and supplies update(t), which receives the
// timeline position t in [0, 1] and poses the scene for that moment.

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { CSS2DRenderer } from 'three/addons/renderers/CSS2DRenderer.js';

export function createStage({
  title,
  captions,              // [{ at: 0..1, text }], shown when t >= at
  update,                // (t) => void
  cameraPosition = [0, 9, 10],
  cameraTarget = [0, 0, 0],
  duration = 16,         // seconds for the Play button to run 0 -> 1
  hint = `Scroll or drag the slider to play the animation.
      Drag the scene to look around; pinch or Ctrl + scroll to zoom.`,
  sliderLabel = 'Animation progress',
}) {
  // ---------- DOM ----------
  document.body.classList.add('scene-page');
  document.body.insertAdjacentHTML('beforeend', `
    <div id="viewport"></div>
    <div class="topbar">
      <a href="../">&larr; All animations</a>
      <h1>${title}</h1>
    </div>
    <div class="hint">${hint}</div>
    <div class="caption"></div>
    <div class="controlbar">
      <button class="play" title="Play / pause (space)">&#9654;</button>
      <input type="range" min="0" max="1000" value="0" aria-label="${sliderLabel}">
      <button class="reset" title="Return to the starting camera view">Reset view</button>
    </div>
  `);
  const viewport = document.getElementById('viewport');
  const hintEl = document.querySelector('.hint');
  const captionEl = document.querySelector('.caption');
  const slider = document.querySelector('.controlbar input');
  const playBtn = document.querySelector('.controlbar .play');
  const resetBtn = document.querySelector('.controlbar .reset');

  // ---------- Renderer, scene, camera ----------
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  viewport.appendChild(renderer.domElement);

  const labelRenderer = new CSS2DRenderer();
  labelRenderer.domElement.style.position = 'absolute';
  labelRenderer.domElement.style.inset = '0';
  labelRenderer.domElement.style.pointerEvents = 'none';
  viewport.appendChild(labelRenderer.domElement);

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xeef2f7);
  scene.fog = new THREE.Fog(0xeef2f7, 18, 40);

  const camera = new THREE.PerspectiveCamera(45, 1, 0.1, 200);
  const homePosition = new THREE.Vector3(...cameraPosition);
  const homeTarget = new THREE.Vector3(...cameraTarget);
  camera.position.copy(homePosition);

  const controls = new OrbitControls(camera, renderer.domElement);
  controls.target.copy(homeTarget);
  controls.enableDamping = true;
  controls.enableZoom = false;      // the wheel scrubs the timeline; see below
  controls.maxPolarAngle = Math.PI * 0.495;
  controls.update();

  // ---------- Lights and ground ----------
  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8c2d6, 1.4));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(6, 14, 8);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12 });
  scene.add(sun);

  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(80, 80),
    new THREE.ShadowMaterial({ opacity: 0.18 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.receiveShadow = true;
  scene.add(ground);

  const grid = new THREE.GridHelper(40, 40, 0xc3cbd9, 0xd9dfe8);
  grid.position.y = -0.001;
  scene.add(grid);

  // ---------- Resize ----------
  function resize() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    renderer.setSize(w, h);
    labelRenderer.setSize(w, h);
    camera.aspect = w / h;
    // Keep the same horizontal view on tall (phone) screens.
    const vfov = 2 * Math.atan(Math.tan(THREE.MathUtils.degToRad(45) / 2) * Math.max(1, 1.4 / camera.aspect));
    camera.fov = Math.min(THREE.MathUtils.radToDeg(vfov), 100);
    camera.updateProjectionMatrix();
  }
  window.addEventListener('resize', resize);
  resize();

  // ---------- Timeline state ----------
  let target = 0;      // where the user asked to be
  let t = -1;          // what is currently drawn (eases toward target)
  let drawn = null;    // the t last passed to update()
  let playing = false;

  const clamp01 = (x) => Math.min(1, Math.max(0, x));

  function setTarget(value, snap = false) {
    target = clamp01(value);
    slider.value = String(Math.round(target * 1000));
    if (snap) t = target;
  }

  function setPlaying(on) {
    playing = on;
    if (on && target >= 1) setTarget(0, true);
    playBtn.innerHTML = on ? '&#10074;&#10074;' : '&#9654;';
  }

  slider.addEventListener('input', () => {
    setPlaying(false);
    setTarget(Number(slider.value) / 1000);
  });

  playBtn.addEventListener('click', () => setPlaying(!playing));

  // Scroll wheel scrubs the timeline. Ctrl + wheel (also what a trackpad
  // pinch sends) zooms the camera instead.
  renderer.domElement.addEventListener('wheel', (e) => {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      const offset = camera.position.clone().sub(controls.target);
      const len = THREE.MathUtils.clamp(offset.length() * Math.exp(e.deltaY * 0.01), 4, 40);
      camera.position.copy(controls.target).add(offset.setLength(len));
      return;
    }
    setPlaying(false);
    const px = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    setTarget(target + px * 0.0006);
  }, { passive: false });

  window.addEventListener('keydown', (e) => {
    // Leave typing alone: only the slider itself hands space to Play.
    if (e.target instanceof HTMLInputElement && (e.key !== ' ' || e.target.type !== 'range')) return;
    if (e.target instanceof HTMLButtonElement && !e.target.closest('.controlbar') && e.key === ' ') return;
    if (e.key === ' ') { e.preventDefault(); setPlaying(!playing); }
    if (e.key === 'ArrowRight') { setPlaying(false); setTarget(target + 0.02); }
    if (e.key === 'ArrowLeft') { setPlaying(false); setTarget(target - 0.02); }
  });

  // ---------- Reset camera (smoothly) ----------
  let cameraTween = null;
  resetBtn.addEventListener('click', () => {
    cameraTween = {
      start: performance.now(),
      fromPos: camera.position.clone(),
      fromTarget: controls.target.clone(),
    };
  });
  controls.addEventListener('start', () => { cameraTween = null; });

  // ---------- Loop ----------
  let lastCaption = null;
  let manualCaption = false;   // set once a page calls setCaption()
  const clock = new THREE.Clock();

  renderer.setAnimationLoop(() => {
    const dt = Math.min(clock.getDelta(), 0.1);

    if (playing) {
      setTarget(target + dt / duration);
      if (target >= 1) setPlaying(false);
    }

    if (t < 0) t = target;
    t += (target - t) * Math.min(1, dt * 10);
    if (Math.abs(target - t) < 1e-4) t = target;
    if (t !== drawn) {
      drawn = t;
      update(t);
      let text = '';
      for (const c of captions) if (t >= c.at - 1e-6) text = c.text;
      if (t > 0.03) hintEl.style.display = 'none';
      if (!manualCaption && text !== lastCaption) {
        captionEl.innerHTML = `<span>${text}</span>`;
        lastCaption = text;
      }
    }

    if (cameraTween) {
      const k = clamp01((performance.now() - cameraTween.start) / 700);
      const e = k * k * (3 - 2 * k);
      camera.position.lerpVectors(cameraTween.fromPos, homePosition, e);
      controls.target.lerpVectors(cameraTween.fromTarget, homeTarget, e);
      if (k >= 1) cameraTween = null;
    }

    controls.update();
    renderer.render(scene, camera);
    labelRenderer.render(scene, camera);
  });

  // Exposed for automated checks / screenshots.
  window.__stage = { setT: (v) => setTarget(v, true) };

  /** Replace the caption by hand (for pages that aren't a fixed timeline). */
  function setCaption(html) {
    manualCaption = true;
    lastCaption = html;
    captionEl.innerHTML = `<span>${html}</span>`;
  }

  return { scene, camera, controls, renderer, setCaption };
}

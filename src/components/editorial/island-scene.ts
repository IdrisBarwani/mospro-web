import * as THREE from 'three';
import { makeHabitat } from './habitat-model';

export function startIsland(host: HTMLElement) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: 'default',
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.65));
  renderer.setClearColor(0, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  const { island, falls, water } = makeHabitat();
  scene.add(island);
  const camera = new THREE.PerspectiveCamera(32, 1, 0.1, 60);
  const sun = new THREE.DirectionalLight(0xffe0ac, 2.15);
  sun.position.set(-3, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(512, 512);
  sun.shadow.bias = -0.001;
  sun.shadow.normalBias = 0.014;
  Object.assign(sun.shadow.camera, {
    left: -2.8,
    right: 2.8,
    top: 2.7,
    bottom: -2.7,
    near: 0.1,
    far: 14,
  });
  sun.shadow.camera.updateProjectionMatrix();
  const rim = new THREE.DirectionalLight(0xcfe7da, 1.1);
  rim.position.set(2, 3, -5);
  scene.add(sun, rim, new THREE.HemisphereLight(0xfff1d6, 0x6b786e, 1.75));
  const ripple = new THREE.Mesh(
    new THREE.RingGeometry(0.27, 0.285, 36),
    new THREE.MeshBasicMaterial({
      color: 0xc3e7d6,
      transparent: true,
      opacity: 0.64,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );
  ripple.rotation.x = -Math.PI / 2;
  ripple.position.copy(water.position).add(new THREE.Vector3(0, 0.04, 0));
  island.add(ripple);

  const home = new THREE.Vector3(2.88, 3.04, 7.64);
  const cameraBase = home.clone(),
    targetCamera = home.clone(),
    focus = new THREE.Vector3(0, 0.12, 0),
    targetFocus = focus.clone();
  const stop = new AbortController(),
    opt = { signal: stop.signal };
  let contextLost = false;
  let active = false,
    frame = 0,
    previous = 0,
    angle = 0,
    targetAngle = 0,
    angleDrag = 0,
    aimX = 0,
    aimY = 0,
    filteredX = 0,
    filteredY = 0,
    dragging = false,
    previousX = 0,
    scrollCamera = 0,
    phase = 0;
  let current = 'all';
  function draw() {
    if (active && !contextLost && !frame && !document.hidden)
      frame = requestAnimationFrame(render);
  }
  function readScroll() {
    if (!active) return;
    const r = host.getBoundingClientRect();
    scrollCamera = THREE.MathUtils.clamp(
      (innerHeight * 0.5 - r.top - r.height * 0.5) / innerHeight,
      -1,
      1,
    );
    draw();
  }
  function render(t: number) {
    frame = 0;
    if (!active || document.hidden) return;
    const dt = Math.min(0.055, (t - previous) / 1000 || 0.03);
    previous = t;
    const mix = 1 - Math.exp(-dt * 5.5);
    phase += dt;
    filteredX = THREE.MathUtils.lerp(filteredX, aimX, mix);
    filteredY = THREE.MathUtils.lerp(filteredY, aimY, mix);
    const ambient = current !== 'all' ? 0 : 0.11 * Math.sin(phase * 0.3);
    targetAngle = angleDrag + (filteredX * 0.19 + scrollCamera * 0.2 + ambient);
    angle = THREE.MathUtils.lerp(angle, targetAngle, mix);
    island.rotation.y = angle;
    cameraBase.lerp(targetCamera, mix);
    camera.position.copy(cameraBase);
    camera.position.y += filteredY * 0.26 + scrollCamera * 0.19;
    focus.lerp(targetFocus, mix);
    camera.lookAt(focus);
    const wave = (phase * 0.5) % 1;
    ripple.scale.set(0.35 + wave * 1.28, 0.22 + wave * 0.85, 1);
    (ripple.material as THREE.MeshBasicMaterial).opacity = (1 - wave) * 0.55;
    falls.scale.y = 1 + Math.sin(phase * 4) * 0.035;
    renderer.render(scene, camera);
    draw();
  }
  function resize() {
    const w = host.clientWidth,
      h = host.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    readScroll();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(host);
  host.addEventListener(
    'pointerdown',
    (e) => {
      dragging = true;
      previousX = e.clientX;
      if (e.pointerType === 'mouse') host.setPointerCapture(e.pointerId);
    },
    opt,
  );
  host.addEventListener(
    'pointermove',
    (e) => {
      const r = host.getBoundingClientRect();
      aimX = ((e.clientX - r.left) / r.width) * 2 - 1;
      aimY = ((e.clientY - r.top) / r.height) * 2 - 1;
      if (dragging) {
        angleDrag += (e.clientX - previousX) * 0.009;
        previousX = e.clientX;
      }
      draw();
    },
    opt,
  );
  host.addEventListener(
    'pointerleave',
    () => {
      aimX = 0;
      aimY = 0;
      draw();
    },
    opt,
  );
  for (const name of ['pointerup', 'pointercancel', 'lostpointercapture'])
    host.addEventListener(
      name,
      () => {
        dragging = false;
      },
      opt,
    );
  host.addEventListener(
    'keydown',
    (e) => {
      if (!['ArrowLeft', 'ArrowRight', 'Home'].includes(e.key)) return;
      e.preventDefault();
      angleDrag =
        e.key === 'Home'
          ? 0
          : angleDrag + (e.key === 'ArrowRight' ? 0.3 : -0.3);
      draw();
    },
    opt,
  );
  window.addEventListener('scroll', readScroll, { passive: true, ...opt });
  window.addEventListener('mospro:preferences', draw, opt);
  document.addEventListener('visibilitychange', draw, opt);
  renderer.domElement.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      contextLost = true;
      cancelAnimationFrame(frame);
      frame = 0;
      host.classList.remove('ready');
    },
    opt,
  );
  renderer.domElement.addEventListener(
    'webglcontextrestored',
    () => {
      contextLost = false;
      host.classList.add('ready');
      draw();
    },
    opt,
  );
  const targets: Record<string, number[]> = {
    garden: [1.63, 1.69, 3.28, 0.53, 1.03, -0.57],
    water: [2.05, 1.6, 2.98, 0.62, 0.42, 0.66],
    threshold: [0.48, 1.29, 2.69, -0.72, 0.77, 0.37],
  };
  return {
    set(id: string) {
      current = id;
      angleDrag = 0;
      const t = targets[id];
      if (t) {
        targetCamera.set(t[0], t[1], t[2]);
        targetFocus.set(t[3], t[4], t[5]);
      } else {
        targetCamera.copy(home);
        targetFocus.set(0, 0.12, 0);
      }
      draw();
    },
    active(b: boolean) {
      active = b;
      if (b) {
        resize();
        draw();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
    dispose() {
      active = false;
      cancelAnimationFrame(frame);
      stop.abort();
      ro.disconnect();
      scene.traverse((o) => {
        if (o instanceof THREE.Mesh) {
          o.geometry.dispose();
          const mats = Array.isArray(o.material) ? o.material : [o.material];
          mats.forEach((m) => m.dispose());
        }
      });
      renderer.dispose();
      renderer.domElement.remove();
    },
  };
}

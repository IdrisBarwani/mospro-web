import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { chaseElevation, type installTour } from './tour';
import { rigLegs } from './specimen-rig';
import type { loadFlightAssets } from './flight-assets';

export async function startFlight(
  stage: HTMLElement,
  tour: ReturnType<typeof installTour>,
  assets: ReturnType<typeof loadFlightAssets>,
) {
  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: true,
      powerPreference: 'default',
    });
  } catch {
    tour.enableFallback();
    return;
  }
  const loader = new GLTFLoader();
  const { model: bytes, bindings, packed } = await assets;
  let model = bytes
    ? await loader.parseAsync(bytes, '').catch(() => null)
    : null;
  if (!model && packed)
    model = await loader.loadAsync('/models/mosquito.glb').catch(() => null);
  if (!model)
    model = await loader
      .loadAsync('/models/mosquito-lite.glb')
      .catch(() => null);
  if (!model) {
    renderer.dispose();
    tour.enableFallback();
    return;
  }
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(
    -1.07,
    1.07,
    1.07,
    -1.07,
    0.05,
    20,
  );
  camera.position.z = 4;
  const actor = new THREE.Group();
  const frame = new THREE.Group();
  const bounds = new THREE.Box3().setFromObject(model.scene);
  const center = bounds.getCenter(new THREE.Vector3());
  const size = bounds.getSize(new THREE.Vector3());
  model.scene.position.sub(center);
  frame.scale.setScalar(1.6 / Math.max(size.x, size.y, size.z));
  frame.add(model.scene);
  actor.add(frame);
  scene.add(actor, new THREE.HemisphereLight(0xfff4cf, 0x899578, 2.15));
  const key = new THREE.DirectionalLight(0xffedbf, 2.65);
  key.position.set(-3, 5, 5);
  const rim = new THREE.DirectionalLight(0xd9ffdf, 3.2);
  rim.position.set(3, 1, -2);
  scene.add(key, rim);
  renderer.setClearColor(0x000000, 0);
  tour.traveller.append(renderer.domElement);
  const animateLegs = rigLegs(model.scene, bindings);
  const mixer = new THREE.AnimationMixer(model.scene);
  const hoverClip = THREE.AnimationClip.findByName(model.animations, 'Hover');
  const wingbeat = hoverClip ? mixer.clipAction(hoverClip).play() : null;
  let lost = false,
    pixels = 0,
    band = 0;
  let lastStatic = '';
  let ready = false;
  tour.attachRenderer((pose) => {
    if (lost) return;
    // Change the backing resolution only when the specimen passes a size band.
    if (
      !band ||
      (band === 1 && pose.size > 160) ||
      (band === 3 && pose.size < 245) ||
      (band === 2 && (pose.size < 115 || pose.size > 335))
    ) {
      band = pose.size <= 135 ? 1 : pose.size < 290 ? 2 : 3;
    }
    const dpr = Math.min(devicePixelRatio, 2);
    const desired = Math.round(
      (band === 1 ? 145 : band === 2 ? 325 : 515) * dpr,
    );
    if (desired !== pixels) {
      renderer.setSize(desired, desired, false);
      pixels = desired;
      lastStatic = '';
    }
    const staticPose =
      pose.air === 0
        ? [pose.yaw, pose.roll, pose.pursuit].map((n) => n.toFixed(4)).join(',')
        : '';
    if (staticPose && staticPose === lastStatic) return;
    lastStatic = staticPose;
    // The thorax sits above the abdomen in the source. Level their axis
    // before turning the animal in the camera's elevated flight plane.
    frame.rotation.x = 0.36 * pose.pursuit;
    actor.rotation.set(
      THREE.MathUtils.lerp(0.12, chaseElevation, pose.pursuit),
      pose.yaw,
      pose.roll,
    );
    animateLegs(pose.time, pose.air, pose.bank);
    wingbeat?.setEffectiveWeight(pose.air);
    mixer.setTime(pose.air ? pose.time : 0);
    renderer.render(scene, camera);
    if (!ready) {
      tour.traveller.classList.add('has-model');
      stage.classList.add('actor-ready');
      ready = true;
    }
  });
  renderer.domElement.addEventListener('webglcontextlost', (event) => {
    event.preventDefault();
    lost = true;
    ready = false;
    tour.traveller.classList.remove('has-model');
    stage.classList.remove('actor-ready');
    tour.enableFallback();
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    lost = false;
    lastStatic = '';
    window.dispatchEvent(new Event('mospro:preferences'));
  });
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return;
    mixer.stopAllAction();
    mixer.uncacheRoot(model.scene);
    scene.traverse((node) => {
      if (!(node instanceof THREE.Mesh)) return;
      node.geometry.dispose();
      for (const material of Array.isArray(node.material)
        ? node.material
        : [node.material]) {
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) value.dispose();
        material.dispose();
      }
    });
    renderer.dispose();
  });
}

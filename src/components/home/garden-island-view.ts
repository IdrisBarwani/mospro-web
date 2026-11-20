import * as THREE from 'three';
import { makeGardenIsland } from './garden-island-model';

/** A fixed miniature. All interactive views move the camera on the same sphere. */
export function createIslandRenderer(canvas: HTMLCanvasElement) {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: 'default',
  });
  renderer.setClearColor(0, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.shadowMap.autoUpdate = false;
  renderer.shadowMap.needsUpdate = true;

  const scene = new THREE.Scene();
  const island = makeGardenIsland();
  scene.add(island);

  const sun = new THREE.DirectionalLight(0xffe5af, 2.5);
  sun.position.set(-4, 7, 4);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  Object.assign(sun.shadow.camera, {
    left: -3.8,
    right: 3.8,
    top: 3.8,
    bottom: -3.8,
    near: 0.1,
    far: 18,
  });
  sun.shadow.camera.updateProjectionMatrix();
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.013;
  const rim = new THREE.DirectionalLight(0xffe8b9, 1.0);
  rim.position.set(2, 4, -5);
  const sky = new THREE.HemisphereLight(0xf2f6e7, 0x958b75, 1.55);
  scene.add(sun, rim, sky);

  const box = new THREE.Box3().setFromObject(island);
  const center = box.getCenter(new THREE.Vector3());
  const extent = box.getSize(new THREE.Vector3());
  const fov = 30;
  const radius =
    (1.13 * Math.max(extent.x, extent.y, extent.z) * 0.5) /
    Math.sin(THREE.MathUtils.degToRad(fov / 2));
  const camera = new THREE.PerspectiveCamera(fov, 1, 0.1, radius * 2.5);
  let width = 0,
    height = 0,
    lastDpr = 0;

  function draw(yaw: number, elevation: number) {
    const w = canvas.clientWidth,
      h = canvas.clientHeight;
    if (!w || !h) return;
    const dpr = Math.min(window.devicePixelRatio || 1, 1.75);
    if (w !== width || h !== height || dpr !== lastDpr) {
      width = w;
      height = h;
      lastDpr = dpr;
      renderer.setDrawingBufferSize(w, h, dpr);
      camera.aspect = w / h;
      // Fit the reference square into either orientation without cropping it.
      camera.fov = THREE.MathUtils.radToDeg(
        2 *
          Math.atan(
            Math.tan(THREE.MathUtils.degToRad(fov / 2)) /
              Math.min(1, camera.aspect),
          ),
      );
      camera.updateProjectionMatrix();
    }
    const horizontal = radius * Math.cos(elevation);
    camera.position.set(
      center.x + horizontal * Math.sin(yaw),
      center.y + radius * Math.sin(elevation),
      center.z + horizontal * Math.cos(yaw),
    );
    camera.lookAt(center);
    renderer.render(scene, camera);
  }
  const restore = () => {
    renderer.shadowMap.needsUpdate = true;
  };
  canvas.addEventListener('webglcontextrestored', restore);
  const ready = Promise.resolve(
    island.userData.materialsReady as Promise<void> | undefined,
  )
    .catch(() => {
      /* Local vertex colours also work if a material fails to load. */
    })
    .then(() => {
      renderer.shadowMap.needsUpdate = true;
    });
  return {
    ready,
    draw,
    dispose() {
      canvas.removeEventListener('webglcontextrestored', restore);
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      const textures = new Set<THREE.Texture>();
      island.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        for (const m of Array.isArray(object.material)
          ? object.material
          : [object.material])
          materials.add(m);
        if (object instanceof THREE.InstancedMesh) object.dispose();
      });
      for (const material of materials) {
        for (const value of Object.values(material))
          if (value instanceof THREE.Texture) textures.add(value);
        material.dispose();
      }
      geometries.forEach((g) => g.dispose());
      textures.forEach((t) => t.dispose());
      sun.shadow.dispose();
      renderer.dispose();
    },
  };
}

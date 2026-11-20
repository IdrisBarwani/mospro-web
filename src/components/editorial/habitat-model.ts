import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** A complete miniature. The paths, pond, canopy and cottage also exist behind the initial view. */
export function makeHabitat() {
  const island = new THREE.Group();
  const sections: THREE.BufferGeometry[] = [];
  const matrix = new THREE.Matrix4(),
    quaternion = new THREE.Quaternion();
  const v = new THREE.Vector3(),
    s = new THREE.Vector3(),
    euler = new THREE.Euler();
  const tint = new THREE.Color();
  let seed = 83;
  function random() {
    seed = (1664525 * seed + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  const range = (a: number, b: number) => a + (b - a) * random();
  const pick = (colors: number[]) =>
    colors[Math.floor(random() * colors.length)];
  const box = new THREE.BoxGeometry(1, 1, 1);
  const rock = new THREE.IcosahedronGeometry(1, 0);
  const crown = new THREE.IcosahedronGeometry(1, 1);
  const spool = new THREE.CylinderGeometry(1, 1, 1, 7);
  const leaf = new THREE.BufferGeometry();
  leaf.setAttribute(
    'position',
    new THREE.Float32BufferAttribute(
      [
        0, 0, 0, -0.42, 0.48, 0.14, 0, 0.58, 0.36, 0, 0, 0, 0, 0.58, 0.36, 0.42,
        0.48, 0.14, -0.42, 0.48, 0.14, 0, 1, 0.56, 0, 0.58, 0.36, 0, 0.58, 0.36,
        0, 1, 0.56, 0.42, 0.48, 0.14,
      ],
      3,
    ),
  );
  leaf.computeVertexNormals();
  function place(
    g: THREE.BufferGeometry,
    col: number,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    const geometry = g.getIndex() ? g.toNonIndexed() : g.clone();
    geometry.deleteAttribute('uv');
    matrix.compose(
      v.set(x, y, z),
      quaternion.setFromEuler(euler.set(rx, ry, rz)),
      s.set(w, h, d),
    );
    geometry.applyMatrix4(matrix);
    tint.setHex(col);
    const colors = new Float32Array(geometry.attributes.position.count * 3);
    for (let i = 0; i < colors.length; i += 3) {
      colors[i] = tint.r;
      colors[i + 1] = tint.g;
      colors[i + 2] = tint.b;
    }
    geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    sections.push(geometry);
  }
  function limb(
    x: number,
    y: number,
    z: number,
    ex: number,
    ey: number,
    ez: number,
    r: number,
    c: number,
  ) {
    const a = new THREE.Vector3(x, y, z),
      end = new THREE.Vector3(ex, ey, ez),
      delta = end.clone().sub(a);
    const rotation = new THREE.Euler().setFromQuaternion(
      new THREE.Quaternion().setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        delta.clone().normalize(),
      ),
    );
    place(
      spool,
      c,
      (x + ex) / 2,
      (y + ey) / 2,
      (z + ez) / 2,
      r,
      delta.length(),
      r,
      rotation.x,
      rotation.y,
      rotation.z,
    );
  }
  // Hand-shaped rings make one continuous chunk of earth with a ragged lip and pointed base.
  const rings = [
    [0.04, -1.77],
    [0.42, -1.47],
    [0.79, -0.94],
    [1.02, -0.34],
    [1, 0.12],
    [0.87, 0.35],
    [0.45, 0.42],
    [0.015, 0.42],
  ];
  const vertices: number[] = [],
    colors: number[] = [];
  const facets = 34;
  const profiles = Array.from({ length: facets }, () => range(0.9, 1.09));
  const rim = rings.map(([radius, y], j) =>
    profiles.map((noise, i) => {
      const a = (i / facets) * Math.PI * 2 + 0.052 * Math.sin(j * 0.9);
      return [
        Math.cos(a) * 2.18 * radius * noise,
        y + range(-0.065, 0.065) * Math.min(1, radius * 2),
        Math.sin(a) * 1.56 * radius * noise,
      ];
    }),
  );
  const strata = [
    [0x3d4437, 0x424b43],
    [0x564735, 0x484e44],
    [0x6e5942, 0x675842, 0x605743],
    [0x695c3e, 0x50563b],
    [0x587044, 0x6e804b],
    [0x7f954f, 0x899f5e],
    [0x83994b, 0x829750],
  ];
  for (let j = 0; j < rim.length - 1; j++)
    for (let i = 0; i < facets; i++) {
      const n = (i + 1) % facets;
      for (const face of [
        [rim[j][i], rim[j + 1][i], rim[j + 1][n]],
        [rim[j][i], rim[j + 1][n], rim[j][n]],
      ]) {
        tint.setHex(pick(strata[j]));
        for (const p of face) {
          vertices.push(...p);
          colors.push(tint.r, tint.g, tint.b);
        }
      }
    }
  const earth = new THREE.BufferGeometry();
  earth.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  earth.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  earth.computeVertexNormals();
  sections.push(earth);
  const slate = [0x887b63, 0x616851, 0x6d715a, 0x887d62];
  const foliage = [0x225c46, 0x327a4d, 0x729748, 0x36765b, 0x92aa52];
  const flowers = [0xc7b087, 0xd5b46f, 0xf0dcb7, 0xce9975];
  for (let i = 0; i < 55; i++) {
    const a = range(0, Math.PI * 2),
      r = range(0.86, 1.02),
      size = range(0.11, 0.37);
    place(
      rock,
      pick(slate),
      Math.cos(a) * 2 * r,
      range(-0.37, 0.16),
      Math.sin(a) * 1.47 * r,
      size,
      size * range(0.55, 1.4),
      size,
      range(-0.8, 0.8),
      a,
    );
  }
  for (let i = 0; i < 17; i++) {
    const a = range(0, Math.PI * 2),
      x = Math.cos(a) * 2.02,
      z = Math.sin(a) * 1.48,
      len = range(0.32, 1.05);
    limb(x, 0.13, z, x * 0.97, -len * 0.45, z * 1.035, 0.016, 0x695d36);
    limb(
      x * 0.97,
      -len * 0.45,
      z * 1.035,
      x * 0.85,
      -len,
      z * 0.94,
      0.009,
      0x6a6546,
    );
  }
  // Moss pillows, exposed sediment and scattered flowering plants break up the cliff edge.
  for (let i = 0; i < 128; i++) {
    const a = i * 2.39996,
      r = range(0.79, 1),
      x = Math.cos(a) * 2.03 * r,
      z = Math.sin(a) * 1.48 * r,
      size = range(0.045, 0.16);
    place(
      rock,
      pick([0x566f42, 0x78904b, 0x8c9b4e, 0x607745]),
      x,
      0.34 - (r - 0.79) * 0.52,
      z,
      size * 1.4,
      size * 0.51,
      size,
    );
    if (i % 3 === 0)
      place(
        rock,
        pick(slate),
        x * 1.012,
        -0.47 + range(-0.25, 0.18),
        z * 1.014,
        size * 1.37,
        size * 0.38,
        size,
      );
  }
  // Veranda, deep eaves, parallel roof battens, glazed windows and a lit doorway.
  const wood = 0x957650,
    dark = 0x674e36,
    frame = 0x463e30,
    warm = 0xf3b861;
  const hx = -0.71,
    hz = 0.02;
  place(box, 0x706e5e, hx, 0.43, hz, 0.97, 0.19, 0.78);
  place(box, wood, hx, 0.83, hz, 0.84, 0.71, 0.66);
  for (let i = 0; i < 9; i++)
    place(
      box,
      dark,
      hx - 0.39 + i * 0.097,
      0.83,
      hz + 0.34,
      0.018,
      0.69,
      0.028,
    );
  place(box, frame, hx, 0.76, hz + 0.353, 0.22, 0.5, 0.024);
  place(box, 0x656f56, hx, 0.75, hz + 0.37, 0.15, 0.45, 0.02);
  for (const xx of [-0.26, 0.26]) {
    place(box, frame, hx + xx, 0.91, hz + 0.36, 0.19, 0.23, 0.026);
    place(box, warm, hx + xx, 0.91, hz + 0.38, 0.145, 0.18, 0.016);
    place(box, frame, hx + xx, 0.91, hz + 0.4, 0.014, 0.19, 0.014);
  }
  place(box, wood, hx, 0.52, hz + 0.46, 1.06, 0.08, 0.28);
  for (const xx of [-0.47, 0.47])
    place(box, dark, hx + xx, 0.85, hz + 0.54, 0.045, 0.65, 0.045);
  for (const side of [-1, 1]) {
    place(
      box,
      0x596447,
      hx + side * 0.264,
      1.27,
      hz,
      0.66,
      0.09,
      1.08,
      0,
      0,
      -side * 0.48,
    );
    for (let j = 0; j < 14; j++)
      place(
        box,
        0x717459,
        hx + side * 0.264,
        1.325,
        hz - 0.48 + j * 0.073,
        0.64,
        0.025,
        0.021,
        0,
        0,
        -side * 0.48,
      );
  }
  place(box, 0x79745f, hx + 0.25, 1.46, hz - 0.24, 0.13, 0.36, 0.14);
  for (let i = 0; i < 9; i++) {
    const t = i / 8,
      x = hx + 0.23 * t + 0.63 * Math.sin(t * 2.47) * t,
      z = 0.64 + t * 0.73;
    place(rock, pick(slate), x, 0.445 - t * 0.19, z, 0.16, 0.043, 0.087, 0, t);
  }
  // The tree canopy has a branching silhouette with loose clumps of lit and shaded leaves.
  for (const [x, z, height] of [
    [0.58, -0.78, 1.1],
    [-1.36, -0.61, 0.83],
    [1.35, -0.38, 0.66],
  ]) {
    const y = 0.36;
    limb(x, y, z, x + 0.07, y + height * 0.78, z - 0.03, 0.092 * height, dark);
    for (let j = 0; j < 8; j++) {
      const a = j * 0.785 + range(-0.22, 0.22),
        reach = range(0.3, 0.61) * height,
        bx = x + Math.cos(a) * reach,
        bz = z + Math.sin(a) * reach,
        by = y + height * range(1.04, 1.26);
      limb(
        x + 0.07,
        y + height * 0.62,
        z - 0.03,
        bx,
        by,
        bz,
        0.038 * height,
        0x675840,
      );
      place(
        crown,
        pick(foliage),
        bx,
        by + 0.035,
        bz,
        height * 0.37,
        height * range(0.115, 0.21),
        height * 0.32,
        0,
        a,
      );
      for (let k = 0; k < 8; k++)
        place(
          rock,
          pick(foliage),
          bx + range(-0.24, 0.24) * height,
          by + range(0.05, 0.15) * height,
          bz + range(-0.2, 0.2) * height,
          height * 0.18,
          height * 0.105,
          height * 0.17,
          0,
          range(0, 3),
        );
    }
  }
  // Water flows over the front edge of the miniature into suspended strands.
  const water = new THREE.Mesh(
    new THREE.SphereGeometry(1, 34, 12),
    new THREE.MeshStandardMaterial({
      color: 0x5aaea0,
      roughness: 0.26,
      metalness: 0.18,
    }),
  );
  water.scale.set(0.55, 0.035, 0.32);
  water.position.set(0.65, 0.43, 0.59);
  island.add(water);
  for (let i = 0; i < 14; i++) {
    const t = i / 13;
    const x = 0.64 - t * 0.38 + 0.11 * Math.sin(t * 4),
      z = 0.7 + t * 0.88,
      y = 0.447 - 0.1 * t * t;
    place(
      rock,
      i % 2 ? 0x73bfac : 0x62a99f,
      x,
      y,
      z,
      0.13 - t * 0.033,
      0.022,
      0.105,
      0,
      t * 0.3,
    );
    for (const side of [-1, 1])
      place(
        rock,
        pick(slate),
        x + side * (0.13 + range(-0.02, 0.03)),
        y + 0.008,
        z,
        range(0.035, 0.076),
        range(0.025, 0.06),
        range(0.04, 0.077),
      );
  }
  const falls = new THREE.Group();
  for (let i = 0; i < 8; i++) {
    const h = range(0.36, 0.85),
      strand = new THREE.Mesh(
        new THREE.CylinderGeometry(0.008, 0.003, h, 4),
        new THREE.MeshBasicMaterial({
          color: i % 2 ? 0xa6d8c5 : 0xe1ebd6,
          transparent: true,
          opacity: 0.73,
        }),
      );
    strand.position.set(
      0.098 + i * 0.021,
      0.342 - h / 2,
      1.582 + range(-0.018, 0.018),
    );
    falls.add(strand);
  }
  island.add(falls);
  for (let i = 0; i < 140; i++) {
    const a = range(-Math.PI, Math.PI),
      r = Math.sqrt(random()) * 0.94,
      x = 2 * Math.cos(a) * r,
      z = 1.5 * Math.sin(a) * r;
    if (
      (Math.abs(x - hx) < 0.63 && z > -0.47 && z < 0.65) ||
      (Math.abs(x - 0.55) < 0.56 && z > 0.2) ||
      (x > -0.84 && x < -0.1 && z > 0.5)
    )
      continue;
    const y = 0.43 - 0.14 * r * r,
      size = range(0.11, 0.26);
    for (let j = 0; j < 5; j++)
      place(
        leaf,
        pick(foliage),
        x,
        y,
        z,
        size * 0.52,
        size,
        size * 0.9,
        0.28,
        j * 1.25 + i,
      );
    if (i % 3 === 0) {
      place(spool, 0x64804a, x, y + size * 0.55, z, 0.012, size, 0.012);
      place(rock, pick(flowers), x, y + size * 1.1, z, 0.046, 0.033, 0.043);
    }
  }
  // Dwarf aloes and taller broad-leaf plants give the three habitats separate silhouettes.
  for (const [x, z, size] of [
    [-1.44, 0.55, 0.47],
    [1.26, 0.79, 0.39],
    [0.23, -0.46, 0.3],
    [1.42, -0.17, 0.37],
    [-1.56, -0.32, 0.41],
  ]) {
    for (let i = 0; i < 12; i++) {
      place(
        leaf,
        pick(foliage),
        x,
        0.35,
        z,
        size * range(0.38, 0.52),
        size * range(0.76, 1.38),
        size * 1.12,
        0.2,
        i * 0.93 + size,
      );
    }
  }
  const geometry = mergeGeometries(sections);
  const material = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });
  const landscape = new THREE.Mesh(geometry, material);
  landscape.castShadow = true;
  landscape.receiveShadow = true;
  island.add(landscape);
  for (const g of sections) g.dispose();
  for (const g of [box, rock, crown, spool, leaf]) g.dispose();
  return { island, falls, water };
}

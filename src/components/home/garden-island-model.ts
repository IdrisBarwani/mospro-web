import { materials as islandMaterials } from 'virtual:mospro-island-assets';
import * as THREE from 'three';

type Vec = THREE.Vector3;
type Pigment = THREE.Color;
type SurfaceKind = 'stone' | 'soil' | 'timber' | 'bark' | 'green' | 'water' | 'light';
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const tau = Math.PI * 2;
const shades = {
  rock: [0x696658, 0x817866, 0x4c4e42, 0x57594a, 0x8a826f, 0x656753],
  moss: [0x637929, 0x63703b, 0x76863d, 0x839038, 0x495e2c, 0x7d823d],
  grass: [0x617c30, 0x899843, 0x65853a, 0x939a3e, 0x516c30],
  forest: [0x62903d, 0x3e672f, 0x88a83c, 0x628f3c, 0xa0a344, 0x2e5b32],
  canopy: [0x6f8c2a, 0x899d39, 0x51792b, 0xa5ae46, 0x4c7826, 0xabba43],
  wood: [0x82603a, 0x8a6741, 0x795631, 0x9b784c, 0x705337],
  bark: [0x6f6046, 0x766a4a, 0x665a42, 0x524b38],
  straw: [0x6c7250, 0x686d41, 0x7c774b, 0x82804f, 0x736940, 0x60703d],
};

function randomSource() {
  let state = 25191861;
  return () => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

/** Small tiled relief maps give rock grains, wood fibres and soil a scale finer
 * than a triangle. They are generated once, when the island first comes into view. */
function grain(kind: 'rock' | 'wood') {
  const size = 128;
  const pixels = new Uint8Array(size * size * 4);
  const random = randomSource();
  const grids = [4, 8, 16, 32].map((n) => ({
    n,
    values: Float32Array.from({ length: n * n }, random),
  }));
  const noise = (i: number, u: number, vv: number) => {
    const { n, values } = grids[i];
    const x = (u * n + n * 4) % n,
      y = (vv * n + n * 4) % n;
    const col = Math.floor(x),
      row = Math.floor(y);
    const fx = x - col,
      fy = y - row;
    const a = values[row * n + col] * (1 - fx) + values[row * n + ((col + 1) % n)] * fx;
    const b =
      values[((row + 1) % n) * n + col] * (1 - fx) +
      values[((row + 1) % n) * n + ((col + 1) % n)] * fx;
    return a * (1 - fy) + b * fy;
  };
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++) {
      const u = x / size,
        t = y / size;
      const strata =
        noise(0, u, t) * 0.26 +
        noise(1, u, t) * 0.29 +
        noise(2, u, t) * 0.26 +
        noise(3, u, t) * 0.19;
      const line = Math.abs(
        Math.sin(tau * (u * 12 + noise(0, u, t) * 0.23 + noise(2, u, t) * 0.09)),
      );
      const h = kind === 'wood' ? 0.31 + 0.37 * line + strata * 0.25 : 0.13 + 0.89 * strata;
      const value = Math.min(255, Math.max(0, Math.round((h + (random() - 0.5) * 0.17) * 255)));
      const p = (y * size + x) * 4;
      pixels[p] = value;
      pixels[p + 1] = value;
      pixels[p + 2] = value;
      pixels[p + 3] = 255;
    }
  const texture = new THREE.DataTexture(pixels, size, size, THREE.RGBAFormat);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.needsUpdate = true;
  return texture;
}

/** Fixed triangles are collected by material, with one mesh per surface
 * family. Vertices, normals and UVs all live in the island's local space. */
class Surface {
  positions: number[] = [];
  normals: number[] = [];
  colours: number[] = [];
  uvs: number[] = [];
  private normal = new THREE.Vector3();
  private edge = new THREE.Vector3();

  face(a: Vec, b: Vec, c: Vec, colour: Pigment, tip?: Pigment) {
    const n = this.normal.subVectors(b, a).cross(this.edge.subVectors(c, a)).normalize();
    const flat = Math.abs(n.y) > 0.65,
      useZ = Math.abs(n.x) > Math.abs(n.z);
    for (const point of [a, b, c]) {
      const paint = point === c && tip ? tip : colour;
      this.positions.push(point.x, point.y, point.z);
      this.normals.push(n.x, n.y, n.z);
      this.colours.push(paint.r, paint.g, paint.b);
      this.uvs.push((flat || !useZ ? point.x : point.z) * 3.2, (flat ? point.z : point.y) * 3.2);
    }
  }
  mesh(material: THREE.Material) {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(this.positions, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(this.normals, 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(this.colours, 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(this.uvs, 2));
    g.computeBoundingSphere();
    const mesh = new THREE.Mesh(g, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }
}

export function makeGardenIsland(): THREE.Group {
  const random = randomSource();
  const r = (low: number, high: number) => low + (high - low) * random();
  const pick = (palette: number[]) => palette[Math.floor(random() * palette.length)];
  const tint = (hex: number, value = 1) => new THREE.Color(hex).multiplyScalar(value);
  const surfaces: Record<SurfaceKind, Surface> = {
    stone: new Surface(),
    soil: new Surface(),
    timber: new Surface(),
    bark: new Surface(),
    green: new Surface(),
    water: new Surface(),
    light: new Surface(),
  };
  const blobTemplate = new THREE.IcosahedronGeometry(1, 1).getAttribute('position');
  const lowTemplate = new THREE.IcosahedronGeometry(1, 0).getAttribute('position');

  function blob(
    surface: Surface,
    at: Vec,
    sx: number,
    sy: number,
    sz: number,
    hex: number,
    rough = 0.18,
    small = false,
  ) {
    const shape = small ? lowTemplate : blobTemplate,
      angle = r(0, tau),
      salt = r(0, 30);
    const cs = Math.cos(angle),
      sn = Math.sin(angle),
      a = v(0, 0, 0),
      b = a.clone(),
      c = a.clone();
    const base = tint(hex);
    const normal = v(0, 0, 0),
      facetNormal = v(0, 0, 0);
    function vertex(i: number, p: Vec) {
      const x = shape.getX(i),
        y = shape.getY(i),
        z = shape.getZ(i);
      const uneven =
        1 + rough * (Math.sin(x * 6 + y * 3 + salt) * 0.55 + Math.sin(y * 7 + z * 5 - salt) * 0.45);
      return p.set(
        at.x + (cs * x * sx - sn * z * sz) * uneven,
        at.y + y * sy * uneven,
        at.z + (sn * x * sx + cs * z * sz) * uneven,
      );
    }
    for (let i = 0; i < shape.count; i += 3) {
      vertex(i, a);
      vertex(i + 1, b);
      vertex(i + 2, c);
      const elevation = (a.y + b.y + c.y - 3 * at.y) / (3 * sy);
      surface.face(
        a,
        b,
        c,
        base.clone().multiplyScalar(0.91 + elevation * 0.07 + r(-0.025, 0.025)),
      );
      const k = surface.normals.length - 9;
      facetNormal.fromArray(surface.normals, k);
      for (const [j, pt] of [a, b, c].entries()) {
        normal
          .set((pt.x - at.x) / (sx * sx), (pt.y - at.y) / (sy * sy), (pt.z - at.z) / (sz * sz))
          .normalize()
          .lerp(facetNormal, small ? 0.38 : 0.32)
          .normalize()
          .toArray(surface.normals, k + j * 3);
      }
    }
  }
  function tube(
    a: Vec,
    b: Vec,
    ra: number,
    rb: number,
    hex: number,
    count = 7,
    surf = surfaces.bark,
  ) {
    const axis = b.clone().sub(a).normalize();
    const first = axis
      .clone()
      .cross(Math.abs(axis.y) > 0.88 ? v(1, 0, 0) : v(0, 1, 0))
      .normalize();
    const second = axis.clone().cross(first);
    const lower: Vec[] = [],
      upper: Vec[] = [];
    for (let i = 0; i < count; i++) {
      const t = (tau * i) / count;
      const delta = first.clone().multiplyScalar(Math.cos(t)).addScaledVector(second, Math.sin(t));
      lower.push(a.clone().addScaledVector(delta, ra));
      upper.push(b.clone().addScaledVector(delta, rb));
    }
    for (let i = 0; i < count; i++) {
      const j = (i + 1) % count,
        col = tint(hex, r(0.96, 1.04));
      surf.face(lower[i], lower[j], upper[j], col);
      surf.face(lower[i], upper[j], upper[i], col);
    }
  }
  function plank(
    at: Vec,
    w: number,
    h: number,
    d: number,
    hex: number,
    angle = 0,
    surf = surfaces.timber,
  ) {
    const corners = [];
    for (let y = 0; y < 2; y++)
      for (const [x, z] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const px = (x * w) / 2,
          py = (y - 0.5) * h;
        corners.push(
          v(
            at.x + px * Math.cos(angle) - py * Math.sin(angle),
            at.y + px * Math.sin(angle) + py * Math.cos(angle),
            at.z + (z * d) / 2,
          ),
        );
      }
    const col = tint(hex);
    for (const [a, b, c, e] of [
      [0, 1, 2, 3],
      [7, 6, 5, 4],
      [4, 5, 1, 0],
      [5, 6, 2, 1],
      [6, 7, 3, 2],
      [7, 4, 0, 3],
    ]) {
      surf.face(corners[a], corners[b], corners[c], col);
      surf.face(corners[a], corners[c], corners[e], col);
    }
  }
  function boundary(a: number) {
    return (
      1 + 0.047 * Math.sin(3 * a + 0.7) + 0.033 * Math.cos(5 * a - 0.8) + 0.019 * Math.sin(11 * a)
    );
  }
  // The stream and the path share this function with the terrain, so they sit
  // on the ground all the way from the cottage to the rim and waterfall.
  const brookX = (z: number) => -0.18 + 0.3 * Math.sin((z + 0.4) * 2.9);
  function height(x: number, z: number) {
    const cr = Math.min(
      1.12,
      Math.hypot(x / 2.14, z / 1.66) / boundary(Math.atan2(z / 1.66, x / 2.14)),
    );
    const slope = 0.44 - 0.205 * z + 0.095 * x - 0.3 * cr ** 4;
    const creek =
      0.155 * Math.exp(-(((x - brookX(z)) / 0.27) ** 2)) * Math.min(1, Math.max(0, (z + 0.55) * 3));
    return slope - creek + 0.04 * Math.sin(x * 4 + 0.7) * Math.cos(z * 3.5);
  }
  const rocky = surfaces.stone,
    foliage = surfaces.green;
  const n = 69;
  const rings: Vec[][] = [];
  const profiles = [
    [0.02, -1.94],
    [0.27, -1.79],
    [0.56, -1.43],
    [0.77, -0.98],
    [0.91, -0.57],
    [0.985, -0.24],
    [1, 0],
    [0.91, 0],
    [0.77, 0],
    [0.61, 0],
    [0.43, 0],
    [0.25, 0],
    [0.08, 0],
    [0.001, 0],
  ];
  for (const [j, [radius, y]] of profiles.entries()) {
    const ring: Vec[] = [];
    for (let i = 0; i < n; i++) {
      const a = (tau * (i + (j % 2 ? 0.34 : 0))) / n,
        rad = radius * boundary(a);
      const x = 2.16 * rad * Math.cos(a),
        z = 1.66 * rad * Math.sin(a);
      const heightY =
        j >= 6
          ? height(x, z)
          : y + radius * (height(x, z) + 0.06) * 0.32 + 0.09 * radius * Math.sin(13 * a + 1.9 * j);
      ring.push(v(x, heightY, z));
    }
    rings.push(ring);
  }
  for (let j = 0; j < rings.length - 1; j++)
    for (let i = 0; i < n; i++) {
      const next = (i + 1) % n,
        a = rings[j][i],
        b = rings[j + 1][i],
        c = rings[j + 1][next],
        e = rings[j][next];
      const palette = j >= 5 ? shades.grass : shades.rock;
      const skin = j >= 5 ? surfaces.soil : rocky;
      const hue = tint(
        j >= 5 ? 0x838447 : pick(palette),
        j >= 5 ? 0.97 : 0.86 + Math.min(j, 4) * 0.05,
      );
      skin.face(a, b, c, hue);
      skin.face(a, c, e, hue);
    }
  // Individual ledges, moss-covered boulders and wandering roots break up the
  // cliff's silhouette at every azimuth, including its far face.
  for (let i = 0; i < 170; i++) {
    const a = tau * i * 0.618034;
    const tier = r(0, 1),
      rad = (0.4 + 0.58 * Math.sqrt(tier)) * boundary(a);
    const x = Math.cos(a) * rad * 2.13,
      z = Math.sin(a) * rad * 1.66;
    const y = -1.63 + tier * (1.61 + height(x, z));
    const w = r(0.083, 0.29) * (1 + 0.18 * tier);
    blob(rocky, v(x, y, z), w, w * r(0.5, 1.24), w * r(0.68, 1.1), pick(shades.rock), 0.23);
    if (tier > 0.63)
      blob(
        rocky,
        v(x, y + w * 0.6, z),
        w * 0.89,
        w * 0.38,
        w * 0.91,
        pick(shades.moss),
        0.27,
        true,
      );
  }
  for (let i = 0; i < 109; i++) {
    const a = r(-Math.PI, Math.PI),
      rad = Math.sqrt(random()) * 0.98 * boundary(a);
    const x = Math.cos(a) * 2.1 * rad,
      z = Math.sin(a) * 1.64 * rad;
    if (x > 0.31 && x < 1.34 && z > -0.92 && z < 0.15) continue;
    if (z > -0.37 && Math.abs(x - brookX(z)) < 0.2) continue;
    const w = r(0.04, 0.17);
    blob(
      rocky,
      v(x, height(x, z) + w * 0.17, z),
      w * r(0.8, 1.34),
      w * 0.58,
      w,
      pick(shades.moss),
      0.31,
      true,
    );
  }
  for (let i = 0; i < 106; i++) {
    const a = r(0, tau),
      rim = boundary(a),
      length = r(0.41, 1.58);
    let at = v(Math.cos(a) * 2.13 * rim, 0, Math.sin(a) * 1.65 * rim);
    at.y = height(at.x, at.z) + 0.025;
    const start = at.clone(),
      phase = r(0, tau);
    for (let j = 1; j <= 9; j++) {
      const t = j / 9;
      const radius = 1 + Math.sin(t * Math.PI) * 0.044 - t * t * r(0.085, 0.2);
      const pt = v(
        start.x * radius + 0.055 * Math.sin(phase + t * 6) * t,
        start.y - length * t,
        start.z * radius + 0.054 * Math.sin(phase + t * 4) * t,
      );
      tube(
        at,
        pt,
        0.02 * (1 - (0.83 * (j - 1)) / 9),
        0.02 * (1 - 0.85 * t),
        j < 3 ? 0x685738 : 0x585037,
        4,
      );
      if (i % 3 && j % 2) {
        const b = pt
          .clone()
          .add(v(0.045 * Math.cos(phase + j), -0.065, 0.046 * Math.sin(phase + j)));
        const side = v(
          0.025 * Math.cos(a + Math.PI * 0.5),
          0.008,
          0.025 * Math.sin(a + Math.PI * 0.5),
        );
        foliage.face(
          pt,
          b.clone().add(side),
          b.clone().addScaledVector(side, -1),
          tint(pick(shades.forest)),
        );
      }
      at = pt;
    }
  }
  // A mat of small, overlapping leaves hangs down over the soil and rock. Each
  // strand turns independently around the edge; no leaves face the camera.
  for (let i = 0; i < 148; i++) {
    const a = tau * i * 0.618034,
      rim = boundary(a),
      small = r(0.046, 0.091);
    const x = 2.13 * rim * Math.cos(a),
      z = 1.64 * rim * Math.sin(a);
    let previous = v(x, height(x, z) + 0.026, z);
    const drape = r(0.19, 0.8);
    for (let j = 0; j < 8; j++) {
      const t = (j + 1) / 8,
        step = 0.03 * Math.sin(a * 8 + t * 5),
        radius = 1 + 0.02 * Math.sin(t * Math.PI) - 0.08 * t * t;
      const node = v(x * radius + step, height(x, z) - drape * t, z * radius + step);
      tube(previous, node, 0.0072, 0.0048, 0x5b6731, 4);
      for (const side of [-1, 1]) {
        const d = a + side * r(0.53, 1.05),
          offset = v(Math.cos(d), 0, Math.sin(d)).multiplyScalar(small);
        const root = node.clone(),
          tip = node.clone().add(offset);
        tip.y -= small * r(0.6, 1);
        const mid = root
          .clone()
          .lerp(tip, 0.41)
          .add(v(0, small * 0.21, 0));
        const perpendicular = v(-Math.sin(d) * small * 0.39, 0, Math.cos(d) * small * 0.39);
        const color = tint(pick(shades.forest), r(0.78, 1.14) * (1 - 0.21 * t));
        foliage.face(root, mid.clone().add(perpendicular), tip, color);
        foliage.face(root, tip, mid.clone().sub(perpendicular), color.clone().multiplyScalar(0.87));
      }
      previous = node;
    }
  }
  // Thick midribs, alternating fern pinnae and folded broad leaves read as
  // individual plants in close views. Their backs and edges are modelled.
  function broadLeaf(base: Vec, angle: number, length: number, width: number, hex: number) {
    const along = v(Math.cos(angle), 0, Math.sin(angle)),
      side = v(-along.z, 0, along.x);
    const mid: Vec[] = [],
      left: Vec[] = [],
      right: Vec[] = [];
    for (let i = 0; i <= 9; i++) {
      const t = i / 9,
        spread = width * Math.sin(t * Math.PI) ** 0.8;
      const centre = base.clone().addScaledVector(along, length * (0.17 * t + 0.71 * t * t));
      centre.y += length * (1.12 * Math.sin(t * Math.PI * 0.76) - 0.22 * t);
      mid.push(centre);
      const split = i === 4 || i === 6 ? 0.61 : 1;
      const l = centre.clone().addScaledVector(side, spread * split),
        rr = centre.clone().addScaledVector(side, -spread * (i === 5 ? 0.63 : 1));
      l.y -= spread * 0.33;
      rr.y -= spread * 0.4;
      left.push(l);
      right.push(rr);
    }
    for (let i = 0; i < 9; i++) {
      const c = tint(hex, 0.7 + i * 0.029),
        bright = tint(hex, 0.97 + i * 0.026);
      foliage.face(mid[i], left[i], left[i + 1], c);
      foliage.face(mid[i], left[i + 1], mid[i + 1], c);
      foliage.face(right[i], mid[i], mid[i + 1], bright);
      foliage.face(right[i], mid[i + 1], right[i + 1], bright);
      if (i % 2 === 0 && i > 0) {
        const vein = tint(0xa1b569, 0.86);
        const veinBase = mid[i].clone();
        veinBase.y += 0.003;
        foliage.face(veinBase, left[i + 1], mid[i].clone().lerp(mid[i + 1], 0.09), vein);
        foliage.face(veinBase, right[i + 1], mid[i].clone().lerp(mid[i + 1], 0.07), vein);
      }
    }
    tube(base, mid[3], width * 0.065, width * 0.025, 0x799343, 4);
  }
  function fern(base: Vec, angle: number, len: number, hex: number) {
    const d = v(Math.cos(angle), 0, Math.sin(angle)),
      side = v(-d.z, 0, d.x);
    const point = (t: number) => {
      const p = base.clone().addScaledVector(d, len * 0.86 * t);
      p.y += len * (1.2 * t - 0.88 * t * t);
      return p;
    };
    const mid = point(0.54);
    tube(base, mid, 0.008 * len, 0.005 * len, 0x83914b, 4);
    tube(mid, point(1), 0.005 * len, 0.0013 * len, 0x83914b, 4);
    for (let k = 1; k < 13; k++) {
      const t = k / 13,
        at = point(t),
        width = len * (0.035 + 0.15 * Math.sin(t * Math.PI)) * (1 - t * 0.32);
      for (const sign of [-1, 1]) {
        const tip = at
          .clone()
          .addScaledVector(side, width * sign)
          .addScaledVector(d, width * 0.57);
        tip.y += width * 0.17;
        const leafMid = at.clone().lerp(tip, 0.49);
        leafMid.y += width * 0.055;
        const edge = d.clone().multiplyScalar(len * 0.021 * Math.sin(t * Math.PI) + 0.0045);
        const c = tint(hex, 0.77 + t * 0.32);
        foliage.face(at, leafMid.clone().sub(edge), tip, c);
        foliage.face(at, tip, leafMid.clone().add(edge), c);
      }
    }
  }
  for (let i = 0; i < 90; i++) {
    const a = tau * i * 0.618034,
      rad = 0.4 + 0.55 * Math.sqrt(random());
    const x = 2.05 * rad * Math.cos(a),
      z = 1.55 * rad * Math.sin(a);
    if (
      (x > 0.05 && x < 1.63 && z > -1.11 && z < 0.64) ||
      (z > -0.5 && Math.abs(x - brookX(z)) < 0.36)
    )
      continue;
    const base = v(x, height(x, z) + 0.012, z),
      size = r(0.33, 0.68);
    for (let j = 0; j < 7; j++)
      fern(base, a + (j * tau) / 7 + r(-0.21, 0.21), size * r(0.67, 1.19), pick(shades.forest));
  }
  for (const [x, z, size] of [
    [-1.32, 0.52, 0.81],
    [-1.58, -0.19, 0.57],
    [1.58, 0.4, 0.63],
    [1.26, 0.95, 0.36],
    [0.05, -1.37, 0.5],
    [-0.56, 1.25, 0.36],
    [-0.21, -0.47, 0.45],
    [1.61, -0.52, 0.44],
  ]) {
    const base = v(x, height(x, z), z);
    for (let j = 0; j < 9; j++)
      broadLeaf(
        base,
        (j * tau) / 9 + r(-0.3, 0.3),
        size * r(0.77, 1.14),
        size * r(0.146, 0.215),
        pick([0x37623b, 0x3a6443, 0x4a723b, 0x607f3a, 0x355a35]),
      );
  }
  for (const [x, z, size] of [
    [1.69, -0.08, 0.45],
    [0.23, -1.11, 0.42],
    [-0.81, 0.61, 0.35],
  ]) {
    const base = v(x, height(x, z), z);
    for (let j = 0; j < 15; j++)
      broadLeaf(
        base,
        j * 2.4,
        size * r(0.63, 1.14),
        size * r(0.06, 0.083),
        pick([0x843f31, 0x856140, 0x9c5a37, 0x725231]),
      );
  }
  function blossoms(x: number, z: number, y: number, spread: number, n: number) {
    for (let i = 0; i < n; i++) {
      const t = r(0, tau),
        d = Math.sqrt(random()) * spread,
        xx = x + Math.cos(t) * d,
        zz = z + Math.sin(t) * d;
      const h = r(0.037, 0.11),
        root = v(xx, y, zz),
        petalY = y + h;
      tube(root, v(xx, petalY, zz), 0.0038, 0.0022, 0x577332, 4);
      const hue = tint(pick([0xcf7993, 0xe5b3c1, 0xa36e9a, 0xe7ce91, 0xf1e2bf]), 1.16);
      for (let j = 0; j < 5; j++) {
        const a = (tau * j) / 5,
          rad = r(0.015, 0.027),
          along = v(Math.cos(a), 0, Math.sin(a)),
          side = v(-along.z, 0, along.x);
        const center = v(xx, petalY, zz),
          end = center.clone().addScaledVector(along, rad);
        end.y += 0.006;
        foliage.face(
          center,
          end.clone().addScaledVector(side, rad * 0.36),
          end.clone().addScaledVector(side, -rad * 0.36),
          hue,
        );
      }
    }
  }
  for (const [x, z, n] of [
    [0.8, 1.04, 24],
    [-1.39, 0.82, 19],
    [1.22, -0.85, 20],
    [-0.92, -0.14, 16],
    [1.44, 0.5, 20],
    [-0.73, 1.21, 18],
  ])
    blossoms(x, z, height(x, z) + 0.09, 0.22, n);
  // A living acacia crown is built from tapering limbs and thousands of small
  // leaf clusters distributed across the upper surfaces of its boughs.
  const bark = 0x69553b,
    root = v(-0.51, height(-0.51, -0.52), -0.52);
  for (let i = 0; i < 7; i++) {
    const a = (tau * i) / 7;
    const end = root.clone().add(v(Math.cos(a) * 0.46, -0.025, Math.sin(a) * 0.41));
    tube(end, root.clone().add(v(0, 0.18, 0)), 0.044, 0.093, bark, 7);
  }
  const fork = root.clone().add(v(-0.17, 0.77, 0.035));
  const elbow = root.clone().add(v(-0.024, 0.37, 0.033));
  tube(root, elbow, 0.171, 0.133, bark, 11);
  tube(elbow, fork, 0.135, 0.109, bark, 10);
  function crown(at: Vec, sx: number, sz: number) {
    const core = tint(pick(shades.canopy));
    for (let k = 0; k < 117; k++) {
      const angle = r(0, tau),
        rad = Math.sqrt(random());
      const dx = Math.cos(angle) * sx * rad,
        dz = Math.sin(angle) * sz * rad;
      const lift = (0.35 * (1 - rad ** 1.54) + r(-0.116, 0.056)) * (sx + sz) * 0.74;
      const p = at.clone().add(v(dx, lift, dz));
      const leafLength = r(0.035, 0.073),
        leafWidth = leafLength * r(0.31, 0.53),
        dir = r(0, tau);
      const along = v(Math.cos(dir) * leafLength, r(-0.009, 0.019), Math.sin(dir) * leafLength);
      const spread = v(-Math.sin(dir) * leafWidth, r(0.008, 0.02), Math.cos(dir) * leafWidth);
      const center = p.clone().addScaledVector(along, 0.5);
      const co = core
        .clone()
        .lerp(tint(pick(shades.canopy)), 0.63)
        .multiplyScalar(0.73 + lift * 1.4 + r(-0.25, 0.28));
      foliage.face(p, center.clone().sub(spread), p.clone().add(along), co);
      foliage.face(
        p,
        p.clone().add(along),
        center.clone().add(spread),
        co.clone().multiplyScalar(1.07),
      );
    }
  }
  for (let i = 0; i < 8; i++) {
    const a = (tau * i) / 8 + r(-0.16, 0.16),
      len = r(0.68, 1.28);
    const start = fork.clone().add(v(0.025 * (i % 3), i * 0.012, 0));
    const mid = start
      .clone()
      .add(v(Math.cos(a) * len * 0.44, r(0.2, 0.4), Math.sin(a) * len * 0.43));
    const outside = mid
      .clone()
      .add(v(Math.cos(a) * len * 0.4, r(0.11, 0.31), Math.sin(a) * len * 0.4));
    const crook = start
      .clone()
      .lerp(mid, 0.46)
      .add(v(0.067 * Math.cos(a + 0.9), -0.065, 0.06 * Math.sin(a + 1.9)));
    tube(start, crook, 0.085, 0.069, bark, 9);
    tube(crook, mid, 0.071, 0.056, bark, 8);
    const crook2 = mid
      .clone()
      .lerp(outside, 0.46)
      .add(v(0.047 * Math.cos(a - 1), -0.021, 0.05 * Math.sin(a - 0.51)));
    tube(mid, crook2, 0.058, 0.046, bark, 8);
    tube(crook2, outside, 0.049, 0.036, bark, 7);
    for (let j = 0; j < 4; j++) {
      const b = a + r(-1.28, 1.28);
      const end = outside
        .clone()
        .add(v(Math.cos(b) * r(0.22, 0.53), r(0.14, 0.36), Math.sin(b) * r(0.23, 0.48)));
      tube(outside, end, 0.032, 0.012, pick(shades.bark), 6);
      for (let q = 0; q < 3; q++) {
        const d = b + (q - 1) * 1.05;
        const tip = end.clone().add(v(0.15 * Math.cos(d), r(0.02, 0.1), 0.14 * Math.sin(d)));
        tube(end, tip, 0.012, 0.004, bark, 4);
        crown(tip, r(0.24, 0.46), r(0.21, 0.37));
      }
    }
  }
  // Timber cottage on a raised stone sill. Front and side windows are glazed,
  // with fixed mullions over a warm emissive material.
  const hx = 0.84,
    hz = -0.51,
    base = height(hx, hz) + 0.11,
    ww = 0.94,
    dd = 0.75,
    wall = 0.65;
  plank(v(hx, base - 0.07, hz), ww + 0.11, 0.18, dd + 0.1, 0x625f4d, 0, rocky);
  for (let i = 0; i < 9; i++) {
    const y = base + ((i + 0.5) * wall) / 9;
    plank(
      v(hx, y, hz),
      ww + (i % 3) * 0.007,
      wall / 9 + 0.003,
      dd + (i % 2) * 0.009,
      pick(shades.wood),
    );
  }
  for (const xx of [-1, 1])
    for (const zz of [-1, 1])
      plank(
        v(hx + xx * ww * 0.5, base + wall * 0.5, hz + zz * dd * 0.5),
        0.044,
        wall + 0.03,
        0.045,
        0x59412a,
      );
  const front = hz + dd * 0.5;
  for (const xx of [-0.29, 0.28]) {
    for (const span of [-1, 1])
      plank(v(hx + xx + 0.127 * span, base + 0.36, front + 0.021), 0.046, 0.303, 0.028, 0x646044);
    plank(v(hx + xx, base + 0.36, front + 0.014), 0.215, 0.3, 0.028, 0x4e3d2a);
    plank(v(hx + xx, base + 0.36, front + 0.036), 0.171, 0.25, 0.021, 0xffbe67, 0, surfaces.light);
    plank(v(hx + xx, base + 0.36, front + 0.056), 0.014, 0.248, 0.014, 0x67482a);
    plank(v(hx + xx, base + 0.36, front + 0.057), 0.175, 0.015, 0.014, 0x67482a);
  }
  plank(v(hx, base + 0.243, front + 0.018), 0.221, 0.485, 0.029, 0x59452d);
  plank(v(hx, base + 0.241, front + 0.044), 0.168, 0.444, 0.021, 0x866946);
  plank(v(hx, base + 0.313, front + 0.058), 0.108, 0.161, 0.009, 0xeb9d43, 0, surfaces.light);
  for (const side of [-1, 1])
    for (const z of [-0.2, 0.15]) {
      plank(v(hx + side * (ww * 0.5 + 0.006), base + 0.37, hz + z), 0.028, 0.263, 0.19, 0x443e2a);
      plank(
        v(hx + side * (ww * 0.5 + 0.025), base + 0.37, hz + z),
        0.014,
        0.218,
        0.15,
        0xffb858,
        0,
        surfaces.light,
      );
      plank(v(hx + side * (ww * 0.5 + 0.036), base + 0.37, hz + z), 0.014, 0.222, 0.012, 0x634a2e);
    }
  for (const xx of [-0.29, 0.28]) {
    plank(v(hx + xx, base + 0.18, front + 0.077), 0.256, 0.047, 0.087, 0x846342);
    blossoms(hx + xx, front + 0.1, base + 0.2, 0.094, 11);
  }
  const gable = 0.35;
  for (const z of [hz - dd / 2, front])
    surfaces.timber.face(
      v(hx - ww / 2, base + wall, z),
      v(hx, base + wall + gable, z),
      v(hx + ww / 2, base + wall, z),
      tint(0x805c37),
    );
  const roofSpan = 0.61,
    roofDrop = 0.37,
    roofTop = base + wall + gable + 0.04,
    pitch = Math.atan2(roofDrop, roofSpan);
  for (const side of [-1, 1]) {
    plank(
      v(hx + side * roofSpan * 0.5, roofTop - roofDrop * 0.5, hz),
      Math.hypot(roofSpan, roofDrop),
      0.065,
      1.02,
      0x5d5137,
      -side * pitch,
    );
    for (let column = 0; column < 10; column++)
      for (let row = 0; row < 5; row++) {
        const t = (row + 0.56) / 5,
          z = hz + (column - 4.5) * 0.099 + (row % 2 ? 0.015 : 0);
        plank(
          v(hx + side * (roofSpan * t), roofTop - roofDrop * t + 0.029, z),
          0.172,
          0.033,
          0.101,
          pick(shades.straw),
          -side * pitch,
        );
      }
  }
  for (let i = 0; i < 39; i++) {
    const side = i % 3 === 0 ? -1 : 1,
      t = r(0.1, 0.97),
      z = hz + r(-0.46, 0.46);
    const px = hx + side * roofSpan * t,
      py = roofTop - roofDrop * t + 0.055;
    blob(
      surfaces.soil,
      v(px, py, z),
      r(0.035, 0.09),
      0.022,
      r(0.037, 0.081),
      pick(shades.moss),
      0.23,
      true,
    );
    if (i % 5 === 0) blossoms(px, z, py, 0.048, 3);
  }
  plank(v(hx, roofTop + 0.035, hz), 0.098, 0.054, 1.07, 0x81704a);
  for (const z of [hz - 0.53, hz + 0.53])
    for (const sign of [-1, 1])
      tube(
        v(hx, roofTop + 0.025, z),
        v(hx + sign * roofSpan, roofTop - roofDrop + 0.02, z),
        0.03,
        0.033,
        0x9a8250,
        5,
      );
  for (let i = 0; i < 5; i++)
    plank(
      v(hx + 0.25, roofTop - 0.11 + i * 0.079, hz - 0.23),
      0.146,
      0.078,
      0.14,
      pick(shades.rock),
      0,
      rocky,
    );
  plank(v(hx + 0.25, roofTop + 0.245, hz - 0.23), 0.17, 0.058, 0.165, 0x665e4a, 0, rocky);
  // Front deck, rails and entrance stairs meet a stone path down to the water.
  for (let i = 0; i < 9; i++)
    plank(v(hx + (i - 4) * 0.12, base - 0.014, front + 0.16), 0.117, 0.06, 0.35, pick(shades.wood));
  for (const x of [-0.47, 0.47]) {
    plank(v(hx + x, base + 0.22, front + 0.29), 0.045, 0.47, 0.045, 0x6f5434);
    plank(v(hx + x * 0.69, base + 0.22, front + 0.29), 0.31, 0.028, 0.042, 0x8c7048);
  }
  for (let i = 0; i < 9; i++) {
    const t = i / 8,
      z = front + 0.42 + t * 0.82,
      x = hx - 0.4 * t - 0.13 * Math.sin(t * Math.PI);
    blob(
      rocky,
      v(x, height(x, z) + 0.047, z),
      0.164 - 0.034 * t,
      0.038,
      0.102,
      pick(shades.rock),
      0.17,
    );
  }
  // Water is an actual meandering ribbon with a vertical lip and spray strands.
  const water = surfaces.water;
  const bed: Vec[][] = [];
  for (let i = 0; i <= 38; i++) {
    const t = i / 38,
      z = -0.38 + t * 2.03,
      x = brookX(z),
      wide = 0.102 + 0.095 * Math.sin(t * Math.PI) ** 2;
    const y = height(x, z) + 0.045;
    bed.push([v(x - wide, y, z), v(x, y + 0.004, z), v(x + wide, y, z)]);
    if (i % 2 === 0) {
      for (const side of [-1, 1]) {
        const size = r(0.048, 0.11);
        blob(
          rocky,
          v(x + side * (wide + size * 0.42), y + size * 0.12, z),
          size * r(0.7, 1.2),
          size * 0.58,
          size,
          pick(shades.rock),
          0.2,
          true,
        );
      }
    }
    if (i % 3 === 0) {
      const xx = x + r(-0.05, 0.05);
      const hue = tint(0xa6c0a1);
      water.face(
        v(xx - 0.061, y + 0.011, z),
        v(xx + 0.048, y + 0.012, z + 0.009),
        v(xx + 0.02, y + 0.013, z + 0.016),
        hue,
      );
    }
  }
  for (let i = 0; i < bed.length - 1; i++)
    for (let j = 0; j < 2; j++) {
      const hue = tint(i % 5 === 0 ? 0x728f7a : 0x4e7e73);
      water.face(bed[i][j], bed[i][j + 1], bed[i + 1][j + 1], hue);
      water.face(bed[i][j], bed[i + 1][j + 1], bed[i + 1][j], hue);
    }
  const lip = bed.at(-1)![1];
  for (let i = 0; i < 16; i++) {
    const x = lip.x + (i / 15 - 0.5) * 0.21,
      h = r(0.6, 1.05),
      end = v(x, lip.y - h, lip.z + r(0.043, 0.094));
    tube(
      v(x, lip.y + 0.006, lip.z - 0.01),
      end,
      r(0.004, 0.012),
      0.002,
      pick([0xb5cbb8, 0x82aaa0, 0x8caea2, 0x729d92]),
      4,
      water,
    );
  }
  const stoneGrain = grain('rock'),
    woodGrain = grain('wood');
  const material = (options: THREE.MeshStandardMaterialParameters) =>
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      side: THREE.DoubleSide,
      roughness: 0.92,
      ...options,
    });
  const group = new THREE.Group();
  group.name = 'Acacia garden island';
  const materials = {
    stone: material({ bumpMap: stoneGrain, bumpScale: 0.038 }),
    soil: material({ bumpMap: stoneGrain, bumpScale: 0.038 }),
    timber: material({ bumpMap: woodGrain, bumpScale: 0.022 }),
    bark: material({ bumpMap: woodGrain, bumpScale: 0.044 }),
    green: material({ roughness: 0.77 }),
    water: material({ roughness: 0.22, metalness: 0.07 }),
    light: new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }),
  };
  // Local colour maps are sampled from Poly Haven photoscans. All UVs stay
  // attached to the solid geometry, including on the far side of the island.
  const loader = new THREE.TextureLoader();
  const photos = [
    [materials.stone, 'lichen', 0.5, 0.5],
    [materials.soil, 'soil', 0.79, 0.79],
    [materials.timber, 'planks', 0.55, 0.45],
    [materials.bark, 'bark', 0.86, 0.59],
  ] as const;
  group.userData.materialsReady = Promise.all(
    photos.map(async ([material, name, sx, sy]) => {
      // The page can leave the viewport or navigate away during a texture fetch.
      let released = false;
      const onDispose = () => {
        released = true;
      };
      material.addEventListener('dispose', onDispose);
      try {
        const map = await loader.loadAsync(islandMaterials[name]);
        if (released) {
          map.dispose();
          return;
        }
        map.wrapS = map.wrapT = THREE.RepeatWrapping;
        map.repeat.set(sx, sy);
        map.anisotropy = 2;
        material.map = map;
        material.color.setScalar(1.4);
        material.needsUpdate = true;
      } catch {
        /* Vertex colours also provide a complete offline material. */
      } finally {
        material.removeEventListener('dispose', onDispose);
      }
    }),
  );
  for (const k of Object.keys(surfaces) as SurfaceKind[]) {
    const mesh = surfaces[k].mesh(materials[k]);
    mesh.name = k;
    group.add(mesh);
  }
  return group;
}

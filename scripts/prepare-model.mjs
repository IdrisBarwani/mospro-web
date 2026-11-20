import { NodeIO, Accessor } from '@gltf-transform/core';
import { weld, simplify, prune } from '@gltf-transform/functions';
import { MeshoptSimplifier } from 'meshoptimizer';
import sharp from 'sharp';
import { fileURLToPath } from 'node:url';
const source =
  process.argv[2] ||
  fileURLToPath(
    new URL('../../mosquito-3d-model/source/model.glb', import.meta.url),
  );
await prepare(
  source,
  fileURLToPath(new URL('../public/models/mosquito.glb', import.meta.url)),
  false,
);
await prepare(
  source,
  fileURLToPath(new URL('../public/models/mosquito-lite.glb', import.meta.url)),
  true,
);
// The GPU leg bindings use the vertex order of the prepared full-detail body.
await import('./prepare-leg-bindings.mjs');

async function prepare(source, output, lite) {
  const io = new NodeIO(),
    doc = await io.read(source),
    root = doc.getRoot(),
    buffer = root.listBuffers()[0];
  const main = root.listMeshes()[0].listPrimitives()[0],
    pos = main.getAttribute('POSITION').getArray(),
    ind = main.getIndices().getArray();
  const groups = [[], [], []];
  for (let i = 0; i < ind.length; i += 3) {
    let x = 0,
      y = 0,
      z = 0;
    for (let a = 0; a < 3; a++) {
      const k = ind[i + a] * 3;
      x += pos[k] / 3;
      y += pos[k + 1] / 3;
      z += pos[k + 2] / 3;
    }
    // The supplied mesh has mirrored wings that rise above and behind the thorax.
    const isWing =
      Math.abs(x) > 0.153 &&
      y > 0.105 + 0.5 * Math.abs(x) &&
      z < 0.43 - 0.77 * Math.abs(x);
    groups[isWing ? (x < 0 ? 1 : 2) : 0].push(ind[i], ind[i + 1], ind[i + 2]);
  }
  const names = ['body', 'wingL', 'wingR'],
    nodes = [];
  for (let g = 0; g < 3; g++) {
    const un = Array.from(new Set(groups[g])),
      idx = new Map(un.map((v, k) => [v, k])),
      pivot = g ? [(g === 1 ? -1 : 1) * 0.154, 0.285, 0.209] : [0, 0, 0];
    const prim = doc.createPrimitive().setMaterial(main.getMaterial());
    for (const sem of main.listSemantics()) {
      const a = main.getAttribute(sem),
        size = a.getElementSize(),
        src = a.getArray(),
        dst = new Float32Array(size * un.length);
      for (let j = 0; j < un.length; j++)
        for (let k = 0; k < size; k++)
          dst[j * size + k] =
            src[un[j] * size + k] - (sem === 'POSITION' ? pivot[k] : 0);
      prim.setAttribute(
        sem,
        doc
          .createAccessor()
          .setType(a.getType())
          .setArray(dst)
          .setBuffer(buffer),
      );
    }
    prim.setIndices(
      doc
        .createAccessor()
        .setArray(Uint32Array.from(groups[g], (v) => idx.get(v)))
        .setType(Accessor.Type.SCALAR)
        .setBuffer(buffer),
    );
    const node = doc
      .createNode(names[g])
      .setTranslation(pivot)
      .setMesh(doc.createMesh(names[g]).addPrimitive(prim));
    root.listScenes()[0].addChild(node);
    nodes.push(node);
  }
  for (const n of root.listNodes().filter((n) => !nodes.includes(n)))
    n.dispose();
  for (const m of root.listMaterials()) {
    m.setMetallicFactor(0.15)
      .setRoughnessFactor(0.72)
      .setEmissiveTexture(null)
      .setEmissiveFactor([0, 0, 0])
      .setMetallicRoughnessTexture(null);
  }
  await MeshoptSimplifier.ready;
  const algorithm = lite
    ? {
        ...MeshoptSimplifier,
        simplify: (indices, positions, stride, target, error) =>
          MeshoptSimplifier.simplify(
            indices,
            positions,
            stride,
            target,
            error,
            ['Permissive', 'Prune'],
          ),
      }
    : MeshoptSimplifier;
  await doc.transform(
    prune(),
    weld(),
    simplify({
      simplifier: algorithm,
      ratio: lite ? 0.026 : 0.073,
      error: lite ? 0.025 : 0.015,
    }),
    prune(),
  );
  for (const tx of root.listTextures()) {
    const jpeg = await sharp(tx.getImage())
      .resize(lite ? 384 : 768, lite ? 384 : 768, { fit: 'inside' })
      .jpeg({ quality: 85 })
      .toBuffer();
    tx.setImage(jpeg).setMimeType('image/jpeg');
  }
  const times = doc
    .createAccessor()
    .setArray(Float32Array.from([0, 0.018, 0.036, 0.054, 0.072]))
    .setType('SCALAR')
    .setBuffer(buffer);
  const clip = doc.createAnimation('Hover');
  for (let g = 1; g <= 2; g++) {
    const data = [];
    for (const p of [0, 1, 0, -1, 0]) {
      const angle = p * (g === 1 ? 1 : -1) * 0.3;
      data.push(0, 0, Math.sin(angle / 2), Math.cos(angle / 2));
    }
    const rot = doc
      .createAccessor()
      .setArray(Float32Array.from(data))
      .setType('VEC4')
      .setBuffer(buffer);
    const sampler = doc.createAnimationSampler().setInput(times).setOutput(rot);
    clip
      .addSampler(sampler)
      .addChannel(
        doc
          .createAnimationChannel()
          .setTargetNode(nodes[g])
          .setTargetPath('rotation')
          .setSampler(sampler),
      );
  }
  await io.write(output, doc);
  console.log(
    root
      .listMeshes()
      .map((m) => [
        m.getName(),
        m.listPrimitives()[0].getIndices().getCount() / 3,
      ]),
  );
}

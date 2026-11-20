import { readFile, writeFile } from 'node:fs/promises';
import { NodeIO } from '@gltf-transform/core';
import { computeLegBindings } from '../src/components/home/leg-bindings.ts';

const source = new URL('../public/models/mosquito.glb', import.meta.url);
const destination = new URL(
  '../public/models/mosquito-leg-bind.bin',
  import.meta.url,
);
const model = await new NodeIO().readBinary(await readFile(source));
const body = model
  .getRoot()
  .listNodes()
  .find((node) => node.getName() === 'body');
const position = body.getMesh().listPrimitives()[0].getAttribute('POSITION');
const xyz = position.getArray();
const weights = computeLegBindings({
  count: position.getCount(),
  getX: (i) => xyz[i * 3],
  getY: (i) => xyz[i * 3 + 1],
  getZ: (i) => xyz[i * 3 + 2],
});
await writeFile(destination, weights);

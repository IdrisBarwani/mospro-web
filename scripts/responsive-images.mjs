import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const moduleName = 'virtual:mospro-responsive-images';
const recipe = 'lanczos3-webp94-v1';
const homePhotos = [
  'afternoon', 'bedroom', 'bedroom-after', 'evening', 'golden', 'guardian',
  'hero-garden', 'hero-garden-portrait', 'house', 'morning',
  'project-1', 'project-2', 'project-3', 'project-4',
];

async function writeAtomic(path, bytes) {
  await mkdir(dirname(path), { recursive: true });
  const temporary = join(dirname(path), '.' + basename(path) + '.' + randomUUID() + '.tmp');
  await writeFile(temporary, bytes);
  await rename(temporary, path);
}

async function pruneVariants(publicDir, images) {
  const generatedRoot = join(publicDir, 'media/responsive');
  const live = new Set(Object.values(images).flatMap(({ variants }) =>
    variants.map(([file]) => join(publicDir, file))));
  // This namespace is generator-owned. Earlier builds retain their own immutable copies.
  for (const entry of await readdir(generatedRoot, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue;
    const directory = join(generatedRoot, entry.name);
    for (const name of await readdir(directory)) {
      if (!/-\d+\.webp$/.test(name)) continue;
      const path = join(directory, name);
      if (!live.has(path)) await rm(path, { force: true });
    }
  }
}

async function generate(publicDir, cacheDir) {
  const cachePath = join(cacheDir, 'responsive-images.json');
  const saved = JSON.parse(await readFile(cachePath, 'utf8').catch(() => '{}'));
  const previous = saved.recipe === recipe ? saved.images : {};
  const media = join(publicDir, 'media');
  const paths = [...homePhotos.map((name) => 'home/' + name + '.webp'), 'island/front.webp'];
  for (const folder of ['products', 'editorial', 'depth']) {
    const names = await readdir(join(media, folder));
    paths.push(...names.filter((name) => name.endsWith('.webp')).sort().map((name) => folder + '/' + name));
  }
  const images = {};
  let next = 0;
  async function processImages() {
    while (next < paths.length) {
      const path = paths[next++];
      const url = '/media/' + path;
      const input = await readFile(join(media, path));
      const digest = createHash('sha256').update(input).digest('hex');
      const cached = previous[url];
      if (cached?.digest === digest && (await Promise.all(cached.variants.map(async ([file]) =>
        stat(join(publicDir, file)).then((s) => s.isFile(), () => false)
      ))).every(Boolean)) {
        images[url] = cached;
        continue;
      }
      const { width, height } = await sharp(input).metadata();
      const variants = [];
      const widths = [384, 576, 768, 960, 1280];
      if (path.startsWith('products/') || path.startsWith('editorial/')) widths.unshift(96, 192);
      let largerBytes = input.length;
      for (const w of widths.reverse()) {
        if (w >= width * .88) continue;
        const bytes = await sharp(input)
          .resize({ width: w, kernel: 'lanczos3' })
          .webp({ quality: 94, alphaQuality: 100, smartSubsample: true })
          .toBuffer();
        if (bytes.length >= largerBytes * .90) continue;
        const filename = basename(path, '.webp') + '-' + w + '.webp';
        const file = '/media/responsive/' + dirname(path) + '/' + filename;
        await writeAtomic(join(publicDir, file), bytes);
        variants.unshift([file, w]);
        largerBytes = bytes.length;
      }
      images[url] = { digest, width, height, variants };
    }
  }
  await Promise.all(Array.from({ length: 4 }, processImages));
  await pruneVariants(publicDir, images);
  await writeAtomic(cachePath, JSON.stringify({ recipe, images }));
  // Both halves of the comparison must always have the same sampling grid.
  const before = images['/media/home/bedroom.webp'];
  const after = images['/media/home/bedroom-after.webp'];
  const commonWidths = new Set(before.variants.map(([, w]) => w).filter((w) => after.variants.some(([, other]) => other === w)));
  return Object.fromEntries(Object.keys(images).sort().map((url) => {
    const { width, height, variants } = images[url];
    const paired = images[url] === before || images[url] === after;
    return [url, { width, height, variants: paired ? variants.filter(([, w]) => commonWidths.has(w)) : variants }];
  }));
}

export default function responsiveImages() {
  return {
    name: 'mospro-responsive-images',
    hooks: {
      'astro:config:setup': async ({ config, updateConfig }) => {
        const manifest = await generate(fileURLToPath(config.publicDir), fileURLToPath(config.cacheDir));
        updateConfig({ vite: { plugins: [{
          name: 'mospro-image-manifest',
          resolveId(id) { if (id === moduleName) return '\0' + id; },
          load(id) { if (id === '\0' + moduleName) return 'export default ' + JSON.stringify(manifest); },
        }] } });
      },
    },
  };
}

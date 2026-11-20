import { createHash, randomUUID } from 'node:crypto';
import { copyFile, link, mkdir, readFile, readdir, rename, rm, stat, writeFile } from 'node:fs/promises';
import { basename, dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const brotli = promisify(brotliCompress);
const gzipAsync = promisify(gzip);
const digest = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 24);
const islandId = 'virtual:mospro-island-assets';
const publicReference = /\/(?:media|fonts|models)\/[\w./-]+|\/favicon\.svg/g;
const history = '.mospro-release';

async function* files(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    if (entry.name.startsWith('.')) continue;
    const path = join(directory, entry.name);
    if (entry.isDirectory()) yield* files(path);
    else if (entry.isFile()) yield path;
  }
}

async function copyAsset(from, to) {
  await mkdir(dirname(to), { recursive: true });
  try { await link(from, to); }
  catch (error) {
    if (error.code === 'EEXIST') return;
    if (!['EXDEV', 'EPERM', 'ENOTSUP', 'EMLINK'].includes(error.code)) throw error;
    await copyFile(from, to);
  }
}

async function copyRelease(from, to) {
  for (const folder of ['_astro', '_assets']) {
    const source = join(from, folder);
    if (!await stat(source).catch(() => null)) continue;
    for await (const file of files(source)) await copyAsset(file, join(to, relative(from, file)));
  }
}

async function retainPrevious(root, outDir) {
  const cache = join(root, history);
  await mkdir(cache, { recursive: true });
  const stage = join(cache, 'next');
  const current = join(cache, 'current');
  const previous = join(cache, 'previous');
  await rm(stage, { recursive: true, force: true });
  await mkdir(stage, { recursive: true });
  await copyRelease(outDir, stage);
  // Rebuilding the identical release must not evict the preceding generation.
  const entries = [];
  for await (const file of files(stage)) entries.push(relative(stage, file));
  const id = digest(entries.sort().join('\n'));
  if (await readFile(join(current, 'id'), 'utf8').catch(() => '') !== id) {
    await writeFile(join(stage, 'id'), id);
    await rm(previous, { recursive: true, force: true });
    await rename(current, previous).catch(error => { if (error.code !== 'ENOENT') throw error; });
    await rename(stage, current);
  } else {
    await rm(stage, { recursive: true, force: true });
  }
  await copyRelease(previous, outDir);
}

// A Netlify build cache can be explicitly cleared. In that case, recover the
// immediately preceding asset locations from this site's deployed release index.
async function coldDeployFallback(root, deployment) {
  if (!deployment || process.env.CONTEXT !== 'production' ||
      await stat(join(root, history, 'current/id')).catch(() => null)) return;
  try {
    const response = await fetch(new URL('/release-assets.json', process.env.URL), {
      signal: AbortSignal.timeout(4000),
    });
    if (!response.ok) return;
    const prior = await response.json();
    const host = new URL(prior.origin);
    const project = deployment.hostname.split('--').at(-1);
    if (host.protocol === 'https:' && host.hostname.endsWith('--' + project) &&
        host.origin !== deployment.origin && Array.isArray(prior.files)) return prior;
  } catch { /* The first deployment has no previous release index. */ }
}

async function compressedPackets(path, bytes, cacheDir) {
  const dir = join(cacheDir, 'model-packets', digest(bytes));
  await mkdir(dir, { recursive: true });
  return Promise.all(['br', 'gz'].map(async ext => {
    const file = join(dir, basename(path) + '.' + ext);
    if (!await stat(file).catch(() => null)) {
      const encoded = ext === 'br'
        ? await brotli(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } })
        : await gzipAsync(bytes, { level: 9 });
      const temporary = file + '.' + randomUUID();
      await writeFile(temporary, encoded);
      await rename(temporary, file);
    }
    return { url: path + '.' + ext, file, hash: digest(await readFile(file)) };
  }));
}

export default function assetDelivery() {
  const assets = new Map();
  const resolve = url => assets.get(url)?.url || url;
  const rewrite = text => text.replace(publicReference, resolve);
  let root;
  let production = false;
  let deployment, fallback;
  return {
    name: 'mospro-asset-delivery',
    hooks: {
      'astro:config:setup': async ({ config, command, updateConfig }) => {
        production = command === 'build';
        root = fileURLToPath(config.root);
        if (production) {
          deployment = process.env.NETLIFY === 'true' && process.env.DEPLOY_URL
            ? new URL(process.env.DEPLOY_URL) : undefined;
          fallback = await coldDeployFallback(root, deployment);
          const current = join(root, history, 'current');
          const existing = fileURLToPath(config.outDir);
          if (!await stat(join(current, 'id')).catch(() => null) &&
              await stat(join(existing, '_astro')).catch(() => null)) {
            // Migrate lazy chunks from the last local build before Astro empties dist.
            await copyRelease(existing, current);
            await writeFile(join(current, 'id'), 'legacy');
          }
        }
        const publicDir = fileURLToPath(config.publicDir);
        const add = (url, file, hash) => assets.set(url, {
          file, url: production ? '/_assets/' + hash + '/' + basename(url) : url,
        });
        for await (const file of files(publicDir)) {
          const url = '/' + relative(publicDir, file);
          if (!production) { add(url, file); continue; }
          const bytes = await readFile(file);
          add(url, file, digest(bytes));
          if (url === '/models/mosquito.glb' || url === '/models/mosquito-leg-bind.bin') {
            for (const packet of await compressedPackets(url, bytes, fileURLToPath(config.cacheDir)))
              add(packet.url, packet.file, packet.hash);
          }
        }
        const islandMap = pattern => Object.fromEntries(
          [...assets.keys()].flatMap(path => {
            const match = pattern.exec(path);
            return match ? [[match[1], resolve(path)]] : [];
          }),
        );
        updateConfig({ vite: {
          // Vite resolves CSS public URLs here before hashing the CSS and its importers.
          experimental: { renderBuiltUrl(filename, context) {
            if (context.type === 'public') return resolve('/' + filename);
          } },
          plugins: [{
            name: 'mospro-asset-urls',
            enforce: 'pre',
            resolveId(id) { if (id === islandId) return '\0' + id; },
            load(id) {
              if (id !== '\0' + islandId) return;
              const turns = islandMap(/^\/media\/island\/turn-(.+)\.webp$/);
              const materials = islandMap(/^\/media\/island\/materials\/(.+)\.webp$/);
              return 'export const turns=' + JSON.stringify(turns) + ';export const materials=' + JSON.stringify(materials);
            },
            transform(code, id, options) {
              if (production && !options?.ssr && id.startsWith(join(root, 'src') + '/') && /\.[cm]?[jt]sx?(\?|$)/.test(id)) {
                const result = rewrite(code);
                if (result !== code) return { code: result, map: null };
              }
            },
          }],
        } });
      },
      'astro:build:done': async ({ dir, logger }) => {
        const outDir = fileURLToPath(dir);
        for (const asset of assets.values()) {
          const destination = join(outDir, asset.url);
          await mkdir(dirname(destination), { recursive: true });
          // Make a snapshot. Editors may subsequently update public originals in place.
          await copyFile(asset.file, destination);
        }
        // Server-rendered srcsets, galleries, JSON data attributes and social images
        // can be composed dynamically. All are resolved in the final static HTML.
        const routes = new Set(['/sitemap-index.xml', '/sitemap-0.xml']);
        for await (const file of files(outDir)) {
          if (!file.endsWith('.html')) continue;
          const route = '/' + relative(outDir, file);
          routes.add(route);
          if (route.endsWith('/index.html')) routes.add(route.slice(0, -10));
          const html = rewrite(await readFile(file, 'utf8'));
          await writeFile(file, html);
        }
        await writeFile(join(outDir, '_headers'), [...routes].sort().map(route =>
          route + '\n  Cache-Control: public, max-age=0, must-revalidate\n',
        ).join(''));
        // Old public URLs from a previous unversioned site remain valid through
        // short-lived redirects. A normal page load requests the fingerprint directly.
        const redirects = [];
        for (const [path, asset] of assets) {
          redirects.push(path + ' ' + asset.url + ' 302');
          await rm(join(outDir, path), { force: true });
        }
        if (deployment) {
          const current = new Set();
          for (const dir of ['_assets', '_astro']) {
            for await (const file of files(join(outDir, dir))) current.add('/' + relative(outDir, file));
          }
          await writeFile(join(outDir, 'release-assets.json'), JSON.stringify({
            origin: deployment.origin, files: [...current].sort(),
          }));
          for (const path of fallback?.files || []) {
            if (/^\/(?:_assets|_astro)\/[\w./-]+$/.test(path) && !path.includes('..') && !current.has(path)) {
              redirects.push(path + ' ' + new URL(path, fallback.origin).href + ' 302');
            }
          }
        }
        await writeFile(join(outDir, '_redirects'), redirects.sort().join('\n') + '\n');
        await retainPrevious(root, outDir);
        logger.info(assets.size + ' content-addressed assets ready');
      },
    },
  };
}

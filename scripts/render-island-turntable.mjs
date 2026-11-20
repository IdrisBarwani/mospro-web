// Bake the WebGL-free views using an installed Chrome and a running Astro dev server.
// node scripts/render-island-turntable.mjs http://127.0.0.1:4322
// Set CHROME_BIN to select a different Chrome/Chromium installation.
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, rm, writeFile, copyFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';

const origin = new URL(process.argv[2] || 'http://127.0.0.1:4321').origin;
const chrome = process.env.CHROME_BIN || (process.platform === 'darwin'
  ? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
  : 'google-chrome');
const temp = await mkdtemp(join(tmpdir(), 'mospro-island-'));
const child = spawn(chrome, [
  '--headless', '--no-first-run', '--no-default-browser-check',
  '--enable-unsafe-swiftshader', '--remote-debugging-pipe',
  '--user-data-dir=' + join(temp, 'profile'), 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe', 'pipe', 'pipe'] });
child.stderr.resume();
const waiting = new Map();
let sequence = 0;
let partial = '';
let onRequest;
child.stdio[4].setEncoding('utf8');
child.stdio[4].on('data', (text) => {
  const messages = (partial + text).split('\0');
  partial = messages.pop();
  for (const message of messages) {
    const result = JSON.parse(message);
    if (result.method === 'Fetch.requestPaused') {
      onRequest?.(result.params).catch(() => {});
      continue;
    }
    const pending = waiting.get(result.id);
    if (!pending) continue;
    waiting.delete(result.id);
    if (result.error) pending.reject(new Error(result.error.message));
    else pending.resolve(result.result);
  }
});
const closed = new Promise((resolve) => {
  function finish(error) {
    for (const pending of waiting.values()) pending.reject(error);
    waiting.clear();
    resolve();
  }
  child.once('error', finish);
  child.once('exit', (code) => finish(new Error('Chrome exited with code ' + code)));
});
function command(method, params = {}, sessionId) {
  const id = ++sequence;
  return new Promise((resolve, reject) => {
    waiting.set(id, { resolve, reject });
    child.stdio[3].write(JSON.stringify({ id, method, params, sessionId }) + '\0');
  });
}

try {
  const { targetId } = await command('Target.createTarget', { url: 'about:blank' });
  const { sessionId } = await command('Target.attachToTarget', { targetId, flatten: true });
  async function evaluate(expression) {
    const reply = await command('Runtime.evaluate',
      { expression, awaitPromise: true, returnByValue: true }, sessionId);
    if (reply.exceptionDetails) {
      throw new Error(reply.exceptionDetails.exception?.description || reply.exceptionDetails.text);
    }
    return reply.result.value;
  }

  // Supply a fixed same-origin document without the dev server's HMR client.
  // Only this isolated Chrome target sees the fixture. Module and texture requests
  // still use exactly the app's normal dev-server URLs.
  const fixture = origin + '/__render_garden_island';
  const markup = Buffer.from('<!doctype html><title>Garden island capture</title><body></body>').toString('base64');
  onRequest = ({ requestId }) => command('Fetch.fulfillRequest', {
    requestId, responseCode: 200, body: markup,
    responseHeaders: [{ name: 'content-type', value: 'text/html' }],
  }, sessionId);
  await command('Fetch.enable', { patterns: [{ urlPattern: fixture, resourceType: 'Document' }] }, sessionId);
  await command('Page.navigate', { url: fixture }, sessionId);
  const deadline = Date.now() + 20000;
  while (await evaluate('document.readyState + location.origin').catch(() => null) !== 'complete' + origin) {
    if (Date.now() > deadline) throw new Error('Could not load Astro dev server at ' + origin);
    await delay(100);
  }

  const settings = await evaluate(`(async () => {
    const { createIslandRenderer } = await import('/src/components/home/garden-island-view.ts');
    const { turntableSettings: settings } = await import('/src/components/home/island-turntable.ts');
    const canvas = document.createElement('canvas');
    document.body.replaceChildren(canvas);
    const sizeCanvas = (size) => { canvas.style.width = canvas.style.height = size + 'px'; };
    sizeCanvas(settings.frameSize);
    const renderer = await createIslandRenderer(canvas);
    await renderer.ready;
    window.bakeViews = (first, count, elevation, size, quality) => {
      const strip = document.createElement('canvas');
      strip.width = size * count;
      strip.height = size;
      const ctx = strip.getContext('2d');
      sizeCanvas(size);
      for (let i = 0; i < count; i++) {
        const yaw = settings.homeYaw + (first + i) * 2 * Math.PI / settings.views;
        renderer.draw(yaw, elevation);
        ctx.drawImage(canvas, i * size, 0, size, size);
      }
      return strip.toDataURL('image/webp', quality).split(',')[1];
    };
    return settings;
  })()`);
  const generated = [];
  async function save(name, args) {
    const data = await evaluate('bakeViews(...' + JSON.stringify(args) + ')');
    await writeFile(join(temp, name), Buffer.from(data, 'base64'));
    generated.push(name);
  }
  await save('front.webp', [0, 1, settings.elevations[1], 768, 0.88]);
  for (const [band, elevation] of settings.elevations.entries()) {
    for (let first = 0; first < settings.views; first += settings.viewsPerStrip) {
      const id = first / settings.viewsPerStrip;
      await save('turn-' + band + '-' + id + '.webp',
        [first, settings.viewsPerStrip, elevation, settings.frameSize, 0.77]);
    }
  }

  // Publish complete captures only after rendering all positions.
  const dir = new URL('../public/media/island/', import.meta.url);
  await mkdir(dir, { recursive: true });
  for (const name of generated) await copyFile(join(temp, name), new URL(name, dir));
  console.log('Rendered ' + generated.length + ' files for the homepage island.');
} finally {
  child.kill();
  await closed;
  await rm(temp, { recursive: true, force: true, maxRetries: 2 });
}

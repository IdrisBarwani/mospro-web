import { createHash } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname, join, resolve, sep } from 'node:path';
import { pipeline } from 'node:stream/promises';
import { parseArgs, promisify } from 'node:util';
import { brotliCompress, constants, gzip } from 'node:zlib';

const { values } = parseArgs({ options: {
  host: { type: 'string', default: '127.0.0.1' },
  port: { type: 'string', default: process.env.PORT || '4321' },
} });
const dist = resolve('dist');
await stat(join(dist, 'index.html')).catch(() => { throw new Error('Run npm run build before starting the production preview.'); });
const immutable = 'public, max-age=31536000, immutable';
const revalidate = 'public, max-age=0, must-revalidate';
const types = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.xml': 'application/xml', '.txt': 'text/plain; charset=utf-8', '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2', '.webp': 'image/webp', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.avif': 'image/avif', '.ico': 'image/x-icon', '.mp4': 'video/mp4', '.webm': 'video/webm',
  '.m4a': 'audio/mp4', '.mp3': 'audio/mpeg', '.glb': 'model/gltf-binary',
};
const pack = { br: promisify(brotliCompress), gzip: promisify(gzip) };
const textCache = new Map();
const getStat = path => stat(path).catch(() => null);

function encoding(header = '') {
  const ratings = new Map(header.toLowerCase().split(',').map(item => {
    const [name, quality] = item.trim().split(/\s*;\s*q=/);
    return [name, quality === undefined ? 1 : Number(quality)];
  }));
  return ['br', 'gzip'].map(name => ({ name, q: ratings.get(name) ?? ratings.get('*') ?? 0 }))
    .sort((a, b) => b.q - a.q).find(item => item.q > 0)?.name;
}
function rangeFor(header, size) {
  const match = /^bytes=(\d*)-(\d*)$/.exec(header);
  if (!match || (!match[1] && !match[2])) return;
  const start = match[1] ? Number(match[1]) : Math.max(0, size - Number(match[2]));
  const end = match[1] && match[2] ? Math.min(Number(match[2]), size - 1) : size - 1;
  if (start <= end && start < size) return { start, end };
}
async function encodedText(file, info, format) {
  const stamp = [info.ino, info.size, info.mtimeMs].join('-');
  let entry = textCache.get(file);
  if (entry?.stamp !== stamp) {
    entry = { stamp, bytes: readFile(file), formats: new Map() };
    textCache.set(file, entry);
  }
  const key = format || 'identity';
  if (!entry.formats.has(key)) {
    entry.formats.set(key, entry.bytes.then(async source => {
      const bytes = format ? await pack[format](source, format === 'br'
        ? { params: { [constants.BROTLI_PARAM_QUALITY]: 5 } } : undefined) : source;
      const etag = '"' + createHash('sha256').update(bytes).digest('hex').slice(0, 24) + '"';
      return { bytes, etag };
    }));
  }
  return entry.formats.get(key);
}
let redirectsTimestamp;
let redirects;
async function legacyDestination(path) {
  const file = join(dist, '_redirects');
  const info = await getStat(file);
  if (!info) return;
  const stamp = [info.ino, info.mtimeMs].join('-');
  if (stamp !== redirectsTimestamp) {
    const text = await readFile(file, 'utf8');
    redirects = new Map(text.trim().split('\n').map(line => line.split(/\s+/).slice(0, 2)));
    redirectsTimestamp = stamp;
  }
  return redirects?.get(path);
}

async function serve(req, res) {
  res.setHeader('Cache-Control', revalidate);
  if (!['GET', 'HEAD'].includes(req.method)) { res.writeHead(405, { Allow: 'GET, HEAD' }).end(); return; }
  const url = new URL(req.url, 'http://localhost');
  let path;
  try { path = decodeURIComponent(url.pathname); }
  catch { res.writeHead(400).end(); return; }
  let file = resolve(dist, '.' + path);
  if ((file !== dist && !file.startsWith(dist + sep)) || /(?:^|\/)\.|\0|^\/_(?:headers|redirects)$/.test(path)) {
    res.writeHead(404).end(); return;
  }
  let info = await getStat(file);
  if (info?.isDirectory()) {
    if (!url.pathname.endsWith('/')) { res.writeHead(301, { Location: url.pathname + '/' + url.search }).end(); return; }
    file = join(file, 'index.html');
    info = await getStat(file);
  }
  if (!info?.isFile()) {
    const destination = await legacyDestination(path);
    if (destination) { res.writeHead(302, { Location: destination + url.search }).end(); return; }
    file = join(dist, '404.html');
    info = await getStat(file);
    if (!info) { res.writeHead(404).end(); return; }
    res.statusCode = 404;
  } else if (/^\/(?:_assets|_astro)\//.test(path)) {
    res.setHeader('Cache-Control', immutable);
  }
  const type = types[extname(file)] || 'application/octet-stream';
  res.setHeader('Content-Type', type);
  const isText = /^(text\/|application\/(?:json|xml)|image\/svg)/.test(type);
  let bytes, etag;
  if (isText) {
    res.setHeader('Vary', 'Accept-Encoding');
    const format = encoding(req.headers['accept-encoding']);
    ({ bytes, etag } = await encodedText(file, info, format));
    if (format) res.setHeader('Content-Encoding', format);
  } else {
    res.setHeader('Accept-Ranges', 'bytes');
    etag = '"' + [info.ino, info.size, info.mtimeMs].join('-') + '"';
  }
  res.setHeader('ETag', etag);
  res.setHeader('Last-Modified', info.mtime.toUTCString());
  const validators = req.headers['if-none-match']?.split(/\s*,\s*/);
  const current = validators
    ? validators.some(tag => tag === '*' || tag.replace(/^W\//, '') === etag)
    : Date.parse(req.headers['if-modified-since']) >= Math.floor(info.mtimeMs / 1000) * 1000;
  if (res.statusCode === 200 && current) { res.writeHead(304).end(); return; }
  let range;
  const ifRange = req.headers['if-range'];
  if (!isText && req.headers.range && (!ifRange || ifRange === etag ||
      Date.parse(ifRange) >= Math.floor(info.mtimeMs / 1000) * 1000)) {
    range = rangeFor(req.headers.range, info.size);
    if (!range) { res.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end(); return; }
    res.statusCode = 206;
    res.setHeader('Content-Range', 'bytes ' + range.start + '-' + range.end + '/' + info.size);
  }
  res.setHeader('Content-Length', range ? range.end - range.start + 1 : bytes?.length ?? info.size);
  if (req.method === 'HEAD') { res.end(); return; }
  if (bytes) { res.end(bytes); return; }
  await pipeline(createReadStream(file, range), res);
}

const server = createServer((req, res) => {
  serve(req, res).catch(error => {
    if (error.code !== 'ERR_STREAM_PREMATURE_CLOSE' && error.code !== 'ECONNRESET') {
      console.error(error.message);
      if (!res.headersSent) res.writeHead(500);
    }
    res.end();
  });
});
server.listen(Number(values.port), values.host, () => {
  console.log('MOSPRO production preview at http://' + values.host + ':' + server.address().port + '/');
});

// Prepared packets preserve every original model byte. Decoding runs in the
// browser's native stream implementation while Three.js downloads separately.
function decoderFormat(): 'brotli' | 'gzip' | undefined {
  if (typeof DecompressionStream === 'undefined') return;
  try {
    new DecompressionStream('brotli' as CompressionFormat);
    return 'brotli';
  } catch {
    return 'gzip';
  }
}

async function readPacket(url: string, format?: 'brotli' | 'gzip') {
  const response = await fetch(url);
  if (!response.ok || !response.body)
    throw new Error('Flight asset unavailable');
  if (!format) return response.arrayBuffer();
  const decoded = response.body.pipeThrough(
    new DecompressionStream(format as CompressionFormat),
  );
  return new Response(decoded).arrayBuffer();
}

export async function loadFlightAssets() {
  const format = import.meta.env.PROD ? decoderFormat() : undefined;
  const modelUrl =
    format === 'brotli'
      ? '/models/mosquito.glb.br'
      : format === 'gzip'
        ? '/models/mosquito.glb.gz'
        : '/models/mosquito.glb';
  const bindUrl =
    format === 'brotli'
      ? '/models/mosquito-leg-bind.bin.br'
      : format === 'gzip'
        ? '/models/mosquito-leg-bind.bin.gz'
        : '/models/mosquito-leg-bind.bin';
  const [model, bindings] = await Promise.all([
    readPacket(modelUrl, format).catch(() => null),
    readPacket(bindUrl, format)
      .then((data) => new Uint8Array(data))
      .catch(() => undefined),
  ]);
  return { model, bindings, packed: Boolean(format) };
}

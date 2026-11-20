// The hospitality photograph has a shallow parallax surface following its
// roofline, water, terrace and foliage.
const vertex = `
 attribute vec3 aSurface;
 uniform vec2 uFrame;
 uniform vec2 uOrbit;
 varying vec2 vUv;
 void main() {
   vUv = aSurface.xy;
   vec2 p=(aSurface.xy-.5)*vec2(2.,-2.);
   float z=aSurface.z;
   vec2 arc=sin(uOrbit);
   vec2 tilt=cos(uOrbit);
   p=p*tilt + vec2(arc.x,-arc.y)*(z-.31);
   float perspective=1.+.017*(p.x*arc.x+p.y*arc.y);
   vec2 screen=p*uFrame;
   gl_Position=vec4(screen*perspective, -z*.45, 1.);
 }`;
const fragment = `
 precision mediump float;
 uniform sampler2D uPhoto;
 varying vec2 vUv;
 void main(){
   vec4 c=texture2D(uPhoto,vUv);
   if(c.a<.018) discard;
   gl_FragColor=vec4(c.rgb*c.a,c.a);
 }`;
const clamp = (v: number, a = -1, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a: number, b: number, n: number) => {
  const t = clamp((n - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
function hotelDepth(x: number, y: number) {
  const roofLine =
    0.39 - 0.35 * smooth(0.205, 0.368, x) - 0.06 * smooth(0.5, 0.95, x);
  const building = smooth(roofLine - 0.012, roofLine + 0.014, y);
  const deck = smooth(0.56, 0.92, y);
  const frontBeds = smooth(0.49, 0.72, x) * smooth(0.54, 0.91, y);
  const palmAt = 0.46 + 0.081 * y;
  const palm =
    (1 - smooth(0.009, 0.021, Math.abs(x - palmAt))) *
    (1 - smooth(0.62, 0.69, y));
  return Math.max(
    0.025,
    building * (0.21 + 0.17 * x) + deck * (0.26 + 0.13 * x) + 0.3 * frontBeds,
    0.42 * palm,
  );
}
function loadSurface(canvas: HTMLCanvasElement, img: HTMLImageElement) {
  const gl = canvas.getContext('webgl', {
    alpha: true,
    antialias: true,
    depth: true,
    powerPreference: 'default',
  });
  if (!gl) return;
  const shaders: WebGLShader[] = [],
    buffers: WebGLBuffer[] = [];
  const program = gl.createProgram(),
    texture = gl.createTexture();
  if (!program || !texture) return;
  function dispose() {
    buffers.forEach((b) => gl!.deleteBuffer(b));
    shaders.forEach((s) => gl!.deleteShader(s));
    gl!.deleteProgram(program);
    gl!.deleteTexture(texture);
  }
  try {
    for (const [type, source] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const s = gl.createShader(type)!;
      shaders.push(s);
      gl.shaderSource(s, source);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw Error('Depth shader unavailable');
      gl.attachShader(program, s);
    }
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS))
      throw Error('Depth program unavailable');
    gl.useProgram(program);
    const steps = 100,
      points = new Float32Array((steps + 1) ** 2 * 3),
      indices = new Uint16Array(steps * steps * 6);
    let n = 0,
      t = 0;
    for (let j = 0; j <= steps; j++)
      for (let i = 0; i <= steps; i++) {
        const x = i / steps,
          y = j / steps;
        points[n++] = x;
        points[n++] = y;
        points[n++] = hotelDepth(x, y);
        if (i < steps && j < steps) {
          const v = j * (steps + 1) + i;
          indices.set(
            [v, v + 1, v + steps + 1, v + 1, v + steps + 2, v + steps + 1],
            t,
          );
          t += 6;
        }
      }
    const p = gl.createBuffer()!,
      idx = gl.createBuffer()!;
    buffers.push(p, idx);
    gl.bindBuffer(gl.ARRAY_BUFFER, p);
    gl.bufferData(gl.ARRAY_BUFFER, points, gl.STATIC_DRAW);
    const pos = gl.getAttribLocation(program, 'aSurface');
    gl.enableVertexAttribArray(pos);
    gl.vertexAttribPointer(pos, 3, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, idx);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, indices, gl.STATIC_DRAW);
    let uploadedSource = '';
    function uploadPhoto() {
      if (!img.complete || !img.naturalWidth || img.currentSrc === uploadedSource) return;
      gl!.bindTexture(gl!.TEXTURE_2D, texture);
      gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, img);
      uploadedSource = img.currentSrc;
    }
    uploadPhoto();
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.enable(gl.DEPTH_TEST);
    const frame = gl.getUniformLocation(program, 'uFrame');
    const orbit = gl.getUniformLocation(program, 'uOrbit');
    return {
      draw(orbitX: number, orbitY: number) {
        const w = canvas.clientWidth,
          h = canvas.clientHeight;
        if (!w || !h) return;
        uploadPhoto();
        const dpr = Math.min(devicePixelRatio, 1.65);
        const width = Math.round(w * dpr),
          height = Math.round(h * dpr);
        if (canvas.width !== width || canvas.height !== height) {
          canvas.width = width;
          canvas.height = height;
        }
        gl.viewport(0, 0, width, height);
        gl.clearColor(0, 0, 0, 0);
        gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
        const aspect = w / h;
        const photoAspect = img.naturalWidth / img.naturalHeight;
        gl.uniform2f(
          frame,
          Math.max(1, photoAspect / aspect) * 1.09,
          Math.max(1, aspect / photoAspect) * 1.09,
        );
        gl.uniform2f(orbit, orbitX, orbitY);
        gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0);
      },
      dispose,
    };
  } catch {
    dispose();
    return;
  }
}
export function observeRelief(root: HTMLElement) {
  const host = root.parentElement!,
    photo = root.querySelector('img')!;
  const canvas = document.createElement('canvas');
  canvas.setAttribute('aria-hidden', 'true');
  root.append(canvas);
  const stop = new AbortController(),
    opt = { signal: stop.signal };
  let surface: ReturnType<typeof loadSurface>,
    active = false,
    initializing = false,
    failed = false,
    frame = 0,
    last = 0,
    disposed = false;
  let tx = 0,
    ty = 0,
    x = 0,
    y = 0,
    scroll = 0;
  const refresh = () => {
    if (!active || frame || document.hidden) return;
    frame = requestAnimationFrame(draw);
  };
  async function init() {
    if (surface || initializing || failed || disposed || !active)
      return;
    initializing = true;
    try {
      await photo.decode();
      if (disposed || failed) return;
      surface = loadSurface(canvas, photo);
      if (!surface) failed = true;
    } catch {
      failed = true;
    } finally {
      initializing = false;
      refresh();
    }
  }
  function draw(t: number) {
    frame = 0;
    if (!active || document.hidden) return;
    if (!surface) {
      void init();
      return;
    }
    const amount = 1 - Math.exp(-Math.min(0.06, (t - last) / 1000 || 0.03) * 8);
    last = t;
    const wantX = tx * 0.19 + scroll * 0.08;
    const wantY = ty * 0.14 + scroll * 0.19;
    x += (wantX - x) * amount;
    y += (wantY - y) * amount;
    surface.draw(x, y);
    root.classList.add('depth-ready');
    if (Math.max(Math.abs(x - wantX), Math.abs(y - wantY)) > 0.001) refresh();
  }
  function readScroll() {
    if (!active) return;
    const r = host.getBoundingClientRect();
    scroll = clamp(
      ((innerHeight / 2 - r.top - r.height / 2) / innerHeight) * 1.4,
    );
    refresh();
  }
  host.addEventListener(
    'pointermove',
    (e) => {
      if (!active) return;
      const r = host.getBoundingClientRect();
      tx = clamp(((e.clientX - r.left) / r.width) * 2 - 1);
      ty = clamp(((e.clientY - r.top) / r.height) * 2 - 1);
      refresh();
    },
    opt,
  );
  host.addEventListener(
    'pointerleave',
    () => {
      tx = 0;
      ty = 0;
      refresh();
    },
    opt,
  );
  host.addEventListener(
    'pointercancel',
    () => {
      tx = 0;
      ty = 0;
      refresh();
    },
    opt,
  );
  // Reuse the surface when a wider viewport selects a higher-resolution photo.
  photo.addEventListener('load', () => {
    if (!surface) failed = false;
    refresh();
  }, opt);
  canvas.addEventListener(
    'webglcontextlost',
    (e) => {
      e.preventDefault();
      surface = undefined;
      failed = true;
      root.classList.remove('depth-ready');
    },
    opt,
  );
  canvas.addEventListener(
    'webglcontextrestored',
    () => {
      failed = false;
      void init();
    },
    opt,
  );
  const observer = new IntersectionObserver(
    ([entry]) => {
      active = entry.isIntersecting;
      if (active) {
        readScroll();
        void init();
      } else {
        cancelAnimationFrame(frame);
        frame = 0;
      }
    },
    { rootMargin: '60px' },
  );
  observer.observe(host);
  const resize = new ResizeObserver(readScroll);
  resize.observe(host);
  window.addEventListener('scroll', readScroll, { passive: true, ...opt });
  window.addEventListener('mospro:preferences', refresh, opt);
  document.addEventListener('visibilitychange', refresh, opt);
  window.addEventListener(
    'pagehide',
    (e) => {
      if (e.persisted) return;
      disposed = true;
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      stop.abort();
      surface?.dispose();
    },
    opt,
  );
}

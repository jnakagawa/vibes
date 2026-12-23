/* The 3D opening: tiles rain onto the felt and land spelling MAH JONGG. */
import * as T from './three.min.js';

const W = 1, H = 1.36, D = .72, END = 5.5;
const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)), mix = (a, b, t) => a + (b - a) * t;
const ease = t => { t = clamp(t); return t * t * t * (t * (6 * t - 15) + 10); };
let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;         // same show every time

/* ---------- a tile: ivory front, jade back, rounded all over ---------- */
function solid() {
  const n = 9, r = .115, g = new T.BoxGeometry(1, 1, 1, n, n, n), p = g.attributes.position, m = g.attributes.normal, v = new T.Vector3(), q = new T.Vector3(), half = .5 / n, b = [W / 2 - r, H / 2 - r, D / 2 - r];
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i); q.set(v.x - Math.sign(v.x) * half, v.y - Math.sign(v.y) * half, v.z - Math.sign(v.z) * half).normalize();
    p.setXYZ(i, b[0] * Math.sign(v.x) + q.x * r, b[1] * Math.sign(v.y) + q.y * r, b[2] * Math.sign(v.z) + q.z * r); m.setXYZ(i, q.x, q.y, q.z);
  }
  return g;
}
function skin() {
  const m = new T.MeshStandardMaterial({ color: 0xffffff, roughness: .24, envMapIntensity: .75 });
  m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying float vZ;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvZ = position.z;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vZ;').replace('#include <color_fragment>',
      '#include <color_fragment>\nfloat e = fwidth(vZ) + .002; diffuseColor.rgb = mix(vec3(.012,.25,.145), vec3(.93,.86,.68), smoothstep(-.1 - e, -.1 + e, vZ)); diffuseColor.rgb *= 1. - .35 * (1. - smoothstep(.0, .016 + e, abs(vZ + .1)));');
  };
  return m;
}

/* ---------- faces, drawn from the same artwork as the flat tiles ---------- */
const FONT = "'Atkinson Hyperlegible',Verdana,sans-serif", CJK = "'Noto Serif CJK SC','Microsoft YaHei','PingFang SC','Songti SC',SimSun,serif";
async function decal(svg, max, tint) {
  const c = document.createElement('canvas'), k = 6, x = c.getContext('2d'); c.width = 60 * k; c.height = 78 * k; x.scale(k, k);
  const words = [], art = svg.replace(/<text ([^>]*)>([^<]*)<\/text>/g, (_, a, s) => { words.push([a, s]); return ''; });
  if (art.trim()) {
    const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${60 * k}" height="${78 * k}" viewBox="0 0 60 78">${art}</svg>`);
    await im.decode(); x.drawImage(im, 0, 0, 60, 78);
  }
  x.textAlign = 'center';
  for (const [a, s] of words) { const g = n => (a.match(new RegExp(n + '="([^"]*)"')) || [])[1]; x.font = `700 ${g('font-size')}px ${/CJK/.test(a) ? CJK : FONT}`; x.fillStyle = g('fill'); x.fillText(s, +g('x'), +g('y')); }
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = max;
  return new T.MeshStandardMaterial({ map: t, color: tint, transparent: true, roughness: .35, envMapIntensity: .4, polygonOffset: true, polygonOffsetFactor: -2 });
}
const letter = (c, i) => { const f = ['#b0101c', '#0a6630', '#1238a0'][i % 3]; return `<text x="30" y="50" font-size="54" fill="${f}">${c}</text><path d="M30 58l7 8-7 8-7-8z" fill="${f}"/>`; };

/* ---------- motion ---------- */
// Height above rest and leftover spin for a tile that first touches down at time `at`.
function fall(t, at, high, time = .75) {
  const q = (t - at) / time + 1;
  if (q < 1) return [high * (1 - Math.max(0, q) ** 2), 1 - Math.max(0, q), 0];
  const s = t - at, hop = (a, d, h) => { const u = (s - a) / d; return u > 0 && u < 1 ? 4 * h * u * (1 - u) : 0; };
  return [hop(0, .3, .34) + hop(.3, .17, .09), 0, Math.sin(s * 21) * Math.exp(-s * 6.5) * .16];
}

export async function show(box, o) {
  if (document.fonts) await Promise.race([Promise.all([document.fonts.load(`700 40px ${FONT}`), document.fonts.load(`700 40px ${CJK}`)]), new Promise(r => setTimeout(r, 900))]).catch(() => {});
  const small = Math.min(innerWidth, innerHeight) < 600;
  const gl = new T.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  gl.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); gl.shadowMap.enabled = true; gl.shadowMap.type = T.PCFSoftShadowMap;
  gl.toneMapping = T.NeutralToneMapping; gl.toneMappingExposure = 1.05;
  const cv = gl.domElement; cv.setAttribute('aria-hidden', 'true'); box.prepend(cv);
  const sc = new T.Scene(), cam = new T.PerspectiveCamera(32, 1, .1, 120), teal = new T.Color(0x007b7b);
  sc.background = teal; sc.fog = new T.Fog(teal, 10, 40);

  // soft boxes of light for the tiles to reflect
  const rm = new T.Scene(), lamp = (x, y, z, w, h, c) => { const m = new T.Mesh(new T.PlaneGeometry(w, h), new T.MeshBasicMaterial({ color: new T.Color(c, c, c), side: T.DoubleSide })); m.position.set(x, y, z); m.lookAt(0, 0, 0); rm.add(m); };
  rm.background = new T.Color(.2, .27, .25); lamp(0, 9, 2, 9, 5, 7); lamp(-9, 4, 5, 3, 7, 5); lamp(9, 3, 3, 2, 7, 3);
  const pm = new T.PMREMGenerator(gl), env = pm.fromScene(rm, .03); sc.environment = env.texture; pm.dispose();
  sc.add(new T.HemisphereLight(0xeafff6, 0x063d28, .55));
  const sun = new T.DirectionalLight(0xfff2da, 2.1); sun.position.set(-6, 12, 8); sun.castShadow = true; sun.shadow.mapSize.setScalar(small ? 1024 : 2048); sun.shadow.radius = 4; sun.shadow.normalBias = .03;
  Object.assign(sun.shadow.camera, { left: -9, right: 9, top: 9, bottom: -9, near: 1, far: 34 }); sc.add(sun);

  // felt, with a little woven noise
  const fc = document.createElement('canvas'); fc.width = fc.height = 128; const fx = fc.getContext('2d'), fd = fx.createImageData(128, 128);
  for (let i = 0; i < fd.data.length; i += 4) { const n = 214 + rnd() * 41; fd.data[i] = fd.data[i + 1] = fd.data[i + 2] = n; fd.data[i + 3] = 255; }
  fx.putImageData(fd, 0, 0); const ft = new T.CanvasTexture(fc); ft.wrapS = ft.wrapT = T.RepeatWrapping; ft.repeat.set(60, 60); ft.colorSpace = T.SRGBColorSpace; ft.anisotropy = 8;
  const felt = new T.Mesh(new T.CircleGeometry(60, 48), new T.MeshStandardMaterial({ color: 0x0a6a40, map: ft, roughness: 1, envMapIntensity: .25 })); felt.rotation.x = -Math.PI / 2; felt.receiveShadow = true; sc.add(felt);

  const geo = solid(), mat = skin(), pg = new T.PlaneGeometry(W * .9, W * .9 * 78 / 60), an = gl.capabilities.getMaxAnisotropy();
  const X = new T.Vector3(1, 0, 0), Y = new T.Vector3(0, 1, 0), up = new T.Quaternion(), tmp = new T.Quaternion(), face = window.ART.face, tiles = [];
  const spin = () => ({ ax: new T.Vector3(rnd() - .5, rnd() - .5, rnd() - .5).normalize(), an: (5 + rnd() * 7) * (rnd() < .5 ? -1 : 1) });
  async function add(svg, x, y, z, flat, turn, at, word) {
    const g = new T.Group(), b = new T.Mesh(geo, mat), f = new T.Mesh(pg, await decal(svg, an, word ? 0xffffff : 0xb8b8b8)); b.castShadow = b.receiveShadow = true; f.position.z = D / 2 + .002; g.add(b, f); sc.add(g);
    const rest = new T.Quaternion().setFromAxisAngle(Y, turn); if (flat) rest.multiply(tmp.setFromAxisAngle(X, -Math.PI / 2));
    tiles.push({ g, x, y: y + (flat ? D : H) / 2, z, rest, at, word, high: 9 + rnd() * 3, dx: (rnd() - .5) * 5, ...spin(), hit: false });
  }
  const jobs = [], gap = 1.13;
  [...'MAH'].forEach((c, i) => jobs.push(add(letter(c, i), (i - 1) * gap, 2 * D, -1.75, 0, 0, 1.15 + i * .16, i + 1)));
  [...'JONGG'].forEach((c, i) => jobs.push(add(letter(c, i + 3), (i - 2) * gap, 0, 0, 0, (2 - i) * .035, 1.63 + i * .16, i + 4)));
  [[35, -.75, 2.75, .3], [34, 1.0, 2.85, -.35], [31, -2.6, 2.6, -.5], [4, 2.75, 2.6, .45], [13, -4.35, 1.75, .6], [32, 4.45, 1.7, -.6], [24, -1.75, 4.45, .9], [27, .2, 4.5, -.15], [7, 2.1, 4.5, .75], [18, -3.9, 4.0, -.25], [33, 4.2, 3.9, .2], [34, -5.9, 3.0, .1], [10, 6.0, 3.0, 1.1], [35, 6.4, .2, .4], [21, -6.2, .3, -.4]]
    .forEach(([k, x, z, r], i) => jobs.push(add(face(k, 0), x, 0, z, 1, r, .55 + ((i * 7) % 15) * .125)));
  await Promise.all(jobs);

  // the wall behind, two tiles high
  const N = 13, wall = new T.InstancedMesh(geo, mat, N * 2), back = new T.Quaternion().setFromAxisAngle(X, Math.PI / 2), M = new T.Matrix4(), P = new T.Vector3(), Q = new T.Quaternion(), S1 = new T.Vector3(1, 1, 1);
  wall.castShadow = wall.receiveShadow = true; wall.frustumCulled = false; sc.add(wall);

  function pose(t) {
    for (let i = 0; i < N * 2; i++) {
      const c = i % N, r = i / N | 0, [h, , w] = fall(t, .3 + Math.abs(c - 6) * .055 + r * .22, 7, .5);
      P.set((c - 6) * 1.02, D / 2 + r * D + h * (r ? 1 : .8), -1.75); Q.copy(back).multiply(tmp.setFromAxisAngle(Y, w * .3)); wall.setMatrixAt(i, M.compose(P, Q, S1));
    }
    wall.instanceMatrix.needsUpdate = true;
    for (const a of tiles) {
      const [h, s, w] = fall(t, a.at, a.high); let y = a.y + h, tw = 0;
      if (a.word) { const u = clamp((t - 3.1 - a.word * .075) / .62); y += Math.sin(u * Math.PI) * .55; tw = ease(u) * Math.PI * 2; }
      a.g.position.set(a.x + a.dx * s, y, a.z);
      a.g.quaternion.copy(a.rest).multiply(up.setFromAxisAngle(Y, tw)).multiply(up.setFromAxisAngle(a.ax, a.an * s)).multiply(up.setFromAxisAngle(X, w));
      if (!a.hit && t >= a.at) { a.hit = true; if (o.clack && (a.word || a.at < 1)) o.clack(); }
    }
    const k = ease(t / 3.1), asp = cam.aspect, tan = Math.tan(cam.fov * Math.PI / 360), R = Math.max(10, 3.45 / (tan * asp)), d = R * mix(.62, 1, k) - .35 * ease((t - 3) / 3);
    const az = mix(-1.05, 0, k) + .05 * Math.sin(Math.max(0, t - 3.1) * .8), el = mix(.13, asp < 1 ? .42 : .33, k), ty = mix(1.5, asp < 1 ? .6 : .72, k);
    cam.position.set(Math.sin(az) * Math.cos(el) * d, ty + Math.sin(el) * d, Math.cos(az) * Math.cos(el) * d - .4); cam.lookAt(0, ty, -.4);
    sc.fog.near = R + 1; sc.fog.far = R + 24;
  }
  const size = () => { const w = cv.clientWidth || 1, h = cv.clientHeight || 1; gl.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const bar = box.querySelector('i'), draw = t => { pose(t); if (bar) bar.style.width = clamp(t / (END - .6)) * 100 + '%'; gl.render(sc, cam); };
  size(); addEventListener('resize', size);
  let raf = 0, over = false;
  const stop = () => { if (over) return; over = true; cancelAnimationFrame(raf); removeEventListener('resize', size); env.dispose(); gl.dispose(); gl.forceContextLoss(); };
  if (!o.live()) return stop;
  cv.addEventListener('webglcontextlost', () => { if (!over) o.done(); });
  draw(0); draw(3); draw(0); tiles.forEach(a => a.hit = false);                     // warm up, so the first moments are smooth
  o.ready(); cv.classList.add('on');
  if (o.hold) { box.seek = draw; return stop; }

  let t = 0, last = 0, n = 0, sum = 0, low = 0;
  const began = performance.now();
  const tick = now => {
    if (over) return;
    if (now - began > 9000 && t <= END) { o.done(); return; }
    const dt = last ? (now - last) / 1000 : 0; last = now; t += Math.min(dt, .1);
    if (dt && dt < 1) { n++; sum += dt; }
    if (n >= 14 || sum > .9) {                                                                  // too slow for this device: simplify, then give up
      const avg = sum / n; n = sum = 0;
      if (avg > .11 && low) { o.done(); return; }
      if (avg > .034 && !low) { low = 1; gl.setPixelRatio(1); sun.shadow.mapSize.setScalar(512); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } size(); }
    }
    draw(t);
    if (t > END) { o.done(); raf = requestAnimationFrame(tick); return; }
    raf = requestAnimationFrame(tick);
  };
  raf = requestAnimationFrame(tick);
  return stop;
}

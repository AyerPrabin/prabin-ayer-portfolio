/* Hero: the portrait bust as a dot sculpture (assets/img/portrait-dots.bin, baked offline from a cut-out of
   portrait.jpg). At rest it stands perfectly still. Scroll past it and the portrait pours out as a living
   tendril into the empty side margin and spells the setup of a little HR joke ("it works"); then it pours
   along the bottom edge of the screen to the other margin and spells the punchline ("on my machine").
   The place in the list is remembered, so each visit shows something new. They never sit on the text. Back at the
   top they pour home and the face rebuilds. No side margin (phones): the portrait just stays put.
   On load the dots fly in from a cloud. "Reveal" scatters them and the real photo fades in underneath.
   Canvas covers the viewport (pointer-events off); all motion on the GPU. No WebGL: the photo shows.
   Reduced motion: still sculpture. */
import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.min.js';

const stage = document.getElementById('dot-stage');
const hero = document.getElementById('hero');
const btn = document.getElementById('dot-reveal');
const GW = 250, GH = 224;                                   // grid the dots were baked on (bake.py)
const HEAD = { x: 97, y: 44, rx: 36, ry: 44 };              // head ellipse on that grid
const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
// little HR jokes: the setup is spelled on one side of the page, the punchline on the other
const LINES = [
  'hi HR!', 'scroll on \u2193',
  'it works', 'on my machine',
  'sudo', 'hire me',
  'no bugs*', '*mostly',
  'tabs or spaces?', 'whatever CI says',
  '5 yrs exp?', 'in dark mode',
  'deploy on Friday?', 'never',
  'strengths:', 'ctrl+z',
  'Java or Python?', 'yes',
  'salary?', 'coffee works',
  'while (true)', 'keep learning',
  'references?', 'my GitHub',
  '500 error?', 'not on my watch',
  'team player', 'and debugger',
  'my weekends?', 'side projects',
  'git push', '\u2026and pray',
  'status:', 'open to work',
  'fun fact:', '71% First',
  'job not found?', 'until now',
  'start date?', 'Aug 2027',
  'still reading?', 'let\'s talk',
];
const TS = 64;                                              // shape points live in a 64x64 float texture

function fallback() { stage.classList.add('revealed', 'no-gl'); hero.classList.add('is-revealed'); if (btn) btn.hidden = true; }

async function start() {
  let renderer;
  try { renderer = new THREE.WebGLRenderer({ antialias: false, alpha: true, powerPreference: 'low-power' }); }
  catch { return fallback(); }
  const buf = await fetch('assets/img/portrait-dots.bin?v=5').then(r => r.ok ? r.arrayBuffer() : null).catch(() => null);
  if (!buf) return fallback();
  const raw = new Uint16Array(buf), n0 = raw.length / 3;

  // build points: body as baked, plus a dim shell behind the head so the face reads as solid
  const P = [], L = [];
  const add = (x, y, z, l) => { P.push(x - GW / 2, GH / 2 - y, z); L.push(l); };
  for (let i = 0; i < n0; i++) {
    const x = raw[i * 3] + (Math.random() - .5) * .9, y = raw[i * 3 + 1] + (Math.random() - .5) * .9, zl = raw[i * 3 + 2];
    const l = .22 + (zl & 255) / 255 * .78;
    const ex = (x - HEAD.x) / HEAD.rx, ey = (y - HEAD.y) / HEAD.ry, e = Math.hypot(ex, ey);
    const w = 1 - smooth(.97, 1.06, e);
    const z = (zl >> 8) / 255 * 72;                         // AI depth map (Depth Anything V2), face relief baked in
    add(x, y, z, l);
    if (w > .7 && Math.random() < .55) add(x, y, z - Math.sqrt(Math.max(0, 1 - e * e)) * HEAD.rx * 1.05, l * .42);
  }
  const n = L.length;

  renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
  const cv = renderer.domElement;
  cv.setAttribute('aria-hidden', 'true');
  cv.style.cssText = 'position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:40';
  document.body.appendChild(cv);
  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(0, 1, 0, -1, -3000, 3000);   // world = CSS pixels, y up (so y = -top)
  const body = new THREE.Group(); scene.add(body);

  const seed = new Float32Array(n * 4);
  for (let i = 0; i < n; i++) {
    const a = Math.random() * Math.PI * 2, b = Math.acos(Math.random() * 2 - 1);
    seed[i * 4] = Math.sin(b) * Math.cos(a); seed[i * 4 + 1] = Math.cos(b) * .6 + .4; seed[i * 4 + 2] = Math.sin(b) * Math.sin(a);
    seed[i * 4 + 3] = Math.random();                        // per-dot id for the swarm
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(P), 3));
  geo.setAttribute('lum', new THREE.BufferAttribute(new Float32Array(L), 1));
  geo.setAttribute('seed', new THREE.BufferAttribute(seed, 4));
  const mat = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { uScale: { value: 1 }, uSize: { value: 2 }, uTime: { value: 0 }, uScatter: { value: 1 }, uBeam: { value: -999 },
      uOut: { value: 0 }, uAB: { value: 1 }, uA: { value: new THREE.Vector4() }, uB: { value: new THREE.Vector4() }, uTA: { value: null }, uTB: { value: null }, uNA: { value: 1 }, uNB: { value: 1 }, uHC: { value: new THREE.Vector2() }, uEdgeY: { value: 0 } },
    vertexShader: `
      attribute float lum; attribute vec4 seed;
      uniform float uScale, uSize, uTime, uScatter, uBeam, uOut, uAB, uNA, uNB; uniform vec4 uA, uB; uniform vec2 uHC; uniform sampler2D uTA, uTB; uniform float uEdgeY;
      varying float vL, vA, vB;
      float h(float x){ return fract(sin(x * 91.345) * 43758.5453); }
      // where a dot sits in a word: s = (centre x, centre y, scale, -) in world px; tx holds the word's points
      vec2 target(sampler2D tx, float n, vec4 s, float id){
        float i = floor(h(id + 11.) * n);
        vec2 q = texture2D(tx, (vec2(mod(i, ${TS}.), floor(i / ${TS}.)) + .5) / ${TS}.).xy * s.z;
        q += (vec2(h(id + 4.), h(id + 5.)) - .5) * 2.4;                                  // a hair of fuzz
        q += vec2(sin(uTime * 1.3 + id * 20.), cos(uTime * 1.1 + id * 17.)) * .9;        // embers shimmer
        return s.xy + q + vec2(0., sin(uTime * 1.6) * 5.);                               // the word bobs gently
      }
      // a living tendril: dot goes from a (its spot in shape ac) to b (its spot in shape bc). The front of the
      // shape sets off first; mid-way every dot is pulled into one rope that bends and writhes, then fans out.
      float order(vec2 a, vec2 ac, vec2 bc, float id){
        vec2 dir = normalize(bc - ac + vec2(.001));
        return clamp(.5 - dot(a - ac, dir) / 260., 0., 1.) * .75 + h(id + 6.) * .25;   // front first, tail last
      }
      vec2 flow(vec2 a, vec2 ac, vec2 b, vec2 bc, float k, float id){
        vec2 dir = bc - ac; float L = length(dir) + 1.;
        vec2 nrm = vec2(-dir.y, dir.x) / L;
        vec2 c1 = ac + dir * .3 + nrm * L * .16, c2 = ac + dir * .7 + nrm * L * .16;
        float cross = smoothstep(350., 600., abs(dir.x));                                // side to side: dive to the bottom edge
        c1 = mix(c1, vec2(ac.x, uEdgeY), cross); c2 = mix(c2, vec2(bc.x, uEdgeY), cross);
        float u = 1. - k, m = sin(k * 3.14159);
        vec2 p = u*u*u*a + 3.*u*u*k*c1 + 3.*u*k*k*c2 + k*k*k*b;
        nrm = mix(nrm, vec2(0., 1.), cross);
        p += nrm * sin(k * 10. - uTime * 2.2 + h(id + 8.) * .8) * 14. * m;                // the rope writhes
        p += (vec2(h(id + 9.), h(id + 10.)) - .5) * 18. * m;                             // with a little thickness
        float an = m * 2.2 * smoothstep(220., 0., L);                                      // short hops: swirl like a whirlpool
        vec2 mc = (ac + bc) * .5, o = p - mc;
        return mc + mat2(cos(an), sin(an), -sin(an), cos(an)) * o;
      }
      void main(){
        vec3 p = position;
        float r = smoothstep(0., 1., uScatter);
        p += seed.xyz * r * (140. + 180.*fract(seed.x*91.7));                // fly-in / dissolve
        p.y += r * r * 30.;
        vec4 home = modelMatrix * vec4(p * uScale, 1.);
        float id = seed.w;
        vec2 tA = target(uTA, uNA, uA, id), tB = target(uTB, uNB, uB, id), cA = uA.xy, cB = uB.xy;
        float kab = smoothstep(0., 1., clamp(uAB * 2.4 - order(tA, cA, cB, id) * 1.4, 0., 1.));   // swirl from one word to the next
        vec2 sw = flow(tA, cA, tB, cB, kab, id), sc2 = mix(cA, cB, uAB);
        float k = smoothstep(0., 1., clamp(uOut * 2.4 - order(home.xy, uHC, sc2, id) * 1.4, 0., 1.)); // out of / back into the portrait
        vec2 pos = flow(home.xy, uHC, sw, sc2, k, id);
        gl_Position = projectionMatrix * viewMatrix * vec4(pos, home.z, 1.);
        gl_PointSize = uSize * (.75 + lum*.7) * (1. - r*.55) * (1. - k*.25);
        vL = lum;
        vB = exp(-pow((position.y - uBeam) / 7., 2.)) * (1. - k);                // scan line that sweeps up once the bust lands
        float cut = smoothstep(-${(GH / 2).toFixed(1)}, -${(GH / 2 - 34).toFixed(1)}, position.y);   // soft cut at the bottom
        vA = mix(cut, 1., k) * (1. - r*.85) * (1. - k*.84);                       // thinner in the swarm, so 60k dots stay embers, not a white blob
      }`,
    fragmentShader: `
      varying float vL, vA, vB;
      void main(){
        vec2 c = gl_PointCoord - .5; float d = dot(c, c);
        if (d > .25) discard;
        vec3 ember = vec3(.62,.08,.02), hot = vec3(1.,.32,.08), spark = vec3(1.,.74,.45);
        vec3 col = mix(ember, hot, smoothstep(.15,.6,vL)); col = mix(col, spark, smoothstep(.75,1.,vL));
        col = mix(col, vec3(1.,.93,.78), vB*.85);
        gl_FragColor = vec4(col, vA * (1. - d*3.2) * (.55 + vL*.65 + vB*.9));
      }`,
  });
  const pts = new THREE.Points(geo, mat); pts.frustumCulled = false;
  body.add(pts);

  let VW = 0, VH = 0, S = 1, raf = 0;
  function size() {
    VW = innerWidth; VH = innerHeight;
    renderer.setSize(VW, VH, false);
    cam.right = VW; cam.bottom = -VH; cam.updateProjectionMatrix();
    const sw = stage.clientWidth, sh = stage.clientHeight;
    S = Math.min(sh / GH, sw / GW);                           // bust fills the stage, bottom-aligned like the photo
    mat.uniforms.uScale.value = S;
    mat.uniforms.uSize.value = Math.max(1.25, S * .72) * renderer.getPixelRatio();   // fine sand, like the reel
    stage.style.setProperty('--photo-w', GW * S + 'px');
    loop();
  }
  size(); new ResizeObserver(size).observe(stage); addEventListener('resize', size);
  function place() {                                          // pin the bust to the stage as the page scrolls
    const r = stage.getBoundingClientRect();
    body.position.set(r.left + r.width / 2, -(r.top + r.height / 2) - (r.height - GH * S) / 2, 0);
    return r;
  }

  // the side margin: empty space right of the page's content, where the dots can play without covering text
  let edge = 0, edgeL = 0;
  function measure() {
    const rs = ['.glance', '.stat-row', '.log-strip', '.sec-title'].map(q => document.querySelector(q)?.getBoundingClientRect()).filter(Boolean);
    edge = Math.max(0, ...rs.map(r => r.right)); edgeL = Math.min(innerWidth, ...rs.map(r => r.left));
  }
  measure(); addEventListener('resize', measure);
  let scrolledAt = 0;
  addEventListener('scroll', () => { scrolledAt = performance.now(); loop(); }, { passive: true });

  // a word -> its dots: draw it on a little canvas, keep every 3rd lit pixel, centre it
  const font = getComputedStyle(document.querySelector('h1') || document.body).fontFamily;
  function shape(text) {
    const c = document.createElement('canvas'), x = c.getContext('2d'), F = `600 110px ${font}`;
    x.font = F; const w = Math.ceil(x.measureText(text).width) + 20;
    c.width = w; c.height = 150; x.font = F; x.textBaseline = 'middle'; x.fillStyle = '#fff'; x.fillText(text, 10, 75);
    const d = x.getImageData(0, 0, w, 150).data, pts = [];
    for (let y = 0; y < 150; y += 3) for (let i = 0; i < w; i += 3) if (d[(y * w + i) * 4 + 3] > 128) pts.push([i - w / 2, 75 - y]);
    for (let i = pts.length - 1; i > 0; i--) { const j = Math.random() * (i + 1) | 0; [pts[i], pts[j]] = [pts[j], pts[i]]; }
    const n = Math.max(1, Math.min(pts.length, TS * TS)), arr = new Float32Array(TS * TS * 4);
    for (let i = 0; i < n; i++) { arr[i * 4] = pts[i][0]; arr[i * 4 + 1] = pts[i][1]; }
    const tex = new THREE.DataTexture(arr, TS, TS, THREE.RGBAFormat, THREE.FloatType); tex.needsUpdate = true;
    return { tex, n, w: w - 20 };
  }
  let line = (+localStorage.getItem('jdDots') || 0) % LINES.length, shapeAt = 0, curKey = 'home', A = null, B = null, rate = .009;
  function nextWord() {
    const s = shape(LINES[line]);
    line = (line + 1) % LINES.length; try { localStorage.setItem('jdDots', line); } catch {}
    return s;
  }

  let revealed = false, sc = reduce ? 0 : 1, go = false, beamAt = -1;
  (window.jdIntro || Promise.resolve()).then(() => { go = true; loop(); });
  if (btn) btn.hidden = false;
  btn?.addEventListener('click', () => {
    revealed = !revealed;
    stage.classList.toggle('revealed', revealed); hero.classList.toggle('is-revealed', revealed);
    btn.setAttribute('aria-pressed', revealed);
    btn.lastElementChild.textContent = revealed ? 'Back to dots' : 'Reveal';
    loop();
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) loop(); });

  const U = mat.uniforms, t0 = performance.now();
  let last = t0;
  function frame(now) {
    raf = 0;
    const t = (now - t0) / 1000, f = Math.min(3, (now - last) / 16.7); last = now;   // f: frames' worth of time, same speed at 60 or 120 Hz
    const sr = place();
    mat.uniforms.uHC.value.set(sr.left + sr.width * .62, -(sr.top + sr.height * .5));   // middle of the bust

    // decide where the swarm wants to be: home in the portrait, or playing in the side margin
    measure(); const mR = VW - edge - 16, mL = edgeL - 16;
    const live = go && !reduce && !revealed && sc < .05 && Math.max(mL, mR) >= 170;
    const scrolling = now - scrolledAt < 250;
    const key = live && !(sr.bottom > VH * .55 && sr.top < VH * .5) ? 'side' : 'home';   // portrait not the main thing on screen
    const spot = o => o.left && mL >= 170 ? [edgeL / 2, mL] : [edge + 8 + mR / 2, mR];   // [centre x, room] of the word's side
    const cy = -VH * .5;
    const fit = o => Math.min(.62, spot(o)[1] * .8 / Math.max(1, o.w));        // word fits its margin
    U.uEdgeY.value = -VH + 26;
    if (key === 'side') {
      if (curKey !== 'side') { B?.tex.dispose(); A?.tex.dispose(); line -= line % 2; B = nextWord(); B.left = false; A = B; U.uAB.value = 1; shapeAt = now; }   // first trip out: the side by the portrait
      else if (now - shapeAt > 6000 && U.uAB.value >= 1) {                    // next line, on the other side
        if (A !== B) A.tex.dispose(); A = B; B = nextWord(); B.left = !A.left;
        rate = spot(A)[0] !== spot(B)[0] ? .0055 : .009; U.uAB.value = 0; shapeAt = now;
      }
      U.uTA.value = A.tex; U.uNA.value = A.n; U.uA.value.set(spot(A)[0], cy, fit(A), 0);
      U.uTB.value = B.tex; U.uNB.value = B.n; U.uB.value.set(spot(B)[0], cy, fit(B), 0);
    }
    curKey = key;
    U.uOut.value = step(U.uOut.value, key === 'home' ? 0 : 1, .0042 * f);           // ~4 s to pour out of / back into the portrait
    U.uAB.value = step(U.uAB.value, 1, rate * f);                                 // ~2 s swirl in place, ~3 s across the page

    const prev = sc;
    if (go) sc += ((revealed ? 1 : 0) - sc) * (reduce ? 1 : revealed ? .05 : .035);
    if (!reduce && !revealed && prev >= .12 && sc < .12) beamAt = t;          // the bust has landed
    const bt = beamAt < 0 ? 9 : (t - beamAt) / 1.6;
    U.uBeam.value = bt < 1 ? -GH / 2 - 20 + bt * (GH + 40) : -999;
    U.uScatter.value = sc; U.uTime.value = t;
    renderer.render(scene, cam);

    // keep drawing while anything moves; when the bust is home and still, stop (scrolling restarts it)
    const busy = key !== 'home' || U.uOut.value > 0 || bt < 1 || Math.abs(sc - (revealed ? 1 : 0)) > .002 || scrolling;
    if (!document.hidden && busy) loop();
  }
  function loop() { if (!raf) raf = requestAnimationFrame(frame); }
  stage.classList.add('gl-on');
  stage.classList.remove('revealed', 'no-gl'); hero.classList.remove('is-revealed');   // the 5 s safety photo, if a slow phone hit it first
  loop();
}
const step = (v, to, d) => v < to ? Math.min(to, v + d) : Math.max(to, v - d);
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
start().catch(fallback);

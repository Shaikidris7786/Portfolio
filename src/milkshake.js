// A toon-shaded 3D milkshake for the hero: flat colours and ink outlines so it
// sits on the page like the doodles do. Drag to spin it; tap, Enter or "s" to
// shake it, which throws sprinkles. Three.js is passed in (lazy-loaded by main.js).

// Strawberry on the light page; chocolate, outlined like chalk, on the dark one.
const FLAVOURS = {
  strawberry: { cup: 0xf4a3ba, cream: 0xfffaf3 },
  coffee: { cup: 0xb98457, cream: 0xfff4e3 },
  chocolate: { cup: 0x8f5f47, cream: 0xd9c2ab },
};
const SHAKE_FOR = 1.2; // seconds a shake lasts

// Shake offset (radians) at time t for a shake that started at `start`:
// a quick decaying wobble, exactly 0 outside [start, start + SHAKE_FOR].
export function wobble(t, start) {
  const dt = t - start;
  if (!(dt >= 0) || dt > SHAKE_FOR) return 0;
  return 0.35 * Math.exp(-5 * dt) * Math.sin(dt * 28);
}

// One sprinkle a step further: gravity on y, moved by its velocity, a bit older.
export function sprinkleStep(s, dt) {
  const v = [s.v[0], s.v[1] - 9 * dt, s.v[2]];
  return { p: s.p.map((x, i) => x + s.v[i] * dt), v, life: s.life - dt };
}

// onLost: called if the browser drops the WebGL context; the scene has
// already removed itself so the drawn milkshake shows again.
export async function mountMilkshake(container, { THREE, reducedMotion = false, dark = false, drink = 'shake', onLost = () => {}, onTap = () => {} }) {
  const canvas = document.createElement('canvas');
  canvas.className = 'shake-canvas';
  canvas.setAttribute('aria-hidden', 'true');
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(30, 3 / 4, 0.1, 50);
  camera.position.set(0, 1.1, 11.6);
  camera.lookAt(0, 0.6, 0);
  scene.add(new THREE.AmbientLight(0xffffff, 1.1));
  const sun = new THREE.DirectionalLight(0xffffff, 1.8);
  sun.position.set(3, 5, 6);
  scene.add(sun);

  // Three flat bands of light, like colouring with markers.
  const ramp = new THREE.DataTexture(new Uint8Array([110, 190, 255]), 3, 1, THREE.RedFormat);
  ramp.minFilter = ramp.magFilter = THREE.NearestFilter;
  ramp.needsUpdate = true;
  const toon = (color, extra = {}) => new THREE.MeshToonMaterial({ color, gradientMap: ramp, ...extra });
  const outlineMat = new THREE.MeshBasicMaterial({ color: 0x1f1a17, side: THREE.BackSide });
  const disposables = [ramp, outlineMat];

  const shake = new THREE.Group(); // wobbles when shaken
  const spin = new THREE.Group();  // turns with dragging and idles
  spin.add(shake);
  scene.add(spin);

  // A mesh plus a slightly larger back-face copy in ink: the outline.
  function part(geo, mat, { x = 0, y = 0, z = 0, rx = 0, rz = 0, line = 0.045 } = {}) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x, y, z);
    m.rotation.set(rx, 0, rz);
    const o = new THREE.Mesh(geo, outlineMat);
    o.scale.setScalar(1 + line);
    m.add(o);
    shake.add(m);
    disposables.push(geo, mat);
    return m;
  }

  // Cup: strawberry shake in a tapered glass, a pale rim band near the top.
  const cup = toon(FLAVOURS.strawberry.cup);
  part(new THREE.CylinderGeometry(1.05, 0.78, 2.7, 40), cup, { y: -0.35, line: 0.035 });
  part(new THREE.CylinderGeometry(1.07, 1.04, 0.22, 40), toon(0xfdf2f5), { y: 0.82, line: 0.05 });
  // Whipped cream: three soft rings and a dollop.
  const cream = toon(FLAVOURS.strawberry.cream);
  part(new THREE.TorusGeometry(0.88, 0.32, 16, 40), cream, { y: 1.12, rx: Math.PI / 2 });
  part(new THREE.TorusGeometry(0.62, 0.28, 16, 36), cream, { y: 1.5, rx: Math.PI / 2 });
  part(new THREE.SphereGeometry(0.42, 24, 16), cream, { y: 1.86 });
  // Cherry and stem.
  const stem = toon(0x6b4a3a);
  part(new THREE.SphereGeometry(0.24, 20, 14), toon(0xd8435e), { x: 0.05, y: 2.34, line: 0.08 });
  part(new THREE.CylinderGeometry(0.025, 0.025, 0.42, 6), stem, { x: 0.16, y: 2.68, rz: -0.45, line: 0.4 });
  // Striped straw, leaning out of the cream.
  const stripes = document.createElement('canvas');
  stripes.width = 8; stripes.height = 64;
  const g = stripes.getContext('2d');
  for (let i = 0; i < 8; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#e9789a'; g.fillRect(0, i * 8, 8, 8); }
  const strawTex = new THREE.CanvasTexture(stripes);
  strawTex.colorSpace = THREE.SRGBColorSpace;
  disposables.push(strawTex);
  part(new THREE.CylinderGeometry(0.1, 0.1, 2.6, 16), toon(0xffffff, { map: strawTex }), { x: 0.55, y: 2.0, rz: -0.38, line: 0.12 });

  // Sprinkles: one instanced mesh, coloured per sprinkle, hidden until a shake.
  const N = 40;
  const sprinkleGeo = new THREE.CapsuleGeometry(0.055, 0.22, 4, 8);
  const sprinkleMat = toon(0xffffff);
  const sprinkles = new THREE.InstancedMesh(sprinkleGeo, sprinkleMat, N);
  const palette = [0xe9789a, 0x9fd8c2, 0x6b4a3a, 0xf2c14e].map((c) => new THREE.Color(c));
  const dummy = new THREE.Object3D();
  let flying = [];
  for (let i = 0; i < N; i++) {
    sprinkles.setColorAt(i, palette[i % palette.length]);
    dummy.scale.setScalar(0); dummy.updateMatrix();
    sprinkles.setMatrixAt(i, dummy.matrix);
  }
  scene.add(sprinkles);
  disposables.push(sprinkleGeo, sprinkleMat);

  container.prepend(canvas);
  container.classList.add('has-3d');

  // ---------- Size ----------
  function resize() {
    const w = container.clientWidth, h = container.clientHeight;
    if (!w || !h) return;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    wake();
  }
  const ro = new ResizeObserver(resize);
  ro.observe(container);

  // ---------- Motion ----------
  const clock = () => performance.now() / 1000;
  let disposed = false;
  let shakeStart = -10, angle = -0.5, dragging = false, last = clock(), raf = 0, onScreen = true;

  // Reduced motion: one small, short wobble and no sprinkles.
  const GENTLE = 0.45;
  const shakeFor = reducedMotion ? GENTLE : SHAKE_FOR;
  function level() {
    const dt = clock() - shakeStart;
    return dt >= 0 && dt < shakeFor ? Math.exp(-3 * dt) : 0;
  }
  function wobbleNow(t) {
    if (!reducedMotion) return wobble(t, shakeStart);
    const dt = t - shakeStart;
    return dt >= 0 && dt < GENTLE ? 0.08 * Math.sin((dt / GENTLE) * Math.PI * 2) : 0;
  }

  function doShake(withSprinkles = true) {
    shakeStart = clock();
    if (withSprinkles && !reducedMotion && onScreen) {
      flying = Array.from({ length: N }, () => ({
        p: [(Math.random() - 0.5) * 0.6, 2.1, (Math.random() - 0.5) * 0.6],
        v: [(Math.random() - 0.5) * 3.2, 2.5 + Math.random() * 2.5, (Math.random() - 0.5) * 3.2],
        life: SHAKE_FOR,
        r: [Math.random() * 3, Math.random() * 3],
      }));
    }
    wake();
  }

  function frame() {
    raf = 0;
    const now = clock(), dt = Math.min(0.05, now - last);
    last = now;
    if (!reducedMotion && !dragging) angle += dt * 0.35;
    spin.rotation.y = angle;
    spin.position.y = reducedMotion ? 0 : Math.sin(now * 1.6) * 0.06;
    const w = wobbleNow(now);
    shake.rotation.z = w;
    shake.rotation.x = w * 0.4;
    flying = flying.map((s) => ({ ...sprinkleStep(s, dt), r: s.r })).filter((s) => s.life > 0);
    for (let i = 0; i < N; i++) {
      const s = flying[i];
      if (s) { dummy.position.fromArray(s.p); dummy.rotation.set(s.r[0], s.r[1], now * 4); dummy.scale.setScalar(Math.min(1, s.life * 3)); }
      else dummy.scale.setScalar(0);
      dummy.updateMatrix();
      sprinkles.setMatrixAt(i, dummy.matrix);
    }
    sprinkles.instanceMatrix.needsUpdate = true;
    renderer.render(scene, camera);
    // Keep going while something moves; otherwise sleep until woken.
    if (onScreen && !document.hidden && (!reducedMotion || dragging || level() > 0 || flying.length)) wake();
  }
  function wake() { if (!raf && !disposed) raf = requestAnimationFrame(frame); }

  // Pause when scrolled away or the tab is hidden; a small wobble the first
  // time it comes back into view.
  let leftOnce = false, welcomed = false;
  const io = new IntersectionObserver(([e]) => {
    onScreen = e.isIntersecting;
    if (!onScreen) leftOnce = true;
    else { if (leftOnce && !welcomed && !reducedMotion) { welcomed = true; doShake(false); } wake(); }
  });
  io.observe(container);
  const onVis = () => { if (!document.hidden) wake(); };
  document.addEventListener('visibilitychange', onVis);

  // ---------- Input: drag to spin, tap to shake ----------
  let downX = 0, downY = 0, lastX = 0, moved = 0;
  canvas.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    dragging = true; downX = lastX = e.clientX; downY = e.clientY; moved = 0;
    canvas.setPointerCapture?.(e.pointerId);
    wake();
  });
  canvas.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    angle += (e.clientX - lastX) * 0.012;
    moved = Math.max(moved, Math.hypot(e.clientX - downX, e.clientY - downY));
    lastX = e.clientX;
    wake();
  });
  const end = () => { const tap = dragging && moved < 6; dragging = false; if (tap) { doShake(); onTap(); } };
  canvas.addEventListener('pointerup', end);
  canvas.addEventListener('pointercancel', () => { dragging = false; });

  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    api.dispose();
    onLost();
  });

  // Coffee in the morning, chocolate late at night, and by day strawberry in
  // light mode or chocolate in dark. The outline always suits the mode.
  let flavour;
  function repaint() {
    flavour = drink === 'coffee' ? 'coffee' : drink === 'chocolate' || dark ? 'chocolate' : 'strawberry';
    const f = FLAVOURS[flavour];
    cup.color.set(f.cup); cream.color.set(f.cream);
    outlineMat.color.set(dark ? 0xf6efe6 : 0x1f1a17); stem.color.set(dark ? 0xb98a6f : 0x6b4a3a);
    wake();
  }
  const setDark = (on) => { dark = on; repaint(); };
  const setDrink = (d) => { if (d !== drink) { drink = d; repaint(); } };

  repaint();
  resize();
  frame();

  const api = {
    shake: () => doShake(),
    level,
    sprinkles: () => flying.length,
    flavour: () => flavour,
    setDark, setDrink,
    dispose() {
      if (disposed) return;
      disposed = true;
      cancelAnimationFrame(raf);
      ro.disconnect(); io.disconnect();
      document.removeEventListener('visibilitychange', onVis);
      for (const d of disposables) d.dispose();
      renderer.dispose();
      canvas.remove();
      container.classList.remove('has-3d');
    },
  };
  return api;
}

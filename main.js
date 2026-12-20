/* KAOS HUB — retro tech canvas. Zero dependencies. */
(() => {
  "use strict";

  const Y = "255,222,0";
  const W_ = "235,228,200";
  const GLYPHS = "01KAOS<>/#*+=:%$".split("");
  const TAU = Math.PI * 2;

  const canvas = document.getElementById("scene");
  const ctx = canvas.getContext("2d", { alpha: false });
  const mqReduce = matchMedia("(prefers-reduced-motion: reduce)");
  let reduce = mqReduce.matches;

  let W = 0, H = 0, DPR = 1, cx = 0, cy = 0, R = 0, small = false;
  let grid = null, mark = null, markSize = 0;
  let disk = [], dust = [];
  let fontReady = false;

  // pointer: (px,py) css pixels, (nx,ny) smoothed -1..1
  const P = { px: -1e4, py: -1e4, tx: 0, ty: 0, nx: 0, ny: 0, inside: false, energy: 0 };

  const rings = [
    { k: 1.30, pitch: 0.34, rot: -0.38, speed: 0.00011, spacing: 7, gaps: [], sats: [0.1], label: "SAT-01" },
    { k: 1.66, pitch: 0.46, rot: 0.22, speed: -0.00007, spacing: 9, gaps: [[0.06, 0.13], [0.55, 0.62]], sats: [0.42, 0.9], label: "SAT-02" },
    { k: 2.12, pitch: 0.28, rot: -0.12, speed: 0.000045, spacing: 11, gaps: [[0.30, 0.34]], sats: [0.7], label: "SAT-03", ticks: true },
  ];

  const logo = new Image();
  logo.decoding = "async";
  logo.src = "/assets/kaos-mark.png";

  const rand = (a, b) => a + Math.random() * (b - a);
  const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

  /* ---------- build ---------- */
  function resize() {
    DPR = Math.min(window.devicePixelRatio || 1, 2);
    W = canvas.clientWidth || innerWidth;
    H = canvas.clientHeight || innerHeight;
    canvas.width = Math.round(W * DPR);
    canvas.height = Math.round(H * DPR);
    ctx.setTransform(DPR, 0, 0, DPR, 0, 0);
    ctx.imageSmoothingEnabled = true;
    small = Math.min(W, H) < 640;
    cx = W / 2;
    cy = H / 2;
    R = Math.min(W, H) * (W < H ? 0.31 : 0.215);
    buildGrid();
    buildMark();
    seed();
    if (reduce) draw(performance.now(), 0);
  }

  function buildGrid() {
    const pad = 40, step = small ? 20 : 24;
    grid = document.createElement("canvas");
    grid.width = Math.round((W + pad * 2) * DPR);
    grid.height = Math.round((H + pad * 2) * DPR);
    const g = grid.getContext("2d");
    g.scale(DPR, DPR);
    const ox = (cx + pad) % step, oy = (cy + pad) % step;
    for (let x = ox, i = 0; x < W + pad * 2; x += step, i++) {
      for (let y = oy, j = 0; y < H + pad * 2; y += step, j++) {
        const major = Math.round((x - cx - pad) / step) % 4 === 0 && Math.round((y - cy - pad) / step) % 4 === 0;
        g.fillStyle = `rgba(${Y},${major ? 0.16 : 0.055})`;
        if (major) { g.fillRect(x - 2, y, 5, 1); g.fillRect(x, y - 2, 1, 5); }
        else g.fillRect(x, y, 1, 1);
      }
    }
  }

  function buildMark() {
    if (!logo.complete || !logo.naturalWidth || R <= 0) return;
    markSize = R * 2;
    const glow = R * 0.22;
    const s = markSize + glow * 4;
    mark = document.createElement("canvas");
    mark.width = Math.round(s * DPR);
    mark.height = Math.round(s * DPR);
    const m = mark.getContext("2d");
    m.scale(DPR, DPR);
    const o = (s - markSize) / 2;
    m.shadowColor = "rgba(255,222,0,0.55)";
    m.shadowBlur = glow * DPR;
    m.drawImage(logo, o, o, markSize, markSize);
    m.shadowBlur = 0;
    m.drawImage(logo, o, o, markSize, markSize);
    mark._s = s;
  }

  function seed() {
    const area = W * H;
    const nDisk = Math.round(clamp(area / 7000, 70, small ? 140 : 280));
    const nDust = Math.round(clamp(area / 16000, 30, small ? 60 : 120));
    const maxR = Math.hypot(W, H) * 0.62;
    disk = Array.from({ length: nDisk }, () => {
      const r = R * 1.05 + Math.pow(Math.random(), 1.6) * (maxR - R);
      return {
        a: rand(0, TAU), r,
        w: (0.00006 + 0.00022 * (R / r)) * (Math.random() < 0.85 ? 1 : -1),
        s: Math.random() < 0.12 ? 3 : Math.random() < 0.45 ? 2 : 1,
        c: Math.random() < 0.72 ? Y : W_,
        al: rand(0.25, 0.9),
        g: GLYPHS[(Math.random() * GLYPHS.length) | 0],
        ox: 0, oy: 0, x: 0, y: 0, front: true,
      };
    });
    dust = Array.from({ length: nDust }, () => ({
      x: rand(0, W), y: rand(0, H),
      vy: -rand(0.004, 0.018), vx: rand(-0.004, 0.004),
      s: Math.random() < 0.2 ? 2 : 1, al: rand(0.08, 0.35), ox: 0, oy: 0,
      g: GLYPHS[(Math.random() * GLYPHS.length) | 0],
    }));
  }

  /* ---------- geometry ---------- */
  // global tilt follows the pointer
  const tilt = () => ({ pitch: P.ny * 0.16, rot: P.nx * 0.18 });

  function ringPoint(ring, t, T) {
    const r = ring.k * R;
    const p = clamp(ring.pitch + T.pitch, 0.08, 0.95);
    const ex = Math.cos(t) * r, ey = Math.sin(t) * r * p;
    const a = ring.rot + T.rot, ca = Math.cos(a), sa = Math.sin(a);
    return { x: cx + ex * ca - ey * sa, y: cy + ex * sa + ey * ca, z: Math.sin(t) };
  }

  function inGap(ring, u) {
    for (const [a, b] of ring.gaps) if (u >= a && u <= b) return true;
    return false;
  }

  /* ---------- draw passes ---------- */
  function drawRings(time, front, T) {
    for (const ring of rings) {
      const r = ring.k * R;
      const n = Math.max(40, Math.round((TAU * r) / ring.spacing));
      const phase = time * ring.speed;
      for (let i = 0; i < n; i++) {
        const u = i / n;
        if (inGap(ring, u)) continue;
        const t = u * TAU + phase;
        const pt = ringPoint(ring, t, T);
        if ((pt.z >= 0) !== front) continue;
        const al = front ? 0.24 + 0.4 * pt.z : 0.07 + 0.07 * (1 + pt.z);
        ctx.fillStyle = `rgba(${Y},${al})`;
        ctx.fillRect(pt.x | 0, pt.y | 0, 2, 2);
      }

      if (ring.ticks && front && fontReady) {
        ctx.font = `${small ? 12 : 14}px VT323, monospace`;
        ctx.textAlign = "center";
        for (let d = 0; d < 360; d += 45) {
          const pt = ringPoint(ring, (d / 360) * TAU + phase, T);
          ctx.fillStyle = `rgba(${Y},${0.14 + 0.2 * Math.max(0, pt.z)})`;
          ctx.fillText(String(d).padStart(3, "0") + "°", pt.x, pt.y - 6);
        }
      }

      // satellites with pixel trails
      for (let si = 0; si < ring.sats.length; si++) {
        const base = ring.sats[si] * TAU + time * ring.speed * 7;
        const head = ringPoint(ring, base, T);
        if ((head.z >= 0) !== front) continue;
        const dir = Math.sign(ring.speed) || 1;
        for (let k = 14; k >= 1; k--) {
          const p = ringPoint(ring, base - dir * k * 0.018, T);
          ctx.fillStyle = `rgba(${Y},${(0.5 * (1 - k / 15)) * (front ? 1 : 0.45)})`;
          ctx.fillRect(p.x | 0, p.y | 0, 2, 2);
        }
        const sz = front ? 5 : 3;
        ctx.fillStyle = `rgba(${Y},${front ? 1 : 0.5})`;
        ctx.fillRect((head.x - sz / 2) | 0, (head.y - sz / 2) | 0, sz, sz);
        if (front && fontReady) {
          ctx.font = `${small ? 12 : 14}px VT323, monospace`;
          ctx.textAlign = "left";
          ctx.fillStyle = `rgba(${Y},0.55)`;
          const lbl = si ? ring.label.replace(/\d+$/, (m) => String(+m + 2).padStart(2, "0")) : ring.label;
          ctx.fillText(lbl, head.x + 8, head.y - 6);
          ctx.fillStyle = `rgba(${Y},0.3)`;
          ctx.fillRect((head.x + 3) | 0, (head.y - 3) | 0, 5, 1);
        }
      }
    }
  }

  function updateDisk(dt, T) {
    const rr = small ? 90 : 140;
    const pa = clamp(0.62 + T.pitch, 0.3, 0.95);
    const a0 = -0.3 + T.rot, ca = Math.cos(a0), sa = Math.sin(a0);
    for (const p of disk) {
      p.a += p.w * dt;
      const ex = Math.cos(p.a) * p.r, ey = Math.sin(p.a) * p.r * pa;
      let x = cx + ex * ca - ey * sa, y = cy + ex * sa + ey * ca;
      pushFromPointer(p, x, y, rr, dt);
      p.x = x + p.ox; p.y = y + p.oy;
      p.front = Math.sin(p.a) >= 0;
    }
    for (const d of dust) {
      d.x += d.vx * dt; d.y += d.vy * dt;
      if (d.y < -10) { d.y = H + 10; d.x = rand(0, W); }
      if (d.x < -10) d.x = W + 10; else if (d.x > W + 10) d.x = -10;
      pushFromPointer(d, d.x, d.y, rr, dt);
    }
  }

  function pushFromPointer(p, x, y, rr, dt) {
    const dx = x + p.ox - P.px, dy = y + p.oy - P.py;
    const d2 = dx * dx + dy * dy;
    if (d2 < rr * rr && d2 > 0.01) {
      const d = Math.sqrt(d2), f = (1 - d / rr) * 0.9 * (dt / 16);
      p.ox += (dx / d) * f * 6;
      p.oy += (dy / d) * f * 6;
    }
    const k = Math.pow(0.93, dt / 16);
    p.ox *= k; p.oy *= k;
  }

  function near(x, y) {
    const dx = x - P.px, dy = y - P.py;
    return dx * dx + dy * dy < (small ? 70 : 110) ** 2;
  }

  function drawDisk(front) {
    ctx.textAlign = "center";
    ctx.font = "13px VT323, monospace";
    for (const p of disk) {
      if (p.front !== front) continue;
      const al = p.al * (front ? 1 : 0.4);
      if (fontReady && near(p.x, p.y)) {
        ctx.fillStyle = `rgba(${Y},${Math.min(1, al + 0.3)})`;
        ctx.fillText(p.g, p.x, p.y);
      } else {
        ctx.fillStyle = `rgba(${p.c},${al})`;
        ctx.fillRect(p.x | 0, p.y | 0, p.s, p.s);
      }
    }
  }

  function drawDust() {
    ctx.textAlign = "center";
    ctx.font = "13px VT323, monospace";
    for (const d of dust) {
      const x = d.x + d.ox, y = d.y + d.oy;
      if (fontReady && near(x, y)) {
        ctx.fillStyle = `rgba(${Y},${d.al + 0.35})`;
        ctx.fillText(d.g, x, y);
      } else {
        ctx.fillStyle = `rgba(${W_},${d.al})`;
        ctx.fillRect(x | 0, y | 0, d.s, d.s);
      }
    }
  }

  let glitchAt = performance.now() + rand(4000, 7000), glitchSeed = 0;

  function drawMark(time) {
    if (!mark) return;
    const s = mark._s;
    const fx = -P.nx * R * 0.05;
    const fy = -P.ny * R * 0.05 + (reduce ? 0 : Math.sin(time * 0.0011) * 2.5);
    const x = cx - s / 2 + fx, y = cy - s / 2 + fy;

    const g = !reduce && time >= glitchAt && time < glitchAt + 170;
    if (!reduce && time > glitchAt + 170) { glitchAt = time + rand(6000, 12000); glitchSeed = Math.random() * 1000; }

    if (!g) { ctx.drawImage(mark, x, y, s, s); return; }

    // horizontal slice displacement — terminal signal hiccup
    const slices = 14, sh = s / slices, sw = mark.width, shp = mark.height / slices;
    for (let i = 0; i < slices; i++) {
      const n = Math.sin(glitchSeed + i * 12.9898) * 43758.5453;
      const jitter = (n - Math.floor(n)) < 0.3 ? ((n * 7) % 1) * R * 0.12 - R * 0.06 : 0;
      ctx.drawImage(mark, 0, i * shp, sw, shp, x + jitter, y + i * sh, s, sh);
    }
    ctx.globalAlpha = 0.18;
    ctx.drawImage(mark, x + R * 0.03, y, s, s);
    ctx.globalAlpha = 1;
  }

  function drawPointer() {
    if (!P.inside) return;
    const x = P.px | 0, y = P.py | 0;
    ctx.fillStyle = `rgba(${Y},0.06)`;
    ctx.fillRect(0, y, W, 1);
    ctx.fillRect(x, 0, 1, H);
    ctx.fillStyle = `rgba(${Y},0.7)`;
    const b = 9, l = 4;
    ctx.fillRect(x - b, y - b, l, 1); ctx.fillRect(x - b, y - b, 1, l);
    ctx.fillRect(x + b - l + 1, y - b, l, 1); ctx.fillRect(x + b, y - b, 1, l);
    ctx.fillRect(x - b, y + b, l, 1); ctx.fillRect(x - b, y + b - l + 1, 1, l);
    ctx.fillRect(x + b - l + 1, y + b, l, 1); ctx.fillRect(x + b, y + b - l + 1, 1, l);
  }

  function draw(time, dt) {
    P.nx += (P.tx - P.nx) * Math.min(1, dt * 0.004);
    P.ny += (P.ty - P.ny) * Math.min(1, dt * 0.004);
    const T = tilt();

    ctx.fillStyle = "#050505";
    ctx.fillRect(0, 0, W, H);
    if (grid) ctx.drawImage(grid, -40 + P.nx * 10, -40 + P.ny * 10, W + 80, H + 80);

    updateDisk(dt, T);
    drawDust();
    drawDisk(false);
    drawRings(time, false, T);
    drawMark(time);
    drawRings(time, true, T);
    drawDisk(true);
    drawPointer();
  }

  /* ---------- loop / lifecycle ---------- */
  let raf = 0, last = 0, running = false;
  function loop(t) {
    raf = requestAnimationFrame(loop);
    const dt = last ? Math.min(48, t - last) : 16;
    last = t;
    draw(t, dt);
  }
  function start() {
    if (running || reduce || document.hidden) return;
    running = true; last = 0;
    raf = requestAnimationFrame(loop);
  }
  function stop() { running = false; cancelAnimationFrame(raf); }
  function still() { stop(); P.nx = P.tx; P.ny = P.ty; draw(performance.now(), 0); }

  document.addEventListener("visibilitychange", () => (document.hidden ? stop() : start()));
  mqReduce.addEventListener?.("change", (e) => { reduce = e.matches; reduce ? still() : start(); });

  let rz = 0;
  addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(resize, 120); });

  /* ---------- pointer ---------- */
  const coords = document.getElementById("coords");
  let coordsQueued = false;
  function onMove(e) {
    P.px = e.clientX; P.py = e.clientY; P.inside = e.pointerType !== "touch";
    P.tx = clamp((e.clientX - cx) / (W / 2), -1, 1);
    P.ty = clamp((e.clientY - cy) / (H / 2), -1, 1);
    if (!coordsQueued) {
      coordsQueued = true;
      requestAnimationFrame(() => {
        coordsQueued = false;
        coords.textContent = `X ${String(Math.round(P.px)).padStart(4, "0")} · Y ${String(Math.round(P.py)).padStart(4, "0")}`;
      });
    }
    if (reduce) still();
  }
  addEventListener("pointermove", onMove, { passive: true });
  addEventListener("pointerdown", onMove, { passive: true });
  const leave = () => { P.inside = false; P.px = P.py = -1e4; P.tx = P.ty = 0; if (reduce) still(); };
  document.documentElement.addEventListener("pointerleave", leave);
  addEventListener("pointerup", (e) => { if (e.pointerType === "touch") { P.px = P.py = -1e4; } }, { passive: true });
  addEventListener("blur", leave);

  /* ---------- HUD ---------- */
  const clock = document.getElementById("clock");
  const tz = document.getElementById("tz");
  try {
    const part = new Intl.DateTimeFormat("pt-BR", { timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName");
    if (part) tz.textContent = part.value;
  } catch (_) { /* keep UTC label */ }
  const pad2 = (n) => String(n).padStart(2, "0");
  function tick() {
    const d = new Date();
    clock.textContent = `${pad2(d.getDate())}.${pad2(d.getMonth() + 1)}.${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`;
  }
  tick();
  setInterval(tick, 1000);

  const logEl = document.getElementById("log");
  const lines = [
    "> kaos.hub :: boot",
    "> canvas ........ ok",
    "> órbitas[03] ... sync",
    "> sinal ......... estável",
  ];
  if (reduce) logEl.textContent = lines.join("\n");
  else {
    let li = 0, ci = 0;
    (function type() {
      if (li >= lines.length) return;
      ci++;
      logEl.textContent = lines.slice(0, li).concat(lines[li].slice(0, ci)).join("\n");
      if (ci >= lines[li].length) { li++; ci = 0; setTimeout(type, 260); }
      else setTimeout(type, 28);
    })();
  }

  /* ---------- boot ---------- */
  resize();
  const onLogo = () => { buildMark(); if (reduce) still(); };
  if (logo.complete) onLogo(); else logo.addEventListener("load", onLogo);
  if (document.fonts && document.fonts.load) {
    document.fonts.load("14px VT323").then(() => { fontReady = true; if (reduce) still(); }, () => {});
  } else fontReady = true;

  start();
})();

/* Drawings on a table.
   Each sheet is a deformable paper mesh while it is held or moving (position-based dynamics, drawn on two canvases: one under the table, one above).
   - It lies on a wooden table. Past the table's edge it drapes, bends over the edge and slides off.
   - A sheet that falls to the floor is carried back to the table by a "magic scroll" flight (it curls, glides and uncurls).
   - A sheet that has been flipped stays flipped (its back is shown) until you flip it again. */
(() => {
  const desk = document.getElementById("artDraw");
  const ART = window.ART;
  if (!desk || !ART || !ART.drawing || !ART.drawing.length) return;

  const DEG = Math.PI / 180, TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const rand = (i) => { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; return s - Math.floor(s); }; // stable "random": same layout every load
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const smooth = (t) => t * t * (3 - 2 * t);
  const thumb = (id, w) => `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches; // reduced motion: sheets stay rigid and never fall
  const drawings = ART.drawing.map(([id, w, h, crop]) => ({ id, w, h, crop }));

  /* ---- DOM: the table, the sheets, and two layers for sheets that are in motion ---- */
  const imgHtml = (it) => `<img src="${thumb(it.id, 640)}" width="${it.w}" height="${it.h}" alt="" loading="lazy" decoding="async" draggable="false"${it.crop ? ` style="position:absolute;max-width:none;width:${it.crop}%;height:${it.crop}%;left:-${(it.crop - 100) / 2}%;top:-${(it.crop - 100) / 2}%"` : ""}>`;
  desk.innerHTML = `<div class="table" aria-hidden="true"></div>` + drawings.map((it, i) =>
    `<figure class="paper" data-p="${i}" style="--ar:${it.w}/${it.h};--n:${Math.min(i, 20)}"><button class="art__btn" type="button" data-g="drawing" data-i="${i}" aria-label="Open drawing ${i + 1}">${imgHtml(it)}</button></figure>`).join("");
  const tableEl = desk.firstElementChild;
  // the wood texture is fetched only when the table is about to scroll into view
  const wood = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { tableEl.classList.add("has-wood"); wood.disconnect(); } }, { rootMargin: "1500px 0px" });
  wood.observe(tableEl);
  const cvF = Object.assign(document.createElement("canvas"), { className: "mesh mesh--floor" }); // sheets below the table top: the table hides them
  const cvT = Object.assign(document.createElement("canvas"), { className: "mesh" });              // everything else
  const fxEl = Object.assign(document.createElement("div"), { className: "mesh" });                // glow and sparks of the magic return
  [cvF, cvT, fxEl].forEach((e) => e.setAttribute("aria-hidden", "true"));
  const ctxF = cvF.getContext("2d"), ctxT = cvT.getContext("2d");
  desk.append(cvF, cvT, fxEl);
  let dpr = 1, dirty = false;

  const papers = [...desk.querySelectorAll(".paper")].map((el, i) => ({
    el, i, ratio: drawings[i].h / drawings[i].w, crop: drawings[i].crop,
    x: 0, y: 0, rot: 0, flip: false, w: 0, h: 0, tx: 0, ty: 0, sk: 0, // rot in degrees; flip = lying back-side up
    gx: 0, gy: 0, cvx: 0, cvy: 0, held: false, moving: false, mesh: null, zi: 0,
  }));

  papers.forEach((q, i) => { q.zi = 4 + i; q.el.style.zIndex = q.zi; }); // stacking order: later sheets start on top

  /* ---- Geometry ---- */
  const H = 720;          // the table is this high above the floor
  let deskW = 0, deskH = 0, zTop = 4 + papers.length, running = false, lastT = 0;
  let tb = { x0: 0, y0: 0, x1: 0, y1: 0 }; // the table top, in desk coordinates
  const onTable = (x, y) => x >= tb.x0 && x <= tb.x1 && y >= tb.y0 && y <= tb.y1;

  function paint(p) { // a sheet lying still is a plain element; a flipped one shows its blank back
    p.el.style.transform = `translate3d(${p.x.toFixed(1)}px,${p.y.toFixed(1)}px,0) perspective(900px) rotateX(${p.tx.toFixed(2)}deg) rotateY(${p.ty.toFixed(2)}deg) rotateZ(${p.rot.toFixed(2)}deg) skewX(${p.sk.toFixed(2)}deg) scale(${p.held ? 1.06 : 1})${p.flip ? " scaleX(-1)" : ""}`;
    p.el.classList.toggle("is-back", p.flip);
  }

  function layoutDesk() {
    const W = desk.clientWidth;
    if (!W || Math.abs(W - deskW) < 30) return;
    papers.forEach((q) => { if (q.mesh) finishMesh(q); });
    deskW = W;
    dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const narrow = W < 700;
    const mL = narrow ? 12 : clamp(W * 0.13, 80, 190), mT = narrow ? 14 : 44, mB = narrow ? 64 : 130; // the floor around the table
    const TW = W - 2 * mL, pad = narrow ? 12 : 22, areaW = TW - 2 * pad;
    const bw = clamp(areaW * 0.15, 108, 190);
    const cols = Math.max(2, Math.floor(areaW / (bw * 0.84)));
    const colStep = (areaW - bw) / (cols - 1), rowStep = bw * 1.04, rows = Math.ceil(papers.length / cols);
    const tableH = pad * 2 + (rows - 1) * rowStep + bw * 1.42;
    deskH = mT + tableH + mB;
    tb = { x0: mL, y0: mT, x1: mL + TW, y1: mT + tableH };
    desk.style.height = `${deskH}px`;
    desk.style.setProperty("--tcy", `${(tb.y0 + tb.y1) / 2}px`); // the table's centre line: the section locks with it in the middle of the screen
    [cvF, cvT].forEach((cv) => { cv.width = Math.ceil(deskW * dpr); cv.height = Math.ceil(deskH * dpr); cv.style.width = `${deskW}px`; cv.style.height = `${deskH}px`; });
    Object.assign(tableEl.style, { left: `${tb.x0}px`, top: `${tb.y0}px`, width: `${TW}px`, height: `${tableH}px` });
    papers.forEach((p, i) => {
      const r = Math.floor(i / cols), c = i % cols;
      p.w = bw; p.h = bw * p.ratio; p.el.style.width = `${bw}px`;
      p.x = clamp(tb.x0 + pad + c * colStep + (r % 2 ? colStep * 0.5 : 0) + (rand(i) - 0.5) * bw * 0.28, tb.x0 + 4, tb.x1 - bw - 4);
      p.y = clamp(tb.y0 + pad + r * rowStep + (rand(i + 40) - 0.5) * rowStep * 0.28, tb.y0 + 4, tb.y1 - p.h - 4);
      p.rot = (rand(i + 90) - 0.5) * 15; p.flip = false; p.tx = p.ty = p.sk = 0;
      paint(p);
    });
  }

  function wake() { if (!running) { running = true; lastT = performance.now(); requestAnimationFrame(tick); } }

  /* ---- The paper mesh ------------------------------------------------------------------------------
     Position-based dynamics: links resist stretching (paper does not stretch), "bending" links and a smoothing pass keep
     curves long and flowing, gravity pulls the sheet down onto whatever is below it (the table, or the floor beyond the
     edge), and friction makes the part you are not holding drag behind. */
  const LIGHT = (() => { const l = [-0.5, -0.6, 0.62], n = Math.sqrt(l[0] * l[0] + l[1] * l[1] + l[2] * l[2]); return l.map((v) => v / n); })();
  const LIFT = 84, BEND = 0.22, MAX_AWAKE = 6;
  const fxPool = [];
  const PERSP = 1100; // how strongly depth shrinks things; each sheet projects from its own origin (where it was last held)
  const sprite = document.createElement("canvas"); // one soft shadow sprite, stamped under every sheet
  sprite.width = sprite.height = 96;
  { const g = sprite.getContext("2d"), gr = g.createRadialGradient(48, 48, 0, 48, 48, 48); gr.addColorStop(0, "rgba(8,4,2,.62)"); gr.addColorStop(0.62, "rgba(8,4,2,.34)"); gr.addColorStop(1, "rgba(8,4,2,0)"); g.fillStyle = gr; g.fillRect(0, 0, 96, 96); }
  const TONES = [];
  for (let q = -40; q <= 40; q++) { const d = q / 80; TONES.push(d < 0 ? `rgb(17 18 20 / ${clamp(-d * 1.1, 0, 0.3).toFixed(3)})` : `rgb(255 255 255 / ${clamp(d * 0.8, 0, 0.1).toFixed(3)})`); }

  function makeGrab(m, u, v, gx, gy) { // your hand squeezes a patch: nearby points are held too, less firmly the further they are
    const { nx, ny, X, Y } = m, R = 1.3, grab = [];
    for (let j = Math.max(0, Math.floor(v - R)); j <= Math.min(ny - 1, Math.ceil(v + R)); j++) {
      for (let i = Math.max(0, Math.floor(u - R)); i <= Math.min(nx - 1, Math.ceil(u + R)); i++) {
        const dd = Math.hypot(i - u, j - v);
        if (dd > R) continue;
        const k = j * nx + i;
        grab.push({ k, ox: X[k] - gx, oy: Y[k] - gy, w: 1 - dd / (R + 0.6) });
      }
    }
    return grab;
  }

  function startMesh(p, gx, gy) {
    const nx = 9, ny = clamp(Math.round(9 * p.ratio), 6, 13), n = nx * ny, du = p.w / (nx - 1), dv = p.h / (ny - 1);
    const a = p.rot * DEG, cs = Math.cos(a), sn = Math.sin(a), cx = p.x + p.w / 2, cy = p.y + p.h / 2, sg = p.flip ? -1 : 1;
    const X = new Float32Array(n), Y = new Float32Array(n), Z = new Float32Array(n);
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { // a flipped sheet is the mirror image of an upright one
      const lx = sg * (i * du - p.w / 2), ly = j * dv - p.h / 2, k = j * nx + i;
      X[k] = cx + cs * lx - sn * ly; Y[k] = cy + sn * lx + cs * ly;
    }
    const gvx = gx - cx, gvy = gy - cy;
    let rx = cs * gvx + sn * gvy; const ry = -sn * gvx + cs * gvy; if (p.flip) rx = -rx; // where you grabbed, in the drawing's own frame
    const u = clamp((p.w / 2 + rx) / du, 0, nx - 1.001), v = clamp((p.h / 2 + ry) / dv, 0, ny - 1.001);
    const m = { nx, ny, du, dv, X, Y, Z, PX: X.slice(), PY: Y.slice(), PZ: Z.slice(), U: new Uint8Array(n), grab: null, idle: 0, still: 0, fallT: 0, lift: 0, ox: gx, oy: gy, drawn: false, frame: 0, asleep: false, flight: null };
    m.grab = makeGrab(m, u, v, gx, gy);
    m.p = p; m.img = p.el.querySelector("img"); m.tone = new Uint8Array((nx - 1) * (ny - 1)).fill(40); m.shx = gx; m.shy = gy; m.shsc = 1; m.sho = 0; m.sang = 0; m.sl = 0;
    // only a few sheets stay awake at once: the oldest one that was let go is frozen where it is (no visible change)
    const awake = papers.filter((q) => q.mesh && q.moving && !q.held && !q.mesh.flight);
    if (awake.length >= MAX_AWAKE - 1) settleNow(awake[0]);
    p.mesh = m; m.cx = cx; m.cy = cy; m.lcx = cx; m.lcy = cy; m.zav = 0; m.vx = 0; m.vy = 0; m.pp = { cx, cy, th: p.rot, flip: p.flip };
    p.el.style.visibility = "hidden"; dirty = true;
  }

  function regrab(p, gx, gy) { // pick up a sheet that is already a mesh (draped over the edge, say) by the point nearest your pointer
    const m = p.mesh, { nx, ny, X, Y, Z } = m;
    let best = 0, bd = 1e9;
    for (let k = 0; k < nx * ny; k++) { const d = (X[k] - gx) * (X[k] - gx) + (Y[k] - gy) * (Y[k] - gy); if (d < bd) { bd = d; best = k; } }
    m.grab = makeGrab(m, best % nx, Math.floor(best / nx), gx, gy);
    // the projection origin moves to your hand; shift the sheet so that it does not visibly jump
    for (let k = 0; k < nx * ny; k++) {
      const f = PERSP / Math.max(300, PERSP - Z[k]), sx = m.ox + (X[k] - m.ox) * f, sy = m.oy + (Y[k] - m.oy) * f;
      const nX = gx + (sx - gx) / f, nY = gy + (sy - gy) / f;
      m.PX[k] += nX - X[k]; m.PY[k] += nY - Y[k]; X[k] = nX; Y[k] = nY;
    }
    m.ox = gx; m.oy = gy;
    m.lift = Z[best]; m.asleep = false; m.still = 0; m.fallT = 0;
  }

  const onFloor = (mt) => mt.zMax < -H * 0.8; // every point of the sheet is down at floor level (not on the table, not on another sheet, not merely hanging off the edge)

  function settleNow(p) { // too many sheets in motion: let the oldest one finish falling and settling right away (off screen time, no drawing)
    p.held = false;
    for (let i = 0; i < 90 && p.mesh && !p.mesh.flight; i++) stepMesh(p, 1 / 60, true);
    if (p.mesh && !p.mesh.flight) {
      const mt = metrics(p.mesh); render(p, mt);
      if (!calm && onFloor(mt)) startFlight(p); else sleepMesh(p);
    }
  }

  function sleepMesh(p) { // freeze a sheet in place (it keeps its shape and can be grabbed again)
    const m = p.mesh; if (!m || m.flight) return;
    m.PX.set(m.X); m.PY.set(m.Y); m.PZ.set(m.Z);
    m.asleep = true; p.moving = false;
  }

  function pose(m) { // where a mesh is, which way it points, and whether it lies back-side up
    const { nx, ny, X, Y } = m, n = nx * ny, mid = (ny >> 1) * nx, col = nx >> 1;
    let cx = 0, cy = 0;
    for (let k = 0; k < n; k++) { cx += X[k]; cy += Y[k]; }
    let rx = 0, ry = 0, cX = 0, cY = 0; // averaged over every row and column, so a crumpled sheet still reads correctly
    for (let j = 0; j < ny; j++) { rx += X[j * nx + nx - 1] - X[j * nx]; ry += Y[j * nx + nx - 1] - Y[j * nx]; }
    for (let i = 0; i < nx; i++) { cX += X[(ny - 1) * nx + i] - X[i]; cY += Y[(ny - 1) * nx + i] - Y[i]; }
    void mid; void col;
    const flip = rx * cY - ry * cX < 0; // the right-hand direction crossed with the down direction changes sign when it is turned over
    let th = Math.atan2(ry, rx) / DEG - (flip ? 180 : 0);
    th = ((th + 180) % 360 + 360) % 360 - 180;
    return { cx: cx / n, cy: cy / n, th, flip };
  }

  function finishMesh(p) { // the sheet has come to rest flat: turn it back into a plain element, keeping its angle and its flip
    const m = p.mesh; if (!m) return;
    const q = pose(m);
    p.x = clamp(q.cx - p.w / 2, 0, deskW - p.w); p.y = clamp(q.cy - p.h / 2, 0, deskH - p.h);
    p.rot = q.th; p.flip = q.flip;
    p.tx = p.ty = p.sk = 0; p.moving = false; p.mesh = null;
    if (m.fx) releaseFx(m.fx);
    p.land = null;
    for (const q of papers) if (q.mesh && q.mesh.asleep && overlap(p, q) > 0.03) { q.mesh.asleep = false; q.mesh.still = 0; q.moving = true; wake(); } // whatever rested on it must settle again
    p.el.style.visibility = ""; dirty = true; wake();
    paint(p);
  }

  /* ---- Drawing the mesh: one 3D matrix per tile, lit by its slope ---- */
  function metrics(m) {
    const { nx, ny, X, Y, Z, PX, PY } = m, n = nx * ny;
    const o = { maxV: 0, zMax: -1e9, zMin: 1e9, zAvg: 0, allOn: true, cx: 0, cy: 0 };
    for (let k = 0; k < n; k++) {
      const v = Math.abs(X[k] - PX[k]) + Math.abs(Y[k] - PY[k]);
      if (v > o.maxV) o.maxV = v;
      if (Z[k] > o.zMax) o.zMax = Z[k];
      if (Z[k] < o.zMin) o.zMin = Z[k];
      if (X[k] < tb.x0 - 8 || X[k] > tb.x1 + 8 || Y[k] < tb.y0 - 8 || Y[k] > tb.y1 + 8) o.allOn = false; // a corner a few pixels over the edge still counts as lying on the table
      o.cx += X[k]; o.cy += Y[k]; o.zAvg += Z[k];
    }
    o.cx /= n; o.cy /= n; o.zAvg /= n;
    return o;
  }

  function render(p, mt) { // work out where every point appears on screen, how each tile is lit, and the shadow; drawScene paints it
    const m = p.mesh, { nx, ny, X, Y, Z } = m;
    const cols = nx - 1, rowsT = ny - 1, doShade = (m.frame = m.frame + 1) % 2 === 1;
    const n = nx * ny, ox = m.ox, oy = m.oy, SX = m.SX || (m.SX = new Float32Array(n)), SY = m.SY || (m.SY = new Float32Array(n));
    for (let k = 0; k < n; k++) { // project every point: deeper points shrink toward the sheet's own origin
      const f = PERSP / Math.max(300, PERSP - Z[k]);
      SX[k] = ox + (X[k] - ox) * f; SY[k] = oy + (Y[k] - oy) * f;
    }
    if (doShade) { // lighting uses both diagonals, so all four corners count and one-sided ripple does not flicker
      const dArr = m.d || (m.d = new Float32Array(cols * rowsT)), sm = m.sm || (m.sm = new Float32Array(cols * rowsT));
      let t = 0;
      for (let b = 0; b < rowsT; b++) for (let a = 0; a < cols; a++, t++) {
        const k = b * nx + a;
        const d1x = X[k + nx + 1] - X[k], d1y = Y[k + nx + 1] - Y[k], d1z = Z[k + nx + 1] - Z[k];
        const d2x = X[k + nx] - X[k + 1], d2y = Y[k + nx] - Y[k + 1], d2z = Z[k + nx] - Z[k + 1];
        let lx = d1y * d2z - d1z * d2y, ly = d1z * d2x - d1x * d2z, lz = d1x * d2y - d1y * d2x;
        const ll = Math.sqrt(lx * lx + ly * ly + lz * lz) || 1; lx /= ll; ly /= ll; lz /= ll;
        if (lz < 0) { lx = -lx; ly = -ly; lz = -lz; } // the back of the sheet shows the same drawing, lit from the same side
        dArr[t] = lx * LIGHT[0] + ly * LIGHT[1] + lz * LIGHT[2] - LIGHT[2] - 0.32 * clamp(-Z[k] / H, 0, 1); // deeper = darker
      }
      for (let pass = 0; pass < 2; pass++) {
        for (let b = 0; b < rowsT; b++) for (let a = 0; a < cols; a++) {
          const t0 = b * cols + a; let sum = dArr[t0] * 2, wgt = 2;
          if (a > 0) { sum += dArr[t0 - 1]; wgt++; }
          if (a < cols - 1) { sum += dArr[t0 + 1]; wgt++; }
          if (b > 0) { sum += dArr[t0 - cols]; wgt++; }
          if (b < rowsT - 1) { sum += dArr[t0 + cols]; wgt++; }
          sm[t0] = sum / wgt;
        }
        dArr.set(sm);
      }
      for (let t0 = 0; t0 < dArr.length; t0++) m.tone[t0] = clamp(Math.round(dArr[t0] * 80), -40, 40) + 40;
    }
    // the shadow lies on whatever is below: the table, or the floor beyond its edge. Higher sheet: wider, fainter, further from it.
    const mid = (ny >> 1) * nx, gnd = mt.zAvg > -40 && onTable(mt.cx, mt.cy) ? 0 : -H, hgt = Math.max(0, mt.zAvg - gnd), fg = PERSP / Math.max(300, PERSP - gnd);
    m.sang = Math.atan2(Y[mid + nx - 1] - Y[mid], X[mid + nx - 1] - X[mid]); m.sl = gnd ? 1 : 0;
    m.shx = ox + (mt.cx + hgt * 0.14 - ox) * fg; m.shy = oy + (mt.cy + hgt * 0.3 - oy) * fg;
    m.shsc = (1 + hgt / 1000) * fg; m.sho = clamp(0.95 - hgt / 600, 0.12, 0.9); // a sheet in contact casts a tight dark shadow; a high one a wide faint one
    dirty = true;
  }

  const meshOrder = () => papers.filter((q) => q.mesh).sort((a, b) => a.zi - b.zi);

  function drawScene() { // paint every sheet that is a mesh: shadows first, then the tiles, each onto the layer it belongs to
    for (const [ctx, cv] of [[ctxF, cvF], [ctxT, cvT]]) { ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.clearRect(0, 0, cv.width, cv.height); }
    const list = meshOrder();
    for (const q of list) {
      const m = q.mesh, ctx = m.sl ? ctxF : ctxT, c = Math.cos(m.sang) * m.shsc * dpr, s = Math.sin(m.sang) * m.shsc * dpr;
      ctx.setTransform(c, s, -s, c, m.shx * dpr, m.shy * dpr); ctx.globalAlpha = m.sho;
      ctx.drawImage(sprite, -q.w * 0.62, -q.h * 0.62, q.w * 1.24, q.h * 1.24);
    }
    ctxF.globalAlpha = ctxT.globalAlpha = 1;
    for (const q of list) {
      const m = q.mesh, { nx, ny, du, dv, SX, SY, Z, img, tone } = m, ready = img.complete && img.naturalWidth > 0;
      const cr = (q.crop || 100) / 100, nw = ready ? img.naturalWidth : 1, nh = ready ? img.naturalHeight : 1;
      const kx = nw / cr / q.w, ky = nh / cr / q.h, x0 = (nw - nw / cr) / 2, y0 = (nh - nh / cr) / 2, bl = 0.7; // bl: tiles overlap a little so no hairline seams show
      let t = 0;
      for (let b = 0; b < ny - 1; b++) for (let a = 0; a < nx - 1; a++, t++) {
        const k = b * nx + a, ctx = (Z[k] + Z[k + nx + 1]) < -16 ? ctxF : ctxT; // below the table top: drawn beneath the table
        const ax = (SX[k + 1] - SX[k]) / du, ay = (SY[k + 1] - SY[k]) / du, bx = (SX[k + nx] - SX[k]) / dv, by = (SY[k + nx] - SY[k]) / dv;
        const lx = a * du, ly = b * dv;
        ctx.setTransform(ax * dpr, ay * dpr, bx * dpr, by * dpr, (SX[k] - lx * ax - ly * bx) * dpr, (SY[k] - lx * ay - ly * by) * dpr);
        if (ready) ctx.drawImage(img, x0 + lx * kx, y0 + ly * ky, (du + bl) * kx, (dv + bl) * ky, lx, ly, du + bl, dv + bl);
        else { ctx.fillStyle = "#dcdedb"; ctx.fillRect(lx, ly, du + bl, dv + bl); }
        if (tone[t] !== 40) { ctx.fillStyle = TONES[tone[t]]; ctx.fillRect(lx, ly, du + bl, dv + bl); }
      }
    }
  }

  function hitMesh(px, py) { // which mesh sheet is under this point (topmost first)? Tiles are not DOM elements any more, so test their outlines
    const inTri = (x, y, ax, ay, bx, by, cx, cy) => { const d1 = (x - bx) * (ay - by) - (ax - bx) * (y - by), d2 = (x - cx) * (by - cy) - (bx - cx) * (y - cy), d3 = (x - ax) * (cy - ay) - (cx - ax) * (y - ay); return !((d1 < 0 || d2 < 0 || d3 < 0) && (d1 > 0 || d2 > 0 || d3 > 0)); };
    const list = meshOrder();
    for (let i = list.length - 1; i >= 0; i--) {
      const q = list[i], m = q.mesh, { nx, ny, SX, SY, Z } = m;
      for (let b = 0; b < ny - 1; b++) for (let a = 0; a < nx - 1; a++) {
        const k = b * nx + a;
        if ((Z[k] + Z[k + nx + 1]) < -16 && onTable(px, py)) continue; // hidden under the table
        if (inTri(px, py, SX[k], SY[k], SX[k + 1], SY[k + 1], SX[k + nx + 1], SY[k + nx + 1]) || inTri(px, py, SX[k], SY[k], SX[k + nx + 1], SY[k + nx + 1], SX[k + nx], SY[k + nx])) return q;
      }
    }
    return null;
  }

  /* ---- Physics ---- */
  function stepMesh(p, dt, quiet) {
    const m = p.mesh, { nx, ny, du, dv, X, Y, Z, PX, PY, PZ, U } = m, n = nx * ny, sub = 2, h = dt / sub, diag = Math.sqrt(du * du + dv * dv);
    const link = (a, b, rest, k) => {
      const dx = X[b] - X[a], dy = Y[b] - Y[a], dz = Z[b] - Z[a], d = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6, f = ((d - rest) / d) * 0.5 * k;
      X[a] += dx * f; Y[a] += dy * f; Z[a] += dz * f; X[b] -= dx * f; Y[b] -= dy * f; Z[b] -= dz * f;
    };
    // a sheet hanging over the edge is pulled off by the weight of its overhang
    let slx = 0, sly = 0;
    if (!p.held) {
      let off = 0, ccx = 0, ccy = 0;
      for (let k = 0; k < n; k++) { if (!onTable(X[k], Y[k])) off++; ccx += X[k]; ccy += Y[k]; }
      off /= n; ccx /= n; ccy /= n;
      if (off > 0.12 && off < 1) {
        const ex = (ccx - (tb.x0 + tb.x1) / 2) / (tb.x1 - tb.x0), ey = (ccy - (tb.y0 + tb.y1) / 2) / (tb.y1 - tb.y0);
        const a = off * 4200;
        if (Math.abs(ex) > Math.abs(ey)) slx = Math.sign(ex) * a; else sly = Math.sign(ey) * a;
      }
    }
    if (p.held) { m.ox = p.gx; m.oy = p.gy; }
    // the height each held point is pulled to; below the table it cannot rise through the underside
    const tz = (g) => { const t = m.lift > 0 ? m.lift * (0.35 + 0.65 * g.w) : m.lift; return U[g.k] && onTable(X[g.k], Y[g.k]) ? Math.min(t, -6) : t; };
    const lowers = papers.filter((o) => o !== p && o.mesh && !o.mesh.flight && o.zi < p.zi); // sheets lying below this one
    for (let s = 0; s < sub; s++) {
      // friction on whatever it rests on; in the air it is slowed a lot, so a falling sheet floats down like paper
      const onDesk = Math.exp(-5 * h), airXY = Math.exp(-3 * h), airZ = Math.exp(-5.5 * h);
      if (s === 0 && p.held) m.lift += (LIFT - m.lift) * Math.min(1, dt * 9); // it rises smoothly instead of jumping
      for (let k = 0; k < n; k++) {
        const ground = !onTable(X[k], Y[k]) || U[k] ? -H : 0;
        const damp = Z[k] < ground + 0.6 ? onDesk : airXY;
        const vx = (X[k] - PX[k]) * damp, vy = (Y[k] - PY[k]) * damp, vz = (Z[k] - PZ[k]) * airZ;
        PX[k] = X[k]; PY[k] = Y[k]; PZ[k] = Z[k];
        X[k] += vx + slx * h * h; Y[k] += vy + sly * h * h; Z[k] += vz - 9000 * h * h;
      }
      if (p.held) for (const g of m.grab) { // pinch: pull the held patch to the pointer and lift it
        const hold = 0.55 * (0.4 + 0.6 * g.w);
        X[g.k] += (p.gx + g.ox - X[g.k]) * hold; Y[g.k] += (p.gy + g.oy - Y[g.k]) * hold; Z[g.k] += (tz(g) - Z[g.k]) * hold;
      }
      for (let it = 0; it < 5; it++) {
        for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
          const k = j * nx + i;
          if (i + 1 < nx) link(k, k + 1, du, 1);
          if (j + 1 < ny) link(k, k + nx, dv, 1);
          if (i + 1 < nx && j + 1 < ny) { link(k, k + nx + 1, diag, 0.7); link(k + 1, k + nx, diag, 0.7); }
          if (i + 2 < nx) link(k, k + 2, 2 * du, BEND);
          if (j + 2 < ny) link(k, k + 2 * nx, 2 * dv, BEND);
        }
      }
      // keep curves long and smooth: pull each point's height toward its neighbours' average
      const tmp = m.tmp || (m.tmp = new Float32Array(n));
      tmp.set(Z);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
        const k = j * nx + i; let sum = 0, cnt = 0;
        if (i > 0) { sum += tmp[k - 1]; cnt++; } if (i < nx - 1) { sum += tmp[k + 1]; cnt++; }
        if (j > 0) { sum += tmp[k - nx]; cnt++; } if (j < ny - 1) { sum += tmp[k + nx]; cnt++; }
        Z[k] += (sum / cnt - tmp[k]) * 0.12;
      }
      if (p.held) for (const g of m.grab) Z[g.k] += (tz(g) - Z[g.k]) * 0.4;
      // the surface below each point: the table top, or the floor beyond its edge. A point that has dropped below the table stays under it.
      for (let k = 0; k < n; k++) {
        const on = onTable(X[k], Y[k]);
        if (!on) { if (Z[k] < -6) U[k] = 1; else if (Z[k] > -2) U[k] = 0; }
        if (on && U[k] && Z[k] > -4) Z[k] = -4;
        let floorZ = !on || U[k] ? -H : 0;
        for (const o of lowers) { const sup = supportAt(o, X[k], Y[k]); if (sup > floorZ) floorZ = sup; } // resting on a sheet below
        if (Z[k] < floorZ) { Z[k] = floorZ; PZ[k] = floorZ; } // contact: it stops there with no bounce and no upward kick
        if (Z[k] > LIFT + 14) Z[k] = LIFT + 14 + (Z[k] - LIFT - 14) * 0.2; // paper never flips up like cloth
        X[k] = clamp(X[k], 0, deskW); Y[k] = clamp(Y[k], 0, deskH);
      }
    }
    const mt = metrics(m); m.cx = mt.cx; m.cy = mt.cy; m.zav = mt.zAvg;
    if (!p.held && mt.maxV < 0.02 && m.drawn) { m.still++; } else { m.still = 0; if (!quiet) { m.drawn = true; render(p, mt); } }
    if (p.held) { m.idle = 0; return; }
    const flat = mt.allOn && mt.zMax < 3 && mt.zMin > -5; // a sheet lying on another one sits a hair above the table
    m.low = !quiet && mt.maxV < 2.5 && onFloor(mt) ? (m.low | 0) + 1 : 0; // lying (almost) still on the floor
    if (m.low > 60 && !calm) { startFlight(p); return; }
    if (flat && mt.maxV < 0.06) { if (++m.idle > 8) finishMesh(p); } else m.idle = 0;
    // only a sheet that has genuinely reached the floor flies back (see m.low above); each sheet decides for itself
    if (!flat && m.still > 50 && !restingOn(p)) sleepMesh(p); // resting in an odd shape (draped over the edge, say): stop simulating until it is touched
  }

  /* ---- Sheets on top of each other ----------------------------------------------------------------
     Pulling a sheet out from under another drags the upper one along by friction (it also turns, because the pull is off-centre),
     and the upper sheet rides up over the lifted one and drapes over its edge. */
  const cen = (q) => (q.mesh ? [q.mesh.cx, q.mesh.cy] : [q.x + q.w / 2, q.y + q.h / 2]);
  const overlap = (a, b) => { // 0 (apart) .. 1 (right on top of each other), from the sheets' centres and sizes
    const [ax, ay] = cen(a), [bx, by] = cen(b);
    return clamp(1 - Math.abs(ax - bx) / ((a.w + b.w) / 2 * 0.95), 0, 1) * clamp(1 - Math.abs(ay - by) / ((a.h + b.h) / 2 * 0.95), 0, 1);
  };
  function coversOf(p) { // flat sheets lying above this one (and above those), found by walking up the stack
    const found = [], queue = [p];
    while (queue.length && found.length < 6) {
      const cur = queue.shift();
      for (const q of papers) if (q !== p && !q.mesh && !found.includes(q) && q.zi > cur.zi && overlap(cur, q) > 0.08) { found.push(q); queue.push(q); }
    }
    return found;
  }
  const restingOn = (q) => papers.some((o) => o.mesh && !o.mesh.flight && o !== q && o.zi < q.zi && overlap(o, q) > 0.05);

  function supportAt(o, x, y) { // height of the sheet o at this spot (a little above its surface), or nothing if the spot is off the sheet
    const m = o.mesh, q = m.pp, a = q.th * DEG, dx = x - q.cx, dy = y - q.cy;
    let lx = dx * Math.cos(a) + dy * Math.sin(a); const ly = -dx * Math.sin(a) + dy * Math.cos(a);
    if (q.flip) lx = -lx;
    if (Math.abs(lx) > o.w / 2 || Math.abs(ly) > o.h / 2) return -1e9;
    const u = clamp((lx + o.w / 2) / m.du, 0, m.nx - 1.001), v = clamp((ly + o.h / 2) / m.dv, 0, m.ny - 1.001), i = u | 0, j = v | 0, fu = u - i, fv = v - j, k = j * m.nx + i, Z = m.Z;
    return (Z[k] * (1 - fu) + Z[k + 1] * fu) * (1 - fv) + (Z[k + m.nx] * (1 - fu) + Z[k + m.nx + 1] * fu) * fv + 1.2;
  }

  function couple(dt) { // friction between sheets lying on each other: the upper one is slowly dragged along, never thrown
    const lows = papers.filter((q) => q.mesh && !q.mesh.flight), f = Math.min(2, dt * 60);
    for (const o of lows) { // a smoothed speed (pixels per frame) so a single jerky frame cannot become an impulse
      const m = o.mesh; m.pp = pose(m);
      m.vx += ((m.cx - m.lcx) / f - m.vx) * 0.25; m.vy += ((m.cy - m.lcy) / f - m.vy) * 0.25; m.lcx = m.cx; m.lcy = m.cy;
    }
    if (lows.length < 2) return;
    for (const lo of lows) for (const up of lows) {
      if (up.zi <= lo.zi) continue;
      const ov = overlap(lo, up); if (ov < 0.03) continue;
      if (up.mesh.asleep && lo.moving) { up.mesh.asleep = false; up.mesh.still = 0; up.moving = true; }
      const lm = lo.mesh, um = up.mesh, { nx, ny, X, Y, PX, PY } = um, n = nx * ny;
      const sx = lm.vx * 0.6 - um.vx, sy = lm.vy * 0.6 - um.vy; // it is pulled toward 60% of the lower sheet's speed, no more
      if (Math.abs(sx) + Math.abs(sy) < 0.05) continue;
      const dvx = clamp(sx * 0.16 * ov, -0.7, 0.7) * f, dvy = clamp(sy * 0.16 * ov, -0.7, 0.7) * f;
      const rx = lm.cx - um.cx, ry = lm.cy - um.cy, dw = clamp((rx * dvy - ry * dvx) * 12 / (up.w * up.w + up.h * up.h) * 0.5, -0.004, 0.004);
      for (let k = 0; k < n; k++) { PX[k] -= dvx - dw * (Y[k] - um.cy); PY[k] -= dvy + dw * (X[k] - um.cx); }
      um.asleep = false; up.moving = true;
    }
  }


  /* ---- The magic return: a fallen sheet curls like a scroll, glides back along an arc, and unrolls onto the table ---- */
  function takeFx(layerEl) {
    const fx = fxPool.pop() || { glow: Object.assign(document.createElement("div"), { className: "mglow" }), sparks: Array.from({ length: 5 }, () => Object.assign(document.createElement("div"), { className: "mspark" })) };
    layerEl.append(fx.glow, ...fx.sparks);
    return fx;
  }
  function releaseFx(fx) { fx.glow.remove(); fx.sparks.forEach((s) => s.remove()); fxPool.push(fx); }

  const bz = (P, t) => { // a cubic path through space: [x, y, height]
    const u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
    return [a * P[0][0] + b * P[1][0] + c * P[2][0] + d * P[3][0], a * P[0][1] + b * P[1][1] + c * P[2][1] + d * P[3][1], a * P[0][2] + b * P[1][2] + c * P[2][2] + d * P[3][2]];
  };
  const proj = (m, x, y, z) => { const f = PERSP / Math.max(300, PERSP - z); return [m.ox + (x - m.ox) * f, m.oy + (y - m.oy) * f]; };

  function findSpot(p, fx, fy, th) { // an empty place on the table near where the sheet is: least overlap with other sheets, then nearest
    const a = th * DEG, hw = (Math.abs(Math.cos(a)) * p.w + Math.abs(Math.sin(a)) * p.h) / 2, hh = (Math.abs(Math.sin(a)) * p.w + Math.abs(Math.cos(a)) * p.h) / 2;
    const others = [];
    for (const q of papers) {
      if (q === p) continue;
      const c = q.mesh ? (q.mesh.flight && q.land ? [q.land.x, q.land.y] : [q.mesh.cx, q.mesh.cy]) : [q.x + q.w / 2, q.y + q.h / 2];
      if (!onTable(c[0], c[1])) continue; // lying on the floor: it will look for its own place
      const qa = (q.mesh ? 0 : q.rot) * DEG;
      others.push([c[0], c[1], (Math.abs(Math.cos(qa)) * q.w + Math.abs(Math.sin(qa)) * q.h) / 2, (Math.abs(Math.sin(qa)) * q.w + Math.abs(Math.cos(qa)) * q.h) / 2]);
    }
    const step = Math.max(20, p.w / 5), area = hw * hh * 4;
    let best = null, bc = 1e18;
    for (let y = tb.y0 + hh + 8; y <= tb.y1 - hh - 8; y += step) for (let x = tb.x0 + hw + 8; x <= tb.x1 - hw - 8; x += step) {
      let cost = Math.hypot(x - fx, y - fy) * 0.04;
      for (const o of others) {
        const ox = Math.min(x + hw, o[0] + o[2]) - Math.max(x - hw, o[0] - o[2]), oy = Math.min(y + hh, o[1] + o[3]) - Math.max(y - hh, o[1] - o[3]);
        if (ox > 0 && oy > 0) cost += (ox * oy / area) * 1000;
      }
      if (cost < bc) { bc = cost; best = [x, y]; }
    }
    return best || [clamp(fx, tb.x0 + hw, tb.x1 - hw), clamp(fy, tb.y0 + hh, tb.y1 - hh)];
  }

  function startFlight(p) { // call a fallen sheet back: it climbs out from beside the table (never through it), arcs over the edge and lands
    const m = p.mesh; if (!m || m.flight) return;
    const q = pose(m), r = Math.max(p.w, p.h) / 2 + 10, zS = metrics(m).zAvg;
    const [lx, ly] = findSpot(p, q.cx, q.cy, q.th);
    p.land = { x: lx, y: ly };
    const dx = lx - q.cx, dy = ly - q.cy, dist = Math.hypot(dx, dy) || 1, nxp = -dy / dist, nyp = dx / dist, sw = (q.cx < deskW / 2 ? 1 : -1) * (26 + dist * 0.08);
    const inside = q.cx > tb.x0 - r && q.cx < tb.x1 + r && q.cy > tb.y0 - r && q.cy < tb.y1 + r; // lying under the table: slide out sideways first
    let ex = q.cx, ey = q.cy;
    if (inside) {
      const dl = q.cx - (tb.x0 - r), dr = tb.x1 + r - q.cx, dt2 = q.cy - (tb.y0 - r), db = tb.y1 + r - q.cy, mn = Math.min(dl, dr, dt2, db);
      if (mn === dl) ex = tb.x0 - r - 8; else if (mn === dr) ex = tb.x1 + r + 8; else if (mn === dt2) ey = tb.y0 - r - 8; else ey = tb.y1 + r + 8;
    }
    const mk = (zu) => inside
      ? [[q.cx, q.cy, zS], [ex, ey, zS], [ex + (lx - ex) * 0.25 + nxp * sw, ey + (ly - ey) * 0.25 + nyp * sw, zu], [lx, ly, 0]]
      : [[q.cx, q.cy, zS], [q.cx + dx * 0.08 + nxp * sw * 0.3, q.cy + dy * 0.08 + nyp * sw * 0.3, zu], [q.cx + dx * 0.72 + nxp * sw, q.cy + dy * 0.72 + nyp * sw, zu], [lx, ly, 0]];
    const clear = (P) => { // does the path pass through the table slab (just below its top) anywhere?
      for (let i = 0; i <= 80; i++) { const [x, y, z] = bz(P, i / 80); if (z < -0.5 && z > -40 && x > tb.x0 - r && x < tb.x1 + r && y > tb.y0 - r && y < tb.y1 + r) return false; }
      return true;
    };
    let zu = 150, P = mk(zu);
    for (let i = 0; i < 8 && !clear(P); i++) { zu += 110; P = mk(zu); }
    m.flight = {
      t: 0, dur: clamp(1.6 + dist / 450 + (zS < -100 ? 0.6 : 0), 1.8, 3), P, th0: q.th, flip: q.flip, kmax: 4.4 / p.h,
      X0: m.X.slice(), Y0: m.Y.slice(), Z0: m.Z.slice(),
    };
    m.fx = takeFx(fxEl);
    p.moving = true; m.asleep = false; wake();
  }

  function stepFlight(p, dt) {
    const m = p.mesh, f = m.flight, { nx, ny, du, dv, X, Y, Z } = m;
    f.t += dt;
    const s = Math.min(1, f.t / f.dur), e = ease(s);
    const [Cx, Cy, hz] = bz(f.P, e);
    const th = f.th0 * DEG + 0.3 * Math.sin(TAU * e) * (1 - 0.4 * e); // a gentle swirl that ends exactly where it started
    const k = f.kmax * Math.pow(Math.sin(Math.PI * e), 2);              // how tightly it curls: flat, rolled, flat again
    const phi = f.flip ? Math.PI : 0, cph = Math.cos(phi), sph = Math.sin(phi), cth = Math.cos(th), sth = Math.sin(th);
    const blend = smooth(clamp(e / 0.16, 0, 1)); // the first moments blend from the real pose, so nothing jumps
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
      const idx = j * nx + i, lx = i * du - p.w / 2, ly = j * dv - p.h / 2;
      let yy = ly, zz = 0;
      if (k > 1e-5) { yy = Math.sin(k * ly) / k; zz = (1 - Math.cos(k * ly)) / k; }
      const x1 = lx * cph + zz * sph, z1 = -lx * sph + zz * cph;
      const wx = Cx + cth * x1 - sth * yy, wy = Cy + sth * x1 + cth * yy, wz = hz + z1;
      X[idx] = f.X0[idx] + (wx - f.X0[idx]) * blend; Y[idx] = f.Y0[idx] + (wy - f.Y0[idx]) * blend; Z[idx] = f.Z0[idx] + (wz - f.Z0[idx]) * blend;
    }
    m.PX.set(X); m.PY.set(Y); m.PZ.set(Z);
    render(p, metrics(m));
    // a soft glow and a few sparks trail the sheet (drawn where the sheet appears on screen)
    const glow = Math.sin(Math.PI * e) * (hz > -20 ? 1 : 0.4), [gx, gy] = proj(m, Cx, Cy, hz);
    m.fx.glow.style.transform = `translate3d(${(gx - 130).toFixed(1)}px,${(gy - 130).toFixed(1)}px,0) scale(${(0.7 + glow * 0.7).toFixed(2)})`;
    m.fx.glow.style.opacity = (glow * 0.6).toFixed(2);
    m.fx.sparks.forEach((sp, j) => {
      const ee = Math.max(0, e - (j + 1) * 0.05), a = f.t * 7 + j * 1.9, [bx, by, bzz] = bz(f.P, ee), [sx, sy] = proj(m, bx, by, bzz);
      sp.style.transform = `translate3d(${(sx + Math.cos(a) * 20).toFixed(1)}px,${(sy + Math.sin(a) * 20).toFixed(1)}px,0)`;
      sp.style.opacity = (glow * (1 - j / 9)).toFixed(2);
    });
    if (s >= 1) { m.flight = null; p.el.style.zIndex = p.zi = ++zTop; finishMesh(p); }
  }

  function tick(now) {
    const dt = clamp((now - lastT) / 1000, 0.001, 0.032);
    lastT = now;
    let active = false;
    couple(dt);
    for (const p of papers) {
      const m = p.mesh;
      if (!m || (!p.held && !p.moving)) continue;
      active = true;
      if (m.flight) stepFlight(p, dt); else stepMesh(p, dt);
    }
    if (dirty) { drawScene(); dirty = false; }
    if (active) requestAnimationFrame(tick); else running = false;
  }

  /* ---- Pointer: press a sheet to pick it up; a press that barely moves is a click and opens the viewer.
     Every pointer (your mouse or finger, and the companion cursor) has its own state, so two can drag two sheets at once. ---- */
  const drags = new Map();
  let justDragged = false;
  desk.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" && e.button !== 0) return;
    const r = desk.getBoundingClientRect(), hit = hitMesh(e.clientX - r.left, e.clientY - r.top), fig = e.target.closest(".paper");
    const p = hit || (fig ? papers[+fig.dataset.p] : null);
    if (!p || p.held || (p.mesh && p.mesh.flight)) return; // a sheet in flight, or one that is already in another hand, cannot be grabbed
    drags.set(e.pointerId, { p, sx: e.clientX, sy: e.clientY, moved: 0, captured: false, fromTile: !!hit });
  });
  desk.addEventListener("pointermove", (e) => {
    const drag = drags.get(e.pointerId);
    if (!drag) return;
    const p = drag.p;
    drag.moved = Math.max(drag.moved, Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy));
    if (drag.moved < 6) return;
    if (p.mesh && p.mesh.flight) return;
    const r = desk.getBoundingClientRect();
    const px = clamp(e.clientX - r.left, 0, deskW), py = clamp(e.clientY - r.top, 0, deskH);
    if (!drag.captured) { // the press became a drag: pick the sheet up by the spot under the pointer
      if (p.held) { drags.delete(e.pointerId); return; }
      drag.captured = true; try { desk.setPointerCapture(e.pointerId); } catch (err) { /* the companion cursor uses made-up pointer events */ }
      p.held = true; p.cvx = p.cvy = 0;
      const covers = calm || p.mesh ? [] : coversOf(p); // with sheets lying on it, it stays beneath them instead of popping on top
      if (!covers.length) p.el.style.zIndex = p.zi = ++zTop;
      p.el.classList.add("is-held"); dirty = true;
      if (calm) { p.gdx = p.x + p.w / 2 - px; p.gdy = p.y + p.h / 2 - py; }
      else { if (p.mesh) regrab(p, px, py); else startMesh(p, px, py); p.moving = true; covers.forEach((q) => { startMesh(q, q.x + q.w / 2, q.y + q.h / 2); q.moving = true; }); wake(); }
    }
    p.gx = px; p.gy = py;
    if (calm) { p.x = clamp(px + p.gdx - p.w / 2, tb.x0, tb.x1 - p.w); p.y = clamp(py + p.gdy - p.h / 2, tb.y0, tb.y1 - p.h); paint(p); }
  });
  const release = (e) => {
    const drag = drags.get(e.pointerId);
    if (!drag) return;
    drags.delete(e.pointerId);
    const p = drag.p;
    if (drag.captured) {
      p.held = false; p.el.classList.remove("is-held");
      if (p.mesh) { // let go: it keeps part of its speed, then gravity and friction take over
        const m = p.mesh, n = m.nx * m.ny;
        for (let k = 0; k < n; k++) { m.PX[k] = m.X[k] - (m.X[k] - m.PX[k]) * 0.7; m.PY[k] = m.Y[k] - (m.Y[k] - m.PY[k]) * 0.7; }
        m.still = 0; m.idle = 0; m.fallT = 0; m.asleep = false; p.moving = true; wake();
      } else paint(p);
      justDragged = true; setTimeout(() => { justDragged = false; }, 0);
    } else if (drag.fromTile && e.isTrusted) {
      const m = p.mesh;
      if (m && !calm && onFloor(metrics(m))) startFlight(p); // a tap on a sheet lying on the floor calls it back to the table
      else p.el.querySelector(".art__btn").click(); // a tap on any other sheet opens the viewer
    }
  };
  desk.addEventListener("pointerup", release);
  desk.addEventListener("pointercancel", release);
  desk.addEventListener("click", (e) => { if (justDragged) { e.stopPropagation(); e.preventDefault(); } }, true); // a drag must not open the viewer
  desk.addEventListener("dragstart", (e) => e.preventDefault());

  layoutDesk();
  let resizeTimer = 0;
  addEventListener("resize", () => { clearTimeout(resizeTimer); resizeTimer = setTimeout(layoutDesk, 150); });
  if ("IntersectionObserver" in window) { // sheets appear one after another the first time the table is on screen
    const seen = new IntersectionObserver((entries) => {
      if (entries.some((en) => en.isIntersecting)) { desk.classList.add("is-in"); seen.disconnect(); }
    }, { threshold: 0.05 });
    seen.observe(desk);
  } else desk.classList.add("is-in");

  /* ---- The cursor companion ------------------------------------------------------------------------------------------
     A fake cursor keeps you company at the table: it drags sheets around, even off the edge (they fall and come back), using the
     same pointer events a real pointer sends, so it runs on the real physics. It pauses while you play with the sheets. You can
     also pick the cursor up and throw it. */
  if (!calm) {
    const cursor = document.createElement("div");
    cursor.className = "demo-cursor"; cursor.setAttribute("aria-hidden", "true");
    cursor.innerHTML = '<span class="demo-cursor__ring"></span><svg width="26" height="26" viewBox="0 0 26 26"><path d="M3 2 L3 20 L8 15.5 L11.5 23 L15 21.5 L11.6 14.2 L18.5 14 Z" fill="#111214" stroke="#fff" stroke-width="1.6" stroke-linejoin="round"/></svg>';
    desk.appendChild(cursor);
    let cx = 0, cy = 0, tok = 0, down = false, visible = false, userBusy = false, mine = false, started = false, resumeTimer = 0, n = 0, throwing = false;
    const rnd = (a, b) => a + Math.random() * (b - a);
    const place = (x, y, tilt = 0) => { cx = x; cy = y; cursor.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) rotate(${tilt.toFixed(1)}deg)`; };
    const sleep = (ms, my) => new Promise((r) => setTimeout(() => r(my === tok), ms)); // resolves false if the action was interrupted
    const fire = (type, x, y, id = 99) => {
      const r = desk.getBoundingClientRect(), X = r.left + x, Y = r.top + y;
      let target = desk;
      if (type === "pointerdown") { cursor.style.pointerEvents = "none"; target = document.elementFromPoint(X, Y) || desk; cursor.style.pointerEvents = ""; } // the cursor itself must not be the thing it presses
      target.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, clientX: X, clientY: Y, pointerId: id, pointerType: "mouse", button: 0, buttons: type === "pointerup" ? 0 : 1, isPrimary: true }));
    };
    const EASE = { // how the cursor moves: 'back' overshoots and settles, 'in' accelerates (a flick), 'io' is quick in the middle
      back: (t) => { const c1 = 1.9, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
      in: (t) => t * t * t,
      io: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
    };
    const glide = (x, y, ms, arc, my, mode = "io") => new Promise((resolve) => { // move to a point along a slight curve; false if interrupted
      const x0 = cx, y0 = cy, t0 = performance.now(), nxv = -(y - y0), nyv = x - x0, len = Math.hypot(nxv, nyv) || 1, ease = EASE[mode];
      let lx = x0, tilt = 0;
      const step = (now) => {
        if (my !== tok) return resolve(false);
        const t = Math.min(1, (now - t0) / ms), e = ease(t), bump = Math.sin(Math.PI * t) * arc;
        const px = x0 + (x - x0) * e + (nxv / len) * bump, py = y0 + (y - y0) * e + (nyv / len) * bump;
        tilt += (clamp((px - lx) * 1.6, -22, 22) - tilt) * 0.3; lx = px; // leans into the direction it is going
        place(px, py, tilt); if (down) fire("pointermove", px, py);
        if (t < 1) requestAnimationFrame(step); else { place(x, y, 0); if (down) fire("pointermove", x, y); resolve(true); }
      };
      requestAnimationFrame(step);
    });
    const press = () => { down = true; cursor.classList.add("is-down"); fire("pointerdown", cx, cy); };
    const lift = () => { if (down) { down = false; fire("pointerup", cx, cy); } cursor.classList.remove("is-down"); };
    const interrupt = () => { tok++; lift(); };

    const pickSheets = () => { // loaded, flat sheets that are on screen, from the middle of the table outward
      const r = desk.getBoundingClientRect(), mx = (tb.x0 + tb.x1) / 2, my = (tb.y0 + tb.y1) / 2;
      return papers.filter((q) => !q.mesh && !q.held && q.el.querySelector("img").complete && q.el.querySelector("img").naturalWidth > 0
        && r.top + q.y > 70 && r.top + q.y + q.h < innerHeight - 30 && onTable(q.x + q.w / 2, q.y + q.h / 2))
        .sort((a, b) => Math.hypot(a.x + a.w / 2 - mx, a.y + a.h / 2 - my) - Math.hypot(b.x + b.w / 2 - mx, b.y + b.h / 2 - my));
    };

    async function oneAction(my) {
      const c = pickSheets();
      if (!c.length) { await glide(rnd(tb.x0 + 60, tb.x1 - 60), rnd(tb.y0 + 60, tb.y1 - 60), 700, 80, my, "back"); return; }
      const q = c[Math.floor(Math.random() * Math.min(c.length, 14))], mx = q.x + q.w / 2, mY = q.y + q.h / 2;
      const toss = n++ % 3 === 1; // every third action: whip a sheet right off the edge
      let tx, ty;
      if (toss) {
        const dl = mx - tb.x0, dr = tb.x1 - mx, db = tb.y1 - mY, m = Math.min(dl, dr, db);
        if (m === dl) { tx = tb.x0 - 70; ty = mY + rnd(-40, 60); } else if (m === dr) { tx = tb.x1 + 70; ty = mY + rnd(-40, 60); } else { tx = mx + rnd(-70, 70); ty = tb.y1 + 75; }
      } else { tx = clamp(mx + rnd(-300, 300), tb.x0 + 90, tb.x1 - 90); ty = clamp(mY + rnd(-200, 200), tb.y0 + 90, tb.y1 - 90); }
      if (!(await glide(mx, mY - q.h * 0.05, rnd(420, 620), rnd(-70, 70), my, "back"))) return; // darts in, overshoots, settles
      if (!(await sleep(70, my))) return;
      press();
      if (!(await sleep(90, my))) return;
      if (!(await glide(tx, ty, toss ? rnd(330, 430) : rnd(420, 560), rnd(-80, 80), my, "in"))) return; // accelerates, and lets go at speed: the sheet is flicked
      lift();
      if (!toss && Math.random() < 0.5) await glide(clamp(tx + rnd(-150, 150), 30, deskW - 40), clamp(ty + rnd(-110, 110), 30, deskH - 40), 380, 40, my, "back"); // a victory dart
    }
    async function autopilot() {
      const my = ++tok;
      await sleep(400, my);
      while (my === tok) {
        if (!visible || userBusy || mine) { if (!(await sleep(250, my))) return; continue; }
        await oneAction(my);
        if (my !== tok) return;
        if (!(await sleep(rnd(250, 750), my))) return;
      }
    }
    const resume = (ms) => { clearTimeout(resumeTimer); resumeTimer = setTimeout(() => { if (!userBusy && !mine && !throwing) autopilot(); }, ms); };

    // the visitor picks the cursor up and throws it
    let offX = 0, offY = 0, samples = [], carrying = false;
    cursor.addEventListener("pointerdown", (e) => {
      e.preventDefault(); e.stopPropagation(); interrupt(); clearTimeout(resumeTimer);
      mine = true; throwing = false; try { cursor.setPointerCapture(e.pointerId); } catch (err) { /* ignore */ }
      const r = desk.getBoundingClientRect(); offX = cx - (e.clientX - r.left); offY = cy - (e.clientY - r.top); samples = [];
      cursor.classList.add("is-grabbed");
      carrying = true; cursor.classList.add("is-down"); fire("pointerdown", cx, cy, 98); // held by you, it grabs whatever sheet is under its tip and drags it too
    });
    cursor.addEventListener("pointermove", (e) => {
      if (!mine) return;
      const r = desk.getBoundingClientRect(), x = clamp(e.clientX - r.left + offX, 0, deskW - 20), y = clamp(e.clientY - r.top + offY, 0, deskH - 26);
      place(x, y, clamp((x - cx) * 1.2, -18, 18)); samples.push([performance.now(), x, y]); if (samples.length > 8) samples.shift();
      if (carrying) fire("pointermove", x, y, 98);
    });
    const release = () => {
      if (!mine) return;
      mine = false;
      const now = performance.now(), recent = samples.filter((q) => now - q[0] < 110);
      let vx = 0, vy = 0;
      if (recent.length > 1) { const a = recent[0], b = recent[recent.length - 1], dtm = Math.max(16, b[0] - a[0]); vx = (b[1] - a[1]) / dtm * 1000; vy = (b[2] - a[2]) / dtm * 1000; }
      const sp = Math.hypot(vx, vy); if (sp > 2600) { vx *= 2600 / sp; vy *= 2600 / sp; }
      if (carrying) { carrying = false; fire("pointerup", cx, cy, 98); cursor.classList.remove("is-down"); } // the sheet is let go at speed: thrown with the cursor
      throwing = true; let last = performance.now();
      const fly = (t) => {
        if (!throwing) { cursor.classList.remove("is-grabbed"); return; }
        const dt = Math.min(0.032, (t - last) / 1000); last = t;
        const k = Math.exp(-2.1 * dt); vx *= k; vy *= k;
        let x = cx + vx * dt, y = cy + vy * dt;
        if (x < 0) { x = 0; vx = -vx * 0.62; } else if (x > deskW - 20) { x = deskW - 20; vx = -vx * 0.62; }
        if (y < 0) { y = 0; vy = -vy * 0.62; } else if (y > deskH - 26) { y = deskH - 26; vy = -vy * 0.62; }
        place(x, y, clamp(vx * 0.012, -25, 25));
        if (Math.hypot(vx, vy) > 24) requestAnimationFrame(fly);
        else { throwing = false; place(x, y, 0); cursor.classList.remove("is-grabbed"); resume(1800); }
      };
      requestAnimationFrame(fly);
    };
    cursor.addEventListener("pointerup", release); cursor.addEventListener("pointercancel", release);

    // when the table is not on screen (or the tab is hidden) the cursor freezes completely: no timers, no frames, no pointer events
    const setVisible = (v) => {
      if (v === visible) return;
      visible = v;
      if (!v) { interrupt(); clearTimeout(resumeTimer); throwing = false; if (!mine) cursor.classList.remove("is-grabbed"); }
      else if (started && !mine) resume(250);
    };
    let inView = false;
    const sync = () => setVisible(inView && !document.hidden);
    document.addEventListener("visibilitychange", sync);
    if ("IntersectionObserver" in window) {
      new IntersectionObserver((entries) => {
        inView = entries.some((en) => en.intersectionRatio > 0.2);
        if (inView && !started) { started = true; place(tb.x1 - 30, tb.y1 + 40); cursor.classList.add("is-on"); visible = true; autopilot(); return; }
        sync();
      }, { threshold: [0, 0.1, 0.2, 0.3, 0.5] }).observe(desk);
    }
  }

  window.__desk = { papers, hitMesh, coversOf, findSpot, startFlight, finishMesh, pose, get tb() { return tb; } }; // handy for testing in the console
})();

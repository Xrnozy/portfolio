/* GabAi IoT device. The layout of the original portfolio model (flat tray body, neck, two camera pods,
   Raspberry Pi on a vented plate) rebuilt to the measurements of the CAD views and the printed unit.
   Procedural: no model files, no external textures.

   Structure (as the device is built): the FRONT shell is a tray whose outer face carries the white eyes and the vent grid,
   with the Raspberry Pi and both camera boards mounted inside it. The BACK cover is one plain plate with the same outline
   (strap webbing on its outer face), hinged at the back, that closes onto the shell and locks everything in.
   The device lies with its front face down; at the end it rolls over to show the front.

   Units: the body is 3.7 wide. Axes: +x right, +y up, +z toward the viewer (front of the body);
   the neck and pods sit at -z. Outlines are drawn in (x, s) and extruded upward; s maps to -z (+s = back).

   API: const dev = createGabaiDevice(canvas);  dev.setProgress(0..1);  dev.setActive(bool);  dev.frame();
   progress 0 = open, 1 = closed. The camera orbits as progress advances. */
(() => {
  const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const seg = (p, a, b) => ease(clamp((p - a) / (b - a)));
  const lerp = (a, b, t) => a + (b - a) * t;
  const V2 = (x, y) => new THREE.Vector2(x, y);
  // smooth curve through keyframes [[progress, value], ...] (cubic Hermite, Catmull-Rom tangents)
  const curve = (keys) => (p) => {
    const n = keys.length;
    if (p <= keys[0][0]) return keys[0][1];
    if (p >= keys[n - 1][0]) return keys[n - 1][1];
    let i = 0; while (p > keys[i + 1][0]) i++;
    const [t0, v0] = keys[i], [t1, v1] = keys[i + 1], dt = t1 - t0, u = (p - t0) / dt;
    const m = (k) => { const a = keys[Math.max(0, k - 1)], b = keys[Math.min(n - 1, k + 1)]; return (b[1] - a[1]) / (b[0] - a[0]); };
    const m0 = m(i) * dt, m1 = m(i + 1) * dt, u2 = u * u, u3 = u2 * u;
    return (2 * u3 - 3 * u2 + 1) * v0 + (u3 - 2 * u2 + u) * m0 + (-2 * u3 + 3 * u2) * v1 + (u3 - u2) * m1;
  };
  // the camera holds one angle while the cover closes, then eases a little as the case rolls to the front
  const yawAt = (p) => lerp(-0.2, 0.3, clamp(p / 0.8)) + lerp(0, -0.42, seg(p, 0.8, 1)); // slow drift while closing
  const pitchAt = (p) => lerp(0.85, 0.95, clamp(p / 0.8)) + lerp(0, 0.25, seg(p, 0.8, 1));

  window.createGabaiDevice = function (canvas, opts) {
    let renderer;
    try {
      renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: "high-performance" });
    } catch (e) { return null; }
    // the hero asks for a lower cap (opts.maxPixelRatio): fewer pixels to shade while it moves
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, (opts && opts.maxPixelRatio) || (innerWidth < 768 ? 1.5 : 1.75)));
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;

    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera(30, 1, 0.1, 80);

    /* ---------- lighting: a small procedural studio environment + two lights ---------- */
    (() => {
      const c = document.createElement("canvas"); c.width = 512; c.height = 256;
      const x = c.getContext("2d");
      const g = x.createLinearGradient(0, 0, 0, 256);
      g.addColorStop(0, "#ffffff"); g.addColorStop(0.48, "#d6d9db"); g.addColorStop(0.52, "#9a9d9c"); g.addColorStop(1, "#5b5e5f");
      x.fillStyle = g; x.fillRect(0, 0, 512, 256);
      x.fillStyle = "#ffffff"; x.fillRect(70, 38, 120, 54); x.fillRect(330, 28, 100, 64); x.fillRect(220, 8, 70, 22);
      const t = new THREE.CanvasTexture(c); t.mapping = THREE.EquirectangularReflectionMapping; t.encoding = THREE.sRGBEncoding;
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromEquirectangular(t).texture;
      t.dispose(); pm.dispose();
    })();
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8a8d90, 0.45));
    const key = new THREE.DirectionalLight(0xffffff, 1.25); key.position.set(4, 9, 6); scene.add(key);
    const rim = new THREE.DirectionalLight(0xdfe8ff, 0.7); rim.position.set(-6, 4, -7); scene.add(rim);

    /* ---------- procedural textures ---------- */
    const noise = (size, rep, contrast) => {
      const c = document.createElement("canvas"); c.width = c.height = size;
      const x = c.getContext("2d"); const d = x.createImageData(size, size);
      for (let i = 0; i < d.data.length; i += 4) {
        const v = 128 + (Math.random() - 0.5) * contrast;
        d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255;
      }
      x.putImageData(d, 0, 0);
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(rep, rep); t.anisotropy = 4;
      return t;
    };
    const grain = noise(64, 3.5, 200); // pebbled print finish, coarse enough to survive mip-mapping

    // Raspberry Pi 3B top: solder mask, traces, chips, mounting holes
    const piTex = (() => {
      const W = 1024, H = 640, c = document.createElement("canvas"); c.width = W; c.height = H;
      const x = c.getContext("2d");
      x.fillStyle = "#1f7a3a"; x.fillRect(0, 0, W, H);
      x.strokeStyle = "rgba(10,60,25,.55)"; x.lineWidth = 2;
      let s = 7; const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
      for (let i = 0; i < 160; i++) {
        let px = rnd() * W, py = rnd() * H; x.beginPath(); x.moveTo(px, py);
        for (let k = 0; k < 3; k++) { px += (rnd() - 0.5) * 160; py += (rnd() - 0.5) * 120; x.lineTo(px, py); }
        x.stroke();
      }
      const chip = (cx, cy, w, h, col) => { x.fillStyle = col; x.fillRect(cx - w / 2, cy - h / 2, w, h); };
      chip(560, 330, 190, 190, "#c9c9c4"); chip(560, 330, 150, 150, "#a9a9a5");
      x.fillStyle = "#3a3a38"; x.font = "bold 20px sans-serif"; x.fillText("BROADCOM", 492, 336);
      chip(250, 250, 90, 90, "#232323"); chip(790, 190, 150, 90, "#b9b9b4"); chip(790, 470, 120, 80, "#232323");
      x.fillStyle = "#e8e8e0"; x.font = "bold 24px sans-serif"; x.fillText("Raspberry Pi 3 Model B", 150, 600);
      x.fillStyle = "#d6b25a";
      for (let i = 0; i < 40; i++) { x.beginPath(); x.arc(150 + i * 19, 50 + (i % 2) * 22, 7, 0, 7); x.fill(); }
      [[58, 58], [58, 582], [782, 58], [782, 582]].forEach(([mx, my]) => {
        x.fillStyle = "#d6d6cf"; x.beginPath(); x.arc(mx, my, 24, 0, 7); x.fill();
        x.fillStyle = "#145a29"; x.beginPath(); x.arc(mx, my, 12, 0, 7); x.fill();
      });
      const t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4; return t;
    })();

    /* ---------- materials ---------- */
    const black = new THREE.MeshPhysicalMaterial({ color: 0x151514, roughness: 0.88, metalness: 0, reflectivity: 0.12, bumpMap: grain, bumpScale: 0.26, envMapIntensity: 0.25 });
    const white = new THREE.MeshPhysicalMaterial({ color: 0xf2f1ec, roughness: 0.52, metalness: 0, bumpMap: grain, bumpScale: 0.2, clearcoat: 0.12, clearcoatRoughness: 0.6, envMapIntensity: 0.7 });
    const blackSmooth = new THREE.MeshPhysicalMaterial({ color: 0x111111, roughness: 0.8, metalness: 0, reflectivity: 0.12, envMapIntensity: 0.25 });
    const lensMat = new THREE.MeshPhysicalMaterial({ color: 0x090909, roughness: 0.85, metalness: 0, reflectivity: 0.08, bumpMap: grain, bumpScale: 0.12, envMapIntensity: 0.1 });
    const silver = new THREE.MeshStandardMaterial({ color: 0xc8c8c4, roughness: 0.32, metalness: 0.95 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd4b04a, roughness: 0.3, metalness: 1 });
    const pcbSide = new THREE.MeshStandardMaterial({ color: 0x17692f, roughness: 0.5 });
    const piTop = new THREE.MeshStandardMaterial({ map: piTex, roughness: 0.5, metalness: 0.05 });
    const pcbGreen = new THREE.MeshStandardMaterial({ color: 0x1f7a3a, roughness: 0.5 });
    const voidMat = new THREE.MeshBasicMaterial({ color: 0x050505 });
    const webbing = (() => {
      const c = document.createElement("canvas"); c.width = 64; c.height = 64;
      const x = c.getContext("2d"); x.fillStyle = "#808080"; x.fillRect(0, 0, 64, 64);
      x.fillStyle = "#b0b0b0"; for (let i = 0; i < 64; i += 4) x.fillRect(0, i, 64, 2);
      const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1, 14); return t;
    })();
    const strapMat = new THREE.MeshStandardMaterial({ color: 0x0e0e0e, roughness: 1, bumpMap: webbing, bumpScale: 0.35, envMapIntensity: 0.08 });

    /* ---------- geometry helpers ---------- */
    const BEV = { bevelEnabled: true, bevelThickness: 0.012, bevelSize: 0.008, bevelSegments: 2, curveSegments: 10 };
    const up = (g) => { g.rotateX(-Math.PI / 2); return g; };
    const ext = (shape, depth, bevel = true) =>
      up(new THREE.ExtrudeGeometry(shape, bevel ? { ...BEV, depth } : { depth, bevelEnabled: false, curveSegments: 10 }));
    const mesh = (geo, mat) => new THREE.Mesh(geo, mat);
    const box = (w, h, d, mat) => mesh(new THREE.BoxGeometry(w, h, d), mat);
    const cyl = (r, h, mat, n = 20) => mesh(new THREE.CylinderGeometry(r, r, h, n), mat);
    const V3 = (x, y, z) => new THREE.Vector3(x, y, z);
    const tube = (pts, r, mat, segs = 40) => mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), segs, r, 8, false), mat);
    const holeAt = (x, y, r) => { const h = new THREE.Path(); h.absarc(x, y, r, 0, Math.PI * 2, true); return h; };

    // rectangle with an individual radius per corner, as points (counter-clockwise from the top-right corner)
    const rrVar = (w, h, [tr, tl, bl, br], n = 14) => {
      const P = [], a = w / 2, b = h / 2;
      const arc = (cx, cy, r, a0, a1) => {
        if (r < 1e-4) { P.push(V2(cx, cy)); return; }
        for (let i = 0; i <= n; i++) { const t = a0 + (a1 - a0) * i / n; P.push(V2(cx + r * Math.cos(t), cy + r * Math.sin(t))); }
      };
      arc(a - tr, b - tr, tr, 0, Math.PI / 2);
      arc(-a + tl, b - tl, tl, Math.PI / 2, Math.PI);
      arc(-a + bl, -b + bl, bl, Math.PI, 1.5 * Math.PI);
      arc(a - br, -b + br, br, 1.5 * Math.PI, 2 * Math.PI);
      return P;
    };

    /* ---------- dimensions, measured from the CAD top view (body width 3.7) ---------- */
    const BW = 3.7, BD = 1.5, BR = 0.42, T = 0.07;               // body footprint, corner radius, wall thickness
    const H = 0.6;                                                // wall height: the cover sits flat on every wall
    const NW = 0.64, FIL = 0.32, NECK_LEN = 1.23;                // neck width, shoulder fillet, length behind the body
    const PW = 1.39, PD = 1.14;                                   // pod footprint
    const PODX = 0.89, POD_S = BD / 2 + 1.09, TILT = 0.14;       // pod centre (x, s) and toe angle
    const LENS_R = 0.28, LENS_DX = 0.39;                          // lens disc radius and offset toward the neck
    const podRad = [0, 0.45, 0.55, 0.4];                          // corner radii: back-inner (sharp), back-outer, front-outer, front-inner
    const CT = 0.06;                                              // cover thickness
    const HINGE_S = POD_S + PD / 2 + 0.1;                         // hinge line: just behind the pods

    // body + neck strap silhouette (a smooth path with concave shoulders where the neck meets the body)
    const bodyOutline = (neck) => {
      const hw = BW / 2, hd = BD / 2, r = BR, F = FIL;
      const s = new THREE.Shape();
      s.moveTo(-hw + r, -hd); s.lineTo(hw - r, -hd); s.quadraticCurveTo(hw, -hd, hw, -hd + r);
      s.lineTo(hw, hd - r); s.quadraticCurveTo(hw, hd, hw - r, hd);
      s.lineTo(NW / 2 + F, hd); s.quadraticCurveTo(NW / 2, hd, NW / 2, hd + F);
      s.lineTo(NW / 2, hd + neck); s.lineTo(-NW / 2, hd + neck); s.lineTo(-NW / 2, hd + F);
      s.quadraticCurveTo(-NW / 2, hd, -NW / 2 - F, hd);
      s.lineTo(-hw + r, hd); s.quadraticCurveTo(-hw, hd, -hw, hd - r);
      s.lineTo(-hw, -hd + r); s.quadraticCurveTo(-hw, -hd, -hw + r, -hd);
      return s;
    };
    // pod outline in its own frame; sx = +1 left pod (inner side is +x), -1 mirrors it for the right pod
    const podPts = (inset, sx) => {
      const r = podRad.map((v) => Math.max(0, v - inset));
      const P = rrVar(PW - 2 * inset, PD - 2 * inset, r);
      if (sx < 0) P.forEach((p) => (p.x = -p.x));
      return P;
    };
    const podShape = (inset, sx) => new THREE.Shape(podPts(inset, sx));
    // pod frame -> the (x, s) plane of the whole device (same transform as the pod groups below)
    const placePod = (pts, side) => {
      const th = -side * TILT, c = Math.cos(th), s = Math.sin(th);
      return pts.map((p) => V2(side * PODX + p.x * c - p.y * s, POD_S + p.x * s + p.y * c));
    };

    /* ---------- one outline for the whole device: body + neck + both pods, traced with marching squares ---------- */
    const outline = (() => {
      const RES = 0.01, X0 = -2.3, S0 = -1.0, W = 460, Hh = 380;
      const cv = document.createElement("canvas"); cv.width = W; cv.height = Hh;
      const g = cv.getContext("2d"); g.fillStyle = "#fff";
      const fillPoly = (pts) => {
        g.beginPath();
        pts.forEach((p, i) => { const x = (p.x - X0) / RES, y = (p.y - S0) / RES; if (i) g.lineTo(x, y); else g.moveTo(x, y); });
        g.closePath(); g.fill();
      };
      fillPoly(bodyOutline(NECK_LEN).getPoints(14));
      [-1, 1].forEach((side) => fillPoly(placePod(podPts(0, -side), side)));
      const data = g.getImageData(0, 0, W, Hh).data;
      const f = (i, j) => data[(j * W + i) * 4 + 3] / 255;

      const pts = new Map(), adj = new Map();
      const eid = (kind, i, j) => {
        const id = kind + i + "," + j;
        if (!pts.has(id)) {
          const a = f(i, j), b = kind === "h" ? f(i + 1, j) : f(i, j + 1), t = (0.5 - a) / (b - a);
          pts.set(id, kind === "h" ? [i + t + 0.5, j + 0.5] : [i + 0.5, j + t + 0.5]);
        }
        return id;
      };
      const link = (a, b) => { (adj.get(a) || adj.set(a, []).get(a)).push(b); (adj.get(b) || adj.set(b, []).get(b)).push(a); };
      for (let j = 0; j < Hh - 1; j++) for (let i = 0; i < W - 1; i++) {
        const k = (f(i, j) >= 0.5 ? 1 : 0) | (f(i + 1, j) >= 0.5 ? 2 : 0) | (f(i + 1, j + 1) >= 0.5 ? 4 : 0) | (f(i, j + 1) >= 0.5 ? 8 : 0);
        if (k === 0 || k === 15) continue;
        const Tp = () => eid("h", i, j), R = () => eid("v", i + 1, j), B = () => eid("h", i, j + 1), L = () => eid("v", i, j);
        switch (k) {
          case 1: case 14: link(L(), Tp()); break;
          case 2: case 13: link(Tp(), R()); break;
          case 3: case 12: link(L(), R()); break;
          case 4: case 11: link(R(), B()); break;
          case 5: link(L(), Tp()); link(R(), B()); break;
          case 6: case 9: link(Tp(), B()); break;
          case 7: case 8: link(L(), B()); break;
          case 10: link(Tp(), R()); link(L(), B()); break;
        }
      }
      // walk the single closed contour
      const start = adj.keys().next().value, loop = [start], seen = new Set([start]);
      let cur = start;
      for (;;) {
        const next = adj.get(cur).find((n) => !seen.has(n));
        if (!next) break;
        seen.add(next); loop.push(next); cur = next;
      }
      let P = loop.map((id) => { const q = pts.get(id); return V2(X0 + q[0] * RES, S0 + q[1] * RES); });
      // thin out the points (the contour is already sub-pixel accurate) and make the winding counter-clockwise
      const thin = [P[0]];
      for (let i = 1; i < P.length; i++) if (P[i].distanceTo(thin[thin.length - 1]) > 0.02) thin.push(P[i]);
      let area = 0; thin.forEach((p, i) => { const q = thin[(i + 1) % thin.length]; area += p.x * q.y - q.x * p.y; });
      return area < 0 ? thin.reverse() : thin;
    })();

    // inward offset of a counter-clockwise polygon (mitred), used for the inner face of the wall
    const inset = (P, d) => P.map((b, i) => {
      const a = P[(i + P.length - 1) % P.length], c = P[(i + 1) % P.length];
      const e1 = V2(b.x - a.x, b.y - a.y).normalize(), e2 = V2(c.x - b.x, c.y - b.y).normalize();
      const n1 = V2(-e1.y, e1.x), n2 = V2(-e2.y, e2.x), bis = V2(n1.x + n2.x, n1.y + n2.y), len = bis.length();
      if (len < 1e-6) return b.clone();
      bis.divideScalar(len);
      const k = d / Math.max(0.55, bis.dot(n1));
      return V2(b.x + bis.x * k, b.y + bis.y * k);
    });
    const innerOutline = inset(outline, T);

    const PC = (H + CT) / 2;                                        // roll axis height: the middle of the closed case
    const rig = new THREE.Group(); scene.add(rig);
    const flip = new THREE.Group(); flip.position.y = PC; rig.add(flip);
    const model = new THREE.Group(); model.position.y = -PC; flip.add(model);

    /* ---------- the tray: floor, one continuous wall, lugs, ports ---------- */
    const base = new THREE.Group(); model.add(base);
    const explodeParts = []; // [object, lift along its own up axis, stagger delay]
    const labelDefs = [];    // [anchor object, name, purpose, side of the dot the text sits on, vertical nudge in px]
    const anchorOn = (parent, x, y, z) => { const a = new THREE.Object3D(); a.position.set(x, y, z); parent.add(a); return a; };

    const floorShape = new THREE.Shape(outline);
    // the 11 x 6 vent grid belongs to the FRONT face. Seen from inside (this view) it sits on the left under the Pi, as in the CAD;
    // after the case rolls over it appears at the right of the front, as in the photos
    for (let r = 0; r < 6; r++) for (let c = 0; c < 11; c++) floorShape.holes.push(holeAt(-0.445 + (c - 5) * 0.139, -(0.12 + (r - 2.5) * 0.142), 0.052));
    base.add(mesh(ext(floorShape, 0.05), black));

    const wallShape = new THREE.Shape(outline); wallShape.holes.push(new THREE.Path(innerOutline));
    base.add(mesh(ext(wallShape, H), black));

    [-1, 1].forEach((sx) => {                                     // tall rounded lugs on the body sides
      const lug = mesh(ext(new THREE.Shape(rrVar(0.16, 0.64, [0.07, 0.07, 0.07, 0.07], 8)), 0.3), black);
      lug.position.set(sx * (BW / 2 + 0.06), 0.12, 0); base.add(lug);
    });
    [[-1.3, 0.34], [-0.2, 0.18]].forEach(([x, w]) => { const n = box(w, 0.1, 0.05, blackSmooth); n.position.set(x, 0.17, BD / 2 + 0.005); base.add(n); });
    const sq = box(0.28, 0.2, 0.04, silver); sq.position.set(1.45, 0.3, BD / 2 + 0.01); base.add(sq);
    [[-1.5, 0.4], [-0.05, 0.4], [-1.5, -0.4], [-0.05, -0.4]].forEach(([x, z]) => {
      const p = cyl(0.05, 0.17, silver, 14); p.position.set(x, 0.125, z); base.add(p);
    });

    /* ---------- Raspberry Pi 3B ---------- */
    const pi = new THREE.Group(); pi.position.set(-0.72, 0.24, 0.02); base.add(pi);
    {
      const W = 1.75, D = 1.1;
      pi.add(new THREE.Mesh(new THREE.BoxGeometry(W, 0.05, D), [pcbSide, pcbSide, piTop, pcbSide, pcbSide, pcbSide]));
      const eth = box(0.4, 0.28, 0.34, silver); eth.position.set(-W / 2 + 0.13, 0.16, 0.36); pi.add(eth);
      [-0.24, 0.03].forEach((z) => {
        const u = box(0.4, 0.28, 0.26, silver); u.position.set(-W / 2 + 0.13, 0.16, z); pi.add(u);
        const hole = box(0.02, 0.2, 0.2, blackSmooth); hole.position.set(-W / 2 - 0.075, 0.16, z); pi.add(hole);
      });
      const e = box(0.02, 0.18, 0.28, blackSmooth); e.position.set(-W / 2 - 0.075, 0.16, 0.36); pi.add(e);
      [[-0.55, 0.12, 0.07], [-0.1, 0.34, 0.12], [0.42, 0.14, 0.14]].forEach(([x, w, h]) => { const p = box(w, h, 0.17, silver); p.position.set(x, 0.045 + h / 2, D / 2 - 0.07); pi.add(p); });
      const sd = box(0.17, 0.03, 0.3, silver); sd.position.set(W / 2 - 0.05, -0.02, 0); pi.add(sd);
      const hdr = box(1.0, 0.1, 0.1, blackSmooth); hdr.position.set(0.05, 0.07, -D / 2 + 0.07); pi.add(hdr);
      const pins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.014, 0.1, 0.014), gold, 40);
      const m4 = new THREE.Matrix4();
      for (let i = 0; i < 20; i++) for (let r = 0; r < 2; r++) { m4.setPosition(-0.45 + i * 0.05 + 0.05, 0.16, -D / 2 + 0.045 + r * 0.05); pins.setMatrixAt(i * 2 + r, m4); }
      pi.add(pins);
    }

    labelDefs.push([anchorOn(pi, 0.25, 0.08, 0.1), "Raspberry Pi 3B", "The brain. Runs the vision and speech code, reads the sensors and the cameras, and does the thinking on the device.", "l", -10]);

    /* ---------- IMU and compass breakouts beside the Pi, wired to its GPIO header ---------- */
    const sensors = new THREE.Group(); base.add(sensors);
    const SENSOR_Y = 0.5; // raised on standoffs so they sit above the rainbow harness
    // both sit in the neck between the two cameras, one behind the other, so each footprint is small
    [[-0.98, 0x5b3a8c, "BMI160", "Motion sensor (accelerometer + gyroscope). Tells the device how it is moving and tilting."],
     [-1.3, 0x2b5fa8, "HMC5883L", "Magnetometer (digital compass). Gives the heading, so the device knows which way it faces."]].forEach(([z, col, name, why], k) => {
      const g = new THREE.Group(); g.position.set(0, SENSOR_Y, z); sensors.add(g);
      g.add(mesh(new THREE.BoxGeometry(0.34, 0.04, 0.22), new THREE.MeshStandardMaterial({ color: col, roughness: 0.5 })));
      const chip = box(0.1, 0.04, 0.1, blackSmooth); chip.position.set(0.06, 0.04, -0.02); g.add(chip);
      const hdr = box(0.26, 0.07, 0.04, blackSmooth); hdr.position.set(0, 0.055, 0.08); g.add(hdr);
      [-0.13, 0.13].forEach((px) => [-0.08, 0.08].forEach((pz) => { const p = cyl(0.025, SENSOR_Y - 0.05, silver, 10); p.position.set(px, -(SENSOR_Y - 0.05) / 2, pz); g.add(p); }));
      [0xd03a2c, 0x2a2a2a, 0xe6c52f, 0x23924a].forEach((wc, i) => {
        const m = new THREE.MeshStandardMaterial({ color: wc, roughness: 0.45 });
        const a = V3((i - 1.5) * 0.06, SENSOR_Y + 0.07, z + 0.08), e = V3(-0.35 + (k * 4 + i) * 0.03, 0.42, -0.52);
        sensors.add(tube([a, V3(a.x * 0.6 + e.x * 0.4, 0.56, (a.z + e.z) / 2), e], 0.012, m, 24));
      });
      labelDefs.push([anchorOn(g, 0, 0.06, 0), name, why, "r", 0]);
    });
    explodeParts.push([sensors, 1.15, 0.1]);

    /* ---------- neck: wire socket and the rainbow harness from the Pi's GPIO header ---------- */
    const SOCKET_Z = -(BD / 2 + 0.8);
    const harness = new THREE.Group(); base.add(harness);          // socket + wires, lifted with the Pi in the exploded view
    const socket = box(0.3, 0.16, 0.12, blackSmooth); socket.position.set(0, 0.13, SOCKET_Z); harness.add(socket);
    const socketPins = new THREE.InstancedMesh(new THREE.BoxGeometry(0.02, 0.06, 0.02), gold, 7);
    { const m = new THREE.Matrix4(); for (let i = 0; i < 7; i++) { m.setPosition(-0.15 + i * 0.05, 0.24, SOCKET_Z); socketPins.setMatrixAt(i, m); } harness.add(socketPins); }
    const WIRES = [0xd03a2c, 0xe88a1f, 0x7a4a2a, 0xe6c52f, 0xeeeeea, 0x2f62c4, 0x23924a];
    WIRES.forEach((col, i) => {
      const gx = -1.12 + i * 0.1, sx = -0.15 + i * 0.05;
      const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 });
      harness.add(tube([V3(gx, 0.46, -0.43), V3((gx + sx) * 0.4, 0.46 + i * 0.004, -0.6), V3(sx, 0.38, -0.95), V3(sx, 0.27, SOCKET_Z + 0.05)], 0.02, m, 28));
    });

    /* ---------- camera pods: board and lens inside each, strap ear on the wall ---------- */
    const podFrame = (side) => {
      const g = new THREE.Group(); g.position.set(side * PODX, 0, -POD_S); g.rotation.y = -side * TILT; return g;
    };
    [-1, 1].forEach((side) => {
      const sx = -side, g = podFrame(side); base.add(g);
      const inner = new THREE.Group(), outer = new THREE.Group(); g.add(inner, outer); // camera module / white eye, separate in the exploded view
      const board = box(0.62, 0.05, 0.62, pcbGreen); board.position.set(sx * LENS_DX, 0.15, 0); inner.add(board);
      const lens = cyl(0.13, 0.12, blackSmooth, 24); lens.position.set(sx * LENS_DX, 0.085, 0); inner.add(lens);
      // the white eye on the outer face of the shell (it faces down while the case lies open), with the lens disc and its hole
      const eye = mesh(ext(podShape(0.02, sx), 0.008, false), white); eye.position.y = -0.02; outer.add(eye);
      const ring = cyl(LENS_R, 0.022, lensMat, 48); ring.position.set(sx * LENS_DX, -0.03, 0); outer.add(ring);
      const rimMesh = cyl(0.075, 0.026, new THREE.MeshStandardMaterial({ color: 0x3c3c3a, roughness: 0.6 }), 24); rimMesh.position.set(sx * LENS_DX, -0.034, 0); outer.add(rimMesh);
      const pupil = cyl(0.034, 0.03, voidMat, 16); pupil.position.set(sx * LENS_DX, -0.038, 0); outer.add(pupil);
      // camera ribbon: four thin wires from the socket on the neck to the edge of this camera board
      g.updateMatrix();
      [0xd03a2c, 0x2a2a2a, 0xe6c52f, 0xeeeeea].forEach((col, i) => {
        const m = new THREE.MeshStandardMaterial({ color: col, roughness: 0.45 });
        const a = V3(side * (0.03 + i * 0.03), 0.22, SOCKET_Z - 0.04);
        const e = V3(sx * 0.64, 0.19, (i - 1.5) * 0.08).applyMatrix4(g.matrix);
        const mid = a.clone().lerp(e, 0.5); mid.y = 0.3;
        harness.add(tube([a, V3(mid.x, 0.28, mid.z + 0.02), V3(e.x + (a.x - e.x) * 0.15, 0.26, e.z), e], 0.016, m, 20));
      });
      labelDefs.push([anchorOn(inner, sx * LENS_DX, 0.2, 0), "eMeet C100 webcam", side < 0 ? "Left eye. A USB webcam module that captures the video the device sees." : "Right eye. A second webcam about 5 cm from the first, so the two views give depth.", side < 0 ? "l" : "r", side < 0 ? 0 : -40]);
      explodeParts.push([inner, 1.15, 0.1]); // camera modules lift with the Pi and harness so the cables stay attached; the eyes stay on the shell
      const ear = mesh(ext(new THREE.Shape(rrVar(0.64, 0.14, [0.05, 0.05, 0.05, 0.05], 6)), 0.1), black);
      ear.position.set(sx * 0.16, H - 0.14, -(PD / 2 + 0.03)); g.add(ear);
    });

    /* ---------- the back cover: ONE plain plate with the outline of the whole device, hinged at the back ---------- */
    const coverPivot = new THREE.Group(); coverPivot.position.set(0, H, -HINGE_S); model.add(coverPivot);
    const cover = new THREE.Group(); cover.position.z = HINGE_S; coverPivot.add(cover);
    cover.add(mesh(ext(new THREE.Shape(outline), CT), black));
    explodeParts.push([cover, 2.1, 0.0], [pi, 1.15, 0.1], [harness, 1.15, 0.1]);
    explodeParts.forEach((e) => { e.push(e[0].position.y); }); // remember each rest height
    const EX_SPAN = 0.7; // share of the hover ramp each part spends travelling; delays stagger the rest
    let exFrom = 0, exT0 = 0, exGoal = 0, exDur = 1; // hover tween
    let ex = 0, exTarget = 0, pinned = false, pinP = 0, hoverOff = false;

    /* ---------- part labels (HTML), shown while exploded and pinned to their parts ---------- */
    const labels = labelDefs.map(([anchor, name, why, side]) => {
      const el = document.createElement("div"); el.className = "glabel"; el.setAttribute("aria-hidden", "true");
      el.innerHTML = '<i class="glabel__dot"></i><i class="glabel__line"></i><div class="glabel__box"><b></b><span></span></div>';
      el.querySelector("b").textContent = name; el.querySelector("span").textContent = why;
      canvas.parentElement.appendChild(el);
      return { el, anchor, side, dot: el.children[0], line: el.children[1], box: el.children[2], x: 0, y: 0 };
    });
    const lp = new THREE.Vector3(), corner = new THREE.Vector3();
    // dots sit on the parts; the text boxes line up in a column on each side of the model, stacked so they never overlap
    const showLabels = !(opts && opts.labels === false);   // the hero turns the part labels off
    if (!showLabels) labels.forEach(({ el }) => { el.style.display = "none"; });
    const exK = (opts && opts.spread) || 1;                // how far the parts travel when exploded (the hero spreads them wider)
    function placeLabels() {
      if (!showLabels) return;   // labels are display:none (set once below), so nothing to do per frame
      const a = seg(ex, 0.55, 1);
      labels.forEach(({ el }) => { el.style.opacity = a; });
      if (a <= 0) return;
      const ox = canvas.offsetLeft, oy = canvas.offsetTop;
      let minX = 1e9, maxX = -1e9;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).project(cam);
        const px = ox + (corner.x * 0.5 + 0.5) * w; minX = Math.min(minX, px); maxX = Math.max(maxX, px);
      }
      labels.forEach((l) => { l.anchor.getWorldPosition(lp).project(cam); l.x = ox + (lp.x * 0.5 + 0.5) * w; l.y = oy + (-lp.y * 0.5 + 0.5) * h; });
      ["l", "r"].forEach((side) => {
        let bottom = oy + 56;
        labels.filter((l) => l.side === side).sort((p, q) => p.y - q.y).forEach((l) => {
          const bw = l.box.offsetWidth, bh = l.box.offsetHeight, m = innerWidth < 768 ? 6 : 16;
          const bx = side === "r" ? Math.min(maxX + m, ox + w - bw - 8) : Math.max(minX - m - bw, ox + 8);
          const by = Math.max(l.y - bh / 2, bottom); bottom = by + bh + 8;
          const ex2 = side === "r" ? bx : bx + bw, ey = by + Math.min(bh / 2, 22);
          const len = Math.hypot(ex2 - l.x, ey - l.y), ang = Math.atan2(ey - l.y, ex2 - l.x);
          l.dot.style.transform = `translate(${l.x}px, ${l.y}px)`;
          l.line.style.transform = `translate(${l.x}px, ${l.y}px) rotate(${ang}rad)`; l.line.style.width = len + "px";
          l.box.style.transform = `translate(${bx}px, ${by}px)`;
        });
      });
    }
    let backYaw = 0, backPitch = 0, backT0 = 0; const BACK_MS = 1100;
    let viewManual = false; // set by setView(): the page steers the camera, so the spring-back below stays out of the way
    let dragYaw = 0, dragPitch = 0, dragging = false, dirty = false; // drag to look around; it springs back on release

    // soft contact shadow
    const shadow = (() => {
      const c = document.createElement("canvas"); c.width = c.height = 128;
      const x = c.getContext("2d"); const g = x.createRadialGradient(64, 64, 4, 64, 64, 62);
      g.addColorStop(0, "rgba(20,22,24,.38)"); g.addColorStop(1, "rgba(20,22,24,0)");
      x.fillStyle = g; x.fillRect(0, 0, 128, 128);
      const m = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false }));
      m.rotation.x = -Math.PI / 2; m.position.y = -0.03; scene.add(m); return m;
    })();
    if (opts && opts.shadow === false) shadow.visible = false;   // the hero floats the model on the page, no ground

    /* ---------- state as a pure function of scroll progress ---------- */
    const OPEN_ANGLE = 1.78; // the cover stands up past vertical and leans back over its hinge
    let target = 0, cur = -1, active = false, w = 0, h = 0;
    const bounds = new THREE.Box3(), ctr = new THREE.Vector3(), sz = new THREE.Vector3(), dir = new THREE.Vector3();

    // Hover area: the model's on-screen box while assembled, frozen once it starts exploding. The exploded
    // model grows, the camera pulls back and the cursor can end up over empty space; testing against this
    // fixed box keeps hover stable until the pointer really leaves the original area.
    let restRect = null;
    function captureRest() {
      cam.updateMatrixWorld();
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (let i = 0; i < 8; i++) {
        corner.set(i & 1 ? bounds.max.x : bounds.min.x, i & 2 ? bounds.max.y : bounds.min.y, i & 4 ? bounds.max.z : bounds.min.z).project(cam);
        const px = (corner.x * 0.5 + 0.5) * w, py = (-corner.y * 0.5 + 0.5) * h;
        x0 = Math.min(x0, px); x1 = Math.max(x1, px); y0 = Math.min(y0, py); y1 = Math.max(y1, py);
      }
      restRect = [x0 - 16, y0 - 16, x1 + 16, y1 + 16];
    }

    function apply(p) {
      explodeParts.forEach(([o, dy, delay, y0]) => { o.position.y = y0 + dy * exK * seg(ex, delay, delay + EX_SPAN); });
      const open = 1 - seg(p, 0.5, 0.78);          // the back cover swings down onto the shell
      const roll = seg(p, 0.8, 0.98);              // then the closed case rolls over to show its front
      coverPivot.rotation.x = -OPEN_ANGLE * open;
      flip.rotation.z = Math.PI * roll;
      flip.position.y = PC + 1.1 * Math.sin(Math.PI * roll);

      // camera: open from the front, round to the back to watch the cover close, then back to the front as the case rolls over
      const yaw = yawAt(p) + dragYaw, pitch = clamp(pitchAt(p) + dragPitch, 0.15, 1.5);
      bounds.setFromObject(model); bounds.getCenter(ctr); bounds.getSize(sz);
      const vf = (cam.fov * Math.PI) / 180, hf = 2 * Math.atan(Math.tan(vf / 2) * cam.aspect);
      const fit = lerp(1.32, 1.05, seg(p, 0.5, 0.78)); // the open cover stands tall, so leave more room until it closes
      const dist = (sz.length() * 0.5 * fit) / Math.sin(Math.min(vf, hf) / 2);
      dir.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
      cam.position.copy(ctr).addScaledVector(dir, dist);
      cam.lookAt(ctr);
      shadow.position.x = ctr.x; shadow.position.z = ctr.z;
      if (ex < 0.001) captureRest();
      const closed = seg(p, 0.5, 0.78);
      shadow.scale.set(lerp(8.6, 6.4, closed), lerp(8.2, 5.6, closed), 1);
    }

    function size() {
      const cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (!cw || !ch || (cw === w && ch === h)) return;
      w = cw; h = ch;
      renderer.setSize(cw, ch, false);
      cam.aspect = cw / ch;
      cam.fov = cw / ch < 0.9 ? 44 : cw / ch < 1.3 ? 36 : 30;
      cam.updateProjectionMatrix();
      cur = -1;
    }

    function frame() {
      if (!active) return;
      size();
      const d = target - (cur < 0 ? target : cur);
      if (exTarget !== exGoal) { exFrom = ex; exT0 = performance.now(); exGoal = exTarget; exDur = 1100 * Math.max(0.35, Math.abs(exGoal - ex)); }
      const de = exGoal - ex;
      if (!dragging && !viewManual && (dragYaw || dragPitch)) {
        const t = clamp((performance.now() - backT0) / BACK_MS), k = 1 - ease(t); // ease in and out back to rest
        dragYaw = backYaw * k; dragPitch = backPitch * k;
        if (t >= 1) dragYaw = dragPitch = 0;
        dirty = true;
      }
      if (cur >= 0 && !dirty && Math.abs(d) < 0.0004 && Math.abs(de) < 0.0005) return;
      dirty = false;
      // linear in time; each part then eases in and out through seg(), staggered by its delay
      ex = clamp((performance.now() - exT0) / exDur) >= 1 ? exGoal : exFrom + (exGoal - exFrom) * clamp((performance.now() - exT0) / exDur);
      cur = cur < 0 ? target : Math.abs(d) < 0.0004 ? target : cur + d * 0.14; // damped follow, reversible both ways
      apply(cur);
      renderer.render(scene, cam);
      placeLabels();
    }

    /* ---------- hover: explode while the pointer is over the model (touch: tap toggles) ---------- */
        const overModel = (e) => {
      if (!restRect) return false;
      const r = canvas.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      return x >= restRect[0] && x <= restRect[2] && y >= restRect[1] && y <= restRect[3];
    };
    // hover explodes; a click pins it open until the next click or scroll
    const hoverExplode = !(opts && opts.hover === false);   // the hero drives the explode from scroll and keeps only drag-to-look
    if (hoverExplode) {
      canvas.addEventListener("pointermove", (e) => {
        if (e.pointerType !== "mouse") return;
        const over = overModel(e);
        if (!over) hoverOff = false;
        exTarget = pinned || (over && !hoverOff) ? 1 : 0;
      });
      canvas.addEventListener("pointerleave", (e) => { if (e.pointerType === "mouse") { hoverOff = false; exTarget = pinned ? 1 : 0; } });
    }
    let lx = 0, ly = 0, moved = 0;
    canvas.addEventListener("pointerdown", (e) => { dragging = true; moved = 0; lx = e.clientX; ly = e.clientY; canvas.setPointerCapture(e.pointerId); canvas.style.cursor = "grabbing"; });
    canvas.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      const dx = e.clientX - lx, dy = e.clientY - ly; lx = e.clientX; ly = e.clientY; moved += Math.abs(dx) + Math.abs(dy);
      dragYaw += dx * 0.009; dragPitch = clamp(dragPitch + dy * 0.006, -0.7, 0.6); dirty = true;
    });
    const endDrag = () => { dragging = false; canvas.style.cursor = ""; backYaw = dragYaw; backPitch = dragPitch; backT0 = performance.now(); };
    canvas.addEventListener("pointerup", endDrag); canvas.addEventListener("pointercancel", endDrag);
    if (hoverExplode) canvas.addEventListener("click", (e) => { if (moved > 6) return;
      if (pinned) { pinned = false; hoverOff = true; exTarget = 0; }
      else if (overModel(e)) { pinned = true; pinP = target; exTarget = 1; }
    });

    return {
      setProgress(p) {
        p = clamp(p);
        if (pinned && Math.abs(p - pinP) > 0.004) { pinned = false; hoverOff = true; exTarget = 0; } // scrolling closes it
        target = p;
      },
      // drive the exploded view directly (0 = assembled, 1 = fully exploded), e.g. from scroll; cancels any hover tween
      // swing the camera around the model by `yaw` radians (negative: the device appears to turn to face the right)
      setView(yaw, pitch = 0) { viewManual = true; dragYaw = yaw; dragPitch = pitch; dirty = true; },
      setExplode(v) { ex = exTarget = exGoal = clamp(v); pinned = false; hoverOff = false; dirty = true; },
      setActive(a) { active = a; if (a) cur = -1; },
      frame,
      resize: size,
      renderOnce() { size(); cur = target; apply(cur); renderer.render(scene, cam); placeLabels(); },
      dispose() { labels.forEach(({ el }) => el.remove()); renderer.dispose(); },
    };
  };
})();

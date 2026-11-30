(() => {
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const root = document.documentElement;
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));

  const PROJECTS = window.PROJECTS || [];
  const ARCHIVE = window.ARCHIVE || [];
  const HACKATHONS = window.HACKATHONS || [];
  const GH = window.GH || "https://github.com/Xrnozy/";

  // data.js stores some titles in capitals; show them the way each project spells itself
  const NAMES = { "gabai-iot": "GabAi IoT", oficina: "Oficina", alalay: "Alalay", reframe: "Reframe", elunsad: "eLunsad", civx: "CiVX", fourier: "Fourier Editor", fixit: "Fix it with Scrum", macro: "Macro Studio", lumenguide: "LumenGuide" };
  const nameOf = (p) => NAMES[p.id] || p.title;

  // Each project gets one quiet backdrop tint taken from the colour of its own app
  const TINTS = { "gabai-iot": "#d9e1ea", oficina: "#dde8df", alalay: "#ebe2da", reframe: "#e3e3ee", elunsad: "#f3e8bd", civx: "#d6e8de", fourier: "#eadfe8", fixit: "#d9ecc9", macro: "#dfe4f3", lumenguide: "#e4e2dc" };
  const tintOf = (p) => TINTS[p.id] || "#e3e5e1";

  /* ---------- Product cover: main screenshot plus a smaller second one, framed on the tint ---------- */
  function cover(p, eager) {
    const [a, b] = p.shots;
    const sub = b ? `<img class="cover__sub" src="${b.f}" width="${b.w}" height="${b.h}" alt="" loading="${eager ? "eager" : "lazy"}" decoding="async">` : "";
    return `<div class="cover${b ? "" : " cover--solo"}" style="--tint:${tintOf(p)}">
      <img class="cover__main" src="${a.f}" width="${a.w}" height="${a.h}" alt="${esc(a.c)}" loading="${eager ? "eager" : "lazy"}" decoding="async"${eager ? ' fetchpriority="high"' : ""}>${sub}</div>`;
  }

  /* ---------- Render content from data.js ---------- */
  /* ---------- Hero model: the GabAi IoT device, closed and facing front. Static and not interactive. ---------- */
  const heroCanvas = $("#heroCanvas");
  const loadScript = (src) => new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });
  const modelScripts = (async () => {
    if (!window.THREE) await loadScript("assets/vendor/three.min.js");
    if (!window.createGabaiDevice) await loadScript("js/gabai-model.js");
  })();
  // The model build and first render are heavy and block the page for a moment. They wait for startModel(): the
  // loader calls it once the screen is solid black, so the freeze happens where nobody can see it.
  let startModel; const modelGate = new Promise((r) => { startModel = r; });
  setTimeout(startModel, 6000);   // safety: never leave the hero without its model
  const heroModel = Promise.all([modelScripts, modelGate]).then(() => {
    const dev = window.createGabaiDevice(heroCanvas, { shadow: false, labels: false, hover: false, maxPixelRatio: 1.25 });
    if (!dev) return null;
    // progress 1 = closed, front face showing. It starts assembled and facing front: the silhouette is taken from this pose
    dev.setProgress(1); dev.setActive(true); dev.setExplode(0);
    dev.renderOnce();
    addEventListener("resize", () => dev.renderOnce());
    return dev;
  }).catch(() => null);

  /* The loader's shrinking shape is the model's own silhouette. Render the model once, large, keep only its
     alpha as a black bitmap, and find the point inside it with the biggest clearance: scaled up around that
     point, the silhouette fills the whole screen, and shrinking it back reveals the outline. */
  const heroSilhouette = heroModel.then((dev) => {
    if (!dev) return null;
    // re-render the same device (its shaders are already compiled) into the canvas, enlarged and off-screen
    const prevStyle = heroCanvas.style.cssText;   // keeps the loader's inline opacity
    heroCanvas.style.cssText = prevStyle + ";position:fixed;left:-9999px;top:0;width:1280px;height:960px";
    dev.resize(); dev.renderOnce();
    const tmp = heroCanvas;
    const W = tmp.width, H = tmp.height;
    const c2 = document.createElement("canvas"); c2.width = W; c2.height = H;
    const x = c2.getContext("2d", { willReadFrequently: true });
    x.drawImage(tmp, 0, 0);
    const img = x.getImageData(0, 0, W, H), px = img.data;
    // alpha ramp 110..190 drops the soft ground shadow and keeps a clean edge
    for (let i = 0; i < px.length; i += 4) {
      const a = px[i + 3];
      px[i] = 18; px[i + 1] = 19; px[i + 2] = 20;
      px[i + 3] = a < 110 ? 0 : a > 190 ? 255 : ((a - 110) * 255) / 80;
    }
    x.putImageData(img, 0, 0);
    // clearance map on an 8px grid (two-pass chamfer): the cell farthest from any edge is the zoom centre
    const g = 8, gw = Math.floor(W / g), gh = Math.floor(H / g), dist = new Float32Array(gw * gh);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) dist[j * gw + i] = px[(((j * g + 4) * W) + (i * g + 4)) * 4 + 3] > 200 ? 1e6 : 0;
    const at = (i, j) => (i < 0 || j < 0 || i >= gw || j >= gh ? 0 : dist[j * gw + i]);
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) { const k = j * gw + i; dist[k] = Math.min(dist[k], at(i - 1, j) + 1, at(i, j - 1) + 1, at(i - 1, j - 1) + 1.414, at(i + 1, j - 1) + 1.414); }
    for (let j = gh - 1; j >= 0; j--) for (let i = gw - 1; i >= 0; i--) { const k = j * gw + i; dist[k] = Math.min(dist[k], at(i + 1, j) + 1, at(i, j + 1) + 1, at(i + 1, j + 1) + 1.414, at(i - 1, j + 1) + 1.414); }
    let best = 0, bi = 0, bj = 0;
    for (let j = 0; j < gh; j++) for (let i = 0; i < gw; i++) if (dist[j * gw + i] > best) { best = dist[j * gw + i]; bi = i; bj = j; }
    heroCanvas.style.cssText = prevStyle;   // back to its place in the layout
    dev.resize(); dev.renderOnce();
    // the canvas itself is the silhouette source: no PNG encode / decode
    return { src: c2, cx: ((bi + 0.5) * g) / W, cy: ((bj + 0.5) * g) / H, r: (best * g) / W };
  }).catch(() => null);

  $("#panels").innerHTML = PROJECTS.map((p, i) => `<article class="panel" data-i="${i}">
      <div class="panel__inner">
        <figure class="work__media">${cover(p, false)}</figure>
        <div class="work__bar"><h3>${esc(nameOf(p))}</h3><span>${esc(p.meta.Status)}</span></div>
        <div class="work__meta">
          <p>${esc(p.tag)}</p>
          <button class="work__open" type="button" aria-label="Open ${esc(nameOf(p))} case study">Case study <i class="ico ico--r" aria-hidden="true"></i></button>
        </div>
      </div>
    </article>`).join("");

  /* Hackathons in three tiers: results first, then what was built, then everything else */
  const RANK = { Champion: 0, "2nd Place": 1, "National Finalist": 2, "Top 10": 3 };
  const awards = HACKATHONS.filter((h) => h.award).sort((a, b) => (RANK[a.award] ?? 9) - (RANK[b.award] ?? 9));
  const builds = HACKATHONS.filter((h) => !h.award && h.project);
  const rest = HACKATHONS.filter((h) => !h.award && !h.project);
  const link = (h) => (h.url ? `<a href="${h.url}" target="_blank" rel="noopener">${esc(h.project)}</a>` : esc(h.project));

  $("#hackStat").textContent = `${HACKATHONS.length} entered, ${awards.length} with a result`;
  $("#hackAwards").innerHTML = awards.map((h, i) => `<li class="award${i === 0 ? " award--top" : ""}">
      <p class="award__what">${esc(h.award)}</p>
      <div><p class="award__event">${esc(h.name)}</p>${h.project ? `<p class="award__proj">With ${link(h)}</p>` : ""}</div>
    </li>`).join("");
  $("#hackBuilds").innerHTML = builds.map((h) => `<li><a class="build" href="${h.url}" target="_blank" rel="noopener">
      <span class="build__name">${esc(h.project)}<i class="ico ico--ne" aria-hidden="true"></i></span><span class="build__event">${esc(h.name)}</span></a></li>`).join("");
  $("#hackRest").innerHTML = rest.map((h) => `<li>${esc(h.name)}</li>`).join("");

  $("#arcList").innerHTML = ARCHIVE.map((a) => `<li>
    <a class="arc__item" href="${a.url}" target="_blank" rel="noopener">
      <h3>${esc(a.name)}<i class="ico ico--ne" aria-hidden="true"></i></h3>
      <p class="arc__meta">${esc(a.lang)}, ${esc(a.year)}</p>
      <p class="arc__desc">${esc(a.desc)}</p>
      ${a.img ? `<img class="arc__thumb" src="${a.img}" width="208" height="130" alt="" loading="lazy" decoding="async">` : ""}
    </a></li>`).join("");

  /* ---------- Case study dialog ---------- */
  const dialog = $("#case");
  function openCase(p) {
    $(".case__tag", dialog).textContent = p.tag;
    $(".case__title", dialog).textContent = nameOf(p);
    $(".case__lede", dialog).textContent = p.lede;
    $(".case__facts", dialog).innerHTML = p.facts.map((f) => `<li>${esc(f)}</li>`).join("");
    $(".case__meta", dialog).innerHTML = Object.entries(p.meta).map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join("");
    const repo = $(".case__repo", dialog);
    repo.hidden = !p.repo;   // some projects have no public repository
    if (p.repo) repo.href = GH + p.repo;
    $(".case__gallery", dialog).innerHTML = p.shots.map((s) =>
      `<figure><div class="frame" style="--tint:${tintOf(p)}"><img src="${s.f}" width="${s.w}" height="${s.h}" alt="${esc(s.c)}" loading="lazy" decoding="async"></div><figcaption>${esc(s.c)}</figcaption></figure>`
    ).join("");
    root.style.overflow = "hidden";
    dialog.showModal();
    dialog.scrollTop = 0;
  }
  $$(".panel").forEach((panel, i) => $(".work__open", panel).addEventListener("click", () => openCase(PROJECTS[i])));
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });
  dialog.addEventListener("close", () => { root.style.overflow = ""; $(".case__gallery", dialog).innerHTML = ""; });

  /* ---------- Art gallery (images come from the shared Drive folder) ---------- */
  const ART = window.ART || { design: [], drawing: [] };
  const thumb = (id, w) => `https://drive.google.com/thumbnail?id=${id}&sz=w${w}`;
  const art = {
    design: ART.design.map(([id, t, w, h]) => ({ id, t, w, h })),
    drawing: ART.drawing.map(([id, w, h, crop], i) => ({ id, t: `Drawing ${i + 1}`, w, h, crop })),
  };
  const kind = (g) => (g === "design" ? "Graphic design" : "Drawing");
  const artImg = (it, g, w) => `<img src="${thumb(it.id, w)}" width="${it.w}" height="${it.h}" alt="" loading="lazy" decoding="async" draggable="false"${it.crop ? ` style="position:absolute;max-width:none;width:${it.crop}%;height:${it.crop}%;left:-${(it.crop - 100) / 2}%;top:-${(it.crop - 100) / 2}%"` : ""}>`;

  $("#artStat").textContent = `${art.design.length} designs, ${art.drawing.length} drawings`;
  // three of the pencil drawings double as graphic elements in the Hackathons section
  $("#hackSketches").innerHTML = [6, 8, 19].map((i) => art.drawing[i]).filter(Boolean)
    .map((it) => `<img class="sketch" src="${thumb(it.id, 640)}" alt="" loading="lazy" decoding="async">`).join("");
  $("#artHint").textContent = `${art.drawing.length} pencil drawings. Pick one up, flip it, drop it off the table.`;

  /* ---- GRAPHIC DESIGN: a horizontal reel. The scroll motion lives in the ART block near the end of this file. ---- */
  const reel = $("#artReel");
  const track = $("#artDesign");
  const pad2 = (n) => String(n).padStart(2, "0");
  track.innerHTML = art.design.map((it, i) => `<figure class="card" style="--ar:${it.w / it.h}">
      <button class="art__btn card__btn" type="button" data-g="design" data-i="${i}" aria-label="Open graphic design ${i + 1}: ${esc(it.t)}"><span class="card__tilt">${artImg(it, "design", 960)}</span></button>
      <figcaption><span>${pad2(i + 1)}</span>${esc(it.t)}</figcaption></figure>`).join("");
  $("#reelTot").textContent = pad2(art.design.length);

  const lb = $("#lb");
  const lbImg = $(".lb__img", lb);
  const cur = { g: "design", i: 0 };
  function showArt() {
    const list = art[cur.g];
    const it = list[cur.i];
    lbImg.classList.remove("is-ready");
    lbImg.onload = () => lbImg.classList.add("is-ready");
    lbImg.alt = `${kind(cur.g)} by Dominic Casinto`;
    lbImg.src = thumb(it.id, 1600);
    $(".lb__cap", lb).textContent = `${cur.i + 1} / ${list.length}`;
  }
  const stepArt = (d) => { const n = art[cur.g].length; cur.i = (cur.i + d + n) % n; showArt(); };
  $("#art").addEventListener("click", (e) => {
    const b = e.target.closest(".art__btn");
    if (!b) return;
    cur.g = b.dataset.g;
    cur.i = +b.dataset.i;
    root.style.overflow = "hidden";
    lb.showModal();
    showArt();
  });
  $(".lb__prev", lb).addEventListener("click", () => stepArt(-1));
  $(".lb__next", lb).addEventListener("click", () => stepArt(1));
  lb.addEventListener("keydown", (e) => { if (e.key === "ArrowRight") stepArt(1); if (e.key === "ArrowLeft") stepArt(-1); });
  lb.addEventListener("click", (e) => { if (e.target === lb) lb.close(); });
  lb.addEventListener("close", () => { root.style.overflow = ""; lbImg.removeAttribute("src"); });

  /* ---------- Scroll choreography ---------- */
  if (!window.gsap || !window.ScrollTrigger) { startModel(); root.classList.remove("is-boot"); return; }
  gsap.registerPlugin(ScrollTrigger);
  ScrollTrigger.config({ ignoreMobileResize: true });

  const links = $$(".nav__links a");
  const setActive = (id) => links.forEach((a) => (a.dataset.section === id ? a.setAttribute("aria-current", "true") : a.removeAttribute("aria-current")));
  [["home", "#home"], ["work", "#work"], ["skills", "#skills"], ["art", "#art"], ["contact", "#contact"]].forEach(([id, sel]) => {
    ScrollTrigger.create({ trigger: sel, start: "top 50%", end: "bottom 50%", onToggle: (self) => { if (self.isActive) setActive(id); } });
  });

  let introPlayed = false;
  const mm = gsap.matchMedia();
  mm.add({ motion: "(prefers-reduced-motion: no-preference)", desk: "(min-width: 768px)" }, (ctx) => {
    const { motion, desk } = ctx.conditions;
    if (!motion) { startModel(); root.classList.remove("is-boot"); return; }
    root.classList.add("is-kinetic");
    if (desk) root.classList.add("is-stack");
    const ac = new AbortController();

    /* HERO: the GabAi IoT model stands in clear space; the loader's black shape shrinks into its silhouette. */
    const hero = $(".hero");
    const modelBox = $("#heroModel");

    // Split the giant name into characters (each inside a mask) so it can be thrown into place
    const track = $(".hero__track");
    $$("span", track).forEach((s) => {
      s.innerHTML = [...s.textContent].map((c) => (c === " " ? '<span class="ch sp"> </span>' : `<span class="ch"><i>${c}</i></span>`)).join("");
    });
    const chars = Array.from(track.children).slice(0, 2).flatMap((s) => $$(".ch i", s));

    /* Model pose, shared by the loader and by scroll: the model's own progress (roll-over) and explode amount. */
    const P_SIDE = 0.89;   // model progress at which the device has rolled onto its edge, front facing right (the Up Close exploded pose)
    let heroDev = null, heroDirty = false, heroLive = false;   // heroLive: scroll may drive the pose (after the loader)
    heroModel.then((d) => { heroDev = d; });
    const pose = { p: 1, ex: 0 };   // p: 1 = lying face up (front), P_SIDE = on its edge facing right; ex: 0 = assembled, 1 = fully apart
    const showPose = () => {
      gsap.set(track, { opacity: 1 - 0.88 * pose.ex });   // the name steps back while the labelled parts are showing
      if (!heroDev) return;
      heroDev.setProgress(pose.p); heroDev.setExplode(pose.ex); heroDirty = true;
    };
    // frame() follows its target with damping and returns at once when nothing is changing, so it can run every tick
    const heroTick = () => { if (heroDev) heroDev.frame(); };
    gsap.ticker.add(heroTick);
    ac.signal.addEventListener("abort", () => gsap.ticker.remove(heroTick));

    /* Load intro (plays once): eight vertical black slices rise one after another and fill the screen. Then
       the black becomes the model's silhouette, scaled up so it still fills the screen, and shrinks back to
       its real size so the outline appears gradually; finally it fades into the live model. */
    if (!introPlayed) {
      introPlayed = true;
      history.scrollRestoration = "manual";
      window.scrollTo(0, 0);
      root.classList.add("is-intro");

      const SLICES = 8;
      const layer = document.createElement("div");
      layer.className = "hero__slices";
      layer.setAttribute("aria-hidden", "true");
      layer.innerHTML = Array.from({ length: SLICES }, (_, i) => {
        const l = (i * 100) / SLICES;
        const r = 100 - ((i + 1) * 100) / SLICES;
        // 0.08% overlap between neighbours hides hairline seams
        return `<div class="slice" style="clip-path:inset(0 ${(r - 0.08).toFixed(2)}% 0 ${(l - 0.08).toFixed(2)}%)"></div>`;
      }).join("");
      $(".hero__stage").appendChild(layer);
      const slices = $$(".slice", layer);

      gsap.set(slices, { yPercent: 101 });
      gsap.set(heroCanvas, { opacity: 0 });
      gsap.set(".hero__intro", { opacity: 0, y: 16 });
      gsap.set(".hero__foot", { opacity: 0, y: 24 });
      gsap.set(chars, { yPercent: 115, rotation: () => gsap.utils.random(-9, 9), autoAlpha: 0 });   // hidden until each letter's entrance (their tops would peek out of the masks)
      // letter tops stick out above their masks, so the whole word stays hidden until its entrance starts
      gsap.set(track, { visibility: "hidden" });

      let finished = false, silImg = null;
      const finish = () => {
        if (finished) return;
        finished = true;
        layer.remove();
        if (silImg) silImg.remove();
        gsap.set(heroCanvas, { opacity: 1 });
        pose.p = P_SIDE; pose.ex = 1; showPose();
        heroLive = true;                      // from here on, scroll drives the pose
        root.classList.remove("is-intro");
        ScrollTrigger.refresh();
      };

      // First half: the slices run at once, with no waiting for the load event or the model. When the screen is
      // solid black the loader holds, and the heavy 3D work happens there; the second half is added after it.
      let holdReached; const holdPromise = new Promise((r) => { holdReached = r; });
      const intro = gsap.timeline({ paused: true, onComplete: finish });
      intro
        .to(slices, { yPercent: 0, duration: 1, ease: "expo.out", stagger: 0.08 }, 0)
        .to(".hero__intro", { opacity: 1, y: 0, duration: 0.7, ease: "power3.out" }, 0.5)
        .to(".hero__intro", { opacity: 0, y: -16, duration: 0.5, ease: "power2.in" }, 1.7)
        .add(() => { intro.pause(); startModel(); holdReached(); }, 1.56);

      const continueIntro = (sil) => {
        let tChars = 2.2, tFoot = 2.8, tPose = 3;
        if (sil) {
          // The silhouette is drawn onto a viewport-sized canvas: one GPU textured draw per frame, instead of the
          // browser repainting a page element scaled up about ten times (that was the lag).
          const stage = $(".hero__stage"), sr = stage.getBoundingClientRect();
          const dpr = Math.min(window.devicePixelRatio || 1, 2);
          silImg = document.createElement("canvas");
          silImg.className = "hero__silc"; silImg.setAttribute("aria-hidden", "true");
          silImg.width = Math.round(sr.width * dpr); silImg.height = Math.round(sr.height * dpr);
          silImg.style.visibility = "hidden";
          stage.appendChild(silImg);
          const sctx = silImg.getContext("2d");
          sctx.imageSmoothingQuality = "high";
          // zoom centre (the silhouette's roomiest point) and the scale at which it covers every corner of the stage
          const b = modelBox.getBoundingClientRect(), ox = b.left - sr.left + sil.cx * b.width, oy = b.top - sr.top + sil.cy * b.height;
          const D = Math.max(Math.hypot(ox, oy), Math.hypot(sr.width - ox, oy), Math.hypot(ox, sr.height - oy), Math.hypot(sr.width - ox, sr.height - oy));
          const S = (D / (sil.r * b.width)) * 1.05;
          const draw = (s) => {
            sctx.clearRect(0, 0, silImg.width, silImg.height);
            const dw = b.width * s * dpr, dh = b.height * s * dpr;
            sctx.drawImage(sil.src, ox * dpr - sil.cx * dw, oy * dpr - sil.cy * dh, dw, dh);
          };
          draw(S);
          // zoom in log space: equal steps look like an even zoom, so the ease-in-out reads as smooth from start to finish
          const zoom = { z: Math.log(S) };
          intro
            // same black as the slices, so swapping them for the silhouette is invisible
            .add(() => { silImg.style.visibility = "visible"; layer.remove(); }, 1.6)
            .to(zoom, { z: 0, duration: 2.6, ease: "sine.inOut", onUpdate: () => draw(Math.exp(zoom.z)) }, 1.6)
            // the model is already fully opaque underneath the silhouette; the black simply melts away from it (never a fade-in from transparent)
            .add(() => gsap.set(heroCanvas, { opacity: 1 }), 4.2)
            .to(silImg, { opacity: 0, duration: 0.7, ease: "sine.inOut" }, 4.2);
          tChars = 3.6; tFoot = 4.2; tPose = 5.0;
        } else {
          // model unavailable (no WebGL or still loading): the black simply lifts away
          intro.to(layer, { opacity: 0, duration: 0.8, ease: "power2.inOut" }, 1.7).to(heroCanvas, { opacity: 1, duration: 0.8 }, 1.9);
          tPose = 3;
        }
        intro
          .set(track, { visibility: "visible" }, tChars)
          .to(chars, { autoAlpha: 1, duration: 0.01, stagger: 0.03 }, tChars)
          .to(chars, { yPercent: 0, rotation: 0, duration: 1.05, ease: "back.out(1.6)", stagger: 0.03 }, tChars)
          .to(".hero__foot", { opacity: 1, y: 0, duration: 0.8, ease: "power3.out" }, tFoot)
          // assembled and front-facing, it rolls onto its edge to face right, then the parts slide apart and the labels fade in
          .to(pose, { p: P_SIDE, duration: 1.5, ease: "power2.inOut", onUpdate: showPose }, tPose)
          .to(pose, { ex: 1, duration: 1.9, ease: "power2.inOut", onUpdate: showPose }, tPose + 1.2);
        intro.play();
        setTimeout(() => { if (!finished) intro.progress(1); }, 12000); // never leave the page locked
      };

      // start now: only the font is worth a short wait (the giant name would otherwise re-flow), never the load event or the model
      const fontsReady = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
      Promise.race([fontsReady, new Promise((r) => setTimeout(r, 600))]).then(() => requestAnimationFrame(() => { root.classList.remove("is-boot"); intro.play(); }));
      // at the hold, wait for the model and its silhouette (8s at most; without them the black just lifts away)
      holdPromise
        .then(() => Promise.race([Promise.all([heroModel, heroSilhouette]).then(([, s]) => s), new Promise((r) => setTimeout(() => r(null), 8000))]))
        .then(continueIntro);
    } else {
      startModel();
      heroLive = true;
      heroModel.then(() => { pose.p = P_SIDE; pose.ex = 1; showPose(); });
      gsap.set(heroCanvas, { opacity: 1 });
      gsap.set(".hero__intro", { opacity: 0 });
      gsap.set(".hero__foot, .hero__track", { opacity: 1, y: 0 });
      gsap.set(track, { visibility: "visible" });
      root.classList.remove("is-boot");
    }

    /* After the loader the device rests turned right and exploded. Scrolling assembles it (internals first,
       the back cover last) while it swings back to face front, then it holds for the rest of the hero. */
    const assembly = { v: 0 };
    const smooth = (t) => t * t * (3 - 2 * t);
    gsap.to(assembly, {
      v: 1, ease: "none",
      onUpdate: () => {
        if (!heroLive) return;
        // first the parts slide back together, then the device rolls back to lie face up
        const c = (t) => Math.min(1, Math.max(0, t));
        pose.ex = 1 - smooth(c(assembly.v / 0.5));
        pose.p = P_SIDE + (1 - P_SIDE) * smooth(c((assembly.v - 0.4) / 0.45));
        showPose();
      },
      scrollTrigger: { trigger: hero, start: "top top", end: "bottom bottom", scrub: 0.6 },
    });
    gsap.to(".hero__track", { xPercent: -38, ease: "none", scrollTrigger: { trigger: hero, start: "top top", end: "bottom bottom", scrub: true } });

    /* Hero interaction: the name drifts against the cursor, and the three things I build light up in turn.
       The model itself takes no input. Only transform and opacity change. */
    if (matchMedia("(hover: hover) and (pointer: fine)").matches) {
      const drift = gsap.quickTo(track, "x", { duration: 0.9, ease: "power3" });
      $(".hero__stage").addEventListener("pointermove", (e) => drift((e.clientX / innerWidth - 0.5) * -48), { signal: ac.signal });
    }
    const caps = $$(".hero__foot .hl");
    if (caps.length) {
      const p = caps[0].parentElement; let k = 0;
      p.classList.add("is-cycling"); caps[0].classList.add("is-on");
      const timer = setInterval(() => { caps[k].classList.remove("is-on"); k = (k + 1) % caps.length; caps[k].classList.add("is-on"); }, 2200);
      ac.signal.addEventListener("abort", () => { clearInterval(timer); p.classList.remove("is-cycling"); });
    }

    /* STATEMENT: words light up as you read */
    const stmt = $(".statement__text");
    const original = stmt.textContent;
    stmt.innerHTML = original.split(" ").map((w) => `<span class="w">${w}</span>`).join(" ");
    gsap.fromTo($$(".w", stmt), { opacity: 0.16 }, {
      opacity: 1, stagger: 0.12, ease: "none",
      scrollTrigger: { trigger: stmt, start: "top 62%", end: "bottom 38%", scrub: true },
    });

    /* WORK: the next project leans back like a sheet and tilts forward into place. */
    const panels = $$(".panel");
    panels.forEach((panel, i) => {
      const media = $(".work__media", panel);
      const text = [$(".work__bar", panel), $(".work__meta", panel)];
      if (desk) {
        gsap.fromTo(media,
          { rotationX: 34, scale: 0.9, transformPerspective: 1100, transformOrigin: "50% 0%" },
          { rotationX: 0, scale: 1, ease: "none", scrollTrigger: { trigger: panel, start: "top bottom", end: "top top", scrub: true } });
        gsap.fromTo(text, { opacity: 0, y: 24 }, {
          opacity: 1, y: 0, ease: "none",
          scrollTrigger: { trigger: panel, start: "top 45%", end: "top top", scrub: true },
        });
        if (i < panels.length - 1) {
          gsap.to($(".panel__inner", panel), {
            scale: 0.92, opacity: 0, ease: "none", transformOrigin: "50% 30%",
            scrollTrigger: { trigger: panels[i + 1], start: "top bottom", end: "top top", scrub: true },
          });
        }
      } else {
        gsap.fromTo(media,
          { rotationX: 20, transformPerspective: 900, transformOrigin: "50% 0%" },
          { rotationX: 0, ease: "none", scrollTrigger: { trigger: panel, start: "top 95%", end: "top 55%", scrub: true } });
      }
    });

    /* SKILLS: focus list. The first and last skills get a dwell zone, so every skill
       is fully active for the same amount of scroll. Click a row to jump to it. */
    const section = $(".skills");
    const list = $(".skills__list");
    const clones = $$("li", list).map((li) => {
      const c = li.cloneNode(true);
      c.setAttribute("aria-hidden", "true");
      list.appendChild(c);
      return c;
    });
    const rows = $$("li", list);
    const count = rows.length;
    const LEAD = 0.05, SPAN = 0.9;
    section.style.height = `calc(100dvh + ${count * 80}px)`;

    const setY = gsap.quickSetter(list, "y", "px");
    const fx = rows.map((r) => ({ o: gsap.quickSetter(r, "opacity"), x: gsap.quickSetter(r, "x", "px"), s: gsap.quickSetter(r, "scale"), far: false }));
    let c0 = 0, pitch = 0;
    const mid = (r) => r.offsetTop + r.offsetHeight / 2;
    const measure = () => {
      c0 = mid(rows[0]);
      pitch = (mid(rows[count - 1]) - c0) / (count - 1);
    };
    const render = (progress) => {
      if (!pitch) measure();
      const p = Math.min(1, Math.max(0, (progress - LEAD) / SPAN)) * (count - 1);
      setY(-(c0 + p * pitch));
      for (let i = 0; i < count; i++) {
        const d = Math.abs(i - p);
        if (d > 6) {
          if (!fx[i].far) { fx[i].o(0.08); fx[i].x(48); fx[i].s(0.9); fx[i].far = true; }
          continue;
        }
        fx[i].far = false;
        fx[i].o(Math.max(0.08, 1 - d * 0.4));
        fx[i].x(Math.min(d * d * 5, 48));
        fx[i].s(Math.max(0.9, 1 - d * 0.05));
      }
    };
    const st = ScrollTrigger.create({
      trigger: section, start: "top top", end: "bottom bottom",
      onRefresh: (self) => { measure(); render(self.progress); },
      onUpdate: (self) => render(self.progress),
    });
    rows.forEach((r, i) => r.addEventListener("click", () => {
      const y = st.start + (LEAD + (i / (count - 1)) * SPAN) * (st.end - st.start);
      window.scrollTo({ top: y, behavior: "smooth" });
    }, { signal: ac.signal }));

    /* GABAI HISTORY: one moment. The accent rail fills as you scroll down the versions. */
    gsap.fromTo(".story__steps", { "--p": 0 }, {
      "--p": 1, ease: "none",
      scrollTrigger: { trigger: ".story__steps", start: "top 60%", end: "bottom 60%", scrub: true },
    });

    /* TOP 10: the highlight ring lands on SisigSilog's tile, then its label slides in */
    gsap.from(".top10__ring", {
      opacity: 0, scale: 1.4, duration: 0.9, delay: 0.5, ease: "back.out(2)",
      scrollTrigger: { trigger: ".top10__shot", start: "top 75%", once: true },
    });
    gsap.from(".top10__tag", {
      opacity: 0, x: -12, duration: 0.7, delay: 1, ease: "power3.out",
      scrollTrigger: { trigger: ".top10__shot", start: "top 75%", once: true },
    });

    /* HACKATHONS: the count runs up, results arrive one by one, and the drawings fan out as you scroll */
    const num = $("#hackNum");
    num.textContent = "0";
    const counter = { v: 0 };
    gsap.to(counter, {
      v: HACKATHONS.length, duration: 1.4, ease: "power2.out",
      onUpdate: () => { num.textContent = Math.round(counter.v); },
      scrollTrigger: { trigger: "#hackathons", start: "top 65%", once: true },
    });
    gsap.from(".award", {
      opacity: 0, y: 28, stagger: 0.12, duration: 0.9, ease: "expo.out",
      scrollTrigger: { trigger: "#hackAwards", start: "top 80%", once: true },
    });
    const restTilt = [-3, 2, -1];
    const fanTo = [[-9, -22, -6], [5, 26, 0], [-1, 4, 10]];
    $$(".sketch").forEach((el, i) => {
      gsap.fromTo(el, { rotation: restTilt[i], x: 0, y: 0 }, {
        rotation: fanTo[i][0], x: fanTo[i][1], y: fanTo[i][2], ease: "none",
        scrollTrigger: { trigger: "#hackathons", start: "top 75%", end: "bottom 55%", scrub: true },
      });
    });

    return () => {
      ac.abort();
      root.classList.remove("is-kinetic", "is-stack", "is-intro");
      num.textContent = String(HACKATHONS.length);
      stmt.textContent = original;
      clones.forEach((c) => c.remove());
      section.style.height = "";
      hero.style.height = "";
      list.style.transform = "";
      rows.forEach((r) => { r.style.opacity = ""; r.style.transform = ""; });
    };
  });

  /* ART REEL: the stage sticks while vertical scroll pans the cards sideways. Each card scales up and
     straightens as it arrives (a scrubbed tween driven by the pan), and on a mouse the card under the
     pointer tilts toward it. Only transform and opacity change. */
  gsap.matchMedia().add({ motion: "(prefers-reduced-motion: no-preference)", hover: "(hover: hover) and (pointer: fine)" }, (ctx) => {
    if (!ctx.conditions.motion) return;
    const stage = $(".reel__stage", reel);
    const cards = $$(".card", track);
    const num = $("#reelNum");
    const setFill = gsap.quickSetter($("#reelFill"), "scaleX");
    const ac = new AbortController();
    let dist = 0, last = -1;

    root.classList.add("is-reel");
    // the images stay natively lazy, but once the visitor is a screen and a half away they are all fetched into the cache, so none pops in while the reel pans
    ScrollTrigger.create({ trigger: reel, start: "top 250%", once: true, onEnter: () => $$("img", track).forEach((img) => { new Image().src = img.src; }) });
    const size = () => {
      dist = Math.max(0, track.offsetWidth - root.clientWidth);
      reel.style.height = `${dist + innerHeight}px`; // one screen of pinning plus one scroll pixel per pixel of travel
    };
    size();
    ScrollTrigger.addEventListener("refreshInit", size);

    const pan = gsap.to(track, {
      x: () => -dist, ease: "none",
      scrollTrigger: {
        trigger: reel, start: "top top", end: "bottom bottom", scrub: 0.35, invalidateOnRefresh: true,
        onUpdate: (self) => {
          setFill(self.progress);
          const i = Math.round(self.progress * (cards.length - 1));
          if (i !== last) { last = i; num.textContent = pad2(i + 1); }
        },
      },
    });

    cards.forEach((card) => {
      gsap.fromTo(card,
        { scale: 0.62, rotation: 5, skewX: -7, opacity: 0.35, transformOrigin: "50% 100%" },
        { scale: 1, rotation: 0, skewX: 0, opacity: 1, ease: "power2.out",
          scrollTrigger: { trigger: card, containerAnimation: pan, start: "left 98%", end: "left 55%", scrub: true } });
    });

    if (ctx.conditions.hover) {
      cards.forEach((card) => {
        const t = $(".card__tilt", card);
        const btn = $(".card__btn", card);
        gsap.set(t, { transformPerspective: 900 });
        const to = { rx: gsap.quickTo(t, "rotationX", { duration: 0.5, ease: "power3.out" }), ry: gsap.quickTo(t, "rotationY", { duration: 0.5, ease: "power3.out" }),
          sk: gsap.quickTo(t, "skewX", { duration: 0.5, ease: "power3.out" }), sc: gsap.quickTo(t, "scale", { duration: 0.5, ease: "power3.out" }) };
        const reset = () => { to.rx(0); to.ry(0); to.sk(0); to.sc(1); };
        card.addEventListener("pointermove", (e) => {
          const r = btn.getBoundingClientRect();
          const px = (e.clientX - r.left) / r.width - 0.5, py = (e.clientY - r.top) / r.height - 0.5;
          to.ry(px * 16); to.rx(-py * 12); to.sk(px * -5); to.sc(1.035);
        }, { signal: ac.signal });
        card.addEventListener("pointerleave", reset, { signal: ac.signal });
      });
    }

    // keyboard: focusing an off-screen card scrolls the page so the reel brings it to the middle
    track.addEventListener("focusin", (e) => {
      stage.scrollLeft = 0;
      const card = e.target.closest(".card");
      const st = pan.scrollTrigger;
      if (!card || !dist) return;
      const want = Math.min(dist, Math.max(0, card.offsetLeft + card.offsetWidth / 2 - root.clientWidth / 2));
      window.scrollTo({ top: st.start + (want / dist) * (st.end - st.start), behavior: "smooth" });
    }, { signal: ac.signal });

    return () => {
      ac.abort();
      ScrollTrigger.removeEventListener("refreshInit", size);
      root.classList.remove("is-reel");
      reel.style.height = "";
    };
  });

  setTimeout(() => root.classList.remove("is-boot"), 6000);
  window.addEventListener("load", () => ScrollTrigger.refresh());
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
})();

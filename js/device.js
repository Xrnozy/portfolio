/* GabAi IoT device section: a pinned 3D model that opens and closes in step with scroll.
   three.js and the model load lazily, only when the section is about to come into view. */
(() => {
  const section = document.getElementById("device");
  if (!section) return;
  const root = document.documentElement;
  const canvas = document.getElementById("deviceCanvas");
  const steps = Array.from(section.querySelectorAll(".device__steps li"));
  const toggle = section.querySelector(".device__toggle");
  const toggleLabel = section.querySelector(".device__label");
  const reduce = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const hasGsap = !!(window.gsap && window.ScrollTrigger);

  let dev = null, booting = null, progress = reduce ? 1 : 0, inView = false;

  const loadScript = (src) => new Promise((res, rej) => {
    const s = document.createElement("script");
    s.src = src; s.onload = res; s.onerror = rej;
    document.head.appendChild(s);
  });

  function fail() {
    root.classList.remove("is-device");
    section.classList.add("is-failed");
    if (window.ScrollTrigger) ScrollTrigger.refresh();
  }

  function boot() {
    if (!booting) {
      booting = (async () => {
        // the hero may already have loaded these
        if (!window.THREE) await loadScript("assets/vendor/three.min.js");
        if (!window.createGabaiDevice) await loadScript("js/gabai-model.js");
        const d = window.createGabaiDevice(canvas);
        if (!d) throw new Error("no webgl");
        return d;
      })().then((d) => {
        dev = d;
        dev.setProgress(progress);
        if (reduce) { toggle.hidden = false; dev.setActive(false); dev.renderOnce(); }
        else dev.setActive(inView);
        return d;
      }).catch(fail);
    }
    return booting;
  }

  // lazy load a little before the section reaches the screen
  new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) boot(); }, { rootMargin: "1400px 0px" }).observe(section);

  const setStep = (p) => {
    const i = p < 0.34 ? 0 : p < 0.8 ? 1 : 2;
    steps.forEach((li, k) => li.classList.toggle("on", k === i));
  };
  setStep(progress);

  if (reduce || !hasGsap) {
    // static: closed model with a manual open / close switch, no scroll animation
    if (toggle) toggle.addEventListener("click", () => {
      progress = progress > 0.5 ? 0 : 1;
      toggleLabel.textContent = progress > 0.5 ? "Open it" : "Close it";
      setStep(progress);
      if (dev) { dev.setProgress(progress); dev.renderOnce(); }
    });
    addEventListener("resize", () => { if (dev && inView) dev.renderOnce(); });
    new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (dev && inView) dev.renderOnce(); }).observe(section);
    return;
  }

  gsap.registerPlugin(ScrollTrigger);
  root.classList.add("is-device");
  ScrollTrigger.create({
    trigger: section, start: "top top", end: "bottom bottom",
    onUpdate: (self) => { progress = self.progress; setStep(progress); if (dev) dev.setProgress(progress); },
    onRefresh: (self) => { progress = self.progress; if (dev) dev.setProgress(progress); },
    onEnter: boot, onEnterBack: boot,
  });
  // render only while the pinned stage is on screen
  new IntersectionObserver(([e]) => { inView = e.isIntersecting; if (dev) dev.setActive(inView); }).observe(section);
  gsap.ticker.add(() => { if (dev && inView) dev.frame(); });
  ScrollTrigger.refresh();
})();

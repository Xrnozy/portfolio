# Dominic Casinto Portfolio

Static site, no build step. GSAP and ScrollTrigger are vendored in `assets/vendor`, Geist is self-hosted. Light mode only.

## Run
```bash
python -m http.server 5180
```
Open http://localhost:5180

## Edit content
Everything is data driven from `js/data.js`:
- `PROJECTS`: the 7 featured projects (case study text, facts, meta, screenshots). Add a project by adding an object; its first screenshot becomes the cover.
- `ARCHIVE`: the "Also Published" repos.
- `HACKATHONS`: the hackathon list.

Hero images, skills list, education and experience live in `index.html`. Colors and spacing tokens are at the top of `css/style.css`.

## Notes
- Selected Work uses a sticky stack on tablets and desktops (the next project tilts in from a leaning-back angle). On phones it is a normal flow with a lighter tilt.
- Only `transform` and `opacity` are animated. Motion is skipped under `prefers-reduced-motion`.
- The previous version of this site is in `../Portfolio-previous-backup`, including the raw screenshots.

## GabAi IoT 3D model
- `js/gabai-model.js` is the device model, rebuilt from the original `model.js` (same tray, neck, D-shaped pods and Pi layout) with grained plastic, bevelled edges, a detailed Pi, coiled cables, the wire harness, strap tabs and vented lids. It is procedural, so there are no model files.
- `js/device.js` pins the section and drives the model from scroll: open at the top, a full turn around it, then the lids close. three.js (`assets/vendor/three.min.js`, r128) loads lazily just before the section comes into view.
- With reduced motion enabled, the model is shown closed with an "Open it" button instead of scroll animation.

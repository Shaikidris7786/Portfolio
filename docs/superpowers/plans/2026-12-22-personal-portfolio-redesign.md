# Personal Portfolio Redesign Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the dark scroll-driven 3D site with a light, hand-made personal site that works as Shaik's resume, with a 3D toon milkshake as its signature element.

**Architecture:** One static page (`index.html`) with native `<details>` for depth on demand, one stylesheet, and small ES modules: `src/main.js` (page behaviour: chapter index, reveal, tilt, back-to-top), `src/milkshake.js` (Three.js scene, lazy-loaded), plus the kept `src/contact.js` and `src/analytics.js`. No build step; Three.js from the existing vendored bundle.

**Tech Stack:** HTML, CSS, vanilla ES modules, Three.js 0.187 (vendored tree-shaken build via esbuild), Playwright e2e, `node:test` unit tests.

**Spec:** `docs/superpowers/specs/2026-12-22-personal-portfolio-redesign-design.md`

## Global Constraints

- Static site; relative paths only (served under `/Portfolio/` on GitHub Pages and at the root on Netlify).
- Light and warm: background around `#FDFBF7`, surfaces `#FFFFFF`, ink around `#1F1A17`; **no blue tints** in backgrounds or greys. Accents: strawberry `#E9789A` (light `#F8D3DD`), mint `#9FD8C2`, cocoa `#6B4A3A`. No gradients on text, no neon, no glassmorphism.
- Fonts: headings in Fraunces, body in one readable face (Newsreader or Inter), Caveat only for margin notes; `font-display: swap`.
- Pronunciation copy is exactly: "Shaik, as in milk*shake*" (/ʃeɪk/), with the speaker button that says "Shake".
- Hero line is exactly: "I turn customer workflows into AI agents."
- Current role copy: "Forward Deployed Engineer, Computer Use Agent @ Whatfix" since Sep 2026. Gainsight Senior CSSC ends Sep 2026.
- No invented facts: copy only from `assets/Shaik_Idris_Resume.pdf`, the current site, LinkedIn certifications (Gainsight NXT Administrator Level 3, 2023; Customer Success Leader Certified Professional, 2022) and the spec. Writing and "Things I learned the hard way" are not in the page until Shaik supplies or approves them.
- No scroll-jacking or pinned sections. Respect `prefers-reduced-motion`.
- Email and phone never in metadata; the email appears in the contact section only.
- Commits end with the session's Co-Authored-By and Claude-Session lines.

## Review Focus

1. **WebGL missing or Three.js fails to load:** the SVG milkshake doodle shows in the same spot, the page is fully usable, no console errors. (Task 4)
2. **360px-wide phone:** no horizontal overflow, the hero's name, role and buttons are on the first screen, the milkshake doesn't push them below the fold. (Tasks 1, 4)
3. **Keyboard only:** Tab reaches the header links, chapter index, every `<details>` summary, the milkshake (Enter or Space shakes it) and the contact button, with visible focus. (Tasks 1, 3, 4)
4. **Google Fonts blocked:** text is visible immediately in fallback fonts, layout doesn't break. (Task 1)
5. **No JavaScript:** every section's content is readable and `<details>` still open and close; nothing is hidden behind a JS-only reveal. (Task 2)

---

## File Structure

- `index.html` — all content and structure (rewritten).
- `src/style.css` — the whole look (rewritten).
- `src/main.js` — chapter index + progress, back-to-top, reveal/draw-in, card tilt, milkshake lazy-load trigger, pronunciation button (rewritten).
- `src/milkshake.js` — Three.js toon milkshake: `mountMilkshake(container, opts)`; pure helpers exported for tests.
- `src/contact.js`, `src/analytics.js` — kept (analytics section ids follow the new sections automatically).
- `assets/doodles/*.svg` — not used; doodles are inline SVG in `index.html` so they inherit CSS colour and can animate.
- `vendor/three-entry.js` / `vendor/three.min.js` — add exports if the milkshake needs them; rebuild.
- Remove: `src/agentCore.js`, `src/choreography.js`, `assets/brain-mesh.bin`, `assets/brain-points.bin`, `assets/brain.blend`, `assets/brain.glb`, `assets/shapes.bin`, `tools/brain.py`, `tools/shapes.py`, `tests/agentCore.test.mjs`, `tests/brainPoints.test.mjs`, `tests/choreography.test.mjs`, `tests/globe.test.mjs`.
- `tests/e2e.mjs` — rewritten around the new page (keep the server/`open()`/`check()` harness, the contact dialog check and the analytics checks, updated).
- `tests/milkshake.test.mjs` — unit tests for the milkshake's pure helpers.
- `tools/og-card.html`, `tools/og-card.cjs`, `tools/icons.cjs`, `assets/icons/*`, `assets/og-card.png`, `site.webmanifest` — re-themed.

---

### Task 1: New page content and light base, old 3D removed

**Files:**
- Modify: `index.html`, `src/style.css`, `src/main.js`, `tests/e2e.mjs`, `package.json` (test script if it lists removed files)
- Delete: the files listed under Remove above

**Interfaces:**
- Produces: section ids in order `top` (hero), `now`, `work`, `numbers`, `built`, `how`, `toolkit`, `contact`; each `<section>` has `data-chapter="<Label>"` with labels Hi, Now, Work, Numbers, Built, How I work, Toolkit, Contact. Header `<header class="site-header">` with `<nav class="chapters">` links to those ids. Hero milkshake slot `<div class="shake-slot" id="shake-slot">` containing the fallback `<svg class="shake-doodle">`. Experience rows are `<details class="job">` (first one has `open`). Project cards are `<article class="card-built">` inside `<div class="built-row">`. Contact keeps `.contact-open` button and `#contact-dialog`. `window.__portfolio = { ready: true }` set by `main.js` at the end of start-up.

- [ ] **Step 1: Write the failing e2e checks** in `tests/e2e.mjs` (keep harness; delete every check that reads `__portfolio.core`, `camera`, `progress`, `frame`, `scrollYForPos`, morph weights, roles, pins or the old sections):
  - `first screen: name, pronunciation, current role and buttons` on 1280×800 and `devices['iPhone 13']` and 360×740: `#top` text matches `/Shaik/`, `/as in milk\s*shake/i`, `/Forward Deployed Engineer/`, `/Computer Use Agent/`, `/Whatfix/`; the hero line `I turn customer workflows into AI agents.`; buttons Resume (`a[download="Shaik_Idris_Resume.pdf"]`), LinkedIn (`https://www.linkedin.com/in/shaikidris03`) and Email (`mailto:skidris7786@gmail.com`) have bounding boxes with `y + height <= innerHeight` at scroll 0.
  - `sections in order`: ids equal `['top','now','work','numbers','built','how','toolkit','contact']`.
  - `work: four roles, newest open`: 4 `details.job`; first has `open` and contains `Whatfix`; the other three contain `Gainsight`; clicking the second's summary opens it.
  - `content from the resume is present`: page text matches `/15\+/`, `/\$3\.5M/`, `/95%/`, `/6 of 8/`, `/200K/`, `/1\.42M/`, `/20M\+/`, `/300K\+/`, `/100\+/`, `/Administrator.*Level 3/`, `/Customer Success Leader Certified Professional/`, `/MBA/`, `/B\.Tech/`, `/CSSC Star/`, `/mentor/i`.
  - `no horizontal overflow` at 360, 390, 768, 1280 widths.
  - `fonts blocked: text visible` (route `fonts.googleapis.com|fonts.gstatic.com` to abort, as the harness already does): `#top h1` has non-zero width and computed `visibility` `visible`.
  - `light theme, no blue cast`: computed `background-color` of `body` parses to r,g,b with `b <= r` and `b <= g + 4` and `r >= 245`.
  - Keep: resume download check (button now in the hero), contact dialog check, analytics off/on checks (update clicks to the new buttons; expected section events become the new ids).

- [ ] **Step 2: Run** `npm run test:e2e` — Expected: the new checks FAIL (old page).

- [ ] **Step 3: Rewrite `index.html`** with all spec content (sections 1–8 and 11 of the spec's page structure; Writing and lessons are left out). Copy rules per Global Constraints. Inline SVG doodles may be simple placeholders in this task (Task 2 draws them). Keep the head metadata block from the current file; update `<title>` to `Shaik Idris — Forward Deployed Engineer, Whatfix`.

- [ ] **Step 4: Rewrite `src/style.css`** for the light base: palette, type scale, layout (max width ~1100px, hero two columns on ≥ 900px, stacked below), header, sections, details rows, cards grid, contact; `font-display: swap` via the Google Fonts URL `&display=swap`; system fallbacks `Georgia, serif` / `system-ui, sans-serif`.

- [ ] **Step 5: Rewrite `src/main.js`** to the minimum for this task: pronunciation button (keep current speechSynthesis code), year in footer, set `window.__portfolio = { ready: true }`. Delete the removed files; update `package.json` `test` script if it names them.

- [ ] **Step 6: Run** `npm test && npm run test:e2e` — Expected: all pass.

- [ ] **Step 7: Commit** `git add -A && git commit -m "Rebuild the page: light, content-first, resume content; remove the old 3D show"`

### Task 2: The hand-made look

**Files:**
- Modify: `index.html` (doodles), `src/style.css`, `src/main.js`
- Test: `tests/e2e.mjs`

**Interfaces:**
- Consumes: Task 1 ids and classes.
- Produces: `.doodle` (any inline SVG that draws itself in: its paths carry `pathLength="1"`), `.note` (Caveat margin note with an arrow), `.hl` (highlighter swipe on a number), `.sticky` (the Now card), `.polaroid` (hero photo slot holding `.initials` badge until a photo exists), `.card-built` tilt. `main.js` exports nothing; adds class `is-in` to a section the first time 20% of it is visible.

- [ ] **Step 1: Write failing e2e checks:**
  - `no JS: everything readable` (new context with `javaScriptEnabled: false`): every section's text length > 0 and computed `opacity` of each `section` is `1`; a `details.job` summary click still toggles `open`.
  - `reduced motion: no draw-in, content visible`: with `reducedMotion: 'reduce'`, after scrolling to `#built`, every `.doodle path` has computed `stroke-dashoffset` `0` (or none) and `.card-built` transform is `none` after a mouse move over it.
  - `cards tilt toward the cursor` (desktop, motion allowed): after `mouse.move` over the right edge of the first `.card-built`, its computed `transform` is not `none`; after moving away it returns to `none` within 600 ms.
  - `hero note points at the milkshake`: `.note` inside `#top` contains `as in milkshake` and is visible on 1280×800.
- [ ] **Step 2: Run** e2e — Expected: FAIL.
- [ ] **Step 3: Draw the doodles** as inline SVG with hand-drawn (wobbly, uneven) strokes in `currentColor`: milkshake mark (header + fallback), arrow for notes, the three How-I-work icons (person, diamond, robot head) on a hand-drawn path, small project icons (one per card), a squiggle underline, a sign-off doodle in the footer. Polaroid with `.initials` "SI" and a strip of tape.
- [ ] **Step 4: Style** `.note`, `.hl` (strawberry-light swipe behind the number, slightly rotated), `.sticky` (rotated −1.5°, mint-light paper, soft shadow), `.polaroid`, link squiggle underlines. Draw-in: `.js .doodle path { stroke-dasharray: 1; stroke-dashoffset: 1 }` → `section.is-in .doodle path { stroke-dashoffset: 0; transition: 1.2s }`; disabled under reduced motion. Tilt: CSS `perspective` on `.built-row`, `main.js` sets `--rx/--ry` (max 6°) from pointer on `(hover: hover)` devices only.
- [ ] **Step 5: Run** `npm run test:e2e` — Expected: PASS.
- [ ] **Step 6: Commit** `"Hand-made look: doodles, notes, highlighter, sticky note, polaroid, card tilt"`

### Task 3: A scroll that feels light

**Files:**
- Modify: `index.html`, `src/style.css`, `src/main.js`
- Test: `tests/e2e.mjs`

**Interfaces:**
- Consumes: section ids and `data-chapter` labels from Task 1.
- Produces: `.chapters a[aria-current="true"]` on the section in view; `.progress` element with `--p` (0..1); `.now-chapter` text in the phone header; `#back-to-top` button (hidden on the first screen).

- [ ] **Step 1: Write failing e2e checks:**
  - `chapter index follows the reader` (1280×800): scroll `#built` into view; `.chapters a[aria-current="true"]` href is `#built`; `.progress` computed `--p` > 0.3.
  - `phone header names the chapter` (iPhone 13): after scrolling to `#work`, `.now-chapter` text is `Work`.
  - `click a chapter to jump`: clicking `.chapters a[href="#toolkit"]` brings `#toolkit` top within 0–120px of the viewport top within 1.5 s.
  - `back to top`: hidden at scroll 0; visible after scrolling to `#how`; clicking it returns `scrollY` to 0 within 1.5 s; reachable with Tab and activatable with Enter.
  - `phones: projects scroll sideways`: on iPhone 13, `.built-row` has `scrollWidth > clientWidth` and computed `scroll-snap-type` contains `x`; page `scrollWidth` still ≤ viewport width.
  - `page stays short`: with all `details` except the first closed, `document.documentElement.scrollHeight <= 5.5 * innerHeight` on 1280×800.
- [ ] **Step 2: Run** e2e — Expected: FAIL.
- [ ] **Step 3: Implement** the sticky chapter index (desktop: left margin list from ≥ 1200px, otherwise in the header; phones: header shows `.now-chapter`, tap opens the list), active section via IntersectionObserver (section whose top crossed 35% of the viewport), `.progress` from scroll position, `#back-to-top` with the tiny milkshake doodle, phone snap row for `.built-row`. Tighten section spacing until "page stays short" passes.
- [ ] **Step 4: Run** `npm run test:e2e` — Expected: PASS.
- [ ] **Step 5: Commit** `"Light scroll: chapter index with progress, phone chapter label, back to top, sideways project row"`

### Task 4: The 3D milkshake

**Files:**
- Create: `src/milkshake.js`, `tests/milkshake.test.mjs`
- Modify: `src/main.js` (lazy mount), `vendor/three-entry.js` + `vendor/three.min.js` (only if new classes are needed; rebuild with the command at the top of `three-entry.js`), `tests/e2e.mjs`

**Interfaces:**
- Consumes: `#shake-slot` with its fallback `svg.shake-doodle` (Task 1).
- Produces:
  - `export function wobble(t: number, start: number): number` — shake offset in radians for time `t` seconds after a shake started at `start`; 0 before `start`, a decaying oscillation that is `< 0.001` in magnitude after `start + 1.2`.
  - `export function sprinkleStep(s: {p:[x,y,z], v:[x,y,z], life:number}, dt: number): typeof s` — applies gravity `-9` on y and reduces `life` by `dt`; pure (returns a new object).
  - `export async function mountMilkshake(container: HTMLElement, { THREE, reducedMotion }): Promise<{ shake(): void, level(): number, dispose(): void }>` — builds the scene into a canvas inside `container`, hides the fallback SVG on success.
  - `main.js` sets `window.__portfolio.shake = handle` once mounted, or `window.__portfolio.shakeFallback = true` if it fell back.

- [ ] **Step 1: Write failing unit tests** in `tests/milkshake.test.mjs`: `wobble(0.5, 1) === 0`; `Math.abs(wobble(1.1, 1)) > 0.02`; `Math.abs(wobble(2.3, 1)) < 0.001`; `sprinkleStep` lowers `v[1]` by `9*dt`, moves `p` by `v*dt`, lowers `life` by `dt`, and does not mutate its input.
- [ ] **Step 2: Write failing e2e checks:**
  - `milkshake renders in the hero` (1280×800 and iPhone 13): `#shake-slot canvas` exists with non-zero size within the hero's bounding box; `svg.shake-doodle` is hidden; the hero buttons still pass the first-screen check.
  - `tap to shake`: click the canvas → `__portfolio.shake.level() > 0` within 100 ms and `0` again within 1.5 s.
  - `keyboard shake`: Tab to the slot (it has `tabindex="0"`, `role="button"`, `aria-label="Shake the milkshake"`), press Enter → `level() > 0`.
  - `no WebGL: doodle fallback` (init script making `getContext('webgl'|'webgl2')` return null): no canvas, `svg.shake-doodle` visible, `__portfolio.shakeFallback === true`, no page errors.
  - `three.js blocked: doodle fallback` (route `**/vendor/three.min.js` to abort): same expectations.
  - `reduced motion: no idle motion`: with `reducedMotion: 'reduce'`, two screenshots of `#shake-slot` taken 800 ms apart (no input in between) are byte-identical.
- [ ] **Step 3: Run** `npm test && npm run test:e2e` — Expected: FAIL.
- [ ] **Step 4: Implement `src/milkshake.js`**: geometry from primitives (tapered `CylinderGeometry` glass at ~0.35 opacity, pink shake cylinder, whipped cream from 3 stacked `TorusGeometry`/spheres, cherry sphere + thin stem, striped straw from alternating cylinder segments, tilted); `MeshToonMaterial` with a 3-step `DataTexture` gradient map; ink outline by inverted-hull meshes (back faces, scaled ×1.04, colour `#1F1A17`); transparent renderer, `alpha: true`; idle sway (off under reduced motion); pointer drag rotates Y (and a little X); `shake()` starts `wobble` and emits ~40 sprinkles (small capsules in pink, mint, cocoa, yellow) stepped with `sprinkleStep`; a small wobble the first time the slot scrolls back into view; pause the render loop when the slot is off screen (IntersectionObserver) or the tab is hidden; `dispose()` frees GPU resources.
- [ ] **Step 5: Lazy mount in `main.js`**: after `load` (or `requestIdleCallback`), if WebGL is available, `import('../vendor/three.min.js')` and `mountMilkshake`; on any failure keep the doodle and set `shakeFallback`. Click, Enter/Space and the `s` key call `shake()`.
- [ ] **Step 6: Run** `npm test && npm run test:e2e` — Expected: PASS.
- [ ] **Step 7: Commit** `"3D toon milkshake: spin, shake with sprinkles, doodle fallback"`

### Task 5: Metadata, icons and the preview card in the new look

**Files:**
- Modify: `index.html` (head), `tools/og-card.html`, `tools/og-card.cjs`, `tools/icons.cjs`, `assets/icons/*`, `assets/og-card.png`, `site.webmanifest`, `tests/e2e.mjs`

**Interfaces:**
- Consumes: the milkshake doodle (Task 2) and the rendered page (Tasks 1–4).

- [ ] **Step 1: Update the head e2e check**: `og:title` and `twitter:title` contain `Forward Deployed Engineer`; JSON-LD `jobTitle` is `Forward Deployed Engineer` and `worksFor.name` is `Whatfix`; JSON-LD has no `email`/`telephone`; `theme-color` content is the paper colour (not `#05060a`); og:image file exists and is 1200×630 (read PNG header).
- [ ] **Step 2: Run** e2e — Expected: FAIL.
- [ ] **Step 3: Update head metadata** (title, description, og/twitter text, JSON-LD: jobTitle, worksFor Whatfix, alumniOf Gainsight as `Organization`, keep address/sameAs), `theme-color` and manifest colours to the paper colour.
- [ ] **Step 4: Redraw the favicon** as the milkshake doodle on paper (SVG), regenerate PNGs with `node tools/icons.cjs`; restyle `tools/og-card.html` (paper, serif name, "Shaik, as in milk*shake*", the hero line, "Forward Deployed Engineer @ Whatfix", a screenshot of the rendered milkshake) and regenerate with `node tools/og-card.cjs`.
- [ ] **Step 5: Run** `npm run test:e2e` — Expected: PASS. Look at the PNGs.
- [ ] **Step 6: Commit** `"Metadata, favicon and preview card in the new look"`

### Task 6: Release check

- [ ] **Step 1:** `npm test && npm run test:e2e` — all pass.
- [ ] **Step 2:** Screenshots at 1280×800, 1440×900, iPhone 13, iPhone SE, 360×740: first screen, each section, details open, contact dialog. Look at them; fix anything that reads as templated, cramped, bluish or overflows.
- [ ] **Step 3:** Push the branch; show Shaik the screenshots and a preview; merge to main only on his go-ahead.

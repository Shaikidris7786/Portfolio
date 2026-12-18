# 3D Portfolio Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the old portfolio with a one-page site whose 3D "agent core" camera choreography is driven by scroll, revealing Shaik Idris's story section by section.

**Architecture:** Static files, no build step to deploy. `index.html` holds content; `src/main.js` (ES module) wires a Three.js scene (`src/agentCore.js`) to scroll progress via pure choreography math (`src/choreography.js`). Three.js is tree-shaken once by esbuild into a committed `vendor/three.min.js`, so Netlify serves files as-is.

**Tech Stack:** Three.js 0.187.0, esbuild (dev, vendoring only), node:test (unit), Playwright (preinstalled; smoke tests).

**Spec:** `docs/superpowers/specs/2026-12-18-3d-portfolio-design.md`

## Global Constraints
- Tagline copy: "I agentify customer workflows." Never "forward-deployed engineer".
- Name displayed: "SHAIK IDRIS".
- Five sections, in order, with ids: `hero`, `what`, `work`, `how`, `contact`.
- No theme switcher, no contact backend; contact = links only.
- Unknown facts (projects, LinkedIn/GitHub URLs, email) are placeholders marked `TODO` in source.
- One look: background `#05060a`, accent gradient cyan `#4de2ff` → violet `#8b5cf6`, font Inter (Google Fonts).
- Pronouns for Shaik in any copy: they/them or first person ("I").

## Review Focus
1. WebGL unavailable → page still readable with a static gradient backdrop, no uncaught errors (test in Task 4).
2. `prefers-reduced-motion: reduce` → no auto-rotation/pulses; camera snaps to section keyframe (test in Task 2 + Task 4).
3. Phone viewport (390×844) → no horizontal overflow, reduced node count (test in Task 4).
4. Scroll beyond bounds / overscroll bounce → progress clamped to [0,1], no NaN camera (test in Task 2).
5. Window resize → renderer and camera aspect update, canvas fills viewport (test in Task 4).

---

### Task 1: Tooling, vendored Three.js, remove the old site

**Files:**
- Modify: `package.json` (drop `express`, `node-fetch`; devDeps `three@0.187.0`, `esbuild`; scripts `vendor`, `test`, `test:e2e`)
- Modify: `.gitignore` (add `node_modules`); untrack committed `node_modules/` with `git rm -r --cached`
- Create: `vendor/three-entry.js`, `vendor/three.min.js` (generated, committed)
- Delete: `app.js`, `style/`, `images/computer-keyboard-34153.jpg`, `images/profile.jpg`, `images/profile1.png`
- Test: `tests/vendor.test.mjs`

**Interfaces:** Produces `vendor/three.min.js` exporting exactly the names `three-entry.js` re-exports: `WebGLRenderer, Scene, PerspectiveCamera, Group, Color, Fog, BufferGeometry, BufferAttribute, Points, PointsMaterial, LineSegments, LineBasicMaterial, ShaderMaterial, AdditiveBlending, Vector3, MathUtils, CanvasTexture, Sprite, SpriteMaterial`.

- [ ] Step 1: Write `tests/vendor.test.mjs`: dynamic-import `../vendor/three.min.js`, assert every name above is defined.
- [ ] Step 2: `npm test` → FAIL (file missing).
- [ ] Step 3: Write `three-entry.js`; script `vendor` = `esbuild vendor/three-entry.js --bundle --minify --format=esm --outfile=vendor/three.min.js`; run it.
- [ ] Step 4: `npm test` → PASS; `ls -la vendor/three.min.js` < 700 KB.
- [ ] Step 5: Delete old files, commit.

### Task 2: Choreography (pure scroll → camera math)

**Files:** Create `src/choreography.js`; Test `tests/choreography.test.mjs`

**Interfaces — Produces:**
- `KEYFRAMES: Array<{id: string, cam: [x,y,z], target: [x,y,z], spread: number, focus: number}>` — one per section id, in order. `spread` 0..1 = how far the core opens into a network; `focus` = index of highlighted cluster (−1 none).
  Values: hero cam `[0,0,9]` target `[0,0,0]` spread 0; what cam `[0,11,0.01]` spread 1; work cam `[6,1.5,5]` target `[3.5,0,0]` spread 1 focus 0 (cycles 0→2 within the section in main.js); how cam `[3.6,0.4,1.4]` target `[3.5,0,0]` spread 0.6; contact cam `[0,2,22]` target `[0,0,0]` spread 0.
- `scrollProgress(scrollY: number, maxScroll: number): number` — clamped [0,1]; returns 0 when `maxScroll <= 0`.
- `frameAt(t: number): {cam, target, spread, focus, section: number, local: number}` — t clamped; sections evenly spaced; smoothstep easing between adjacent keyframes; `section` = index of nearest keyframe; `local` = 0..1 progress inside current section.
- `snapFrame(t: number)` — same shape, returns the nearest keyframe exactly (reduced motion).

- [ ] Step 1: Tests: `scrollProgress(-50,1000)===0`, `(2000,1000)===1`, `(500,0)===0`; `frameAt(0).cam` deep-equals hero cam; `frameAt(1).cam` deep-equals contact cam; `frameAt(0.25)` equals `what` keyframe; `frameAt(NaN)` has finite numbers; `frameAt(0.125).cam[1]` strictly between 0 and 11; `snapFrame(0.3).section === 1`.
- [ ] Step 2: Run → FAIL. Step 3: implement. Step 4: Run → PASS. Step 5: commit.

### Task 3: Agent core scene

**Files:** Create `src/agentCore.js`; Test `tests/agentCore.test.mjs`

**Interfaces — Produces:**
- `generateNodes(count: number, seed: number): Float32Array` — pure, deterministic (mulberry32 PRNG); Fibonacci-sphere radius 2.2 with jitter; length `count*3`.
- `clusterCenters(): [x,y,z][]` — 3 fixed centers `[3.5,0,0]`, `[-3,1.5,-1]`, `[0,-2.5,3]` (the "other peaks").
- `buildEdges(nodes: Float32Array, maxDist: number, maxEdges: number): Uint16Array` — pairs of node indices closer than `maxDist`, capped.
- `createAgentCore(THREE, {nodeCount, maxEdges, reducedMotion}): {group, update(timeSec: number, frame: Frame)}` — points (additive, shader-sized glow), line segments, ~40 pulse sprites travelling edges (disabled when reducedMotion), node positions lerp from sphere to `sphere + cluster offset` by `frame.spread`; nodes in `frame.focus` cluster brighten; slow Y rotation unless reducedMotion. Name text is HTML behind the canvas, not 3D.

- [ ] Step 1: Tests (pure parts only): `generateNodes(500,1)` length 1500, all finite, identical across two calls, all |p| within 1.8..2.6; `buildEdges` returns even length ≤ `2*maxEdges`, every index < count, every pair's distance < maxDist.
- [ ] Step 2: FAIL. Step 3: implement. Step 4: PASS. Step 5: commit.

### Task 4: Page, styles, wiring, smoke tests

**Files:** Replace `index.html`; Create `src/style.css`, `src/main.js`; Test `tests/e2e.mjs` (Playwright, serves repo via a tiny `node:http` static server on a free port)

**Interfaces — Consumes:** Tasks 2–3. **Produces:** `window.__portfolio = {frame(), renderer, camera}` for tests; `document.body.dataset.section` = current section id; `.no-webgl` class on `<html>` when WebGL init fails.

Content (copy as given; TODO = placeholder):
- hero: "SHAIK IDRIS" (huge, behind canvas via z-index), line "I agentify customer workflows."
- what: heading "What I do"; three items — "Map the workflow", "Build the agents", "Ship it into the tools your team already uses".
- work: heading "Selected work"; 3 cards `Project One/Two/Three — TODO` with one-line TODO descriptions.
- how: heading "How I work"; steps "Sit with the people who do the work → Find the repetitive decisions → Agentify, measure, iterate".
- contact: heading "Let's agentify yours"; links Email/LinkedIn/GitHub with `href="#"` and `TODO` comments.

Behaviour: sections are 100vh+ scrolling over a fixed full-screen canvas; content fades/slides in via IntersectionObserver (`.reveal` → `.is-visible`); render loop reads `frameAt(scrollProgress(...))`, lerps actual camera toward it (factor 0.08) plus mouse parallax (±0.3); in work section, `focus = floor(local*3)`; nodeCount 900 / maxEdges 1400 desktop, 350/500 when `innerWidth < 768`; DPR capped at 2; resize handler; reduced motion uses `snapFrame` and no parallax.

- [ ] Step 1: Write `tests/e2e.mjs` asserting: no `pageerror`; `canvas` exists and fills viewport; hero text contains "I agentify customer workflows."; page text never contains "forward-deployed"; scrolling to each section sets `body.dataset.section` to its id and that section's `.reveal` gets `.is-visible`; camera position after scrolling to `what` has y > 5; at 390×844 `scrollWidth <= 390`; after `setViewportSize(800,600)` canvas width==800; with `reducedMotion:'reduce'` camera equals `snapFrame` cam (±0.01) after scroll; with WebGL disabled (`--disable-webgl` launch arg, or stub `getContext` returning null) `<html>` has `.no-webgl` and no pageerror. Saves screenshots per section to the scratchpad.
- [ ] Step 2: `npm run test:e2e` → FAIL. Step 3: implement. Step 4: PASS; look at the screenshots. Step 5: commit, push.

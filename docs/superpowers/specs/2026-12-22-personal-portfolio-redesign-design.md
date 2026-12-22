# Personal portfolio redesign: "Shaik, said like milkshake"

Date: 2026-12-22 · Status: approved by Shaik in chat (milkshake + doodles; robot decision deferred)

## Intent

Shaik's site today is a dark, neon, scroll-driven 3D show (snow globe, point-cloud
brain, figures per section). It looks impressive but says little, reads as
generated, and takes a lot of scrolling. Shaik wants it rebuilt as **his own
personal site that also works as his resume**:

- much more real content (what he does, where, what he shipped, with numbers);
- it should feel hand-made and personal, like he built it, not AI-generated;
- eye-catching, with a personal hook: his name **Shaik is pronounced "Shake", as in milkshake**;
- not much scrolling: a visitor gets the idea within a couple of screens;
- it should lead with his current job;
- some 3D, but as an element, not the whole page.

Main reader (our reading, not contradicted): recruiters and hiring managers
who arrive from LinkedIn and should leave knowing what he does, where he's
done it, what he shipped, and how to reach him or download his resume.

Inspiration he named: Astral Codex Ten (personal voice, text-first, a nerdy
motto, a public "Mistakes" page) and scottmonaco.travel (one bold mission
line, his own photos, a clear menu). A third ("Luma something") is unknown;
link not provided.

## Goals

1. First screen says who he is, what he does now, and offers Resume / LinkedIn / Email.
2. The whole site is about 4–5 screen heights on a laptop with everything collapsed.
3. All the substance of his resume is on the site (experience bullets, projects
   with numbers, skills, certifications, education), reachable without leaving the page.
4. Looks warm and hand-made: paper and ink, a characterful serif, doodles,
   first-person copy, small jokes.
5. A 3D milkshake that you can spin and shake is the signature element.
6. Works well on phones and laptops; fast; accessible.

## Non-goals

- No dark neon theme, gradients-on-text, glassmorphism, or glowing particle clouds.
- No scroll-jacking, pinned sections or scroll-driven camera choreography.
- No blog engine. Writing (his LinkedIn posts) is a simple list, added when he sends links.
- No new hosting: stays a static site on GitHub Pages and Netlify, no build step.

## Anti-goals (failure even if it works)

- It looks like a template or an AI landing page (centered hero + three feature cards + gradient blob).
- Invented facts. Every claim must come from his resume, LinkedIn certifications,
  this conversation, or the current site. Anything we draft that's his opinion
  or voice (e.g. lessons learned) is marked for his review, not shipped as his.
- The milkshake makes the page slow or janky, or hides the content.

## Constraints

- Static HTML/CSS/JS, served from the repo root; relative paths only
  (GitHub Pages serves it under `/Portfolio/`).
- Three.js is already vendored (`vendor/three.min.js`, tree-shaken build from
  `vendor/three-entry.js`); reuse it for the milkshake. Add exports to the
  entry and rebuild if the milkshake needs classes not in it.
- Keep and reuse: resume PDF (`assets/Shaik_Idris_Resume.pdf`), Netlify contact
  form + `src/contact.js`, `src/analytics.js` (GoatCounter, off until a code is
  set), favicon/manifest/OG/JSON-LD head metadata (re-themed), `CLAUDE.md`.
- Remove what only served the old 3D show: `src/agentCore.js`, `src/choreography.js`,
  the brain/shape assets (`assets/brain-*.bin`, `brain.blend`, `brain.glb`, `shapes.bin`),
  `tools/brain.py`, `tools/shapes.py`, and their tests. Git history keeps them.
- The old e2e test forbidding the words "forward deployed" goes: he now *is* a
  Forward Deployed Engineer.
- Fonts from Google Fonts (already used). Respect `prefers-reduced-motion`.

## Approaches considered (3D)

1. **A toon-shaded 3D milkshake in the hero — chosen.** Same hand-drawn style as
   the page (flat colours, ink outlines). Spin by dragging; tap/click to shake
   it, with a sprinkle burst. Ties the name joke to his old "shake things up"
   line. One small canvas, so the page stays fast. Shaik left the how to us.
2. Reuse the point-cloud brain/robot figures as small accents — rejected: built
   for a dark neon look, clash with paper and ink.
3. Keep a full-page 3D scene behind everything — rejected: that's the heavy,
   long scroll he wants to leave.

Plus a light 3D touch: project cards tilt slightly toward the cursor (CSS 3D
transforms, desktop pointer only, off for reduced motion).

## The design

### Look

- **Light, easy on the eyes (Shaik's ask: white or mid-light, not bluish):**
  near-white warm background (around `#FDFBF7`; surfaces `#FFFFFF`, faint warm
  grey lines), with at most a barely visible paper grain. **No blue tints
  anywhere** in backgrounds or greys (use warm neutrals). Ink text around `#1F1A17`.
- **Accents:** strawberry pink (around `#E9789A`, light `#F8D3DD`) and mint
  (around `#9FD8C2`); cocoa brown (around `#6B4A3A`) for small details.
  Colours used flat; no gradients on text.
- **Type:** a characterful serif for headings and the name (e.g. *Fraunces*,
  with its soft/"wonky" optical axis), a clean readable face for body
  (e.g. *Newsreader* or *Inter*; builder's call, keep it to two families).
  One handwritten face for margin notes only (e.g. *Caveat*), used sparingly.
- **Hand-made marks:** hand-drawn style SVG doodles (wobbly strokes, not
  perfect geometry): the milkshake mark, arrows pointing at things with
  margin notes ("← as in milkshake"), highlighter swipes behind key
  numbers, underline squiggles on links, a sticky-note "Now" card slightly
  rotated. Doodles are inline SVG authored for this site.
- **Layout:** left-aligned, editorial, generous margins, max content width
  ~1100px; asymmetric where it helps (hero text left, milkshake right).

### Page structure (one page, top to bottom)

1. **Header (sticky, slim):** wordmark "Shaik" in the serif with a tiny
   milkshake doodle; links Work · Built · About · Contact (jump links);
   a "Resume ↓" download button. Collapses to a small menu on phones.
2. **Hero (first screen):**
   - "Hi, I'm **Shaik**" + pronunciation: "Shaik, as in milk*shake*" (/ʃeɪk/),
     with the existing speaker button that says "Shake".
   - One bold line about what he does: his own, already-live tagline
     *"I turn customer workflows into AI agents."* (no new draft).
   - "**Currently:** Forward Deployed Engineer, Computer Use Agent @ Whatfix
     (since Sep 2026). **Before:** 4 years in Customer Success at Gainsight."
   - Buttons: Download resume · LinkedIn · Email.
   - Right side: the 3D milkshake, with a handwritten note and arrow
     ("tap me — I'm the shake").
   - A photo of Shaik: slot designed into the hero (a taped-on polaroid look).
     Until he sends one, show a hand-drawn initials badge in that slot.
3. **"Now" sticky note:** 2–3 lines on what he's doing at Whatfix right now,
   factual only (role, product, since when, what a computer-use agent is) until
   he sends specifics.
4. **Work (experience), compact timeline with click-to-open details:**
   - Whatfix — Forward Deployed Engineer, Computer Use Agent · Sep 2026 – now.
     Details: what the role is (agentifying customer workflows with a
     computer-use agent: an AI that operates software the way a person does),
     kept factual and short until he sends specifics.
   - Gainsight — Senior Customer Success Solutions Consultant · 2025 – Sep 2026.
   - Gainsight — Customer Success Solutions Consultant · 2024 – 2025 (CSSC Star).
   - Gainsight — Associate CSSC · Aug 2022 – 2024 (joined as intern Aug 2022,
     full-time Sep 2022).
   - Gainsight details come from the resume: 15+ enterprise accounts ($3.5M,
     Mastercard, CrowdStrike, FactSet) at 95% GRR; red-account recovery 6 of 8;
     People Unification issue across 300K+ records; 100+ weekly Admin Office
     Hours; internal SME and mentor; 100+ candidate interviews and onboarding
     docs; PoCs and system design for CrowdStrike and Mastercard.
   - Each row shows dates + title + a one-line summary; the newest is open by
     default, others closed. Native `<details>` so it works without JS.
5. **Numbers strip:** 15+ enterprise accounts · $3.5M portfolio · 95% gross
   revenue retention · 6 of 8 at-risk accounts recovered · 100+ office-hours
   sessions. Numbers in the serif with a highlighter swipe.
6. **Built (projects), 4–6 cards in a grid, tilt on hover:**
   AI daily briefing agent (Claude; Gainsight, Gmail, Calendar, Slack,
   Staircase AI; cut daily planning time by half) · Bulk API automation (NHA,
   200K task records, rate limits + resume logic, days saved) · Contact data
   cleanup (Instructure, 1.42M vs 2.9M records, 95.5K orphans, 28.8K wrong
   links) · Synthetic training data (20M+ time-series records, ran the
   training) · People Unification fix (300K+ records, RCA + remediation).
   Each card: year, title, one line, 1–2 bolded numbers, a small doodle icon.
7. **How I work:** the three steps (Sit with the people who do the work →
   Find the repetitive decisions → Agentify, measure, iterate) as a hand-drawn
   path with doodle icons (person, diamond, robot), plus his line
   "Treat people with kindness. Always."
8. **Toolkit & credentials (one compact block):** tool tags (Claude, Claude
   Projects, Staircase AI, Python, REST APIs, SQL, JSON, MongoDB, Git, Linux,
   Gainsight, Salesforce, Postman, Jira, Power BI, Excel); certifications:
   Gainsight NXT Administrator Level 3 (2023), Customer Success Leader
   Certified Professional (2022), link to all on LinkedIn; awards: CSSC Star,
   Subject-matter expert & mentor; education: MBA Finance, Osmania University
   (2026); B.Tech Computer Science, MGIT (2022).
9. **Writing:** list of LinkedIn posts (title, date, one line, link).
   Section is hidden until he sends links.
10. **"Things I learned the hard way":** 3–4 short first-person lessons, in the
    spirit of ACX's Mistakes page. Built but **hidden** (not in the page) until
    he writes or approves the lessons; we send him drafts to react to.
11. **Contact / footer:** "Let's shake up your workflows." (keep the wiggle on
    "shake"), Email · LinkedIn · GitHub · Resume, "Send me a message" form
    (existing Netlify dialog), Hyderabad, India, a sign-off doodle.

Target length: about 4–5 laptop screens with details closed; on phones longer
but every section short.

### Making the scroll feel light (Shaik: avoid heavy scroll, or make it not feel heavy)

- **Chapters you can see:** a slim sticky index on desktop (left margin or
  header) listing the sections, highlighting where you are, with a thin
  progress line; click to jump. On phones, the header shows the current
  chapter name and a tap opens the index.
- **Every section fits one screen** with its details closed, and opens with a
  one-line summary a skimmer can stop at (the "headline first" rule).
- **Depth on demand:** experience rows and project cards open in place
  (`<details>`); nothing long is shown by default.
- **Sideways where it helps:** on phones, project cards scroll sideways in a
  snap row instead of stacking into a tall column.
- **Small rewards while scrolling:** doodles draw themselves in (stroke
  animation) the first time a section appears, and the milkshake gives a tiny
  wobble when you pass it; off for reduced motion.
- **Easy way back:** "back to top" (a tiny milkshake) after the first screen.
- No scroll-jacking or pinned sections: normal scrolling throughout.

### The 3D milkshake

- Three.js, one canvas inside the hero's right column (not fixed, not full
  screen); ~320–420px tall on desktop, ~240px on phones (above or beside the
  hero text, builder's call to fit the first screen).
- Built in code from simple shapes: a tapered glass (cylinder, slightly
  transparent), pink shake inside, whipped cream (a few stacked/torus
  swirls), a cherry with a stem, a striped straw at an angle.
- **Toon style to match the paper:** `MeshToonMaterial` with a 2–3 step
  gradient, flat palette colours, black ink outline (inverted-hull or edge
  lines), transparent canvas background so the paper shows through.
- **Motion:** gentle idle bob/sway; drag (pointer) to spin it; tap/click or the
  "s" key triggers a shake (quick wobble) with a burst of sprinkles that fall
  and fade. Scrolling past nudges it slightly. Pauses rendering when off
  screen (IntersectionObserver) and when the tab is hidden.
- **Fallbacks:** no WebGL or a failed load: show the SVG milkshake doodle in
  the same spot. Reduced motion: no idle motion; shake still works on tap
  as a single small wobble.
- Must not delay first paint: lazy-load Three.js after the page renders.

### Personal voice

First person, plain, a little playful (pronunciation joke, margin notes).
Short sentences. No buzzword stacks. Copy derived only from known facts;
drafted opinion/voice text is flagged for Shaik.

### Metadata and assets

- Re-theme favicon/apple-touch/manifest to the milkshake mark on paper.
- Regenerate the OG card (1200×630) in the new style: name, pronunciation,
  the one-line pitch, "Forward Deployed Engineer @ Whatfix", the milkshake.
- Update `<title>`, description, JSON-LD (jobTitle Forward Deployed Engineer,
  worksFor Whatfix; alumniOf; no email/phone in metadata).
- Keep analytics events (resume downloads, LinkedIn/GitHub/email clicks,
  contact form open/sent); replace "section reached" ids with the new ones.

### Quality bar

- Lighthouse-style: fast first paint, no layout shift from fonts or canvas.
- Keyboard-accessible details, menu, buttons, and milkshake (focusable, Enter shakes).
- Contrast AA on paper. Works at 360px wide.
- Tests: unit test any pure helpers (e.g. milkshake geometry builder if
  separable); Playwright e2e for: first screen content (name, pronunciation,
  current role, buttons) on desktop and phone; resume download; details
  open/close; contact dialog still posts (existing check kept); milkshake
  canvas renders or falls back; no horizontal overflow; page height within
  the target with details closed; metadata checks updated.

## Deferred

- Whether to bring back the robot (as a small 3D cartoon in the new style,
  e.g. beside How I work). Decided later; nothing in this build blocks it.

## Content Shaik still needs to send (site ships without, slots ready)

- A photo (hero polaroid).
- 1–2 specifics about the Whatfix work (for the Now note and the role details).
- LinkedIn post links for Writing.
- Approval/edits of the drafted lessons and the one-line pitch.
- GoatCounter code; Netlify form notifications (his settings).
- The "Luma" reference link, if he wants it considered.

## Review and release (our call)

Built on the working branch and shown to Shaik as screenshots and a preview
link before anything merges to main. Nothing unapproved goes live: the hero
uses his existing tagline, the Now note and Whatfix details stay factual, and
drafted lessons stay hidden. Merge to the live site only on his go-ahead.

## Left to the builder

Exact fonts within the stated character, exact spacing and sizes, doodle
drawings, toon outline technique, the milkshake's exact geometry and
animation curves, and file organisation (one `main.js` + `milkshake.js` + CSS
is fine).

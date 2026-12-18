# 3D scroll-driven portfolio — design

## Intent
Replace the current multi-section portfolio (lorem-ipsum content, theme switcher) with a
one-page 3D site for Shaik Idris. Audience: prospective clients who want their workflows
turned into AI agents. They should grasp, in one scroll, who Shaik is and what he does.

Positioning line (user's words): "Agentifying customer workflows" / "solving customer
workflows". Do NOT use "forward-deployed engineer".

## Goals
- Hero: a 3D "agent core" (glowing sphere of connected nodes — a brain made of agents) at
  center, SHAIK IDRIS in large type behind it, one line beneath.
- Scroll drives the camera through the scene, like the Himalaya example
  (front → top → another peak → close-up), with content revealed in step.
- One page, fast to load, deployable on Netlify as static files.

## Non-goals / anti-goals
- No multi-page nav, no theme switcher, no contact backend (mailto/links only).
- Anti-goal: heavy page that stutters on a laptop or breaks on a phone.
- Anti-goal: invented biography presented as fact — unknown facts are marked placeholders.

## Approaches
1. **Three.js via CDN ES modules + plain scroll math (chosen).** No build step, matches the
   existing static Netlify setup. Camera keyframes interpolated from scroll progress.
2. Three.js + GSAP ScrollTrigger: nicer easing helpers, but an extra dependency for what a
   small lerp/easing function covers.
3. React Three Fiber: needs a bundler/build pipeline; overkill for one page.

## Scene & scroll choreography (builder's call on exact numbers)
| Section | Camera | Scene | Content |
|---|---|---|---|
| 1 Hero | front, slow auto-rotate | full core, name behind | name + tagline |
| 2 What I do | rises to top view | core expands into network | 3 capabilities |
| 3 Work | travels to separate node clusters ("other peaks") | clusters highlight one at a time | 3 project cards (placeholders) |
| 4 How I work | pushes into one node, close-up | that node glows, pulses travel the edges | short process steps |
| 5 Contact | pulls far back | whole core small and calm | email / LinkedIn / GitHub |

- Light-pulse "messages" travel along edges (agents talking).
- Mouse moves the camera slightly (parallax).
- `prefers-reduced-motion`: no auto-rotation, camera snaps per section.
- Low-power fallback: fewer nodes/edges on small screens; static gradient if WebGL fails.

## Look
Dark background, one accent color (electric cyan → violet glow), Poppins/Inter-style
sans, large display type for the name. Single deliberate theme.

## Content
Placeholders clearly marked (`<!-- TODO -->` + visible-in-source) for: project
names/descriptions, LinkedIn/GitHub URLs. Email link uses the address already associated
with the repo only if the user confirms; default to placeholder.

## Files
Replace `index.html`; new `main.js` (module) and `style.css` at root. Old `app.js`,
`style/` theme files and unused images are removed. Netlify config unchanged.

# Blob Projects — "My Work" section redesign

Date: 2026-12-04 · Branch: `feature/blob-projects`

## Intent

Hutch wants the portfolio to feel more *dynamic*. This is the first step of a broader style overhaul. It
replaces the current "My Work" section, which has cards on the left and a media panel on the right that
follows your scroll. In its place, the seven projects float freely around the section as living blobs.
Hovering a blob pulls it to the center of the screen, where it swells into a large squircle panel showing
the full project. Moving away lets it melt back into a blob and drift off again.

Success means the section feels alive and organic, with nothing stiff or template-like, while still letting
a visitor (often a recruiter) read every project's details without fighting the motion.

## Goals

- Each project is a blob drifting freely within the section, and every blob is always moving.
- **Hover (mouse):** after a **150 ms** hover delay, the blob springs to the **center of the viewport** and
  grows to about **75% of the viewport** (target 76vw × 76vh). Its outline morphs into a **true squircle**
  (superellipse).
- **Un-hover:** the panel morphs its outline back into a wobbly blob, shrinks, and returns to its drifting
  position. The motion should feel continuous, like one material changing shape, not a swap between two
  elements.
- **Touch:** tap a blob to open it with no delay. Tap outside the panel, or the panel's close button, to
  close it.
- **Resting blobs show the project's media** (image, or a still frame for video projects) filling the
  blob, with the project title overlaid (decided: option A).
- **The expanded panel holds everything today's card holds:** media, title, tech icons, bullets, and links
  (GitHub/itch link plus the optional YouTube demo link).

## Non-goals

- Restyling the other sections (Hero, About, Contact). Those come later in the overhaul.
- Blobs bumping into each other with squash-and-stretch physics, or merging like liquid (WebGL / Matter.js
  was considered and rejected; see Approaches).
- Changing project content or adding projects.

## Anti-goals (failure even if it "works")

- Blobs popping open by themselves because one drifted under a stationary cursor.
- Open/close flicker loops, where the panel expands away from the cursor, the cursor "leaves", the panel
  collapses, the blob lands back under the cursor, and the cycle repeats.
- Visible stutter or jank in the drift or the morph, especially on a laptop.
- Project details that are hard to read or impossible to reach (keyboard users, touch users,
  reduced-motion users).

## Constraints

- Existing stack: React 19, Vite, Tailwind v4 (theme tokens in `src/index.css`), framer-motion 12,
  react-icons. **No new dependencies.**
- Keep the site palette and fonts: `obsidian`/`card`/`asphalt` backgrounds, `accent-orange`, `cream`,
  `custom-gray`. Titles use `font-mono-display`, body text uses `font-urbanist`. Keep the existing "My Work"
  header band.
- Media assets stay as they are in `src/assets` (mix of `.jpg`/`.png` and short looping `.mp4`).

## Approaches

1. **CSS border-radius blobs + framer-motion.** Animate an 8-value `border-radius` for wobble and spring to
   a plain rounded rectangle. Least code, but the blobs look egg-shaped, there is no true squircle, and the
   re-blob can only blend between radius values.
2. **Point-by-point morphing outline (chosen).** Describe both shapes with the same set of points around
   the center: an organic blob whose wobble changes over time, and a superellipse squircle. Blend the
   points every frame and use the result as the clip mask over the media. framer-motion springs drive
   position, size, and the blend amount. This gives real squircle corners and an organic melt back into a
   blob, with no new dependencies, at the cost of about 100 lines of geometry and a mask recomputed every
   frame.
3. **Physics engine / WebGL goo.** The most spectacular option, but media inside WebGL is awkward, the
   content stops being normal HTML, and it adds a heavy dependency. Rejected.

**Hutch chose approach 2.**

## Design

### Data

Move the `projects` object out of `ProjectSection.jsx` into `src/projects.js` as an ordered array (same
fields: `title`, `logos`, `descriptions`, `link`, optional `demo`, `media`). The section reads from it.
The old scroll-linked desktop layout and the stacked mobile layout are removed, and the blob field
replaces both.

### Shape model

The outline is described by **N = 64 points** at evenly spaced angles θᵢ around the blob's center.

- **Blob radius:** r(θ, t) = R · (1 + Σₖ aₖ · sin(kθ + φₖ + ωₖ·t)) for k = 2, 3, 4 (optionally 5).
  Amplitudes are about 0.04–0.08 and angular speeds are slow, so a full wobble cycle takes several
  seconds. Each blob gets its own random phases φₖ and speeds ωₖ (seeded per project so the shapes are
  stable across re-renders).
- **Open shape (revised 2026-12-04 after Hutch saw it):** the full n = 5 superellipse made the panel's edges
  visibly bulge, which looked wrong. The open shape is now a **rounded rectangle with flat edges and
  smooth corners**. Each corner is a superelliptic quadrant (exponent 4) with radius min(48 px, 8% of the
  shorter side). The outline uses 96 points, with 8 per corner, and the edges share the rest by length.
- **Morph:** each rectangle point is paired with the blob point on the same ray (in box-normalized space).
  Then pointᵢ = lerp(blobᵢ, rectᵢ, m), where **m ∈ [0, 1]** is a spring value (0 = blob, 1 = open panel).
  The blob keeps wobbling during the morph, so the wobble fades in and out with it. A pure blob (m = 0)
  uses 64 evenly spaced angles.
- **Rendering:** each frame, build a smooth closed path through the points (Catmull-Rom converted to
  cubic Béziers, or a quadratic-midpoint path) in the element's own pixel coordinates. Apply it as
  `clip-path: path('…')` on the blob element, which contains the media and the content. Write it directly
  to the element's style from the animation loop, **not via React state**, to avoid re-rendering every
  frame.

### Drift

- The field is a full-width, `overflow: hidden` container under the header, **100vh tall (min 640px)** on
  desktop.
- Each blob has a position and a slow velocity (about 15–35 px/s with a random heading). It bounces softly
  off the field's inner edges, using padding so blobs never cross the edge. A gentle push between blob
  centers keeps them from overlapping much, but no hard collisions are required.
- **Tethered cluster (revised 2026-12-04 after Hutch's feedback):** blobs no longer roam the whole field.
  Each one is tethered to its own anchor near the middle: one anchor at the center and the rest on a ring
  inside a central ellipse (26% × 30% of the field, or 32% × 36% on portrait screens).
  - A spring-like pull bends each blob's constant-speed drift into lazy loops of 10–20% of its size.
  - A slow wander keeps the loops irregular.
  - A hard leash at 0.6× the blob's size means no blob ever floats away.
  - The loops tighten to about 30% while the cursor is in the field.
- Resting diameter is about **170–240 px** on desktop, varied per blob with a mild random spread (not
  ordered by project). Positions are seeded so the initial layout is spread out with little overlap.
- **Cursor inside the field:** drift speed eases down to about 30% so blobs don't slide out from under the
  pointer. It eases back when the cursor leaves.
- A single `requestAnimationFrame` loop drives every blob's position and outline. It runs only while the
  section is in view (IntersectionObserver) and stops otherwise.

### Expand / collapse (mouse)

- `pointerenter` on a blob starts a **150 ms** timer. `pointerleave` before it fires cancels it.
- **On expand:** the blob is pulled out of the drift. Its center springs from its current position to the
  viewport center, and its size springs to the panel size. m springs to 1. Use one shared spring feel
  (roughly stiffness 170, damping 24), tuned by eye for a "natural" swell with at most a slight overshoot.
- The expanded blob renders in a **fixed-position overlay layer above the page** (portal or fixed
  container), so it centers on the viewport no matter where the section sits in the scroll. The rest of the
  field dims slightly (about 40% overlay on the field) and the other blobs keep drifting slowly behind it.
- **Content timing:** the resting title overlay fades out as the morph begins. The panel's full content
  fades in once m > ~0.6. On collapse, the content fades out first, then the shape morphs back.
- **Collapse trigger:** the panel collapses when the pointer has been outside **both** the expanded panel
  and the blob's original resting spot for **150 ms**. This prevents the flicker loop when a blob near the
  edge expands away from the cursor. Pressing Escape also collapses it. Only one blob can be expanded at a
  time; hovering another blob while one is open does nothing until the open one collapses.
- **On collapse:** the center springs back to the blob's drift position, which kept updating while it was
  open, so the blob rejoins the field smoothly. Size returns to R and m springs to 0. Drift resumes when
  the collapse settles.
- **Scrolling while open:** if the section scrolls mostly out of view (under about 25% visible), the panel
  collapses.

### Panel layout (expanded)

- Desktop (panel wider than tall): media on the left (about 55% width, `object-cover`, rounded inside the
  squircle) and the text column on the right. Title in `font-mono-display` `accent-orange`, tech icons, `›`
  bullets in `font-urbanist`, and links at the bottom right (YouTube icon when there is a `demo`, plus the
  external-link icon), matching today's card styling.
- Portrait or narrow panels: media on top, text below. The text area scrolls inside the panel if it
  overflows.
- Padding stays inside the squircle's safe area (inset about 6–8% of the panel size) so the curved corners
  never clip text or icons.

### Touch

- When `pointerType === 'touch'` (or no hover support via `matchMedia('(hover: none)')`), a tap opens the
  blob immediately with no 150 ms delay. A tap on the dimmed backdrop or a visible close (×) button in the
  panel's top-right collapses it. Links inside the panel work normally.
- Mobile sizing: field about 100svh, blobs about 110–150 px, expanded panel about **90vw × 80svh** with
  stacked layout.

### Accessibility & reduced motion

- Each blob is a `<button>` with an accessible name (the project title) and is keyboard focusable. Focus
  plus Enter/Space expands it. Escape collapses it and returns focus to the blob. The expanded panel is
  labelled as a dialog-like region and moves focus to its first link.
- `prefers-reduced-motion: reduce`: no drift and no wobble (blobs sit still in a loose scattered layout,
  outline fixed). Expanding uses a short crossfade-and-scale instead of the travelling spring. The squircle
  shape is kept.

### Media & performance priority

**Decided by Hutch:** if smooth motion and live media conflict, motion wins. **Resting blobs show a still
frame. Video plays only in the expanded panel.**

- For video projects, the resting blob shows a poster frame. Extract one representative still per video
  into `src/assets` (e.g. with ffmpeg, avoiding splash or black frames such as Cookie Fortune's "Made with
  Unity" intro). When a blob expands, the `<video muted loop playsInline>` starts playing in the panel.
  When it collapses, the video pauses.
- Stop recomputing the outline once a panel has settled fully open (m = 1 has no wobble contribution), so
  an open panel costs no per-frame repaints.
- Resting blobs crop media with `object-cover`. A subtle dark gradient sits behind the overlaid title so it
  stays legible on bright media.
- **The build starts with a quick performance check:** seven drifting, wobbling, clipped blobs measured in
  the browser (frame timing in DevTools, plus CPU throttling to approximate a slower laptop). If it still
  stutters, the next lever is updating resting outlines at a lower rate.

### Interaction details (builder's calls, after review)

- **"Original resting spot"** for the collapse rule means the blob's circle at the moment it started to
  expand, frozen there while open.
- **No instant re-open.** After a collapse, that blob can't re-open until the pointer has left it and
  entered it again. This stops a blob that lands back under a still cursor from reopening.
- **Keyboard-opened panels** ignore the pointer-leave rule. They close on Escape or when focus leaves the
  panel. Only keyboard opens move focus into the panel; mouse opens don't move focus.
- **Breakpoint:** desktop sizing at Tailwind `lg` (≥1024 px) and mobile sizing below that, consistent with
  the rest of the site.
- **Panel surface:** `card` (#101010) background behind the text column, so text never sits directly on
  media.
- **Entrance:** blobs fade and scale in, staggered, the first time the section enters view (matching the
  site's existing `whileInView` fade-ups).

## Left to the builder

- Exact wobble amplitudes and speeds, spring constants, blob sizes, and dim amount. Tune by eye within the
  ranges above.
- Path smoothing method (Catmull-Rom or quadratic midpoints).
- Component and file breakdown (e.g. `BlobField`, `Blob`, `ExpandedPanel`, `shape.js` helpers).
- Whether the open blob is literally the same DOM element moved into the overlay or a twin that takes over
  its geometry, as long as the transition reads as one continuous shape.
- Verifying in a browser (Chrome, plus Safari for `clip-path: path()`) that the motion looks smooth.

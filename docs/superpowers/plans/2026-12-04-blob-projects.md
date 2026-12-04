# Blob Projects Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the "My Work" section with a field of drifting, wobbling project blobs. Hovering one (150 ms) springs it to the
viewport center as a ~76% squircle panel showing the full project. Leaving it melts it back into a drifting blob.

**Architecture:** The geometry, drift physics, layout math and open/close logic are pure ES modules in
`src/blobs/`, unit-tested with Node's built-in test runner. One `requestAnimationFrame` loop in `BlobField.jsx`
drives every blob imperatively, writing `transform` and `clip-path: path()` straight to DOM styles. An open
project is a "twin" element in a fixed portal. A single framer-motion spring value `p ∈ [0,1]` drives its
position, size and blob→squircle blend `m`, so opening and closing are one continuous motion.

**Tech Stack:** React 19, Vite 7, Tailwind v4, framer-motion 12 (`useMotionValue`, `animate`, `useReducedMotion`),
react-icons, Node 20 `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-04-blob-projects-design.md`

## Global Constraints

- No new dependencies (runtime or dev). Tests use `node --test` (Node 20, built in).
- Palette and fonts from `src/index.css` tokens only: `obsidian`, `card`, `asphalt`, `accent-orange`, `cream`, `custom-gray`; titles use `font-mono-display`, body text uses `font-urbanist`.
- Keep the existing "My Work" header band (the `motion.div` with `bg-asphalt` and the `h1`) unchanged.
- Hover delay **150 ms**; leave grace **150 ms**.
- Expanded panel: **76vw × 76vh** at ≥1024 px; **90vw × 80vh** below.
- Resting blob diameter: **170–240 px** at ≥1024 px; **110–150 px** below.
- Drift speed **15–35 px/s**; cursor inside the field eases drift down to **30%**.
- Outline: **64 points**; squircle exponent **n = 5**; wobble harmonics **k = 2, 3, 4**, amplitudes **0.04–0.08**.
- Spring: `{ type: 'spring', stiffness: 170, damping: 24 }`.
- Field height: `100svh`, plus `min-height: 640px` at ≥1024 px.
- Resting blobs never play video. Video projects show a still poster; video plays only in the expanded panel.
- Per-frame values (transforms, clip paths, opacities) are written to `element.style` from the loop, **never through React state**.
- Breakpoint: Tailwind `lg` = 1024 px.
- Commits: stage explicit paths only (never `git add -A`; `hiring-panel-runs/` is untracked and stays out). End every commit message with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- Pre-existing lint false positive: `'motion' is defined but never used` on files that use `<motion.div>`. New files must lint clean. Ignore that one error in `ProjectSection.jsx`.

## Review Focus

1. **Blob near a field edge expands away from a still cursor.** The panel must stay open, with no
   open/close flicker, because the frozen rest circle counts as "inside". Tested in Task 3
   (`inOpenZone`) and Task 4 (grace).
2. **Page scrolls under a stationary mouse.** Nothing may open. Synthetic or zero-distance `pointermove`
   events don't count as movement. Tested in Task 3 (`isRealMove`) and Task 4 (drift-under-cursor).
3. **Window resize or breakpoint change while drifting.** Blobs must end up back inside the new field
   bounds. Tested in Task 2. A panel open during resize must recenter, which is checked in the Task 6
   browser verification.
4. **Returning from a background tab** (huge `dt` after rAF throttling). Blobs must not teleport or escape
   the field. Tested in Task 2.
5. **Sweeping the mouse quickly across several blobs.** Nothing opens until the pointer rests 150 ms on a
   single blob, and moving to another blob restarts the timer. Tested in Task 4.

---

## File Structure

| File | Responsibility |
|---|---|
| `src/blobs/shape.js` | Seeded RNG, wobble params, blob radius, squircle radius, 64-point morph, smooth SVG path |
| `src/blobs/drift.js` | Initial blob placement and per-frame drift physics (walls, separation, speed) |
| `src/blobs/layout.js` | Rest sizes, panel size, twin frame interpolation, hit tests, smoothstep |
| `src/blobs/interaction.js` | Pure reducer for hover-intent / open / close / lockout |
| `src/blobs/*.test.js` | `node --test` suites for the four modules above |
| `src/blobs/BlobFace.jsx` | Resting face: cover media (image or poster) + gradient + title |
| `src/blobs/ExpandedPanel.jsx` | Portal: backdrop + twin box (face layer + full project content) |
| `src/blobs/BlobField.jsx` | Field container, blob buttons, rAF loop, pointer/keyboard wiring, twin animation |
| `src/projects.js` | Project data array (moved from `ProjectSection.jsx`) with poster imports |
| `src/assets/posters/*.jpg` | Still frames for the three video projects |
| `src/ProjectSection.jsx` | Header band + `<BlobField projects={projects} />` |

---

### Task 1: Test runner + shape geometry

**Files:**
- Modify: `package.json` (scripts)
- Create: `src/blobs/shape.js`
- Test: `src/blobs/shape.test.js`

**Interfaces:**
- Produces:
  - `POINT_COUNT = 64`, `SQUIRCLE_EXPONENT = 5`
  - `seededRandom(seed: number): () => number`: mulberry32, values in `[0, 1)`
  - `createWobble(seed: number): { amps: number[3], phases: number[3], speeds: number[3] }`: harmonics k = 2, 3, 4; amps ∈ [0.04, 0.08], phases ∈ [0, 2π), speeds ∈ [0.5, 1.2] rad/s
  - `blobRadius(wobble, theta: number, t: number /* seconds */): number`: normalized radius in [0.6, 1]
  - `squircleRadius(theta: number, a: number, b: number, n = SQUIRCLE_EXPONENT): number`
  - `morphPoints(wobble, t: number, w: number, h: number, m: number, count = POINT_COUNT): Array<[x, y]>`: box coordinates, origin at the box's top-left
  - `pointsToPath(points: Array<[x, y]>): string`: closed smooth path `M … C … Z`

- [ ] **Step 1: Add the test script**

In `package.json` `scripts`, add `"test": "node --test"`. With no file arguments, Node 20 finds `**/*.test.js` and skips `node_modules`.

- [ ] **Step 2: Write the failing tests** in `src/blobs/shape.test.js`

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { POINT_COUNT, seededRandom, createWobble, blobRadius, squircleRadius, morphPoints, pointsToPath } from './shape.js'

const superellipse = (x, y, a, b) => Math.abs(x / a) ** 5 + Math.abs(y / b) ** 5

test('seededRandom is deterministic and in [0,1)', () => {
  const a = seededRandom(42), b = seededRandom(42)
  for (let i = 0; i < 200; i++) { const x = a(); assert.equal(x, b()); assert.ok(x >= 0 && x < 1) }
})

test('createWobble draws k=2,3,4 harmonics inside the spec ranges, deterministically', () => {
  const w = createWobble(7)
  assert.equal(w.amps.length, 3)
  for (const a of w.amps) assert.ok(a >= 0.04 && a <= 0.08)
  for (const s of w.speeds) assert.ok(s >= 0.5 && s <= 1.2)
  for (const p of w.phases) assert.ok(p >= 0 && p < 2 * Math.PI)
  assert.deepEqual(createWobble(7), w)
})

test('blobRadius stays within [0.6, 1] and changes over time', () => {
  const w = createWobble(3)
  for (let t = 0; t < 30; t += 0.7) for (let i = 0; i < 64; i++) {
    const r = blobRadius(w, (i / 64) * 2 * Math.PI, t)
    assert.ok(r >= 0.6 && r <= 1, `r=${r}`)
  }
  assert.notEqual(blobRadius(w, 1, 0), blobRadius(w, 1, 2))
})

test('squircleRadius meets the axes at a and b and lies on |x/a|^5+|y/b|^5=1', () => {
  assert.ok(Math.abs(squircleRadius(0, 300, 200) - 300) < 1e-9)
  assert.ok(Math.abs(squircleRadius(Math.PI / 2, 300, 200) - 200) < 1e-9)
  for (const th of [0.3, Math.PI / 4, 2, 4]) {
    const r = squircleRadius(th, 300, 200)
    assert.ok(Math.abs(superellipse(r * Math.cos(th), r * Math.sin(th), 300, 200) - 1) < 1e-9)
  }
})

test('morphPoints at m=1 lies on the squircle inscribed in the box', () => {
  const pts = morphPoints(createWobble(1), 5, 600, 400, 1)
  assert.equal(pts.length, POINT_COUNT)
  for (const [x, y] of pts) assert.ok(Math.abs(superellipse(x - 300, y - 200, 300, 200) - 1) < 1e-6)
})

test('morphPoints at m=0 stays inside the box and is not the squircle', () => {
  const pts = morphPoints(createWobble(1), 5, 200, 200, 0)
  for (const [x, y] of pts) assert.ok(x >= 0 && x <= 200 && y >= 0 && y <= 200)
  assert.ok(pts.some(([x, y]) => Math.abs(superellipse(x - 100, y - 100, 100, 100) - 1) > 1e-3))
})

test('morphPoints at m=0.5 is the per-point midpoint of m=0 and m=1', () => {
  const w = createWobble(9)
  const a = morphPoints(w, 2, 500, 300, 0), b = morphPoints(w, 2, 500, 300, 1), c = morphPoints(w, 2, 500, 300, 0.5)
  c.forEach(([x, y], i) => {
    assert.ok(Math.abs(x - (a[i][0] + b[i][0]) / 2) < 1e-9)
    assert.ok(Math.abs(y - (a[i][1] + b[i][1]) / 2) < 1e-9)
  })
})

test('pointsToPath builds one closed cubic path with a segment per point', () => {
  const d = pointsToPath(morphPoints(createWobble(1), 0, 200, 200, 0))
  assert.match(d, /^M /)
  assert.match(d, /Z$/)
  assert.equal(d.match(/C/g).length, POINT_COUNT)
})
```

- [ ] **Step 3: Run the tests to make sure they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '…/src/blobs/shape.js'`

- [ ] **Step 4: Implement `src/blobs/shape.js`**

- `blobRadius`: `(1 + Σ amps[j]·sin(k_j·θ + phases[j] + speeds[j]·t)) / (1 + Σ amps[j])`, with `k = [2, 3, 4]`.
- `squircleRadius`: `(|cosθ / a|ⁿ + |sinθ / b|ⁿ)^(−1/n)`.
- `morphPoints`: for `θᵢ = 2πi / count`, the blob point is `(w/2 + (w/2)·r·cosθᵢ, h/2 + (h/2)·r·sinθᵢ)` with `r = blobRadius(…)`. The squircle point is `(w/2 + s·cosθᵢ, h/2 + s·sinθᵢ)` with `s = squircleRadius(θᵢ, w/2, h/2)`. Return `lerp(blob, squircle, m)` per point.
- `pointsToPath`: closed Catmull-Rom converted to cubic Béziers. For each i, with `P0 = pts[i-1]`, `P1 = pts[i]`, `P2 = pts[i+1]`, `P3 = pts[i+2]` (indices wrap), emit `C (P1 + (P2 − P0)/6) (P2 − (P3 − P1)/6) P2`. Start with `M P0` where `P0 = pts[0]`, end with `Z`, and round numbers to 1 decimal.

- [ ] **Step 5: Run the tests to make sure they pass**

Run: `npm test`
Expected: PASS, 8 tests

- [ ] **Step 6: Commit**

```bash
git add package.json src/blobs/shape.js src/blobs/shape.test.js
git commit -m "Add blob/squircle shape geometry with node tests

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 2: Drift physics

**Files:**
- Create: `src/blobs/drift.js`
- Test: `src/blobs/drift.test.js`

**Interfaces:**
- Consumes: `seededRandom` from `shape.js`
- Produces:
  - `FIELD_PADDING = 16`, `SPEED_RANGE = [15, 35]`, `MAX_DT = 0.05`
  - `Blob = { x, y, vx, vy, size, speed }`: `x, y` is the center in field pixels; `speed` is the base px/s
  - `initBlobs(sizes: number[], field: { width, height }, seed: number): Blob[]`
  - `stepBlobs(blobs: Blob[], dt: number /* s */, field: { width, height }, speedScale: number): void`: mutates in place
  - `approach(current: number, target: number, dt: number, rate = 4): number`

- [ ] **Step 1: Write the failing tests** in `src/blobs/drift.test.js`

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FIELD_PADDING, MAX_DT, initBlobs, stepBlobs, approach } from './drift.js'

const DESKTOP = { width: 1440, height: 900 }, MOBILE = { width: 390, height: 844 }
const DESKTOP_SIZES = [240, 200, 180, 220, 170, 210, 190], MOBILE_SIZES = [150, 120, 110, 140, 130, 115, 145]
const assertInside = (b, f) => {
  const r = b.size / 2
  assert.ok(b.x >= FIELD_PADDING + r - 1e-6 && b.x <= f.width - FIELD_PADDING - r + 1e-6, `x=${b.x}`)
  assert.ok(b.y >= FIELD_PADDING + r - 1e-6 && b.y <= f.height - FIELD_PADDING - r + 1e-6, `y=${b.y}`)
}

for (const [name, field, sizes] of [['desktop', DESKTOP, DESKTOP_SIZES], ['mobile', MOBILE, MOBILE_SIZES]]) {
  test(`initBlobs (${name}) places every blob inside the field with no overlap`, () => {
    const blobs = initBlobs(sizes, field, 11)
    assert.equal(blobs.length, 7)
    blobs.forEach((b) => assertInside(b, field))
    for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) {
      const d = Math.hypot(blobs[i].x - blobs[j].x, blobs[i].y - blobs[j].y)
      assert.ok(d >= (blobs[i].size + blobs[j].size) / 2, `blobs ${i},${j} overlap`)
    }
  })
}

test('initBlobs gives each blob a 15–35 px/s velocity and is deterministic', () => {
  const blobs = initBlobs(DESKTOP_SIZES, DESKTOP, 11)
  for (const b of blobs) {
    assert.ok(b.speed >= 15 && b.speed <= 35)
    assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - b.speed) < 1e-9)
  }
  assert.deepEqual(initBlobs(DESKTOP_SIZES, DESKTOP, 11), blobs)
})

test('blobs stay inside the field over a minute of steps', () => {
  const blobs = initBlobs(DESKTOP_SIZES, DESKTOP, 5)
  for (let i = 0; i < 3600; i++) stepBlobs(blobs, 1 / 60, DESKTOP, 1)
  blobs.forEach((b) => assertInside(b, DESKTOP))
})

test('after a step, velocity magnitude is speed × speedScale', () => {
  const blobs = initBlobs(DESKTOP_SIZES, DESKTOP, 5)
  stepBlobs(blobs, 1 / 60, DESKTOP, 0.3)
  for (const b of blobs) assert.ok(Math.abs(Math.hypot(b.vx, b.vy) - b.speed * 0.3) < 1e-6)
})

test('a blob moving into the right wall turns back', () => {
  const b = { x: 1440 - FIELD_PADDING - 100 - 0.1, y: 450, vx: 30, vy: 0, size: 200, speed: 30 }
  stepBlobs([b], 1 / 60, DESKTOP, 1)
  assert.ok(b.vx < 0)
  assertInside(b, DESKTOP)
})

test('overlapping blobs push apart', () => {
  const a = { x: 600, y: 450, vx: 0, vy: 20, size: 200, speed: 20 }
  const b = { x: 700, y: 450, vx: 0, vy: 20, size: 200, speed: 20 }
  for (let i = 0; i < 60; i++) stepBlobs([a, b], 1 / 60, DESKTOP, 1)
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 100)
})

// Review Focus 4: background tab returns with a huge dt
test('a huge dt moves a blob no further than MAX_DT worth of travel', () => {
  const b = { x: 720, y: 450, vx: 35, vy: 0, size: 200, speed: 35 }
  stepBlobs([b], 5, DESKTOP, 1)
  assert.ok(Math.abs(b.x - 720) <= 35 * MAX_DT + 1e-9)
})

// Review Focus 3: field shrinks (resize / breakpoint)
test('blobs are pulled back inside after the field shrinks', () => {
  const blobs = initBlobs(DESKTOP_SIZES, DESKTOP, 5)
  const small = { width: 800, height: 600 }
  stepBlobs(blobs, 1 / 60, small, 1)
  blobs.forEach((b) => assertInside(b, small))
})

test('approach eases toward the target', () => {
  assert.equal(approach(1, 0.3, 0), 1)
  const mid = approach(1, 0.3, 0.1)
  assert.ok(mid < 1 && mid > 0.3)
  assert.ok(Math.abs(approach(1, 0.3, 10) - 0.3) < 1e-6)
})
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '…/src/blobs/drift.js'`

- [ ] **Step 3: Implement `src/blobs/drift.js`**

- `initBlobs`: work in the usable area (field minus `FIELD_PADDING` on each side). Use `cols = ceil(sqrt(n · W/H))` and `rows = ceil(n / cols)`. Shuffle the cell list with `seededRandom(seed)` and give blob i the i-th cell. Center it in the cell with random jitter of `±max(0, cellW − size)/2` horizontally (same idea vertically), so the blob never leaves its cell. Pick a random heading, `speed = lerp(15, 35, rand)`, and `vx, vy = speed · (cos, sin)`.
- `stepBlobs`, in order:
  1. `dt = min(dt, MAX_DT)`.
  2. For each pair closer than `(sizeᵢ + sizeⱼ)/2 · 1.05`, add `Δv = 40 · overlapFraction · dt · unit(away)` to each blob's velocity.
  3. Rescale each velocity to `speed · speedScale`. A zero vector gets a random heading.
  4. Integrate `x += vx·dt`, `y += vy·dt`.
  5. Wall bounce: if a blob is past a padded bound, clamp it to the bound and set that velocity component to `abs(…)` pointing inward.
- `approach`: `current + (target − current) · (1 − e^(−rate·dt))`.

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npm test`
Expected: PASS (Task 1 and Task 2 suites)

- [ ] **Step 5: Commit**

```bash
git add src/blobs/drift.js src/blobs/drift.test.js
git commit -m "Add blob drift physics

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 3: Layout math and hit tests

**Files:**
- Create: `src/blobs/layout.js`
- Test: `src/blobs/layout.test.js`

**Interfaces:**
- Consumes: `seededRandom` (`shape.js`), `Blob` (`drift.js`)
- Produces:
  - `LG_BREAKPOINT = 1024`, `HIT_SCALE = 0.45`
  - `restSizes(count: number, viewportWidth: number, seed: number): number[]`: [170, 240] when `viewportWidth ≥ 1024`, else [110, 150]
  - `panelSize(viewportWidth: number, viewportHeight: number): { w, h }`: rounded; 0.76·vw × 0.76·vh at ≥1024, else 0.9·vw × 0.8·vh
  - `frameAt(p: number, rest: { cx, cy, d }, target: { cx, cy, w, h }): { cx, cy, w, h, m }`: linear in `p` for center and size (overshoot allowed); `m = clamp(p, 0, 1)`
  - `hitIndex(point: { x, y } | null, blobs: Blob[], fieldRect: { left, top, width, height }): number | null`: client coordinates; returns `null` outside `fieldRect`; a hit is a distance ≤ `size · HIT_SCALE` from a blob center; the topmost (highest index) wins
  - `inOpenZone(point: { x, y } | null, restCircle: { x, y, r }, panelRect: { left, top, width, height }): boolean`
  - `isRealMove(prev: { x, y } | null, next: { x, y }): boolean`: true when `prev` is null or the pointer moved ≥ 1 px
  - `smoothstep(e0: number, e1: number, x: number): number`

- [ ] **Step 1: Write the failing tests** in `src/blobs/layout.test.js`

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { restSizes, panelSize, frameAt, hitIndex, inOpenZone, isRealMove, smoothstep } from './layout.js'

test('restSizes uses 170–240 on desktop and 110–150 below 1024px, deterministically', () => {
  const d = restSizes(7, 1440, 3), m = restSizes(7, 390, 3)
  assert.equal(d.length, 7)
  d.forEach((s) => assert.ok(s >= 170 && s <= 240))
  m.forEach((s) => assert.ok(s >= 110 && s <= 150))
  assert.deepEqual(restSizes(7, 1440, 3), d)
  restSizes(7, 1024, 3).forEach((s) => assert.ok(s >= 170))
})

test('panelSize is 76% on desktop and 90vw × 80vh on mobile', () => {
  assert.deepEqual(panelSize(1440, 900), { w: 1094, h: 684 })
  assert.deepEqual(panelSize(390, 844), { w: 351, h: 675 })
})

test('frameAt interpolates from the rest circle to the centered panel', () => {
  const rest = { cx: 100, cy: 700, d: 200 }, target = { cx: 720, cy: 450, w: 1094, h: 684 }
  assert.deepEqual(frameAt(0, rest, target), { cx: 100, cy: 700, w: 200, h: 200, m: 0 })
  assert.deepEqual(frameAt(1, rest, target), { cx: 720, cy: 450, w: 1094, h: 684, m: 1 })
  const over = frameAt(1.02, rest, target)
  assert.equal(over.m, 1)
  assert.ok(over.w > 1094)
  assert.equal(frameAt(-0.01, rest, target).m, 0)
})

test('hitIndex finds the blob under a client point, honoring the field offset', () => {
  const blobs = [{ x: 200, y: 200, size: 200 }, { x: 600, y: 300, size: 200 }]
  const rect = { left: 0, top: 500, width: 1440, height: 900 }
  assert.equal(hitIndex({ x: 600, y: 800 }, blobs, rect), 1)
  assert.equal(hitIndex({ x: 200 + 200 * 0.46, y: 700 }, blobs, rect), null)
  assert.equal(hitIndex({ x: 200, y: 100 }, blobs, rect), null) // above the field
  assert.equal(hitIndex(null, blobs, rect), null)
})

// Review Focus 1: an edge blob expands away from a still cursor
test('inOpenZone counts the frozen rest circle as inside, even outside the panel', () => {
  const panel = { left: 173, top: 108, width: 1094, height: 684 }, rest = { x: 60, y: 60, r: 90 }
  assert.equal(inOpenZone({ x: 720, y: 450 }, rest, panel), true)
  assert.equal(inOpenZone({ x: 70, y: 50 }, rest, panel), true)
  assert.equal(inOpenZone({ x: 1400, y: 880 }, rest, panel), false)
  assert.equal(inOpenZone(null, rest, panel), false)
})

// Review Focus 2: scroll with a stationary mouse produces no real movement
test('isRealMove ignores zero and sub-pixel pointer moves', () => {
  assert.equal(isRealMove(null, { x: 5, y: 5 }), true)
  assert.equal(isRealMove({ x: 5, y: 5 }, { x: 5, y: 5 }), false)
  assert.equal(isRealMove({ x: 5, y: 5 }, { x: 5.5, y: 5 }), false)
  assert.equal(isRealMove({ x: 5, y: 5 }, { x: 7, y: 5 }), true)
})

test('smoothstep clamps and eases', () => {
  assert.equal(smoothstep(0.6, 1, 0.5), 0)
  assert.equal(smoothstep(0.6, 1, 1.2), 1)
  assert.equal(smoothstep(0, 1, 0.5), 0.5)
})
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '…/src/blobs/layout.js'`

- [ ] **Step 3: Implement `src/blobs/layout.js`** to the interfaces above.

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npm test`
Expected: PASS (Task 1–3 suites)

- [ ] **Step 5: Commit**

```bash
git add src/blobs/layout.js src/blobs/layout.test.js
git commit -m "Add blob layout math and hit testing

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 4: Open/close interaction reducer

**Files:**
- Create: `src/blobs/interaction.js`
- Test: `src/blobs/interaction.test.js`

**Interfaces:**
- Produces:
  - `HOVER_DELAY_MS = 150`, `LEAVE_GRACE_MS = 150`
  - `initialState(count: number): State`, where `State = { phase: 'idle' | 'open' | 'closing', index: number | null, openedBy: 'mouse' | 'touch' | 'keyboard' | null, pending: { index, since } | null, outsideSince: number | null, armed: boolean[] }`
  - `reduce(state: State, event: Event): State`: pure; returns a new object whenever anything changes
  - `Event` is one of:
    - `{ type: 'pointermove', time, overIndex }`: a *real* mouse move (the caller filters with `isRealMove`)
    - `{ type: 'tick', time, overIndex, inZone }`: sent every frame
    - `{ type: 'open', index, by }`
    - `{ type: 'close' }`
    - `{ type: 'closeSettled' }`

**Rules:**

| Phase | Event | Result |
|---|---|---|
| any | `tick` | For every `i` with `armed[i] === false` and `overIndex !== i`: set `armed[i] = true` |
| idle | `pointermove` | If `overIndex` is armed and differs from `pending.index`: `pending = { index: overIndex, since: time }`. If it equals `pending.index`: unchanged. If it is null or not armed: `pending = null`. |
| idle | `tick` | If there is a pending blob: when `overIndex !== pending.index`, clear `pending`; otherwise, when `time − pending.since ≥ HOVER_DELAY_MS`, go to `open` with `openedBy: 'mouse'` |
| idle | `open` | `phase: 'open'`, `index`, `openedBy: by`, `pending: null` |
| open | `tick` (openedBy mouse only) | `inZone` sets `outsideSince = null`; otherwise `outsideSince ??= time`, and at `time − outsideSince ≥ LEAVE_GRACE_MS` go to `closing` |
| open | `close` | `phase: 'closing'`, `armed[index] = false`, `outsideSince: null` |
| open, closing | `open` / `pointermove` | ignored |
| closing | `closeSettled` | `phase: 'idle'`, `index: null`, `openedBy: null`, `pending: null` |
| idle, closing | `close` | ignored |

A tick-driven close (grace expired) behaves exactly like `close`.

- [ ] **Step 1: Write the failing tests** in `src/blobs/interaction.test.js`

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialState, reduce } from './interaction.js'

const run = (events, state = initialState(7)) => events.reduce(reduce, state)
const move = (time, overIndex) => ({ type: 'pointermove', time, overIndex })
const tick = (time, overIndex = null, inZone = false) => ({ type: 'tick', time, overIndex, inZone })
const openByHover = () => run([move(0, 2), tick(150, 2, true)])

test('resting the mouse 150 ms on a blob opens it', () => {
  assert.equal(run([move(0, 2), tick(149, 2)]).phase, 'idle')
  const s = run([move(0, 2), tick(150, 2)])
  assert.deepEqual([s.phase, s.index, s.openedBy], ['open', 2, 'mouse'])
})

test('leaving before the delay cancels the hover', () => {
  assert.equal(run([move(0, 2), tick(100, null), tick(300, 2)]).phase, 'idle')
})

// Review Focus 2: a blob drifting (or scrolling) under a still cursor
test('a blob under a still cursor never opens without a real move', () => {
  const ticks = Array.from({ length: 60 }, (_, i) => tick(i * 17, 2))
  assert.equal(run(ticks).phase, 'idle')
})

// Review Focus 5: sweeping across blobs
test('sweeping across blobs restarts the delay for each blob', () => {
  assert.equal(run([move(0, 1), move(100, 2), tick(160, 2)]).phase, 'idle')
  const s = run([move(0, 1), move(100, 2), tick(250, 2)])
  assert.deepEqual([s.phase, s.index], ['open', 2])
})

test('a mouse-opened panel closes after 150 ms outside the zone', () => {
  const open = openByHover()
  assert.equal(run([tick(200), tick(349)], open).phase, 'open')
  assert.equal(run([tick(200), tick(350)], open).phase, 'closing')
})

// Review Focus 1: edge blob, cursor stays in the rest circle → inZone stays true
test('re-entering the zone resets the grace period', () => {
  const s = run([tick(200), tick(300, null, true), tick(400), tick(549)], openByHover())
  assert.equal(s.phase, 'open')
  assert.equal(reduce(s, tick(550)).phase, 'closing')
})

test('touch- and keyboard-opened panels ignore the pointer zone', () => {
  for (const by of ['touch', 'keyboard']) {
    const s = run([{ type: 'open', index: 3, by }, tick(100), tick(1000)])
    assert.deepEqual([s.phase, s.index, s.openedBy], ['open', 3, by])
  }
})

test('only one panel is open at a time', () => {
  const s = run([{ type: 'open', index: 2, by: 'touch' }, move(0, 4), tick(500, 4), { type: 'open', index: 4, by: 'touch' }])
  assert.deepEqual([s.phase, s.index], ['open', 2])
})

test('opens are ignored while closing; settling returns to idle', () => {
  const closing = run([{ type: 'open', index: 2, by: 'touch' }, { type: 'close' }, { type: 'open', index: 4, by: 'touch' }])
  assert.deepEqual([closing.phase, closing.index], ['closing', 2])
  const idle = reduce(closing, { type: 'closeSettled' })
  assert.deepEqual([idle.phase, idle.index, idle.openedBy], ['idle', null, null])
})

test('a just-closed blob cannot reopen until the pointer leaves it', () => {
  const settled = run([{ type: 'close' }, { type: 'closeSettled' }], openByHover())
  assert.equal(run([tick(1000, 2), move(1010, 2), tick(1300, 2)], settled).phase, 'idle')
  const s = run([tick(1000, 2), tick(1310, null), move(1320, 2), tick(1470, 2)], settled)
  assert.deepEqual([s.phase, s.index], ['open', 2])
})

test('other blobs open normally right after a collapse', () => {
  const settled = run([{ type: 'close' }, { type: 'closeSettled' }], openByHover())
  const s = run([move(2000, 5), tick(2150, 5)], settled)
  assert.deepEqual([s.phase, s.index], ['open', 5])
})
```

- [ ] **Step 2: Run the tests to make sure they fail**

Run: `npm test`
Expected: FAIL with `Cannot find module '…/src/blobs/interaction.js'`

- [ ] **Step 3: Implement `src/blobs/interaction.js`** per the rules table.

- [ ] **Step 4: Run the tests to make sure they pass**

Run: `npm test`
Expected: PASS (Task 1–4 suites)

- [ ] **Step 5: Commit**

```bash
git add src/blobs/interaction.js src/blobs/interaction.test.js
git commit -m "Add hover-intent and open/close reducer for blobs

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 5: Resting blob field + performance gate

**Files:**
- Create: `src/assets/posters/findly.jpg`, `src/assets/posters/verlet.jpg`, `src/assets/posters/cookie_fortune.jpg`
- Create: `src/projects.js`, `src/blobs/BlobFace.jsx`, `src/blobs/BlobField.jsx`
- Modify: `src/ProjectSection.jsx` (full rewrite)

**Interfaces:**
- Consumes: everything from Tasks 1–3 (Task 4 is wired in Task 6)
- Produces:
  - `projects: Array<{ title, logos, descriptions, link, demo?, media: { type: 'image' | 'video', src, poster? } }>` in `src/projects.js`
  - `BlobFace({ project })`: fills its parent with the cover image (`media.poster ?? media.src`), a bottom gradient (`from-obsidian/80`), and the title in `font-mono-display text-cream`
  - `BlobField({ projects })`: Task 6 extends it

- [ ] **Step 1: Extract poster candidates**

For each video, write frames at 25%, 50% and 75% of its duration to the scratchpad (findly 21.8 s, verlet 21.3 s, cookie fortune 46.4 s):

```bash
ffmpeg -loglevel error -y -ss <seconds> -i src/assets/<name>.mp4 -frames:v 1 -q:v 3 <scratchpad>/<name>_<pct>.jpg
```

View each candidate with the Read tool and pick the most representative frame: not black, not a transition, and for Cookie Fortune not the "Made with Unity" splash. Write the chosen frame to `src/assets/posters/<findly|verlet|cookie_fortune>.jpg` with the same command.

- [ ] **Step 2: Create `src/projects.js`**

Move the seven project objects from `ProjectSection.jsx` **verbatim**, including the react-icons and asset imports, into an exported array in their current order: cookie fortune, patchwork, claudepeek, rep improv, findly, astro raiders, verlet integration. Add `poster` (the imported jpg from Step 1) to the three `video` media entries.

- [ ] **Step 3: Create `src/blobs/BlobFace.jsx`** per the interface. The image uses `absolute inset-0 w-full h-full object-cover` with `draggable={false}`. The title is centered near the bottom, about `text-lg lg:text-xl`, and limited to the inner ~70% of the width so the blob outline never clips it.

- [ ] **Step 4: Create `src/blobs/BlobField.jsx`** (resting behavior)

DOM:
- The field is `<div ref={fieldRef} className="relative w-full h-svh lg:min-h-[640px] overflow-hidden">`.
- Each project gets a `<button type="button" aria-label={title}>` absolutely positioned at `left-0 top-0`, with `cursor-pointer`, `will-change-[transform,clip-path]` and `group`.
- Inside each button sits an entrance wrapper holding `<BlobFace />`.
- Keyboard focus shows as the title turning `accent-orange` via `group-focus-visible:`. A ring would be clipped by the outline.

State held in refs, never React state, except where noted:
- `blobs`: from `initBlobs(restSizes(n, innerWidth, 7), field, 7)`, created on the first ResizeObserver measurement.
- `wobbles[i] = createWobble(100 + i)`.
- `field { width, height }`: kept current by ResizeObserver. When `innerWidth` crosses `LG_BREAKPOINT`, reassign `blob.size` from `restSizes`.
- `pointer`: last client `{x, y}` from a `window` `pointermove` with `pointerType` `mouse` or `pen`. Set it to `null` on `document.documentElement` `mouseleave`.
- `speedScale`: starts at 1.
- `entered`: React state, set true the first time the field intersects.

The loop runs only while the field intersects the viewport, using an IntersectionObserver with thresholds `[0, 0.25]`. Each frame:
1. `dt = (now − last) / 1000`.
2. `speedScale = approach(speedScale, pointerInField ? 0.3 : 1, dt)`, where `pointerInField` is the pointer inside the field's `getBoundingClientRect()`.
3. Unless reduced motion: `stepBlobs(blobs, dt, field, speedScale)`.
4. `t = reducedMotion ? 0 : now / 1000`.
5. Per blob, set:
   - `transform = translate3d(x − size/2, y − size/2, 0)`
   - `width` and `height = size` (only when it changed)
   - `clipPath = path('${pointsToPath(morphPoints(wobbles[i], t, size, size, 0))}')`

`reducedMotion = useReducedMotion()` from framer-motion. When it's on, blobs stay at their initial positions with a fixed outline (`t = 0`).

Entrance: until `entered`, each wrapper is `opacity-0 scale-75`. After that it's `opacity-100 scale-100` with `transition-[opacity,scale] duration-700 ease-out` and `transitionDelay: i × 80 ms`. With reduced motion, only opacity changes.

Effects must cancel their rAF, observers and listeners on cleanup, because StrictMode runs effects twice in dev.

- [ ] **Step 5: Rewrite `src/ProjectSection.jsx`**

Keep the header band `motion.div` exactly as it is, followed by `<BlobField projects={projects} />`. Delete the scroll-tracking state and the `ProjectCard`, `ProjectCardWithMedia` and `ProjectImage` components, along with now-unused imports.

- [ ] **Step 6: Static checks**

Run: `npm test && npx eslint src/blobs src/projects.js && npm run build`
Expected: tests PASS, eslint reports no problems for those paths, and the build ends with `✓ built`.

- [ ] **Step 7: Browser check**

Start `npm run dev -- --port 5173 --strictPort` in the background, open `http://localhost:5173/#projects` in Chrome (claude-in-chrome tools) at about 1440×900, and confirm all of these:
- seven blobs show their media, with titles readable
- every blob drifts slowly and its outline wobbles organically, with none leaving the field
- drift visibly slows while the mouse is inside the field and recovers after it leaves
- blobs fade and scale in, staggered, on first scroll into view

Repeat at 390×844: smaller blobs, all seven inside the field.

- [ ] **Step 8: Performance gate**

With the field fully in view at 1440×900, run in the page:

```js
await new Promise((done) => {
  let frames = 0, slow = 0, last = performance.now(); const start = last
  const f = (t) => { if (t - last > 25) slow++; frames++; last = t
    t - start < 5000 ? requestAnimationFrame(f) : done(window.__blobPerf = { frames, slow, slowPct: (100 * slow / frames).toFixed(1) }) }
  requestAnimationFrame(f)
}); window.__blobPerf
```

Pass: `slowPct ≤ 2`. If it fails, add a module constant `OUTLINE_EVERY_N_FRAMES = 2` to `BlobField.jsx` and recompute resting outlines only on every Nth frame (positions still update every frame), then re-measure. If it still fails, stop and report the numbers instead of continuing.

Record the result in the commit message body.

- [ ] **Step 9: Commit**

```bash
git add src/assets/posters src/projects.js src/blobs/BlobFace.jsx src/blobs/BlobField.jsx src/ProjectSection.jsx
git commit -m "Replace My Work layout with drifting blob field

Perf gate (1440x900, 5s): <frames> frames, <slowPct>% > 25ms

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 6: Expand / collapse (mouse)

**Files:**
- Create: `src/blobs/ExpandedPanel.jsx`
- Modify: `src/blobs/BlobField.jsx`

**Interfaces:**
- Consumes: `initialState`, `reduce` (Task 4); `panelSize`, `frameAt`, `hitIndex`, `inOpenZone`, `isRealMove`, `smoothstep`, `HIT_SCALE` (Task 3); `morphPoints`, `pointsToPath` (Task 1); `BlobFace` (Task 5)
- Produces: `ExpandedPanel({ project, panel: { w, h }, refs: { backdrop, box, face, content }, closing: boolean, onClose: () => void })`. It renders through `createPortal(…, document.body)`.

- [ ] **Step 1: Create `src/blobs/ExpandedPanel.jsx`**

Structure:
- **Backdrop:** `refs.backdrop`, `fixed inset-0 z-40 bg-obsidian/40`, initial `opacity: 0`, `onClick={onClose}`.
- **Box:** `refs.box`, `role="dialog"`, `aria-label={project.title}`, `fixed left-0 top-0 z-50 bg-card will-change-[transform,clip-path]`.
- **Face layer** (inside the box): `refs.face`, `absolute inset-0` wrapping `<BlobFace project={project} />`.
- **Content layer** (inside the box): `refs.content`, `absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2`, fixed at `panel.w × panel.h` so it never reflows while the box resizes, with padding `round(0.07 · min(w, h))` as the squircle safe area. Initial `opacity: 0; visibility: hidden`.
  - **Landscape** (`w ≥ 1.1·h`): a row with the media taking 55% of the width, `rounded-3xl overflow-hidden`, `object-cover`. The text column sits to its right.
  - **Portrait:** a column with the media on top (`aspect-video`) and the text column below it, `flex-1 min-h-0 overflow-y-auto`.
- **Media:** a `<video src poster muted loop playsInline autoPlay>` for videos, with an effect that calls `pause()` when `closing` turns true. An `<img>` for images.
- **Text column:** reproduce the old `ProjectCard` styling: title `font-mono-display text-accent-orange text-3xl lg:text-4xl`, logos `h-9 text-custom-gray`, `›` bullets `font-urbanist font-[200] text-lg lg:text-xl text-custom-gray`. Links sit bottom-right: `FaYoutube` when `demo` is set, then `FaExternalLinkAlt`, both `target="_blank" rel="noreferrer"` with aria-labels.
- **Close button:** top-right inside the safe area, `FaTimes`, `aria-label="Close project"`, `onClick={onClose}`.

- [ ] **Step 2: Wire the interaction into `BlobField.jsx`**

- Keep `interaction = useRef(initialState(n))` and React state `ui = { phase, index, openedBy }`.
- `progress = useMotionValue(0)`. Add a module constant `SPRING = { type: 'spring', stiffness: 170, damping: 24 }`.
- `dispatch(event)` runs `reduce` and acts only on phase changes:
  - **idle → open:** store `openInfo = { index, restCircle: { x: rect.left + b.x, y: rect.top + b.y, r: b.size · HIT_SCALE } }`, then `progress.set(0)` and `animate(progress, 1, SPRING)`.
  - **open → closing:** `animate(progress, 0, { ...SPRING, onComplete: () => dispatch({ type: 'closeSettled' }) })`.
  - Every phase change: `setUi(…)`. Keep the current animation controls in a ref and `.stop()` them before starting a new one.
- **Pointer:** in the `pointermove` handler, when `isRealMove(prev, pos)`, dispatch `{ type: 'pointermove', time: performance.now(), overIndex: hitIndex(pos, blobs, fieldRect) }`.
- **Per frame (additions):**
  1. Dispatch `tick` with `overIndex = hitIndex(pointer, blobs, fieldRect)`. Set `inZone = inOpenZone(pointer, openInfo.restCircle, panelRectCenteredInViewport)` while open, otherwise `false`.
  2. When `ui.phase !== 'idle'`, compute:
     - `f = frameAt(progress.get(), { cx: rect.left + b.x, cy: rect.top + b.y, d: b.size }, { cx: innerWidth/2, cy: innerHeight/2, w: panel.w, h: panel.h })`
     - box: `transform = translate3d(f.cx − f.w/2, f.cy − f.h/2, 0)`; `width = f.w`, `height = f.h`; `clipPath = path(pointsToPath(morphPoints(wobbles[index], t, f.w, f.h, f.m)))`. Skip the clip-path rebuild when `f.m === 1` and `f.w`, `f.h` are unchanged since the last frame.
     - `face.opacity = 1 − smoothstep(0.1, 0.5, f.m)`
     - `content.opacity = smoothstep(0.6, 1, f.m)`, with `visibility` hidden when the opacity is 0
     - `backdrop.opacity = f.m`
- **Field blob:** the open blob's button gets `visibility: hidden` while `ui.phase !== 'idle'`. It keeps drifting invisibly, so the collapse lands on its live position.
- **Loop condition:** the loop now runs while `fieldVisible || ui.phase !== 'idle'`.
- **Mouse click on a blob:** dispatch `{ type: 'open', index, by: 'mouse' }` (opens immediately).
- **Closing:** `onClose` dispatches `{ type: 'close' }`. A `keydown` `Escape` on `window` dispatches `close`.
- **`panel` state:** `panelSize(innerWidth, innerHeight)`, updated on window `resize`.
- **Rendering:** `<ExpandedPanel>` renders while `ui.phase !== 'idle'`, with `closing={ui.phase === 'closing'}`.

- [ ] **Step 3: Static checks**

Run: `npm test && npx eslint src/blobs src/projects.js && npm run build`
Expected: tests PASS, no lint problems for those paths, `✓ built`

- [ ] **Step 4: Browser check at 1440×900** (claude-in-chrome `computer` mouse_move / screenshot)

1. Hover a blob and hold still. After about 150 ms it springs to the viewport center and grows to about 1094×684 with squircle corners. Content fades in late, and the video plays for video projects.
2. Move the mouse off the panel. Content fades first, then it melts back into a wobbling blob at its live drift position.
3. **Review Focus 1:** hover the blob nearest a corner and keep the cursor still. The panel stays open with no flicker.
4. **Review Focus 5:** sweep the mouse quickly across several blobs. Nothing opens.
5. **Review Focus 2:** with the mouse still over the field, scroll the page with the wheel or keyboard. Nothing opens.
6. **Review Focus 3:** resize the window while a panel is open. It recenters and resizes.
7. Escape, a backdrop click and the × button each close the panel.
8. Re-run the Task 5 performance snippet while opening and closing a panel. `slowPct ≤ 2`.

Record any failing item and fix it before committing.

- [ ] **Step 5: Commit**

```bash
git add src/blobs/ExpandedPanel.jsx src/blobs/BlobField.jsx
git commit -m "Expand blobs into centered squircle panels on hover

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

---

### Task 7: Touch, keyboard, reduced motion, scroll-out

**Files:**
- Modify: `src/blobs/BlobField.jsx`, `src/blobs/ExpandedPanel.jsx`

**Interfaces:**
- Consumes: everything from Task 6
- Produces: final `BlobField`

- [ ] **Step 1: Pick the open source in `BlobField.jsx`**

Each blob button records `lastPointerType` in `onPointerDown`. Its `onClick` dispatches `open` with `by`:
- `'keyboard'` when `event.detail === 0`
- `'touch'` when `lastPointerType === 'touch'`
- `'mouse'` otherwise

Only `mouse`/`pen` pointer moves feed hover (already true from Task 5).

- [ ] **Step 2: Keyboard focus**

- After the open spring completes for a keyboard open, focus the first link in the content layer.
- `Escape` closes the panel and returns focus to that blob's button. Keep the button ref in the open info.
- For keyboard-opened panels, a `focusout` on the box whose `relatedTarget` is outside the box dispatches `close`.

- [ ] **Step 3: Scroll-out**

The field IntersectionObserver dispatches `close` when `intersectionRatio < 0.25` while the phase is `open`.

- [ ] **Step 4: Reduced motion**

When `reducedMotion` is on:
- Animate `progress` with `{ duration: 0.2, ease: 'easeOut' }` instead of the spring, in both directions.
- Each frame, use `f = { ...target, m: 1 }` (no travel). Set `box.style.opacity = p` and append `scale(${0.96 + 0.04 * p})` to the box transform.
- Face opacity is 0 and content opacity is `p`.

- [ ] **Step 5: Static checks**

Run: `npm test && npx eslint src/blobs src/projects.js && npm run build`
Expected: tests PASS, no lint problems for those paths, `✓ built`

- [ ] **Step 6: Browser check**

- **Keyboard:** Tab reaches each blob, and the focused blob's title turns orange. Enter opens it with focus on the first link. Tabbing past the last control closes it. Escape closes it and returns focus to the blob.
- **Scroll-out:** open a panel, then scroll until the field is mostly off-screen. It collapses.
- **Mobile (390×844):** clicking a blob opens a stacked, portrait panel of about 351×675 with scrollable text. The × and a backdrop click both close it.

Note for Hutch's manual checks, which the tools can't drive:
- real touch on a phone (tap opens with no delay)
- macOS "Reduce motion" (blobs still; panel crossfades)
- Safari rendering of `clip-path: path()`

- [ ] **Step 7: Final verification and commit**

Run `npm test`, `npx eslint src/blobs src/projects.js`, `npm run build`, and the Task 5 performance snippet once more at 1440×900. All must pass.

```bash
git add src/blobs/BlobField.jsx src/blobs/ExpandedPanel.jsx
git commit -m "Add touch, keyboard, reduced-motion and scroll-out handling to blob panels

Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>"
```

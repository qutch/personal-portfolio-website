import { test } from 'node:test'
import assert from 'node:assert/strict'
import { POINT_COUNT, createWobble, blobRadius, cornerRadius, morphPoints, pointsToPath } from './shape.js'

const superellipse = (x, y, a, b) => Math.abs(x / a) ** 5 + Math.abs(y / b) ** 5

test('createWobble is deterministic and blobRadius stays within [0.6, 1]', () => {
  const w = createWobble(3)
  assert.deepEqual(createWobble(3), w)
  for (let t = 0; t < 30; t += 0.7) for (let i = 0; i < 64; i++) {
    const r = blobRadius(w, (i / 64) * 2 * Math.PI, t)
    assert.ok(r >= 0.6 && r <= 1, `r=${r}`)
  }
})

test('morphPoints at m=1 is a rectangle with flat edges and smooth rounded corners', () => {
  const [w, h] = [1094, 684]
  const [a, b, r] = [w / 2, h / 2, cornerRadius(w, h)]
  assert.equal(r, 48)
  const pts = morphPoints(createWobble(1), 5, w, h, 1).map(([x, y]) => [x - a, y - b])
  const corners = [0, 0, 0, 0]
  for (const [x, y] of pts) {
    const inCornerX = Math.abs(x) > a - r + 1e-6, inCornerY = Math.abs(y) > b - r + 1e-6
    if (!inCornerY) assert.ok(Math.abs(Math.abs(x) - a) < 1e-6 || Math.abs(Math.abs(y) - b) < 1e-6, `edge point off the edge: ${x},${y}`)
    if (!inCornerX) assert.ok(Math.abs(Math.abs(y) - b) < 1e-6 || Math.abs(Math.abs(x) - a) < 1e-6, `edge point off the edge: ${x},${y}`)
    if (inCornerX && inCornerY) {
      const v = ((Math.abs(x) - (a - r)) / r) ** 4 + ((Math.abs(y) - (b - r)) / r) ** 4
      assert.ok(Math.abs(v - 1) < 1e-6, `corner point off the corner curve: v=${v}`)
      corners[(x > 0 ? 0 : 1) + (y > 0 ? 0 : 2)]++
    }
  }
  corners.forEach((n) => assert.ok(n >= 6, `corner has only ${n} points`))
})

test('pointsToPath handles never overshoot uneven point spacing', () => {
  // A long flat run followed by a tight corner: control points must stay between their segment's ends.
  const pts = morphPoints(createWobble(1), 0, 1094, 684, 1)
  const nums = pointsToPath(pts).match(/-?\d+(\.\d+)?/g).map(Number)
  for (let i = 0; i < nums.length; i += 2) {
    assert.ok(nums[i] >= -0.2 && nums[i] <= 1094.2 && nums[i + 1] >= -0.2 && nums[i + 1] <= 684.2, `point ${nums[i]},${nums[i + 1]} outside the box`)
  }
})

test('morphPoints at m=0 stays inside the box and is not the squircle', () => {
  const pts = morphPoints(createWobble(1), 5, 200, 200, 0)
  for (const [x, y] of pts) assert.ok(x >= 0 && x <= 200 && y >= 0 && y <= 200)
  assert.ok(pts.some(([x, y]) => Math.abs(superellipse(x - 100, y - 100, 100, 100) - 1) > 1e-3))
})

test('pointsToPath builds one closed cubic path with a segment per point', () => {
  const d = pointsToPath(morphPoints(createWobble(1), 0, 200, 200, 0))
  assert.match(d, /^M /)
  assert.match(d, /Z$/)
  assert.equal(d.match(/C/g).length, POINT_COUNT)
})

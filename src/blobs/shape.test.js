import { test } from 'node:test'
import assert from 'node:assert/strict'
import { POINT_COUNT, createWobble, blobRadius, morphPoints, pointsToPath } from './shape.js'

const superellipse = (x, y, a, b) => Math.abs(x / a) ** 5 + Math.abs(y / b) ** 5

test('createWobble is deterministic and blobRadius stays within [0.6, 1]', () => {
  const w = createWobble(3)
  assert.deepEqual(createWobble(3), w)
  for (let t = 0; t < 30; t += 0.7) for (let i = 0; i < 64; i++) {
    const r = blobRadius(w, (i / 64) * 2 * Math.PI, t)
    assert.ok(r >= 0.6 && r <= 1, `r=${r}`)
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

test('pointsToPath builds one closed cubic path with a segment per point', () => {
  const d = pointsToPath(morphPoints(createWobble(1), 0, 200, 200, 0))
  assert.match(d, /^M /)
  assert.match(d, /Z$/)
  assert.equal(d.match(/C/g).length, POINT_COUNT)
})

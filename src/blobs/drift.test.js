import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FIELD_PADDING, MAX_DT, initBlobs, stepBlobs } from './drift.js'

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
    blobs.forEach((b) => assertInside(b, field))
    for (let i = 0; i < 7; i++) for (let j = i + 1; j < 7; j++) {
      const d = Math.hypot(blobs[i].x - blobs[j].x, blobs[i].y - blobs[j].y)
      assert.ok(d >= (blobs[i].size + blobs[j].size) / 2, `blobs ${i},${j} overlap`)
    }
  })
}

test('blobs stay inside the field over a minute, including after it shrinks', () => {
  const blobs = initBlobs(DESKTOP_SIZES, DESKTOP, 5)
  for (let i = 0; i < 3600; i++) stepBlobs(blobs, 1 / 60, DESKTOP, 1)
  blobs.forEach((b) => assertInside(b, DESKTOP))
  const small = { width: 800, height: 600 }
  stepBlobs(blobs, 1 / 60, small, 1)
  blobs.forEach((b) => assertInside(b, small))
})

test('a huge dt (background tab) moves a blob no further than MAX_DT worth', () => {
  const b = { x: 720, y: 450, vx: 35, vy: 0, size: 200, speed: 35 }
  stepBlobs([b], 5, DESKTOP, 1)
  assert.ok(Math.abs(b.x - 720) <= 35 * MAX_DT + 1e-9)
})

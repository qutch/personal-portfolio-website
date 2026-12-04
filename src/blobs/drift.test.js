import { test } from 'node:test'
import assert from 'node:assert/strict'
import { FIELD_PADDING, MAX_DT, TETHER_LEASH, initBlobs, stepBlobs, clusterEllipse, anchorFor } from './drift.js'

const DESKTOP = { width: 1440, height: 900 }, MOBILE = { width: 390, height: 844 }
const DESKTOP_SIZES = [240, 200, 180, 220, 170, 210, 190], MOBILE_SIZES = [150, 120, 110, 140, 130, 115, 145]
const assertInside = (b, f) => {
  const r = b.size / 2
  assert.ok(b.x >= FIELD_PADDING + r - 1e-6 && b.x <= f.width - FIELD_PADDING - r + 1e-6, `x=${b.x}`)
  assert.ok(b.y >= FIELD_PADDING + r - 1e-6 && b.y <= f.height - FIELD_PADDING - r + 1e-6, `y=${b.y}`)
}

const ellipseDistance = (b, f) => {
  const c = clusterEllipse(f)
  return Math.hypot((b.x - c.cx) / c.rx, (b.y - c.cy) / c.ry)
}

for (const [name, field, sizes] of [['desktop', DESKTOP, DESKTOP_SIZES], ['mobile', MOBILE, MOBILE_SIZES]]) {
  test(`initBlobs (${name}) starts every blob inside the field and the central cluster`, () => {
    const blobs = initBlobs(sizes, field, 11)
    blobs.forEach((b) => assertInside(b, field))
    blobs.forEach((b) => assert.ok(ellipseDistance(b, field) <= 1, `d=${ellipseDistance(b, field)}`))
  })

  test(`blobs (${name}) stay tethered to anchors around the center without piling up`, () => {
    const blobs = initBlobs(sizes, field, 11)
    blobs.forEach((b) => {
      const a = anchorFor(b, field)
      assert.ok(Math.hypot((a.x - field.width / 2) / clusterEllipse(field).rx, (a.y - field.height / 2) / clusterEllipse(field).ry) <= 1)
    })
    let maxFromAnchor = 0
    for (let i = 0; i < 3600; i++) {
      stepBlobs(blobs, 1 / 60, field, 1)
      if (i < 300) continue // let the first five seconds settle any initial overlap
      blobs.forEach((b) => {
        const a = anchorFor(b, field)
        const d = Math.hypot(b.x - a.x, b.y - a.y)
        maxFromAnchor = Math.max(maxFromAnchor, d / b.size)
        assert.ok(d <= TETHER_LEASH * b.size + 1, `blob slipped its tether: ${d.toFixed(1)}px from anchor`)
      })
      for (let p = 0; p < 7; p++) for (let q = p + 1; q < 7; q++) {
        const d = Math.hypot(blobs[p].x - blobs[q].x, blobs[p].y - blobs[q].y)
        assert.ok(d >= 0.6 * (blobs[p].size + blobs[q].size) / 2, `blobs ${p},${q} piled up at step ${i}`)
      }
    }
    assert.ok(maxFromAnchor > 0.05, 'blobs should still visibly float around their anchors')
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

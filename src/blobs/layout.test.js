import { test } from 'node:test'
import assert from 'node:assert/strict'
import { panelSize, frameAt, inOpenZone, isRealMove, backdropClickCloses } from './layout.js'

test('panelSize is 76% on desktop and 90vw × 80vh on mobile', () => {
  assert.deepEqual(panelSize(1440, 900), { w: 1094, h: 684 })
  assert.deepEqual(panelSize(390, 844), { w: 351, h: 675 })
})

test('frameAt interpolates from the rest circle to the centered panel', () => {
  const rest = { cx: 100, cy: 700, d: 200 }, target = { cx: 720, cy: 450, w: 1094, h: 684 }
  assert.deepEqual(frameAt(0, rest, target), { cx: 100, cy: 700, w: 200, h: 200, m: 0 })
  assert.deepEqual(frameAt(1, rest, target), { cx: 720, cy: 450, w: 1094, h: 684, m: 1 })
  assert.equal(frameAt(1.02, rest, target).m, 1)
})

test('inOpenZone counts the frozen rest circle as inside, even outside the panel', () => {
  const panel = { left: 173, top: 108, width: 1094, height: 684 }, rest = { x: 60, y: 60, r: 90 }
  assert.equal(inOpenZone({ x: 720, y: 450 }, rest, panel), true)
  assert.equal(inOpenZone({ x: 70, y: 50 }, rest, panel), true)
  assert.equal(inOpenZone({ x: 1400, y: 880 }, rest, panel), false)
  assert.equal(inOpenZone(null, rest, panel), false)
})

test('a backdrop click inside the hover zone does not close a mouse-opened panel', () => {
  const panel = { left: 173, top: 108, width: 1094, height: 684 }, rest = { x: 60, y: 60, r: 90 }
  assert.equal(backdropClickCloses('mouse', { x: 70, y: 50 }, rest, panel), false) // in the rest circle
  assert.equal(backdropClickCloses('mouse', { x: 300, y: 300 }, rest, panel), false) // panel still growing
  assert.equal(backdropClickCloses('mouse', { x: 1400, y: 880 }, rest, panel), true)
  assert.equal(backdropClickCloses('touch', { x: 70, y: 50 }, rest, panel), true)
})

test('isRealMove ignores zero and sub-pixel pointer moves', () => {
  assert.equal(isRealMove(null, { x: 5, y: 5 }), true)
  assert.equal(isRealMove({ x: 5, y: 5 }, { x: 5.5, y: 5 }), false)
  assert.equal(isRealMove({ x: 5, y: 5 }, { x: 7, y: 5 }), true)
})

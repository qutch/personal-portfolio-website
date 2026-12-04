import { test } from 'node:test'
import assert from 'node:assert/strict'
import { initialState, reduce } from './interaction.js'

const run = (events, state = initialState(7)) => events.reduce(reduce, state)
const move = (time, overIndex) => ({ type: 'pointermove', time, overIndex })
const tick = (time, overIndex = null, inZone = false) => ({ type: 'tick', time, overIndex, inZone })
const openByHover = () => run([move(0, 2), tick(150, 2, true)])

test('resting the mouse 150 ms on a blob opens it; sweeping restarts the delay', () => {
  assert.equal(run([move(0, 2), tick(149, 2)]).phase, 'idle')
  assert.deepEqual(run([move(0, 2), tick(150, 2)]).index, 2)
  assert.equal(run([move(0, 1), move(100, 2), tick(160, 2)]).phase, 'idle')
})

test('a blob under a still cursor never opens without a real move', () => {
  const ticks = Array.from({ length: 60 }, (_, i) => tick(i * 17, 2))
  assert.equal(run(ticks).phase, 'idle')
})

test('a mouse-opened panel closes after 150 ms outside the zone; touch ignores the zone', () => {
  assert.equal(run([tick(200), tick(349)], openByHover()).phase, 'open')
  assert.equal(run([tick(200), tick(350)], openByHover()).phase, 'closing')
  assert.equal(run([{ type: 'open', index: 3, by: 'touch' }, tick(100), tick(1000)]).phase, 'open')
})

test('ticks during the collapse do not re-arm the closing blob', () => {
  // The hidden field blob drifts away from the cursor while the twin collapses; it must stay locked
  // until the pointer leaves it after it is visible again.
  const closing = run([tick(200), tick(350)], openByHover())
  const settled = run([tick(400, null), tick(500, null), { type: 'closeSettled' }], closing)
  assert.equal(run([move(900, 2), tick(1060, 2)], settled).phase, 'idle')
})

test('a just-closed blob cannot reopen until the pointer leaves it', () => {
  const settled = run([{ type: 'close' }, { type: 'closeSettled' }], openByHover())
  assert.equal(settled.phase, 'idle')
  assert.equal(run([tick(1000, 2), move(1010, 2), tick(1300, 2)], settled).phase, 'idle')
  const s = run([tick(1000, 2), tick(1310, null), move(1320, 2), tick(1470, 2)], settled)
  assert.deepEqual([s.phase, s.index], ['open', 2])
})

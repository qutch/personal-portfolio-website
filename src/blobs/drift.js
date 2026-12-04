// Drift physics for resting blobs. Pure functions; stepBlobs mutates in place for speed.
import { seededRandom } from './shape.js'

export const FIELD_PADDING = 16
export const SPEED_RANGE = [15, 35]
export const MAX_DT = 0.05

const SEPARATION = 1.05
const PUSH = 40

// Spread blobs over a grid of cells (one blob per cell) so the first layout has no overlap.
export function initBlobs(sizes, field, seed) {
    const rand = seededRandom(seed)
    const n = sizes.length
    const usableW = Math.max(field.width - FIELD_PADDING * 2, 1)
    const usableH = Math.max(field.height - FIELD_PADDING * 2, 1)
    const cols = Math.max(1, Math.ceil(Math.sqrt((n * usableW) / usableH)))
    const rows = Math.ceil(n / cols)
    const cellW = usableW / cols
    const cellH = usableH / rows

    const cells = []
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) cells.push([c, r])
    for (let i = cells.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        ;[cells[i], cells[j]] = [cells[j], cells[i]]
    }

    return sizes.map((size, i) => {
        const [c, r] = cells[i]
        const jitterX = Math.max(0, cellW - size) / 2
        const jitterY = Math.max(0, cellH - size) / 2
        const x = FIELD_PADDING + cellW * (c + 0.5) + (rand() * 2 - 1) * jitterX
        const y = FIELD_PADDING + cellH * (r + 0.5) + (rand() * 2 - 1) * jitterY
        const heading = rand() * Math.PI * 2
        const speed = SPEED_RANGE[0] + (SPEED_RANGE[1] - SPEED_RANGE[0]) * rand()
        return { x, y, vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed, size, speed }
    })
}

export function stepBlobs(blobs, dt, field, speedScale) {
    dt = Math.min(Math.max(dt, 0), MAX_DT)

    // Gentle separation: overlapping pairs nudge each other's velocity apart.
    for (let i = 0; i < blobs.length; i++) {
        for (let j = i + 1; j < blobs.length; j++) {
            const a = blobs[i]
            const b = blobs[j]
            const threshold = ((a.size + b.size) / 2) * SEPARATION
            const dx = b.x - a.x
            const dy = b.y - a.y
            const dist = Math.hypot(dx, dy)
            if (dist >= threshold) continue
            const overlap = (threshold - dist) / threshold
            const ux = dist > 0 ? dx / dist : 1
            const uy = dist > 0 ? dy / dist : 0
            const dv = PUSH * overlap * dt
            a.vx -= ux * dv
            a.vy -= uy * dv
            b.vx += ux * dv
            b.vy += uy * dv
        }
    }

    for (const b of blobs) {
        // Keep each blob at its own base speed (scaled while the cursor is in the field).
        const target = b.speed * speedScale
        const mag = Math.hypot(b.vx, b.vy)
        if (mag > 0) {
            b.vx = (b.vx / mag) * target
            b.vy = (b.vy / mag) * target
        } else {
            const heading = Math.random() * Math.PI * 2
            b.vx = Math.cos(heading) * target
            b.vy = Math.sin(heading) * target
        }

        b.x += b.vx * dt
        b.y += b.vy * dt

        // Soft wall bounce inside the padded field.
        const r = b.size / 2
        const minX = FIELD_PADDING + r
        const maxX = Math.max(minX, field.width - FIELD_PADDING - r)
        const minY = FIELD_PADDING + r
        const maxY = Math.max(minY, field.height - FIELD_PADDING - r)
        if (b.x < minX) { b.x = minX; b.vx = Math.abs(b.vx) }
        if (b.x > maxX) { b.x = maxX; b.vx = -Math.abs(b.vx) }
        if (b.y < minY) { b.y = minY; b.vy = Math.abs(b.vy) }
        if (b.y > maxY) { b.y = maxY; b.vy = -Math.abs(b.vy) }
    }
}

export function approach(current, target, dt, rate = 4) {
    return current + (target - current) * (1 - Math.exp(-rate * dt))
}

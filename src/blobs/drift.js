// Drift physics for resting blobs. Pure functions; stepBlobs mutates in place for speed.
import { seededRandom } from './shape.js'

export const FIELD_PADDING = 16
export const SPEED_RANGE = [15, 35]
export const MAX_DT = 0.05

// Blob centers gather inside a central ellipse spanning these fractions of the field
// (a little roomier on tall, phone-shaped fields where the width is the limit).
export const CLUSTER_RX = 0.26
export const CLUSTER_RY = 0.3
const PORTRAIT_RX = 0.32
const PORTRAIT_RY = 0.36

const SEPARATION = 1.05
const PUSH = 120
const STEER = 300
const RESOLVE = 3 // fraction of remaining overlap removed per second, by moving the pair apart
const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5))

export function clusterEllipse(field) {
    const portrait = field.width < field.height
    return {
        cx: field.width / 2,
        cy: field.height / 2,
        rx: field.width * (portrait ? PORTRAIT_RX : CLUSTER_RX),
        ry: field.height * (portrait ? PORTRAIT_RY : CLUSTER_RY),
    }
}

const clampToWalls = (b, field) => {
    const r = b.size / 2
    const minX = FIELD_PADDING + r
    const maxX = Math.max(minX, field.width - FIELD_PADDING - r)
    const minY = FIELD_PADDING + r
    const maxY = Math.max(minY, field.height - FIELD_PADDING - r)
    b.x = Math.min(Math.max(b.x, minX), maxX)
    b.y = Math.min(Math.max(b.y, minY), maxY)
}

// Seed blobs on a sunflower spiral inside the central cluster ellipse. Any initial overlap is
// eased apart by the separation steering within the first moments of drift.
export function initBlobs(sizes, field, seed) {
    const rand = seededRandom(seed)
    const n = sizes.length
    const c = clusterEllipse(field)
    const spin = rand() * Math.PI * 2

    return sizes.map((size, i) => {
        const rho = 0.95 * Math.sqrt((i + 0.5) / n)
        const theta = spin + i * GOLDEN_ANGLE
        const blob = { x: c.cx + c.rx * rho * Math.cos(theta), y: c.cy + c.ry * rho * Math.sin(theta), size }
        clampToWalls(blob, field)
        const heading = rand() * Math.PI * 2
        const speed = SPEED_RANGE[0] + (SPEED_RANGE[1] - SPEED_RANGE[0]) * rand()
        return { ...blob, vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed, speed }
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
            // Also ease the pair apart directly so a crowded cluster never piles up.
            const shift = ((threshold - dist) / 2) * Math.min(1, RESOLVE * dt)
            a.x -= ux * shift
            a.y -= uy * shift
            b.x += ux * shift
            b.y += uy * shift
        }
    }

    // Blobs that wander past the cluster ellipse are steered back toward the middle.
    const c = clusterEllipse(field)
    for (const b of blobs) {
        const d = Math.hypot((b.x - c.cx) / c.rx, (b.y - c.cy) / c.ry)
        if (d <= 1) continue
        const dx = c.cx - b.x
        const dy = c.cy - b.y
        const len = Math.hypot(dx, dy) || 1
        const dv = STEER * (d - 1) * dt
        // Far strays (pushed out by a crowded middle) are also eased back in directly.
        if (d > 1.2) {
            const k = (1 - 1.2 / d) * Math.min(1, RESOLVE * dt)
            b.x += (c.cx - b.x) * k
            b.y += (c.cy - b.y) * k
        }
        b.vx += (dx / len) * dv
        b.vy += (dy / len) * dv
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

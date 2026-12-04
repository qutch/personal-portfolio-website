// Drift physics for resting blobs. Pure functions; stepBlobs mutates in place for speed.
//
// Every blob is tethered to its own anchor near the middle of the field: one anchor at the center,
// the rest on a ring around it. A spring-like pull toward the anchor bends each blob's constant-speed
// drift into lazy loops, a slow wander keeps those loops irregular, and a hard leash guarantees a blob
// never floats away.
import { seededRandom } from './shape.js'

export const FIELD_PADDING = 16
export const SPEED_RANGE = [15, 35]
export const MAX_DT = 0.05

// Anchors sit inside a central ellipse spanning these fractions of the field
// (a little roomier on tall, phone-shaped fields where the width is the limit).
export const CLUSTER_RX = 0.26
export const CLUSTER_RY = 0.3
const PORTRAIT_RX = 0.32
const PORTRAIT_RY = 0.36

export const TETHER_LEASH = 0.6 // hard leash length, as a fraction of the blob's size
const ORBIT_RANGE = [0.1, 0.2] // natural loop radius around the anchor, fraction of blob size
const RING_RHO = 0.85 // ring anchors' distance from the center, fraction of the ellipse
const WANDER = 0.8 // max heading drift, rad/s
const WANDER_RATE = [0.3, 0.7] // how fast the wander itself changes, rad/s

const SEPARATION = 1.05
const PUSH = 120
const RESOLVE = 3 // fraction of remaining overlap (or leash excess) removed per second

export function clusterEllipse(field) {
    const portrait = field.width < field.height
    return {
        cx: field.width / 2,
        cy: field.height / 2,
        rx: field.width * (portrait ? PORTRAIT_RX : CLUSTER_RX),
        ry: field.height * (portrait ? PORTRAIT_RY : CLUSTER_RY),
    }
}

// A blob's anchor in field pixels. Anchors are stored relative to the cluster ellipse, so they
// follow the field when it resizes.
export function anchorFor(blob, field) {
    const c = clusterEllipse(field)
    return { x: c.cx + blob.ax * c.rx, y: c.cy + blob.ay * c.ry }
}

const lerp = (a, b, t) => a + (b - a) * t

// Anchor slots: the center, then a ring starting straight up (which keeps ring neighbours clear of
// the center blob on narrow phone fields). Slots are shuffled so the layout isn't ordered by project.
export function initBlobs(sizes, field, seed) {
    const rand = seededRandom(seed)
    const n = sizes.length
    const slots = [[0, 0]]
    for (let k = 0; k < n - 1; k++) {
        const angle = -Math.PI / 2 + (k * Math.PI * 2) / (n - 1)
        slots.push([RING_RHO * Math.cos(angle), RING_RHO * Math.sin(angle)])
    }
    for (let i = slots.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1))
        ;[slots[i], slots[j]] = [slots[j], slots[i]]
    }

    return sizes.map((size, i) => {
        const [ax, ay] = slots[i]
        const heading = rand() * Math.PI * 2
        const speed = lerp(SPEED_RANGE[0], SPEED_RANGE[1], rand())
        const blob = {
            ax,
            ay,
            size,
            speed,
            vx: Math.cos(heading) * speed,
            vy: Math.sin(heading) * speed,
            orbit: lerp(ORBIT_RANGE[0], ORBIT_RANGE[1], rand()) * size,
            wanderPhase: rand() * Math.PI * 2,
            wanderRate: lerp(WANDER_RATE[0], WANDER_RATE[1], rand()),
        }
        const a = anchorFor(blob, field)
        blob.x = a.x
        blob.y = a.y
        clampToWalls(blob, field)
        return blob
    })
}

function clampToWalls(b, field) {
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

export function stepBlobs(blobs, dt, field, speedScale) {
    dt = Math.min(Math.max(dt, 0), MAX_DT)
    const resolve = Math.min(1, RESOLVE * dt)

    // Separation: overlapping pairs steer apart and are eased apart directly, so they never pile up.
    for (let i = 0; i < blobs.length; i++) {
        for (let j = i + 1; j < blobs.length; j++) {
            const a = blobs[i]
            const b = blobs[j]
            const threshold = ((a.size + b.size) / 2) * SEPARATION
            const dx = b.x - a.x
            const dy = b.y - a.y
            const dist = Math.hypot(dx, dy)
            if (dist >= threshold) continue
            const ux = dist > 0 ? dx / dist : 1
            const uy = dist > 0 ? dy / dist : 0
            const dv = PUSH * ((threshold - dist) / threshold) * dt
            a.vx -= ux * dv
            a.vy -= uy * dv
            b.vx += ux * dv
            b.vy += uy * dv
            const shift = ((threshold - dist) / 2) * resolve
            a.x -= ux * shift
            a.y -= uy * shift
            b.x += ux * shift
            b.y += uy * shift
        }
    }

    for (const b of blobs) {
        // Tether: a pull proportional to the distance from the anchor. At the blob's base speed this
        // bends its path into loops of roughly `orbit` radius (tighter while drift is slowed).
        if (b.ax !== undefined) {
            const anchor = anchorFor(b, field)
            const dx = anchor.x - b.x
            const dy = anchor.y - b.y
            const dist = Math.hypot(dx, dy)
            const k = (b.speed / b.orbit) ** 2
            b.vx += k * dx * dt
            b.vy += k * dy * dt

            const leash = TETHER_LEASH * b.size
            if (dist > leash) {
                const pull = (1 - leash / dist) * resolve
                b.x += dx * pull
                b.y += dy * pull
            }

            // Wander: slowly turn the heading back and forth so loops never settle into circles.
            b.wanderPhase += b.wanderRate * dt
            const turn = WANDER * Math.sin(b.wanderPhase) * dt
            const cos = Math.cos(turn)
            const sin = Math.sin(turn)
            const vx = b.vx * cos - b.vy * sin
            b.vy = b.vx * sin + b.vy * cos
            b.vx = vx
        }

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
        clampToWalls(b, field)
    }
}

export function approach(current, target, dt, rate = 4) {
    return current + (target - current) * (1 - Math.exp(-rate * dt))
}

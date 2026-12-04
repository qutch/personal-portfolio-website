// Sizing, open-panel interpolation and pointer hit tests. Pure functions.
import { seededRandom } from './shape.js'

export const LG_BREAKPOINT = 1024
export const HIT_SCALE = 0.45

const lerp = (a, b, t) => a + (b - a) * t
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), hi)

export function restSizes(count, viewportWidth, seed) {
    const [min, max] = viewportWidth >= LG_BREAKPOINT ? [170, 240] : [110, 150]
    const rand = seededRandom(seed)
    return Array.from({ length: count }, () => Math.round(lerp(min, max, rand())))
}

export function panelSize(viewportWidth, viewportHeight) {
    const desktop = viewportWidth >= LG_BREAKPOINT
    return {
        w: Math.round(viewportWidth * (desktop ? 0.76 : 0.9)),
        h: Math.round(viewportHeight * (desktop ? 0.76 : 0.8)),
    }
}

// Geometry of the open twin at spring progress p (0 = resting blob, 1 = centered panel).
export function frameAt(p, rest, target) {
    return {
        cx: lerp(rest.cx, target.cx, p),
        cy: lerp(rest.cy, target.cy, p),
        w: lerp(rest.d, target.w, p),
        h: lerp(rest.d, target.h, p),
        m: clamp(p, 0, 1),
    }
}

const inRect = (pt, r) => pt.x >= r.left && pt.x <= r.left + r.width && pt.y >= r.top && pt.y <= r.top + r.height

// Index of the blob under a client-space point, or null. Later (top-most) blobs win.
export function hitIndex(point, blobs, fieldRect) {
    if (!point || !inRect(point, fieldRect)) return null
    for (let i = blobs.length - 1; i >= 0; i--) {
        const b = blobs[i]
        if (Math.hypot(point.x - (fieldRect.left + b.x), point.y - (fieldRect.top + b.y)) <= b.size * HIT_SCALE) return i
    }
    return null
}

// The open panel's hover zone: the panel itself plus the blob's frozen resting circle.
export function inOpenZone(point, restCircle, panelRect) {
    if (!point) return false
    return inRect(point, panelRect) || Math.hypot(point.x - restCircle.x, point.y - restCircle.y) <= restCircle.r
}

export function isRealMove(prev, next) {
    return !prev || Math.hypot(next.x - prev.x, next.y - prev.y) >= 1
}

export function smoothstep(e0, e1, x) {
    const t = clamp((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)
}

// A backdrop click closes the panel, except for a mouse-opened panel when the click lands in its
// hover zone (e.g. the user clicks the blob they just hovered while it is still travelling).
export function backdropClickCloses(openedBy, point, restCircle, panelRect) {
    return !(openedBy === 'mouse' && inOpenZone(point, restCircle, panelRect))
}

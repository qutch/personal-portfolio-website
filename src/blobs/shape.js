// Blob / squircle outline geometry. Pure functions, no DOM.

export const POINT_COUNT = 64
export const PANEL_POINT_COUNT = 96
export const CORNER_EXPONENT = 4
export const CORNER_RADIUS_MAX = 48

const CORNER_POINTS = 8

const HARMONICS = [2, 3, 4]
const TAU = Math.PI * 2

// mulberry32: small, fast, deterministic PRNG returning values in [0, 1).
export function seededRandom(seed) {
    let a = seed >>> 0
    return () => {
        a = (a + 0x6d2b79f5) >>> 0
        let t = a
        t = Math.imul(t ^ (t >>> 15), t | 1)
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296
    }
}

const lerp = (a, b, t) => a + (b - a) * t

// Per-blob wobble: one amplitude, phase and angular speed per harmonic (k = 2, 3, 4).
export function createWobble(seed) {
    const rand = seededRandom(seed)
    return {
        amps: HARMONICS.map(() => lerp(0.04, 0.08, rand())),
        phases: HARMONICS.map(() => rand() * TAU),
        speeds: HARMONICS.map(() => lerp(0.5, 1.2, rand())),
    }
}

// Normalized blob radius in [0.6, 1]: 1 + Σ a·sin(kθ + φ + ωt), divided by its maximum possible value.
export function blobRadius(wobble, theta, t) {
    let sum = 1
    let max = 1
    for (let j = 0; j < HARMONICS.length; j++) {
        sum += wobble.amps[j] * Math.sin(HARMONICS[j] * theta + wobble.phases[j] + wobble.speeds[j] * t)
        max += wobble.amps[j]
    }
    return sum / max
}

export function cornerRadius(w, h) {
    return Math.min(CORNER_RADIUS_MAX, 0.08 * Math.min(w, h))
}

// Outline of a w×h rectangle centered on the origin with flat edges and smooth (superelliptic,
// exponent CORNER_EXPONENT) corners of radius r. Points run in increasing angle from the middle of
// the right edge; every corner gets CORNER_POINTS so it stays round, the edges share the rest.
export function roundedRectPoints(w, h, r = cornerRadius(w, h), count = PANEL_POINT_COUNT) {
    const a = w / 2
    const b = h / 2
    const ex = a - r
    const ey = b - r
    const e = 2 / CORNER_EXPONENT
    const line = (x0, y0, x1, y1) => (u) => [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u]
    const corner = (cx, cy, start) => (u) => {
        const psi = start + (u * Math.PI) / 2
        const c = Math.cos(psi)
        const s = Math.sin(psi)
        return [cx + r * Math.sign(c) * Math.abs(c) ** e, cy + r * Math.sign(s) * Math.abs(s) ** e]
    }
    const segments = [
        { len: ey, at: line(a, 0, a, ey) },
        { at: corner(ex, ey, 0) },
        { len: 2 * ex, at: line(ex, b, -ex, b) },
        { at: corner(-ex, ey, Math.PI / 2) },
        { len: 2 * ey, at: line(-a, ey, -a, -ey) },
        { at: corner(-ex, -ey, Math.PI) },
        { len: 2 * ex, at: line(-ex, -b, ex, -b) },
        { at: corner(ex, -ey, (3 * Math.PI) / 2) },
        { len: ey, at: line(a, -ey, a, 0) },
    ]

    // Share the edge budget by length (largest remainders first) so the total is exactly `count`.
    const edges = segments.filter((seg) => seg.len !== undefined)
    const budget = count - 4 * CORNER_POINTS
    const total = edges.reduce((sum, seg) => sum + seg.len, 0) || 1
    edges.forEach((seg) => { seg.exact = (budget * seg.len) / total; seg.n = Math.floor(seg.exact) })
    let left = budget - edges.reduce((sum, seg) => sum + seg.n, 0)
    for (const seg of [...edges].sort((p, q) => (q.exact - q.n) - (p.exact - p.n))) {
        if (left-- <= 0) break
        seg.n++
    }

    const points = []
    for (const seg of segments) {
        const n = seg.len === undefined ? CORNER_POINTS : seg.n
        for (let k = 0; k < n; k++) points.push(seg.at(k / n))
    }
    return points
}

// Outline points in box coordinates (origin top-left), blending the wobbling blob (m = 0) into the
// rounded rectangle filling the w×h box (m = 1). Each pair shares a ray in box-normalized space, so
// the blend moves points straight in or out. A pure blob (m = 0) uses `count` evenly spaced angles.
export function morphPoints(wobble, t, w, h, m, count = POINT_COUNT) {
    const a = w / 2
    const b = h / 2
    const blobPoint = (phi) => {
        const r = blobRadius(wobble, phi, t)
        return [a * r * Math.cos(phi), b * r * Math.sin(phi)]
    }

    if (m <= 0) {
        return Array.from({ length: count }, (_, i) => {
            const [x, y] = blobPoint((i / count) * TAU)
            return [a + x, b + y]
        })
    }

    return roundedRectPoints(w, h).map(([rx, ry]) => {
        const [bx, by] = blobPoint(Math.atan2(ry / b, rx / a))
        return [a + lerp(bx, rx, m), b + lerp(by, ry, m)]
    })
}

const fmt = (v) => Math.round(v * 10) / 10

// Smooth closed path through the points as cubic Béziers. The tangent at each point follows its
// neighbours (as in Catmull-Rom), but each handle is a third of its own segment's length, so long
// flat runs next to tight corners never overshoot.
export function pointsToPath(points) {
    const n = points.length
    const tangent = (i) => {
        const prev = points[(i - 1 + n) % n]
        const next = points[(i + 1) % n]
        const dx = next[0] - prev[0]
        const dy = next[1] - prev[1]
        const len = Math.hypot(dx, dy) || 1
        return [dx / len, dy / len]
    }

    let d = `M ${fmt(points[0][0])} ${fmt(points[0][1])}`
    let t1 = tangent(0)
    for (let i = 0; i < n; i++) {
        const p1 = points[i]
        const p2 = points[(i + 1) % n]
        const t2 = tangent((i + 1) % n)
        const handle = Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) / 3
        const c1x = p1[0] + t1[0] * handle
        const c1y = p1[1] + t1[1] * handle
        const c2x = p2[0] - t2[0] * handle
        const c2y = p2[1] - t2[1] * handle
        d += ` C ${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(p2[0])} ${fmt(p2[1])}`
        t1 = t2
    }
    return d + ' Z'
}

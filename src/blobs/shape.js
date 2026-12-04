// Blob / squircle outline geometry. Pure functions, no DOM.

export const POINT_COUNT = 64
export const SQUIRCLE_EXPONENT = 5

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

// Distance from the center to the superellipse |x/a|^n + |y/b|^n = 1 along angle theta.
export function squircleRadius(theta, a, b, n = SQUIRCLE_EXPONENT) {
    return (Math.abs(Math.cos(theta) / a) ** n + Math.abs(Math.sin(theta) / b) ** n) ** (-1 / n)
}

// `count` outline points in box coordinates (origin top-left), blending the wobbling blob (m = 0)
// into the squircle inscribed in the w×h box (m = 1). Point i on both shapes shares the same angle.
export function morphPoints(wobble, t, w, h, m, count = POINT_COUNT) {
    const cx = w / 2
    const cy = h / 2
    const points = new Array(count)
    for (let i = 0; i < count; i++) {
        const theta = (i / count) * TAU
        const cos = Math.cos(theta)
        const sin = Math.sin(theta)
        const r = blobRadius(wobble, theta, t)
        const s = squircleRadius(theta, cx, cy)
        const bx = cx + cx * r * cos
        const by = cy + cy * r * sin
        const sx = cx + s * cos
        const sy = cy + s * sin
        points[i] = [lerp(bx, sx, m), lerp(by, sy, m)]
    }
    return points
}

const fmt = (v) => Math.round(v * 10) / 10

// Closed Catmull-Rom spline through the points, emitted as cubic Béziers.
export function pointsToPath(points) {
    const n = points.length
    let d = `M ${fmt(points[0][0])} ${fmt(points[0][1])}`
    for (let i = 0; i < n; i++) {
        const p0 = points[(i - 1 + n) % n]
        const p1 = points[i]
        const p2 = points[(i + 1) % n]
        const p3 = points[(i + 2) % n]
        const c1x = p1[0] + (p2[0] - p0[0]) / 6
        const c1y = p1[1] + (p2[1] - p0[1]) / 6
        const c2x = p2[0] - (p3[0] - p1[0]) / 6
        const c2y = p2[1] - (p3[1] - p1[1]) / 6
        d += ` C ${fmt(c1x)} ${fmt(c1y)} ${fmt(c2x)} ${fmt(c2y)} ${fmt(p2[0])} ${fmt(p2[1])}`
    }
    return d + ' Z'
}

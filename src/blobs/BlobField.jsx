import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react"
import { animate, useMotionValue, useReducedMotion } from "framer-motion"

import { createWobble, morphPoints, pointsToPath } from "./shape.js"
import { initBlobs, stepBlobs, approach } from "./drift.js"
import { LG_BREAKPOINT, HIT_SCALE, restSizes, panelSize, frameAt, hitIndex, inOpenZone, isRealMove, smoothstep, backdropClickCloses } from "./layout.js"
import { initialState, reduce } from "./interaction.js"
import { BlobFace } from "./BlobFace.jsx"
import { ExpandedPanel } from "./ExpandedPanel.jsx"

const SPRING = { type: "spring", stiffness: 170, damping: 24 }
const REDUCED_TWEEN = { duration: 0.2, ease: "easeOut" }
const SEED = 7
const SLOW_DRIFT = 0.3
// Recompute resting outlines every Nth frame (positions still move every frame). Raise if perf suffers.
const OUTLINE_EVERY_N_FRAMES = 1

const toClipPath = (points) => `path('${pointsToPath(points)}')`

export function BlobField({ projects }) {
    const count = projects.length

    // DOM
    const fieldRef = useRef(null)
    const blobEls = useRef([])
    const backdropRef = useRef(null)
    const boxRef = useRef(null)
    const faceRef = useRef(null)
    const contentRef = useRef(null)

    // Per-frame state — refs only, never React state
    const blobs = useRef(null)
    const wobbles = useRef(null)
    if (!wobbles.current) wobbles.current = projects.map((_, i) => createWobble(100 + i))
    const paintedSizes = useRef([])
    const fieldSize = useRef({ width: 0, height: 0 })
    const desktopLayout = useRef(null)
    const pointer = useRef(null)
    const speedScale = useRef(1)
    const interaction = useRef(initialState(count))
    const openInfo = useRef(null)
    const anim = useRef(null)
    const lastTwin = useRef({ w: 0, h: 0, m: -1 })
    const lastPointerType = useRef("mouse")
    const returnFocus = useRef(false)
    const panelRef = useRef(null)
    if (!panelRef.current) panelRef.current = panelSize(window.innerWidth, window.innerHeight)

    const progress = useMotionValue(0)
    const reducedMotion = useReducedMotion()
    const reducedRef = useRef(reducedMotion)
    reducedRef.current = reducedMotion

    // React state — only things that change what is rendered
    const [ui, setUi] = useState({ phase: "idle", index: null, openedBy: null })
    const [panel, setPanel] = useState(panelRef.current)
    const [entered, setEntered] = useState(false)
    const [fieldVisible, setFieldVisible] = useState(false)

    const paintBlobs = useCallback((t, outlines) => {
        const state = blobs.current
        if (!state) return
        state.forEach((b, i) => {
            const el = blobEls.current[i]
            if (!el) return
            el.style.transform = `translate3d(${b.x - b.size / 2}px, ${b.y - b.size / 2}px, 0)`
            if (paintedSizes.current[i] !== b.size) {
                el.style.width = `${b.size}px`
                el.style.height = `${b.size}px`
                paintedSizes.current[i] = b.size
                outlines = true
            }
            if (outlines) el.style.clipPath = toClipPath(morphPoints(wobbles.current[i], t, b.size, b.size, 0))
        })
    }, [])

    // Position, size and morph the open twin from the spring value.
    const renderTwin = useCallback((rect, now) => {
        const info = openInfo.current
        const box = boxRef.current
        if (!info || !box || !blobs.current) return

        const b = blobs.current[info.index]
        const p = progress.get()
        const reduced = reducedRef.current
        const { w, h } = panelRef.current
        const target = { cx: window.innerWidth / 2, cy: window.innerHeight / 2, w, h }

        let f
        let boxOpacity = 1
        let scale = 1
        if (reduced) {
            const q = Math.min(Math.max(p, 0), 1)
            f = { ...target, m: 1 }
            boxOpacity = q
            scale = 0.96 + 0.04 * q
        } else {
            f = frameAt(p, { cx: rect.left + b.x, cy: rect.top + b.y, d: b.size }, target)
        }

        box.style.transform = `translate3d(${f.cx - f.w / 2}px, ${f.cy - f.h / 2}px, 0) scale(${scale})`
        box.style.width = `${f.w}px`
        box.style.height = `${f.h}px`
        box.style.opacity = boxOpacity

        // Once settled fully open the outline no longer changes, so stop rebuilding it.
        const last = lastTwin.current
        if (!(f.m === 1 && last.m === 1 && last.w === f.w && last.h === f.h)) {
            const t = reduced ? 0 : now / 1000
            box.style.clipPath = toClipPath(morphPoints(wobbles.current[info.index], t, f.w, f.h, f.m))
            lastTwin.current = { w: f.w, h: f.h, m: f.m }
        }

        const contentOpacity = reduced ? boxOpacity : smoothstep(0.6, 1, f.m)
        if (faceRef.current) faceRef.current.style.opacity = reduced ? 0 : 1 - smoothstep(0.1, 0.5, f.m)
        if (contentRef.current) {
            contentRef.current.style.opacity = contentOpacity
            contentRef.current.style.visibility = contentOpacity > 0.001 ? "visible" : "hidden"
        }
        if (backdropRef.current) backdropRef.current.style.opacity = reduced ? boxOpacity : f.m
    }, [progress])

    const dispatch = useCallback((event) => {
        const prev = interaction.current
        const next = reduce(prev, event)
        if (next === prev) return
        interaction.current = next
        if (next.phase === prev.phase && next.index === prev.index) return

        const transition = reducedRef.current ? REDUCED_TWEEN : SPRING

        if (prev.phase === "idle" && next.phase === "open") {
            const b = blobs.current[next.index]
            const rect = fieldRef.current.getBoundingClientRect()
            openInfo.current = {
                index: next.index,
                by: next.openedBy,
                button: blobEls.current[next.index],
                restCircle: { x: rect.left + b.x, y: rect.top + b.y, r: b.size * HIT_SCALE },
            }
            lastTwin.current = { w: 0, h: 0, m: -1 }
            anim.current?.stop()
            progress.set(0)
            anim.current = animate(progress, 1, {
                ...transition,
                onComplete: () => {
                    // Keyboard opens move focus into the panel; mouse/touch opens leave focus alone.
                    if (openInfo.current?.by !== "keyboard" || interaction.current.phase !== "open") return
                    const content = contentRef.current
                    if (!content) return
                    content.style.visibility = "visible"
                    content.querySelector("a")?.focus({ preventScroll: true })
                },
            })
        } else if (prev.phase === "open" && next.phase === "closing") {
            anim.current?.stop()
            anim.current = animate(progress, 0, {
                ...transition,
                onComplete: () => dispatch({ type: "closeSettled" }),
            })
        } else if (prev.phase === "closing" && next.phase === "idle") {
            const button = openInfo.current?.button
            if (returnFocus.current && button) {
                // Wait for the field blob to become visible again before focusing it.
                requestAnimationFrame(() => button.focus({ preventScroll: true }))
            }
            returnFocus.current = false
            openInfo.current = null
        }

        setUi({ phase: next.phase, index: next.index, openedBy: next.openedBy })
    }, [progress])

    const close = useCallback(() => dispatch({ type: "close" }), [dispatch])

    // Measure the field; create blobs on first measurement, resize them across the lg breakpoint.
    useLayoutEffect(() => {
        const el = fieldRef.current
        const measure = () => {
            fieldSize.current = { width: el.clientWidth, height: el.clientHeight }
            const desktop = window.innerWidth >= LG_BREAKPOINT
            const sizes = !blobs.current || desktop !== desktopLayout.current
                ? restSizes(count, window.innerWidth, SEED)
                : blobs.current.map((b) => b.size)
            if (!blobs.current || reducedRef.current) {
                // Reduced motion never drifts (so never re-clamps): re-seat the still layout instead.
                blobs.current = initBlobs(sizes, fieldSize.current, SEED)
            } else {
                blobs.current.forEach((b, i) => { b.size = sizes[i] })
                stepBlobs(blobs.current, 0, fieldSize.current, speedScale.current) // clamp into the new bounds
            }
            desktopLayout.current = desktop
            paintBlobs(0, true)
        }
        measure()
        const ro = new ResizeObserver(measure)
        ro.observe(el)
        return () => ro.disconnect()
    }, [count, paintBlobs])

    // Visibility: gate the animation loop, trigger the entrance, collapse when scrolled away.
    useEffect(() => {
        const io = new IntersectionObserver(([entry]) => {
            setFieldVisible(entry.isIntersecting)
            if (entry.isIntersecting) setEntered(true)
            if (entry.intersectionRatio < 0.25 && interaction.current.phase === "open") {
                dispatch({ type: "close" })
            }
        }, { threshold: [0, 0.25] })
        io.observe(fieldRef.current)
        return () => io.disconnect()
    }, [dispatch])

    // Mouse tracking, Escape, viewport resize.
    useEffect(() => {
        const onMove = (e) => {
            if (e.pointerType !== "mouse" && e.pointerType !== "pen") return
            const pos = { x: e.clientX, y: e.clientY }
            const prev = pointer.current
            pointer.current = pos
            if (!isRealMove(prev, pos) || !blobs.current || !fieldRef.current) return
            dispatch({
                type: "pointermove",
                time: performance.now(),
                overIndex: hitIndex(pos, blobs.current, fieldRef.current.getBoundingClientRect()),
            })
        }
        const onLeave = () => { pointer.current = null }
        const onKey = (e) => {
            if (e.key !== "Escape" || interaction.current.phase !== "open") return
            returnFocus.current = openInfo.current?.by === "keyboard"
            dispatch({ type: "close" })
        }
        const onResize = () => {
            panelRef.current = panelSize(window.innerWidth, window.innerHeight)
            setPanel(panelRef.current)
        }

        window.addEventListener("pointermove", onMove, { passive: true })
        document.documentElement.addEventListener("mouseleave", onLeave)
        window.addEventListener("keydown", onKey)
        window.addEventListener("resize", onResize)
        return () => {
            window.removeEventListener("pointermove", onMove)
            document.documentElement.removeEventListener("mouseleave", onLeave)
            window.removeEventListener("keydown", onKey)
            window.removeEventListener("resize", onResize)
        }
    }, [dispatch])

    // The frame loop: runs while the field is on screen or a panel is open/closing.
    const idle = ui.phase === "idle"
    useEffect(() => {
        if (!fieldVisible && idle) return
        let raf
        let last = performance.now()
        let frame = 0

        const loop = (now) => {
            raf = requestAnimationFrame(loop)
            const field = fieldRef.current
            if (!field || !blobs.current) return
            const dt = Math.max(0, (now - last) / 1000)
            last = now
            frame++

            const rect = field.getBoundingClientRect()
            const reduced = reducedRef.current
            const p = pointer.current
            const pointerInField = !!p && p.x >= rect.left && p.x <= rect.right && p.y >= rect.top && p.y <= rect.bottom

            speedScale.current = approach(speedScale.current, pointerInField ? SLOW_DRIFT : 1, dt)
            if (!reduced) stepBlobs(blobs.current, dt, fieldSize.current, speedScale.current)
            paintBlobs(reduced ? 0 : now / 1000, !reduced && frame % OUTLINE_EVERY_N_FRAMES === 0)

            let inZone = false
            if (interaction.current.phase === "open" && openInfo.current) {
                const { w, h } = panelRef.current
                const panelRect = { left: (window.innerWidth - w) / 2, top: (window.innerHeight - h) / 2, width: w, height: h }
                inZone = inOpenZone(p, openInfo.current.restCircle, panelRect)
            }
            dispatch({ type: "tick", time: now, overIndex: hitIndex(p, blobs.current, rect), inZone })

            if (interaction.current.phase !== "idle") renderTwin(rect, now)
        }

        raf = requestAnimationFrame(loop)
        return () => cancelAnimationFrame(raf)
    }, [fieldVisible, idle, dispatch, paintBlobs, renderTwin])

    // Place the twin before the browser paints, so the hand-off from the field blob never flickers.
    useLayoutEffect(() => {
        if (ui.phase === "idle" || !fieldRef.current) return
        renderTwin(fieldRef.current.getBoundingClientRect(), performance.now())
    }, [ui.phase, ui.index, panel, renderTwin])

    const onBackdropClick = (e) => {
        const info = openInfo.current
        if (!info) return
        const { w, h } = panelRef.current
        const panelRect = { left: (window.innerWidth - w) / 2, top: (window.innerHeight - h) / 2, width: w, height: h }
        if (backdropClickCloses(info.by, { x: e.clientX, y: e.clientY }, info.restCircle, panelRect)) close()
    }

    const onBlobClick = (e, index) => {
        const by = e.detail === 0 ? "keyboard" : lastPointerType.current === "touch" ? "touch" : "mouse"
        dispatch({ type: "open", index, by })
    }

    // Keyboard-opened panels close when focus moves elsewhere on the page.
    const onPanelFocusOut = (e) => {
        if (openInfo.current?.by !== "keyboard") return
        const next = e.relatedTarget
        if (next && !boxRef.current?.contains(next)) close()
    }

    const entranceClass = entered
        ? "opacity-100 scale-100"
        : reducedMotion ? "opacity-0" : "opacity-0 scale-75"

    return (
        <>
            <div ref={fieldRef} className="relative w-full h-svh lg:min-h-[640px] overflow-clip">
                {projects.map((project, i) => (
                    <button
                        key={project.title}
                        type="button"
                        aria-label={project.title}
                        ref={(el) => { blobEls.current[i] = el }}
                        onPointerDown={(e) => { lastPointerType.current = e.pointerType }}
                        onClick={(e) => onBlobClick(e, i)}
                        className="group absolute left-0 top-0 cursor-pointer will-change-transform outline-none"
                        style={{ visibility: !idle && ui.index === i ? "hidden" : "visible" }}
                    >
                        <div
                            className={`h-full w-full transition-[opacity,scale] duration-700 ease-out ${entranceClass}`}
                            style={{ transitionDelay: `${i * 80}ms` }}
                        >
                            <BlobFace project={project} />
                        </div>
                    </button>
                ))}
            </div>

            {!idle && ui.index !== null && (
                <ExpandedPanel
                    project={projects[ui.index]}
                    panel={panel}
                    refs={{ backdrop: backdropRef, box: boxRef, face: faceRef, content: contentRef }}
                    closing={ui.phase === "closing"}
                    onClose={close}
                    onBackdropClick={onBackdropClick}
                    onFocusOut={onPanelFocusOut}
                />
            )}
        </>
    )
}

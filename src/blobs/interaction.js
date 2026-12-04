// Hover-intent and open/close state for the blob field. Pure reducer; the caller supplies
// geometry facts (which blob is under the pointer, whether the pointer is in the open zone).

export const HOVER_DELAY_MS = 150
export const LEAVE_GRACE_MS = 150

export function initialState(count) {
    return {
        phase: 'idle',
        index: null,
        openedBy: null,
        pending: null,
        outsideSince: null,
        armed: Array(count).fill(true),
    }
}

const toClosing = (state) => {
    const armed = state.armed.slice()
    armed[state.index] = false
    return { ...state, phase: 'closing', armed, outsideSince: null }
}

const rearm = (state, overIndex) => {
    if (state.armed.every((a, i) => a || overIndex === i)) return state
    return { ...state, armed: state.armed.map((a, i) => a || overIndex !== i) }
}

export function reduce(state, event) {
    switch (event.type) {
        case 'pointermove': {
            if (state.phase !== 'idle') return state
            const { overIndex, time } = event
            if (overIndex === null || !state.armed[overIndex]) {
                return state.pending ? { ...state, pending: null } : state
            }
            if (state.pending?.index === overIndex) return state
            return { ...state, pending: { index: overIndex, since: time } }
        }

        case 'tick': {
            const { time, overIndex, inZone } = event
            // Only re-arm once the field is back to normal: while open or collapsing, the hidden
            // blob drifting away from the cursor must not lift its lockout.
            const s = state.phase === 'idle' ? rearm(state, overIndex) : state

            if (s.phase === 'idle' && s.pending) {
                if (overIndex !== s.pending.index) return { ...s, pending: null }
                if (time - s.pending.since >= HOVER_DELAY_MS) {
                    return { ...s, phase: 'open', index: s.pending.index, openedBy: 'mouse', pending: null, outsideSince: null }
                }
                return s
            }

            if (s.phase === 'open' && s.openedBy === 'mouse') {
                if (inZone) return s.outsideSince === null ? s : { ...s, outsideSince: null }
                const since = s.outsideSince ?? time
                if (time - since >= LEAVE_GRACE_MS) return toClosing(s)
                return s.outsideSince === since ? s : { ...s, outsideSince: since }
            }

            return s
        }

        case 'open':
            if (state.phase !== 'idle') return state
            return { ...state, phase: 'open', index: event.index, openedBy: event.by, pending: null, outsideSince: null }

        case 'close':
            return state.phase === 'open' ? toClosing(state) : state

        case 'closeSettled':
            if (state.phase !== 'closing') return state
            return { ...state, phase: 'idle', index: null, openedBy: null, pending: null, outsideSince: null }

        default:
            return state
    }
}

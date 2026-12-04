import { useEffect, useRef } from "react"
import { createPortal } from "react-dom"
import { FaExternalLinkAlt, FaYoutube, FaTimes } from "react-icons/fa"

import { BlobFace } from "./BlobFace.jsx"

// The open project: a dimming backdrop plus the "twin" box that BlobField morphs every frame.
// The content layer is laid out once at full panel size so it never reflows while the box resizes.
export function ExpandedPanel({ project, panel, refs, closing, onClose, onBackdropClick, onFocusOut }) {
    const videoRef = useRef(null)

    useEffect(() => {
        if (closing) videoRef.current?.pause()
    }, [closing])

    const landscape = panel.w >= panel.h * 1.1
    const pad = Math.round(0.07 * Math.min(panel.w, panel.h))
    const { media } = project
    const linkClass = "text-cream hover:text-accent-orange transition duration-200 ease-out"

    return createPortal(
        <>
            <div
                ref={refs.backdrop}
                className="fixed inset-0 z-40 bg-obsidian/40"
                style={{ opacity: 0 }}
                onClick={onBackdropClick}
            />
            <div
                ref={refs.box}
                role="dialog"
                aria-label={project.title}
                onBlur={onFocusOut}
                className="fixed left-0 top-0 z-50 overflow-hidden bg-asphalt will-change-transform"
                style={{ opacity: 0 }}
            >
                <div ref={refs.face} className="absolute inset-0">
                    <BlobFace project={project} />
                </div>

                <div
                    ref={refs.content}
                    className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2"
                    style={{ width: panel.w, height: panel.h, padding: pad, opacity: 0, visibility: "hidden" }}
                >
                    <div className={`flex h-full w-full ${landscape ? "flex-row gap-10" : "flex-col gap-5"}`}>
                        {/* Media */}
                        <div className={`shrink-0 overflow-hidden bg-asphalt ${landscape ? "w-[55%] rounded-3xl" : "aspect-video w-full rounded-2xl"}`}>
                            {media.type === "video" ? (
                                <video
                                    ref={videoRef}
                                    src={media.src}
                                    poster={media.poster}
                                    autoPlay muted loop playsInline
                                    className="h-full w-full object-cover"
                                />
                            ) : (
                                <img src={media.src} alt={project.title} className="h-full w-full object-cover" />
                            )}
                        </div>

                        {/* Details */}
                        <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">
                            <div className="my-auto flex flex-col">
                                <h2 className="font-mono-display text-accent-orange text-3xl lg:text-4xl mb-3">{project.title}</h2>

                                <div className="flex flex-row gap-4 mb-6">
                                    {project.logos.map((Logo, k) => (
                                        <Logo key={k} className="w-auto h-8 lg:h-9 text-custom-gray" />
                                    ))}
                                </div>

                                <ul className="flex flex-col gap-3">
                                    {project.descriptions.map((desc, k) => (
                                        <li key={k} className="flex gap-3 items-start">
                                            <span className="text-accent-orange mt-1 leading-none select-none">›</span>
                                            <p className="font-urbanist font-[200] text-base md:text-lg lg:text-xl text-custom-gray leading-relaxed">
                                                {desc}
                                            </p>
                                        </li>
                                    ))}
                                </ul>

                                <div className="mt-6 self-end flex flex-row items-center gap-5">
                                    {project.demo && (
                                        <a href={project.demo} target="_blank" rel="noreferrer" aria-label={`${project.title} demo video`}>
                                            <FaYoutube className={`w-7 h-auto ${linkClass}`} />
                                        </a>
                                    )}
                                    <a href={project.link} target="_blank" rel="noreferrer" aria-label={project.title}>
                                        <FaExternalLinkAlt className={`w-6 h-auto ${linkClass}`} />
                                    </a>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Close — top-right, inside the padding */}
                    <button
                        type="button"
                        aria-label="Close project"
                        onClick={onClose}
                        className="absolute rounded-full bg-obsidian/70 p-2 text-cream hover:text-accent-orange transition duration-200 ease-out cursor-pointer"
                        style={{ top: Math.round(pad * 0.5), right: Math.round(pad * 0.5) }}
                    >
                        <FaTimes className="w-4 h-4" />
                    </button>
                </div>
            </div>
        </>,
        document.body
    )
}

// Resting face of a project blob: cover image (or video poster), legibility gradient, title.
export function BlobFace({ project }) {
    const src = project.media.poster ?? project.media.src

    return (
        <div className="relative h-full w-full bg-asphalt">
            <img
                src={src}
                alt=""
                draggable={false}
                className="absolute inset-0 h-full w-full object-cover select-none"
            />
            <div className="absolute inset-0 bg-linear-to-t from-obsidian/85 via-obsidian/25 to-transparent" />
            <div className="
                absolute inset-x-[8%] bottom-[22%]
                text-center font-mono-display text-cream text-[11px] lg:text-base leading-tight
                transition-colors duration-200
                group-hover:text-accent-orange group-focus-visible:text-accent-orange
            ">
                {/* One word per line keeps titles clear of the wobbling edge */}
                {project.title.split(" ").map((word) => (
                    <span key={word} className="block">{word}</span>
                ))}
            </div>
        </div>
    )
}

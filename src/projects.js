import { SiPython, SiGodotengine, SiFastapi, SiSwift, SiApple, SiElectron, SiUnity, SiLangchain, SiReact } from "react-icons/si";
import { TbBrandCSharp } from "react-icons/tb";

import astroRaider from "./assets/astro_raider.jpg"
import verletDemo from "./assets/verlet_demo.mp4"
import repImprov from "./assets/rep_improv.jpg"
import findlyDemo from "./assets/findly_demo.mp4"
import claudePeek from "./assets/claudepeek.png"
import cookieFortuneDemo from "./assets/cookie_fortune_demo.mp4"
import patchwork from "./assets/patchwork.jpg"
import findlyPoster from "./assets/posters/findly.jpg"
import verletPoster from "./assets/posters/verlet.jpg"
import cookieFortunePoster from "./assets/posters/cookie_fortune.jpg"

export const projects = [
    {
        title: "cookie fortune",
        logos: [SiUnity, TbBrandCSharp],
        descriptions: [
            "3D physics game built by a team of 3 for the Unity Game Jam 2026, where I led programming. Ranked 39th/878 in community rankings and 18th/265 in Best Student Game category.",
            "Event-driven game loop and upgrade economy, with a custom editor tool that procedurally generates debris meshes for physics particles.",
        ],
        link: "https://itch.io/jam/official-unity-game-jam-2026/rate/5358668",
        media: { type: 'video', src: cookieFortuneDemo, poster: cookieFortunePoster }
    },
    {
        title: "patchwork",
        logos: [SiPython, SiFastapi, SiLangchain, SiReact],
        descriptions: [
            "Turns browser demonstrations into versioned Python integration pipelines, so production runs make zero LLM calls per record.",
            "LangGraph multi-agent system with 6 specialized subagents and human approval steps; drift checks quarantine breaking changes and propose tested repairs.",
            "60/60 accuracy on real job postings across 5 ATS platforms at ~0.7s per posting.",
        ],
        link: "https://github.com/qutch/Patchwork",
        demo: "https://www.youtube.com/watch?v=pDpsk7Wl44A",
        media: { type: 'image', src: patchwork }
    },
    {
        title: "claudepeek",
        logos: [SiSwift, SiApple],
        descriptions: [
            "Native macOS menu-bar and notch app giving real-time visibility into multiple concurrent Claude Code sessions.",
            "Interactive permission handling lets you Allow/Always/Deny tool calls right from the notch UI, backed by a persisted usage heatmap.",
        ],
        link: "https://github.com/qutch",
        media: { type: 'image', src: claudePeek }
    },
    {
        title: "rep improv",
        logos: [SiPython],
        descriptions: [
            "AI workout form coach built for the TwelveLabs x Voxel51 hackathon. Honorable mention.",
            "Pegasus video-language model turns raw workout footage into structured coaching feedback.",
        ],
        link: "https://github.com/Hiro11411/RepImprov",
        media: { type: 'image', src: repImprov }
    },
    {
        title: "findly",
        logos: [SiElectron, SiPython, SiFastapi],
        descriptions: [
            "Desktop app for searching your files in plain language, with a global shortcut for Spotlight-style quick search.",
            "Semantic search over a Pinecone vector index, with an Electron + React frontend talking to a Python FastAPI service.",
            "File watcher indexes PDFs, docs, slides, and images (OCR) in the background, then Gemini re-ranks and summarizes results.",
        ],
        link: "https://github.com/qutch/findly",
        media: { type: 'video', src: findlyDemo, poster: findlyPoster }
    },
    {
        title: "astro raiders",
        logos: [SiGodotengine],
        descriptions: [
            "2D top-down space shooter. Play as a raider, blasting alien saucers.",
            "Full game loop with physics-based player movement, enemy AI, and real-time event handling.",
            "All art designed and music composed from scratch.",
        ],
        link: "https://htquartz.itch.io/astro-raider",
        media: { type: 'image', src: astroRaider }
    },
    {
        title: "verlet integration",
        logos: [SiPython],
        descriptions: [
            "2D particle physics simulation using the Verlet Integration method.",
            "Built with PyGame for rendering.",
        ],
        link: "https://github.com/qutch/Verlet",
        media: { type: 'video', src: verletDemo, poster: verletPoster }
    },
]

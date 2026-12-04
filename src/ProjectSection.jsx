import { motion } from "framer-motion";

import { projects } from "./projects.js"
import { BlobField } from "./blobs/BlobField.jsx"

export function ProjectSection() {
    return (
        <div>
            {/* Header */}
            <motion.div
                className="px-6 py-8 md:px-12 md:py-10 lg:px-20 bg-asphalt"
                initial={{ opacity: 0 }}
                whileInView={{ opacity: 1 }}
                viewport={{ once: true }}
                transition={{ duration: 0.4 }}
            >
                <h1 className="text-3xl md:text-5xl lg:text-6xl text-custom-gray font-unbounded">My Work</h1>
            </motion.div>

            <BlobField projects={projects} />
        </div>
    )
}

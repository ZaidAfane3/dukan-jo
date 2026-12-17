"use client";

import { motion, useReducedMotion } from "framer-motion";

/**
 * A card that answers the mouse: while the pointer is over it, it rises a little and grows a little,
 * then settles back. There is no swinging or rotating. Children can still sit at different depths
 * with `transform: translateZ(...)`, which gives the stack its layers.
 * `max` is kept so existing uses still compile; it no longer tilts anything.
 */
export function Tilt({
  children,
  className,
  perspective = 1100,
}: {
  children: React.ReactNode;
  className?: string;
  max?: number;
  /** Lower values make the 3D depth stronger. */
  perspective?: number;
}) {
  const reduce = useReducedMotion();
  return (
    <div className={className} style={{ perspective }}>
      <motion.div
        className="relative h-full"
        style={{ transformStyle: "preserve-3d" }}
        whileHover={reduce ? undefined : { y: -10, scale: 1.03 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
      >
        {children}
      </motion.div>
    </div>
  );
}


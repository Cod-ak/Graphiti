"use client";

import { useRef, useCallback, useState, type ReactNode } from "react";

interface BorderGlowProps {
  children?: ReactNode;
  className?: string;
  borderRadius?: number;
  glowRadius?: number;
  spotlightSize?: number;
  colors?: [string, string];
}

const BorderGlow: React.FC<BorderGlowProps> = ({
  children,
  className = "",
  borderRadius = 8,
  glowRadius = 14,
  spotlightSize = 72,
  colors = ["#7ee787", "#58a6ff"],
}) => {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [isHovered, setIsHovered] = useState(false);
  const [pos, setPos] = useState({ x: 0, y: 0 });

  const handlePointerMove = useCallback((e: React.PointerEvent<HTMLDivElement>) => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    });
  }, []);

  const opacity = isHovered ? 1 : 0;
  const transition = isHovered ? "opacity 180ms ease-out" : "opacity 450ms ease-in-out";

  return (
    <div
      ref={wrapRef}
      onPointerMove={handlePointerMove}
      onPointerEnter={(e) => {
        handlePointerMove(e);
        setIsHovered(true);
      }}
      onPointerLeave={() => setIsHovered(false)}
      className={`relative inline-grid isolate ${className}`}
      style={{ borderRadius: `${borderRadius}px` }}
    >
      {/* Outer cursor-following bloom */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute -z-[1] rounded-[inherit]"
        style={{
          inset: `-${glowRadius}px`,
          opacity,
          transition,
          background: `radial-gradient(${spotlightSize * 1.35}px circle at ${pos.x + glowRadius}px ${pos.y + glowRadius}px, ${colors[0]}aa 0%, ${colors[1]}55 45%, transparent 72%)`,
          filter: "blur(10px)",
        }}
      />

      {/* Inner button content */}
      <div className="relative z-[1] flex w-full">{children}</div>

      {/* Crisp 1.5px cursor-tracking border ring */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] rounded-[inherit]"
        style={{
          padding: "1.5px",
          opacity,
          transition,
          background: `radial-gradient(${spotlightSize}px circle at ${pos.x}px ${pos.y}px, #ffffff 0%, ${colors[0]} 35%, ${colors[1]} 70%, transparent 100%)`,
          WebkitMask:
            "linear-gradient(#fff 0 0) content-box, linear-gradient(#fff 0 0)",
          WebkitMaskComposite: "xor",
          maskComposite: "exclude",
        }}
      />

      {/* Subtle edge light spill onto the button surface */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 z-[2] rounded-[inherit]"
        style={{
          opacity: isHovered ? 0.85 : 0,
          transition,
          background: `radial-gradient(${spotlightSize}px circle at ${pos.x}px ${pos.y}px, rgba(255, 255, 255, 0.22) 0%, transparent 65%)`,
          mixBlendMode: "plus-lighter",
        }}
      />
    </div>
  );
};

export default BorderGlow;

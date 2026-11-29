"use client";

import React, { useEffect, useLayoutEffect, useRef, type CSSProperties } from "react";

export interface ShadeOption {
  lvl: number;
  bg: string;
  label: string;
}

export interface ShadePickerProps {
  shades: ShadeOption[];
  value: number;
  isEraserActive?: boolean;
  onChange: (lvl: number) => void;
  lift?: number;
  magnify?: number;
  riseDuration?: number;
  popScale?: number;
  ariaLabel?: string;
}

interface GestureState {
  hover: number | null;
  pressing: boolean;
  pointerId: number | null;
  settled: boolean;
  rect: DOMRect | null;
  rtl: boolean;
}

const EASE_OUT = "cubic-bezier(0.23, 1, 0.32, 1)";
const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

export default function ShadePicker({
  shades,
  value,
  isEraserActive = false,
  onChange,
  lift = 6,
  magnify = 1.2,
  riseDuration = 320,
  popScale = 1.2,
  ariaLabel = "Shades",
}: ShadePickerProps) {
  const count = shades.length;
  const rootRef = useRef<HTMLDivElement>(null);
  const rowRef = useRef<HTMLDivElement>(null);
  const btnEls = useRef<(HTMLButtonElement | null)[]>([]);
  const liftEls = useRef<(HTMLSpanElement | null)[]>([]);
  const tileEls = useRef<(HTMLSpanElement | null)[]>([]);
  const st = useRef<GestureState>({
    hover: null,
    pressing: false,
    pointerId: null,
    settled: false,
    rect: null,
    rtl: false,
  });

  const paint = () => {
    const { hover, settled } = st.current;
    const previewing = hover !== null && !settled;
    const selectedIdx = isEraserActive ? -1 : shades.findIndex((s) => s.lvl === value);
    const shownIdx = previewing ? hover : selectedIdx;

    for (let i = 0; i < count; i++) {
      const liftEl = liftEls.current[i];
      const tileEl = tileEls.current[i];
      if (!liftEl || !tileEl) continue;
      const isHovered = previewing && i === hover;
      liftEl.style.transform = isHovered
        ? `translateY(${-lift}px) scale(${magnify})`
        : "translateY(0px) scale(1)";
      tileEl.dataset.lit = String(i === shownIdx);
    }
  };

  useLayoutEffect(paint);

  const setHover = (index: number | null) => {
    if (index === st.current.hover) return;
    st.current.hover = index;
    if (index !== null) st.current.settled = false;
    paint();
  };

  const setHoverRef = useRef(setHover);
  setHoverRef.current = setHover;

  const measure = () => {
    const row = rowRef.current;
    if (!row) return;
    st.current.rect = row.getBoundingClientRect();
    st.current.rtl = getComputedStyle(row).direction === "rtl";
  };

  const indexAt = (x: number, y: number): number | null => {
    const { rect, pressing, rtl } = st.current;
    if (!rect || !rect.width || count === 0) return null;
    if (pressing && (y < rect.top - 24 || y > rect.bottom + 24)) return null;
    const index = clamp(Math.floor(((x - rect.left) / rect.width) * count), 0, count - 1);
    return rtl ? count - 1 - index : index;
  };

  const commit = (index: number, pop = true) => {
    const chosen = shades[index];
    if (!chosen) return;
    onChange(chosen.lvl);
    st.current.settled = true;
    paint();

    const tile = tileEls.current[index];
    if (pop && popScale > 1 && tile && typeof tile.animate === "function") {
      tile.getAnimations().forEach((animation) => animation.cancel());
      tile.animate(
        [
          { transform: "scale(1)", easing: EASE_OUT },
          { transform: `scale(${popScale})`, offset: 0.35, easing: EASE_OUT },
          { transform: "scale(1)" },
        ],
        { duration: 300 }
      );
    }
  };

  const handlePointerEnter = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.pointerType !== "mouse") return;
    rootRef.current?.removeAttribute("data-instant");
    measure();
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || st.current.pointerId !== null) return;
    rootRef.current?.removeAttribute("data-instant");
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {}
    st.current.pointerId = e.pointerId;
    st.current.pressing = true;
    measure();
    setHover(indexAt(e.clientX, e.clientY));
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const { pressing, pointerId } = st.current;
    if (e.pointerType !== "mouse" && !pressing) return;
    if (pressing && e.pointerId !== pointerId) return;
    if (!pressing && !st.current.rect) measure();
    setHover(indexAt(e.clientX, e.clientY));
  };

  const endPress = (e: React.PointerEvent<HTMLDivElement>) => {
    const { pressing, pointerId, hover } = st.current;
    if (!pressing || e.pointerId !== pointerId) return;
    st.current.pressing = false;
    st.current.pointerId = null;
    if (e.type === "pointerup" && hover !== null) {
      commit(hover);
    }
    if (e.pointerType !== "mouse") setHover(null);
  };

  const handlePointerLeave = () => {
    if (!st.current.pressing) setHover(null);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const currentIdx = Math.max(
      0,
      shades.findIndex((s) => s.lvl === value)
    );
    let nextIdx: number;

    switch (e.key) {
      case "ArrowRight":
      case "ArrowUp":
        nextIdx = clamp(currentIdx + 1, 0, count - 1);
        break;
      case "ArrowLeft":
      case "ArrowDown":
        nextIdx = clamp(currentIdx - 1, 0, count - 1);
        break;
      case "Home":
        nextIdx = 0;
        break;
      case "End":
        nextIdx = count - 1;
        break;
      case " ":
      case "Enter": {
        const index = btnEls.current.indexOf(e.target as HTMLButtonElement);
        if (index === -1) return;
        nextIdx = index;
        break;
      }
      default:
        return;
    }

    e.preventDefault();
    rootRef.current?.setAttribute("data-instant", "true");
    st.current.hover = null;
    commit(nextIdx, false);
    btnEls.current[nextIdx]?.focus();
  };

  useEffect(() => {
    const reset = () => {
      st.current.pressing = false;
      st.current.pointerId = null;
      setHoverRef.current(null);
    };
    const onVisibility = () => {
      if (document.hidden) reset();
    };
    document.addEventListener("visibilitychange", onVisibility);
    window.addEventListener("blur", reset);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("blur", reset);
    };
  }, []);

  const cssVars = {
    "--sp-rise": `${riseDuration}ms`,
    "--sp-ease-out": EASE_OUT,
  } as CSSProperties;

  return (
    <div
      ref={rootRef}
      role="radiogroup"
      aria-label={ariaLabel}
      className="group flex items-center gap-1.5 bg-[#0d1117] px-3 py-1.5 rounded-xl border border-[#30363d] select-none"
      style={cssVars}
      onKeyDown={handleKeyDown}
    >
      <span className="text-[11px] text-[#8b949e] font-mono mr-1">Shades:</span>
      <div
        ref={rowRef}
        className="relative inline-flex items-center gap-1.5 touch-pan-y [-webkit-tap-highlight-color:transparent] [-webkit-touch-callout:none]"
        onPointerEnter={handlePointerEnter}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={endPress}
        onPointerCancel={endPress}
        onLostPointerCapture={endPress}
        onPointerLeave={handlePointerLeave}
      >
        {shades.map(({ lvl, bg, label }, i) => {
          const isSelected = !isEraserActive && value === lvl;
          return (
            <button
              key={lvl}
              ref={(el) => {
                btnEls.current[i] = el;
              }}
              type="button"
              role="radio"
              aria-checked={isSelected}
              aria-label={label}
              tabIndex={isSelected || (isEraserActive && i === 0) ? 0 : -1}
              title={label}
              className="m-0 inline-flex h-6 w-6 shrink-0 items-center justify-center border-0 bg-transparent p-0 outline-none cursor-pointer touch-manipulation focus-visible:rounded-[4px] focus-visible:ring-2 focus-visible:ring-white/70 focus-visible:ring-offset-1 focus-visible:ring-offset-[#0d1117]"
            >
              <span
                ref={(el) => {
                  liftEls.current[i] = el;
                }}
                className="inline-flex h-5 w-5 shrink-0 origin-bottom items-center justify-center [transition:transform_var(--sp-rise)_var(--sp-ease-out)] group-data-[instant=true]:[transition-duration:0ms] motion-reduce:transition-none"
              >
                <span
                  ref={(el) => {
                    tileEls.current[i] = el;
                  }}
                  className={`block h-5 w-5 shrink-0 rounded-[3px] border ${bg} opacity-85 transition-[box-shadow,opacity] duration-150 hover:opacity-100 data-[lit=true]:opacity-100 data-[lit=true]:ring-2 data-[lit=true]:ring-white data-[lit=true]:shadow-md group-data-[instant=true]:[transition-duration:0ms]`}
                />
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

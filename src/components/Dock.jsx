import { useEffect, useRef, useState } from 'react';

/**
 * Auto-Minimizing Liquid Glass Floating Dock:
 * - Desktop: shrinks down when cursor is away; springs to full size on hover.
 * - Touch / Mobile: compact translucent bar that expands on tap & auto-collapses.
 */
export default function Dock({ items }) {
  const [mouseX, setMouseX] = useState(null);
  const [isDockHovered, setIsDockHovered] = useState(false);
  const [hoveredIdx, setHoveredIdx] = useState(null);
  const [isTouch, setIsTouch] = useState(false);
  const collapseTimerRef = useRef(null);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      setIsTouch(window.matchMedia('(hover: none)').matches);
    }
    return () => {
      if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current);
    };
  }, []);

  const handleTouchExpand = () => {
    if (!isTouch) return;
    setIsDockHovered(true);
    if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current);
    collapseTimerRef.current = setTimeout(() => {
      setIsDockHovered(false);
    }, 3500);
  };

  return (
    <div
      onMouseEnter={() => !isTouch && setIsDockHovered(true)}
      onMouseMove={(e) => {
        if (!isTouch) {
          setIsDockHovered(true);
          setMouseX(e.clientX);
        }
      }}
      onMouseLeave={() => {
        if (!isTouch) {
          setIsDockHovered(false);
          setMouseX(null);
          setHoveredIdx(null);
        }
      }}
      onTouchStart={handleTouchExpand}
      className="-m-4 p-4"
    >
      <nav
        aria-label="Controls Dock"
        className="relative flex h-14 max-w-[94vw] items-center gap-1 overflow-x-auto rounded-full px-2.5 transition-all duration-300 ease-out sm:gap-1.5 sm:px-3"
        style={{
          transform: isDockHovered
            ? 'translateY(0px) scale(1)'
            : isTouch
            ? 'translateY(6px) scale(0.84)'
            : 'translateY(10px) scale(0.66)',
          opacity: isDockHovered ? 1 : isTouch ? 0.65 : 0.42,
          background:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.14) 0%, rgba(255, 255, 255, 0.04) 50%, rgba(255, 255, 255, 0.09) 100%)',
          backdropFilter: 'blur(28px) saturate(185%) brightness(1.1)',
          WebkitBackdropFilter: 'blur(28px) saturate(185%) brightness(1.1)',
          border: '1px solid rgba(255, 255, 255, 0.22)',
          boxShadow:
            '0 20px 50px rgba(0, 0, 0, 0.48), inset 0 1px 1px rgba(255, 255, 255, 0.45), inset 0 -1px 1px rgba(255, 255, 255, 0.1)',
        }}
      >
        {items.map((item, idx) => (
          <DockItem
            key={item.id}
            item={item}
            mouseX={mouseX}
            isHovered={hoveredIdx === idx}
            onHover={() => setHoveredIdx(idx)}
          />
        ))}
      </nav>
    </div>
  );
}

function DockItem({ item, mouseX, isHovered, onHover }) {
  const ref = useRef(null);

  let scale = 1;
  if (mouseX !== null && ref.current) {
    const rect = ref.current.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const dist = Math.abs(mouseX - center);
    const maxDist = 96;
    if (dist < maxDist) {
      scale = 1 + 0.18 * Math.pow(1 - dist / maxDist, 1.5);
    }
  }

  const size = 38 * scale;
  const accent = item.activeColor || '#f5c451';

  return (
    <div className="relative flex h-11 w-11 items-center justify-center">
      {/* Liquid Glass Tooltip */}
      <div
        className="pointer-events-none absolute -top-11 whitespace-nowrap rounded-full px-3 py-1 text-[11px] font-medium tracking-wide text-white shadow-xl transition-all duration-150"
        style={{
          opacity: isHovered ? 1 : 0,
          transform: isHovered ? 'translateY(0px)' : 'translateY(4px)',
          background:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.18), rgba(255, 255, 255, 0.06))',
          backdropFilter: 'blur(20px) saturate(160%)',
          border: '1px solid rgba(255, 255, 255, 0.24)',
          boxShadow: 'inset 0 1px 0 rgba(255, 255, 255, 0.35), 0 8px 24px rgba(0, 0, 0, 0.35)',
        }}
      >
        {item.label}
      </div>

      <button
        ref={ref}
        type="button"
        onMouseEnter={onHover}
        onClick={item.onClick}
        aria-label={item.label}
        className="relative flex shrink-0 cursor-pointer items-center justify-center rounded-full outline-none active:scale-90"
        style={{
          width: `${size}px`,
          height: `${size}px`,
          background: item.active
            ? `linear-gradient(135deg, ${accent}44 0%, rgba(255, 255, 255, 0.14) 100%)`
            : isHovered
            ? 'linear-gradient(135deg, rgba(255, 255, 255, 0.26) 0%, rgba(255, 255, 255, 0.08) 100%)'
            : 'transparent',
          boxShadow: item.active
            ? `inset 0 1px 1px rgba(255, 255, 255, 0.45), 0 0 16px ${accent}33`
            : isHovered
            ? 'inset 0 1px 1px rgba(255, 255, 255, 0.4)'
            : 'none',
          color: item.active ? '#ffffff' : isHovered ? '#ffffff' : 'rgba(255, 255, 255, 0.85)',
          transition:
            'width 0.12s ease-out, height 0.12s ease-out, background 0.18s, box-shadow 0.18s, color 0.18s, transform 0.1s',
        }}
      >
        {item.icon}
      </button>

      {/* Active indicator dot */}
      <span
        className="pointer-events-none absolute bottom-0.5 h-1 w-1 rounded-full transition-opacity duration-200"
        style={{
          opacity: item.active ? 1 : 0,
          backgroundColor: accent,
          boxShadow: `0 0 8px ${accent}`,
        }}
      />
    </div>
  );
}

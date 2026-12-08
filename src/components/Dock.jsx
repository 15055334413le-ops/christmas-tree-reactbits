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
  const [dockGlow, setDockGlow] = useState({ x: 0, y: 0, active: false });
  const navRef = useRef(null);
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
        ref={navRef}
        aria-label="Controls Dock"
        onMouseMove={(e) => {
          if (isTouch) return;
          const r = navRef.current?.getBoundingClientRect();
          if (!r) return;
          setDockGlow({ x: e.clientX - r.left, y: e.clientY - r.top, active: true });
        }}
        onMouseLeave={() => setDockGlow((g) => ({ ...g, active: false }))}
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
        {/* Clipped inner cursor spotlight (never bleeds outside Dock capsule) */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 overflow-hidden rounded-full transition-opacity duration-250"
          style={{ opacity: dockGlow.active ? 1 : 0 }}
        >
          <div
            className="h-full w-full"
            style={{
              background: `radial-gradient(155px circle at ${dockGlow.x}px ${dockGlow.y}px, rgba(255, 250, 235, 0.22) 0%, rgba(186, 230, 253, 0.08) 48%, transparent 74%)`,
            }}
          />
        </div>

        {/* Thin Frosted Snow Cap & Festive Holly Accent along the top edge */}
        <svg
          aria-hidden
          viewBox="0 0 420 18"
          preserveAspectRatio="none"
          className="pointer-events-none absolute -top-[5px] left-5 right-5 h-[14px] w-[calc(100%-2.5rem)]"
          style={{ filter: 'drop-shadow(0 2px 4px rgba(200, 230, 255, 0.35))' }}
        >
          <defs>
            <linearGradient id="dockSnowGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#ffffff" stopOpacity="0.92" />
              <stop offset="65%" stopColor="#e2f0ff" stopOpacity="0.72" />
              <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.15" />
            </linearGradient>
          </defs>
          {/* Undulating thin snow drift covering the top rim */}
          <path
            d="M 2 7 Q 24 1 52 5 T 108 4 Q 142 0 178 5 T 242 3 Q 278 0 315 5 T 372 4 Q 396 1 418 7 Q 408 11 392 9 Q 375 13 356 8 Q 332 10 310 12 Q 288 8 265 10 Q 238 14 215 8 Q 186 11 160 12 Q 134 8 108 11 Q 82 13 58 8 Q 32 11 14 9 Z"
            fill="url(#dockSnowGrad)"
          />
          {/* Subtle ice-crystal glints */}
          <circle cx="96" cy="4.5" r="1.1" fill="#ffffff" opacity="0.95" />
          <circle cx="226" cy="3.8" r="1.2" fill="#ffffff" opacity="0.9" />
          <circle cx="334" cy="4.8" r="1.0" fill="#ffffff" opacity="0.88" />
        </svg>

        {/* Left Tiny Holly Leaf & Berries Sprig */}
        <svg
          aria-hidden
          width="24"
          height="16"
          viewBox="0 0 24 16"
          className="pointer-events-none absolute -top-2 left-4"
        >
          <path d="M 10 9 Q 4 4 2 9 Q 6 12 10 9 Z" fill="#10b981" opacity="0.9" />
          <path d="M 12 8 Q 18 2 21 7 Q 16 11 12 8 Z" fill="#059669" opacity="0.9" />
          <circle cx="9.5" cy="9.5" r="2.1" fill="#e11d48" />
          <circle cx="13" cy="9.2" r="2.1" fill="#be123c" />
          <circle cx="11.2" cy="7.2" r="1.9" fill="#fb7185" />
        </svg>

        {/* Right Tiny Golden Snowflake Sparkle */}
        <svg
          aria-hidden
          width="16"
          height="16"
          viewBox="0 0 16 16"
          className="pointer-events-none absolute -top-2 right-5 opacity-90"
        >
          <path
            d="M8 1 L9.2 6.5 L15 8 L9.2 9.5 L8 15 L6.8 9.5 L1 8 L6.8 6.5 Z"
            fill="#fef08a"
          />
        </svg>

        {/* Top-Right Corner Frozen Frost & Ice Crystals */}
        <div
          aria-hidden
          className="pointer-events-none absolute right-0 top-0 h-11 w-24 overflow-hidden rounded-tr-full"
          style={{
            background:
              'radial-gradient(ellipse at 92% 10%, rgba(224, 242, 254, 0.42) 0%, rgba(186, 230, 253, 0.16) 45%, transparent 78%)',
          }}
        >
          <svg
            viewBox="0 0 96 44"
            fill="none"
            className="h-full w-full opacity-85"
          >
            {/* Crystalline frost-fern tendrils */}
            <path
              d="M 94 4 Q 76 10 62 20 M 82 8 L 76 18 M 72 14 L 62 12 M 88 12 Q 80 22 72 30 M 84 18 L 91 24 M 78 24 L 68 25"
              stroke="#e0f2fe"
              strokeWidth="1"
              strokeLinecap="round"
              opacity="0.72"
            />
            {/* Tiny icicle spikes */}
            <path
              d="M 52 2 L 54 9 L 56 2 M 66 2 L 69 12 L 71 3 M 80 4 L 82 11 L 85 5"
              fill="rgba(224, 242, 254, 0.52)"
            />
            <circle cx="76" cy="11" r="1.1" fill="#ffffff" opacity="0.9" />
            <circle cx="86" cy="19" r="0.9" fill="#ffffff" opacity="0.8" />
          </svg>
        </div>

        {/* Bottom-Left Corner Frozen Frost & Ice Crystals */}
        <div
          aria-hidden
          className="pointer-events-none absolute bottom-0 left-0 h-11 w-24 overflow-hidden rounded-bl-full"
          style={{
            background:
              'radial-gradient(ellipse at 8% 90%, rgba(224, 242, 254, 0.42) 0%, rgba(186, 230, 253, 0.16) 45%, transparent 78%)',
          }}
        >
          <svg
            viewBox="0 0 96 44"
            fill="none"
            className="h-full w-full opacity-85"
          >
            {/* Crystalline frost-fern tendrils */}
            <path
              d="M 2 40 Q 20 34 34 24 M 14 36 L 20 26 M 24 30 L 34 32 M 8 32 Q 16 22 24 14 M 12 26 L 5 20 M 18 20 L 28 19"
              stroke="#e0f2fe"
              strokeWidth="1"
              strokeLinecap="round"
              opacity="0.72"
            />
            {/* Frosted crystalline shards along lower-left curve */}
            <path
              d="M 4 38 L 16 33 L 10 42 Z M 18 42 L 28 36 L 26 43 Z"
              fill="rgba(224, 242, 254, 0.35)"
            />
            <circle cx="20" cy="33" r="1.1" fill="#ffffff" opacity="0.9" />
            <circle cx="10" cy="25" r="0.9" fill="#ffffff" opacity="0.8" />
          </svg>
        </div>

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

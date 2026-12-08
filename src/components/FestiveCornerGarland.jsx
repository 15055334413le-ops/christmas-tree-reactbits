/**
 * Rich Festive Corner Garlands:
 * Draped evergreen pine boughs, holly berries, hanging glass baubles, and twinkling fairy bulbs
 * tucked cleanly into the top-left and top-right corners.
 */
export default function FestiveCornerGarland({ accentColor = '#f5c451', beatPulse = 0 }) {
  const bulbs = [
    { x: 22, y: 20, c: accentColor },
    { x: 64, y: 34, c: '#ffebb3' },
    { x: 112, y: 40, c: '#10b981' },
    { x: 162, y: 36, c: '#fb7185' },
    { x: 210, y: 24, c: accentColor },
    { x: 256, y: 12, c: '#ffebb3' },
  ];

  const hangingOrnaments = [
    { x: 46, y: 29, len: 24, r: 7, c: '#9e1b32' },
    { x: 138, y: 39, len: 30, r: 8, c: accentColor },
    { x: 234, y: 18, len: 20, r: 6, c: '#10b981' },
  ];

  const renderCorner = (mirrored) => (
    <svg
      viewBox="0 0 290 92"
      fill="none"
      className={`pointer-events-none fixed top-0 z-20 h-auto w-36 opacity-85 sm:w-[290px] sm:opacity-90 ${
        mirrored ? 'right-0 -scale-x-100' : 'left-0'
      }`}
    >
      {/* Layered evergreen pine swag */}
      <path
        d="M -6 6 Q 135 66 284 6"
        stroke="rgba(22, 101, 68, 0.55)"
        strokeWidth="9"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="M -6 6 Q 135 66 284 6"
        stroke="rgba(52, 211, 153, 0.25)"
        strokeWidth="3"
        strokeDasharray="3 6"
        strokeLinecap="round"
        fill="none"
      />
      {/* Holly berry clusters */}
      {[
        { x: 88, y: 38 },
        { x: 188, y: 31 },
      ].map((h, i) => (
        <g key={`holly-${i}`}>
          <circle cx={h.x - 3} cy={h.y} r="2.6" fill="#e11d48" />
          <circle cx={h.x + 3} cy={h.y + 1} r="2.6" fill="#be123c" />
          <circle cx={h.x} cy={h.y - 3} r="2.4" fill="#fb7185" />
        </g>
      ))}

      {/* Hanging glass ornaments */}
      {hangingOrnaments.map((o, idx) => (
        <g key={`orn-${idx}`}>
          <line
            x1={o.x}
            y1={o.y}
            x2={o.x}
            y2={o.y + o.len}
            stroke="rgba(255,255,255,0.3)"
            strokeWidth="1"
          />
          <circle
            cx={o.x}
            cy={o.y + o.len + o.r}
            r={o.r}
            fill={o.c}
            opacity="0.88"
          />
          <circle
            cx={o.x - o.r * 0.3}
            cy={o.y + o.len + o.r * 0.7}
            r={o.r * 0.28}
            fill="#ffffff"
            opacity="0.7"
          />
        </g>
      ))}

      {/* Twinkling fairy bulbs */}
      {bulbs.map((b, idx) => {
        const active = (beatPulse + idx) % 2 === 0;
        return (
          <g key={idx}>
            <circle
              cx={b.x}
              cy={b.y}
              r={active ? 8 : 5}
              fill={b.c}
              opacity={active ? 0.32 : 0.14}
            />
            <circle
              cx={b.x}
              cy={b.y}
              r="2.4"
              fill={b.c}
              opacity={active ? 0.98 : 0.65}
            />
          </g>
        );
      })}
    </svg>
  );

  return (
    <>
      {renderCorner(false)}
      {renderCorner(true)}
    </>
  );
}

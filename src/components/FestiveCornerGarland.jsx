/**
 * Delicate draped fairy-light & holly-accent garland tucked into the top corners,
 * leaving the center viewport 100% open for the Christmas tree.
 */
export default function FestiveCornerGarland({ accentColor = '#f5c451', beatPulse = 0 }) {
  const bulbs = [
    { x: 24, y: 18, c: accentColor },
    { x: 68, y: 31, c: '#ffebb3' },
    { x: 118, y: 36, c: '#10b981' },
    { x: 170, y: 31, c: '#fb7185' },
    { x: 222, y: 18, c: accentColor },
  ];

  const renderCorner = (mirrored) => (
    <svg
      width="250"
      height="58"
      viewBox="0 0 250 58"
      fill="none"
      className={`pointer-events-none fixed top-0 z-20 opacity-80 ${
        mirrored ? 'right-0 -scale-x-100' : 'left-0'
      }`}
    >
      <path
        d="M -4 4 Q 120 56 248 6"
        stroke="rgba(255,255,255,0.16)"
        strokeWidth="1.1"
        fill="none"
      />
      {bulbs.map((b, idx) => {
        const active = (beatPulse + idx) % 2 === 0;
        return (
          <g key={idx}>
            <circle
              cx={b.x}
              cy={b.y}
              r={active ? 6.5 : 4.5}
              fill={b.c}
              opacity={active ? 0.28 : 0.14}
            />
            <circle
              cx={b.x}
              cy={b.y}
              r="2.2"
              fill={b.c}
              opacity={active ? 0.95 : 0.65}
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

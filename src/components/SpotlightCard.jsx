import { useRef, useState } from 'react';

/**
 * React Bits-inspired SpotlightCard + subtle TiltedCard micro-interaction.
 * Tracks pointer position to illuminate a radial spotlight glow and subtle 3D tilt.
 */
export default function SpotlightCard({
  children,
  className = '',
  spotlightColor = 'rgba(110, 231, 183, 0.16)',
  tilt = false,
  style = {},
}) {
  const ref = useRef(null);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [opacity, setOpacity] = useState(0);
  const [transform, setTransform] = useState('perspective(900px) rotateX(0deg) rotateY(0deg)');

  const handleMouseMove = (e) => {
    const el = ref.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    setPos({ x, y });

    if (tilt) {
      const rx = ((y - rect.height / 2) / rect.height) * -6;
      const ry = ((x - rect.width / 2) / rect.width) * 6;
      setTransform(`perspective(900px) rotateX(${rx.toFixed(2)}deg) rotateY(${ry.toFixed(2)}deg)`);
    }
  };

  return (
    <div
      ref={ref}
      onMouseMove={handleMouseMove}
      onMouseEnter={() => setOpacity(1)}
      onMouseLeave={() => {
        setOpacity(0);
        if (tilt) setTransform('perspective(900px) rotateX(0deg) rotateY(0deg)');
      }}
      className={`glass-panel relative overflow-hidden rounded-2xl transition-transform duration-200 ease-out ${className}`}
      style={{
        transform,
        ...style,
      }}
    >
      <div
        aria-hidden
        style={{
          pointerEvents: 'none',
          position: 'absolute',
          inset: 0,
          opacity,
          transition: 'opacity 320ms ease',
          background: `radial-gradient(360px circle at ${pos.x}px ${pos.y}px, ${spotlightColor}, transparent 65%)`,
          zIndex: 0,
        }}
      />
      <div style={{ position: 'relative', zIndex: 1 }}>{children}</div>
    </div>
  );
}

import { useEffect, useRef } from 'react';

/**
 * Custom Kinetic Liquid Glass Cursor:
 * - Dual-ring cursor with spring-damped outer ring
 * - Expands & snaps gently when hovering interactive buttons/elements
 * - Emits fine stardust trail particles when moving quickly (desktop only)
 */
export default function CustomCursor({ accentColor = '#f5c451' }) {
  const outerRef = useRef(null);
  const innerRef = useRef(null);
  const canvasRef = useRef(null);
  const colorRef = useRef(accentColor);
  colorRef.current = accentColor;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(pointer: coarse)').matches) return;

    document.body.style.cursor = 'none';

    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const resize = () => {
      if (!canvas || !ctx) return;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const pos = { x: -100, y: -100, ox: -100, oy: -100, lastX: -100, lastY: -100 };
    let isInteractive = false;
    let isPressed = false;
    const dust = [];

    const onMove = (e) => {
      pos.x = e.clientX;
      pos.y = e.clientY;
      const target = e.target;
      isInteractive = Boolean(
        target && target.closest && target.closest('button, a, input, [role="button"]')
      );

      if (pos.lastX > 0) {
        const speed = Math.hypot(pos.x - pos.lastX, pos.y - pos.lastY);
        if (speed > 7) {
          dust.push({
            x: pos.x + (Math.random() - 0.5) * 6,
            y: pos.y + (Math.random() - 0.5) * 6,
            vx: (Math.random() - 0.5) * 0.6,
            vy: (Math.random() - 0.5) * 0.6 + 0.25,
            life: 1,
            size: 1.1 + Math.random() * 1.4,
            color: colorRef.current,
          });
        }
      }
      pos.lastX = pos.x;
      pos.lastY = pos.y;
    };

    const onDown = () => {
      isPressed = true;
    };
    const onUp = () => {
      isPressed = false;
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onDown);
    window.addEventListener('pointerup', onUp);

    let raf = 0;
    const loop = () => {
      pos.ox += (pos.x - pos.ox) * 0.18;
      pos.oy += (pos.y - pos.oy) * 0.18;

      if (innerRef.current) {
        innerRef.current.style.transform = `translate3d(${pos.x - 3}px, ${pos.y - 3}px, 0) scale(${
          isPressed ? 0.7 : 1
        })`;
      }
      if (outerRef.current) {
        const scale = isPressed ? 0.8 : isInteractive ? 1.55 : 1;
        outerRef.current.style.transform = `translate3d(${pos.ox - 16}px, ${pos.oy - 16}px, 0) scale(${scale})`;
        outerRef.current.style.borderColor = isInteractive
          ? colorRef.current
          : 'rgba(255, 255, 255, 0.38)';
        outerRef.current.style.backgroundColor = isInteractive
          ? `${colorRef.current}18`
          : 'rgba(255, 255, 255, 0.03)';
      }

      if (ctx) {
        ctx.clearRect(0, 0, window.innerWidth, window.innerHeight);
        for (let i = dust.length - 1; i >= 0; i--) {
          const p = dust[i];
          p.x += p.vx;
          p.y += p.vy;
          p.life -= 0.04;
          if (p.life <= 0) {
            dust.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = p.life * 0.8;
          ctx.fillStyle = p.color;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.globalAlpha = 1;
      }

      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);

    return () => {
      document.body.style.cursor = '';
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointerup', onUp);
    };
  }, []);

  if (typeof window !== 'undefined' && window.matchMedia('(pointer: coarse)').matches) {
    return null;
  }

  return (
    <>
      <canvas
        ref={canvasRef}
        className="pointer-events-none fixed inset-0 z-[70] h-full w-full"
      />
      <div
        ref={outerRef}
        className="pointer-events-none fixed left-0 top-0 z-[71] h-8 w-8 rounded-full border backdrop-blur-[2px] transition-[border-color,background-color] duration-150"
        style={{
          boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.35)',
        }}
      />
      <div
        ref={innerRef}
        className="pointer-events-none fixed left-0 top-0 z-[72] h-1.5 w-1.5 rounded-full bg-white"
        style={{
          boxShadow: `0 0 10px ${accentColor}`,
        }}
      />
    </>
  );
}

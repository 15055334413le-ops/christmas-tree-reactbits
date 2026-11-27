import { useEffect, useRef } from 'react';

/**
 * React Bits-inspired Volumetric LightRays WebGL/Canvas background.
 * Renders soft god-rays descending from the upper sky behind the tree,
 * subtly reacting to cursor horizontal position.
 */
export default function LightRays({
  raysColor = '#f5c451',
  secondaryColor = '#34d399',
  opacity = 0.34,
}) {
  const canvasRef = useRef(null);
  const mouseRef = useRef({ x: 0.5, targetX: 0.5 });
  const propsRef = useRef({ raysColor, secondaryColor, opacity });
  propsRef.current = { raysColor, secondaryColor, opacity };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const onMove = (e) => {
      mouseRef.current.targetX = e.clientX / window.innerWidth;
    };
    window.addEventListener('pointermove', onMove);

    const rays = Array.from({ length: 14 }, (_, i) => ({
      offset: (i / 14 - 0.5) * 1.15,
      width: 45 + (i % 4) * 32,
      speed: 0.35 + (i % 5) * 0.14,
      phase: i * 1.1,
      useSecondary: i % 3 === 0,
    }));

    let raf = 0;
    const render = (now) => {
      const t = now * 0.001;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const { raysColor: c1, secondaryColor: c2, opacity: op } = propsRef.current;

      mouseRef.current.x += (mouseRef.current.targetX - mouseRef.current.x) * 0.04;
      const originX = w * (0.5 + (mouseRef.current.x - 0.5) * 0.16);
      const originY = -h * 0.12;

      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      for (let i = 0; i < rays.length; i++) {
        const ray = rays[i];
        const sway = Math.sin(t * ray.speed + ray.phase) * 0.08;
        const spreadAngle = ray.offset + sway;
        const targetX = originX + Math.sin(spreadAngle) * h * 1.25;
        const targetY = h * 1.05;

        const halfW = ray.width * (0.85 + 0.25 * Math.sin(t * 0.7 + ray.phase));
        const col = ray.useSecondary ? c2 : c1;
        const pulse = 0.55 + 0.45 * Math.sin(t * 0.9 + ray.phase);

        const grad = ctx.createLinearGradient(originX, originY, targetX, targetY);
        grad.addColorStop(0, `${col}55`);
        grad.addColorStop(0.45, `${col}22`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.globalAlpha = op * pulse;
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.moveTo(originX - 18, originY);
        ctx.lineTo(originX + 18, originY);
        ctx.lineTo(targetX + halfW, targetY);
        ctx.lineTo(targetX - halfW, targetY);
        ctx.closePath();
        ctx.fill();
      }

      ctx.restore();
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 h-full w-full"
    />
  );
}

import { useEffect, useRef, useState } from 'react';
import { playChime, playGlassWipe, playWaterDrop } from '../utils/soundEngine';

/**
 * Steamy Winter Glass Window Scene (plays right after the envelope exits):
 * - Covers the viewport with a realistic frosted/condensation glass window pane
 * - Automatically wipes out "To {herName}" using destination-out (100% crystal-clear transparent)
 * - Spawns optical condensation water droplets along the lower edges of wiped strokes that trickle down
 * - Also allows the user to wipe extra clear areas with mouse/touch, then fades cleanly into the 3D tree
 */
export default function FoggedWindowScene({ active, herName = '你', onComplete }) {
  const fogCanvasRef = useRef(null);
  const dropCanvasRef = useRef(null);
  const [fadingOut, setFadingOut] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) {
      setFadingOut(false);
      return;
    }

    const fogCanvas = fogCanvasRef.current;
    const dropCanvas = dropCanvasRef.current;
    if (!fogCanvas || !dropCanvas) return;

    const fogCtx = fogCanvas.getContext('2d');
    const dropCtx = dropCanvas.getContext('2d');
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    const w = window.innerWidth;
    const h = window.innerHeight;
    fogCanvas.width = w * dpr;
    fogCanvas.height = h * dpr;
    dropCanvas.width = w * dpr;
    dropCanvas.height = h * dpr;
    fogCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
    dropCtx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // 1. Paint realistic winter condensation / frosted glass layer
    const paintFogLayer = () => {
      fogCtx.globalCompositeOperation = 'source-over';
      const baseGrad = fogCtx.createRadialGradient(w * 0.5, h * 0.45, 40, w * 0.5, h * 0.5, Math.max(w, h) * 0.8);
      baseGrad.addColorStop(0, 'rgba(215, 228, 242, 0.74)');
      baseGrad.addColorStop(0.65, 'rgba(195, 212, 232, 0.84)');
      baseGrad.addColorStop(1, 'rgba(170, 192, 218, 0.92)');
      fogCtx.fillStyle = baseGrad;
      fogCtx.fillRect(0, 0, w, h);

      // Soft organic mist clouds
      for (let i = 0; i < 42; i++) {
        const mx = Math.random() * w;
        const my = Math.random() * h;
        const mr = 70 + Math.random() * 170;
        const g = fogCtx.createRadialGradient(mx, my, 0, mx, my, mr);
        g.addColorStop(0, 'rgba(240, 248, 255, 0.14)');
        g.addColorStop(1, 'rgba(240, 248, 255, 0)');
        fogCtx.fillStyle = g;
        fogCtx.beginPath();
        fogCtx.arc(mx, my, mr, 0, Math.PI * 2);
        fogCtx.fill();
      }

      // Fine micro-condensation grain across the glass
      fogCtx.fillStyle = 'rgba(255, 255, 255, 0.22)';
      for (let i = 0; i < 900; i++) {
        fogCtx.beginPath();
        fogCtx.arc(Math.random() * w, Math.random() * h, 0.6 + Math.random() * 1.3, 0, Math.PI * 2);
        fogCtx.fill();
      }
    };
    paintFogLayer();

    // 2. Sample ordered left-to-right wipe path for "To {herName}"
    const labelText = `To ${herName || '你'}`;
    const isNarrow = w < 640;
    const fontSize = Math.min(isNarrow ? 64 : 108, Math.floor((w * 0.78) / Math.max(3.5, labelText.length * 0.68)));

    const off = document.createElement('canvas');
    const offCtx = off.getContext('2d');
    const font = `italic 600 ${fontSize}px "Instrument Serif", "Space Grotesk", "PingFang SC", "Microsoft YaHei", serif`;
    offCtx.font = font;
    const tw = Math.ceil(offCtx.measureText(labelText).width + 60);
    const th = Math.ceil(fontSize * 1.7);
    off.width = Math.max(1, tw);
    off.height = Math.max(1, th);

    offCtx.font = font;
    offCtx.fillStyle = '#ffffff';
    offCtx.textAlign = 'center';
    offCtx.textBaseline = 'middle';
    offCtx.fillText(labelText, tw / 2, th / 2);

    const imgData = offCtx.getImageData(0, 0, tw, th).data;
    const step = isNarrow ? 4 : 5;
    const wipePoints = [];
    const lowerEdgeCandidates = [];

    for (let x = 0; x < tw; x += step) {
      let lowestYInCol = -1;
      for (let y = 0; y < th; y += step) {
        if (imgData[(y * tw + x) * 4 + 3] > 110) {
          const sx = w * 0.5 + (x - tw / 2);
          const sy = h * 0.48 + (y - th / 2);
          wipePoints.push({ x: sx, y: sy });
          lowestYInCol = sy;
        }
      }
      if (lowestYInCol > 0 && Math.random() < 0.34) {
        lowerEdgeCandidates.push({
          x: w * 0.5 + (x - tw / 2),
          y: lowestYInCol + (isNarrow ? 6 : 9),
        });
      }
    }

    // Active water droplets along the lower edges of wiped strokes
    const droplets = [];
    const spawnDroplet = (x, y, canTrickle = true) => {
      const r = 2.0 + Math.random() * 3.4;
      droplets.push({
        x: x + (Math.random() - 0.5) * 4,
        y: y + Math.random() * 3,
        r,
        vy: canTrickle && r > 3.6 ? 0.18 + Math.random() * 0.35 : 0.02 + Math.random() * 0.05,
        maxDrop: 24 + Math.random() * 95,
        traveled: 0,
        alpha: 0,
      });
    };

    const eraseFogCircle = (cx, cy, radius) => {
      fogCtx.save();
      fogCtx.globalCompositeOperation = 'destination-out';
      const g = fogCtx.createRadialGradient(cx, cy, radius * 0.35, cx, cy, radius);
      g.addColorStop(0, 'rgba(0,0,0,1)');
      g.addColorStop(0.75, 'rgba(0,0,0,0.92)');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      fogCtx.fillStyle = g;
      fogCtx.beginPath();
      fogCtx.arc(cx, cy, radius, 0, Math.PI * 2);
      fogCtx.fill();
      fogCtx.restore();
    };

    // Allow user to also wipe the fogged glass manually
    let userWiping = false;
    const onDown = (e) => {
      userWiping = true;
      eraseFogCircle(e.clientX, e.clientY, 24);
      spawnDroplet(e.clientX, e.clientY + 20, true);
    };
    const onMove = (e) => {
      if (!userWiping) return;
      eraseFogCircle(e.clientX, e.clientY, 22);
      if (Math.random() < 0.25) {
        spawnDroplet(e.clientX, e.clientY + 18, true);
      }
    };
    const onUp = () => {
      userWiping = false;
    };

    dropCanvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);

    let wipeCursor = 0;
    let edgeCursor = 0;
    const brushRadius = isNarrow ? 9.5 : 13.5;
    const startTime = performance.now();
    let fadeTriggered = false;
    let doneTriggered = false;
    let raf = 0;

    playChime(3, 0.08);
    setTimeout(() => playGlassWipe(2.1), 280);
    setTimeout(() => playWaterDrop(), 1650);
    setTimeout(() => playWaterDrop(), 2450);

    const drawDroplet = (d) => {
      dropCtx.save();
      dropCtx.globalAlpha = d.alpha;

      // Subtle dark refraction shadow beneath the water bead
      dropCtx.fillStyle = 'rgba(10, 18, 30, 0.34)';
      dropCtx.beginPath();
      dropCtx.ellipse(d.x + 0.8, d.y + 1.6, d.r * 0.95, d.r * 1.18, 0, 0, Math.PI * 2);
      dropCtx.fill();

      // Translucent glass-like droplet body
      const bodyGrad = dropCtx.createRadialGradient(
        d.x - d.r * 0.3,
        d.y - d.r * 0.35,
        d.r * 0.1,
        d.x,
        d.y,
        d.r * 1.25
      );
      bodyGrad.addColorStop(0, 'rgba(255, 255, 255, 0.72)');
      bodyGrad.addColorStop(0.55, 'rgba(220, 238, 255, 0.28)');
      bodyGrad.addColorStop(1, 'rgba(165, 200, 235, 0.55)');
      dropCtx.fillStyle = bodyGrad;
      dropCtx.beginPath();
      dropCtx.ellipse(d.x, d.y, d.r * 0.9, d.r * 1.15, 0, 0, Math.PI * 2);
      dropCtx.fill();

      // Crisp top-left specular glint
      dropCtx.fillStyle = 'rgba(255, 255, 255, 0.95)';
      dropCtx.beginPath();
      dropCtx.arc(d.x - d.r * 0.28, d.y - d.r * 0.38, Math.max(0.8, d.r * 0.24), 0, Math.PI * 2);
      dropCtx.fill();

      dropCtx.restore();
    };

    const render = (now) => {
      const elapsed = (now - startTime) / 1000;

      // Progressive wipe of "To {herName}" over 0.3s -> 2.65s
      if (elapsed > 0.3 && wipeCursor < wipePoints.length) {
        const p = Math.min(1, (elapsed - 0.3) / 2.35);
        const targetIdx = Math.floor(p * wipePoints.length);
        while (wipeCursor < targetIdx) {
          const pt = wipePoints[wipeCursor];
          eraseFogCircle(pt.x, pt.y, brushRadius);
          wipeCursor++;
        }

        // Spawn condensation droplets along the lower edges as strokes pass
        const targetEdge = Math.floor(p * lowerEdgeCandidates.length);
        while (edgeCursor < targetEdge) {
          const ep = lowerEdgeCandidates[edgeCursor];
          spawnDroplet(ep.x, ep.y, true);
          edgeCursor++;
        }
      }

      // Render & animate trickling water droplets
      dropCtx.clearRect(0, 0, w, h);
      for (let i = 0; i < droplets.length; i++) {
        const d = droplets[i];
        d.alpha = Math.min(0.95, d.alpha + 0.06);
        if (d.traveled < d.maxDrop) {
          d.y += d.vy;
          d.traveled += d.vy;
          // Heavy trickling droplets carve a thin clear water track through the fog
          if (d.vy > 0.12) {
            eraseFogCircle(d.x, d.y - d.r * 0.5, d.r * 0.85);
          }
        }
        drawDroplet(d);
      }

      // Fade out window gracefully after 4.6s to unveil the full 3D Christmas tree
      if (elapsed > 4.6 && !fadeTriggered) {
        fadeTriggered = true;
        setFadingOut(true);
      }
      if (elapsed > 5.5 && !doneTriggered) {
        doneTriggered = true;
        onCompleteRef.current?.();
        return;
      }

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      dropCanvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [active, herName]);

  if (!active) return null;

  return (
    <div
      className="fixed inset-0 z-45 transition-all duration-1000 ease-out"
      style={{
        opacity: fadingOut ? 0 : 1,
        transform: fadingOut ? 'scale(1.04)' : 'scale(1)',
        pointerEvents: fadingOut ? 'none' : 'auto',
      }}
    >
      {/* Frosted condensation glass canvas (wiped regions are 100% transparent) */}
      <canvas ref={fogCanvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />

      {/* Crisp water droplets canvas + interactive manual wipe surface */}
      <canvas
        ref={dropCanvasRef}
        className="absolute inset-0 h-full w-full cursor-pointer touch-none"
      />

      {/* Subtle wooden/metallic winter window sash frame around viewport edges */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 border-[10px] border-white/10 shadow-[inset_0_0_80px_rgba(0,0,0,0.55)]"
      />
    </div>
  );
}

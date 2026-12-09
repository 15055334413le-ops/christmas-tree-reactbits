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
  const [entered, setEntered] = useState(false);
  const [fadingOut, setFadingOut] = useState(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  useEffect(() => {
    if (!active) {
      setEntered(false);
      setFadingOut(false);
      return;
    }

    // Gently fade & settle the glass window over the glowing 3D Christmas tree
    const enterRaf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setEntered(true));
    });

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

    // 1. Paint realistic translucent winter night condensation (clearly shows glowing tree outside)
    const paintFogLayer = () => {
      fogCtx.globalCompositeOperation = 'source-over';
      fogCtx.clearRect(0, 0, w, h);

      // Subtle cool-frost radial condensation over the dimmed night glass
      const baseGrad = fogCtx.createRadialGradient(
        w * 0.5,
        h * 0.48,
        Math.min(w, h) * 0.08,
        w * 0.5,
        h * 0.5,
        Math.max(w, h) * 0.72
      );
      baseGrad.addColorStop(0, 'rgba(205, 224, 246, 0.42)');
      baseGrad.addColorStop(0.55, 'rgba(188, 212, 240, 0.52)');
      baseGrad.addColorStop(0.85, 'rgba(168, 196, 228, 0.62)');
      baseGrad.addColorStop(1, 'rgba(150, 180, 216, 0.70)');
      fogCtx.fillStyle = baseGrad;
      fogCtx.fillRect(0, 0, w, h);

      // Soft organic breath-mist patches (delicate, never opaque)
      for (let i = 0; i < 34; i++) {
        const mx = Math.random() * w;
        const my = Math.random() * h;
        const mr = 80 + Math.random() * 190;
        const g = fogCtx.createRadialGradient(mx, my, 0, mx, my, mr);
        g.addColorStop(0, 'rgba(232, 244, 255, 0.065)');
        g.addColorStop(1, 'rgba(232, 244, 255, 0)');
        fogCtx.fillStyle = g;
        fogCtx.beginPath();
        fogCtx.arc(mx, my, mr, 0, Math.PI * 2);
        fogCtx.fill();
      }

      // Cold frosted corner rime (heavier condensation in window corners)
      const corners = [
        [0, 0],
        [w, 0],
        [0, h],
        [w, h],
      ];
      corners.forEach(([cx, cy]) => {
        const cg = fogCtx.createRadialGradient(cx, cy, 0, cx, cy, Math.min(w, h) * 0.42);
        cg.addColorStop(0, 'rgba(220, 238, 255, 0.26)');
        cg.addColorStop(0.5, 'rgba(200, 222, 248, 0.09)');
        cg.addColorStop(1, 'rgba(200, 222, 248, 0)');
        fogCtx.fillStyle = cg;
        fogCtx.beginPath();
        fogCtx.arc(cx, cy, Math.min(w, h) * 0.42, 0, Math.PI * 2);
        fogCtx.fill();
      });

      // Subtle diagonal glass specular sheen
      fogCtx.save();
      const sheen = fogCtx.createLinearGradient(0, 0, w, h);
      sheen.addColorStop(0.18, 'rgba(255, 255, 255, 0)');
      sheen.addColorStop(0.32, 'rgba(255, 255, 255, 0.055)');
      sheen.addColorStop(0.42, 'rgba(255, 255, 255, 0)');
      sheen.addColorStop(0.68, 'rgba(255, 255, 255, 0)');
      sheen.addColorStop(0.76, 'rgba(255, 255, 255, 0.035)');
      sheen.addColorStop(0.84, 'rgba(255, 255, 255, 0)');
      fogCtx.fillStyle = sheen;
      fogCtx.fillRect(0, 0, w, h);
      fogCtx.restore();

      // Fine micro-condensation mist droplets across the glass surface
      for (let i = 0; i < 1200; i++) {
        const a = 0.06 + Math.random() * 0.14;
        fogCtx.fillStyle = `rgba(240, 248, 255, ${a})`;
        fogCtx.beginPath();
        fogCtx.arc(Math.random() * w, Math.random() * h, 0.5 + Math.random() * 1.15, 0, Math.PI * 2);
        fogCtx.fill();
      }
    };
    paintFogLayer();

    // 2. Build crisp, exact text mask for "To {herName}" (no bloated circle smearing!)
    const labelText = `To ${herName || '你'}`;
    const isNarrow = w < 640;
    const fontSize = Math.min(
      isNarrow ? 64 : 112,
      Math.max(36, Math.floor((w * 0.78) / Math.max(3.2, labelText.length * 0.68)))
    );

    const off = document.createElement('canvas');
    const offCtx = off.getContext('2d');
    const font = `600 ${fontSize}px "PingFang SC", "Microsoft YaHei", "Space Grotesk", "Instrument Serif", sans-serif`;
    offCtx.font = font;
    const tw = Math.ceil(offCtx.measureText(labelText).width + 64);
    const th = Math.ceil(fontSize * 1.65);
    off.width = Math.max(1, tw);
    off.height = Math.max(1, th);

    // Slight soft shadow gives natural finger-wiped softness while keeping every stroke 100% legible
    offCtx.font = font;
    offCtx.fillStyle = '#ffffff';
    offCtx.shadowColor = '#ffffff';
    offCtx.shadowBlur = isNarrow ? 2.5 : 4;
    offCtx.textAlign = 'center';
    offCtx.textBaseline = 'middle';
    offCtx.fillText(labelText, tw / 2, th / 2);

    const textLeft = Math.round(w * 0.5 - tw / 2);
    const textTop = Math.round(h * 0.48 - th / 2);

    // Sample lower edges of actual strokes for condensation water droplets
    const imgData = offCtx.getImageData(0, 0, tw, th).data;
    const step = isNarrow ? 4 : 5;
    const lowerEdgeCandidates = [];
    for (let x = 0; x < tw; x += step) {
      let lowestYInCol = -1;
      for (let y = 0; y < th; y += step) {
        if (imgData[(y * tw + x) * 4 + 3] > 140) {
          lowestYInCol = y;
        }
      }
      if (lowestYInCol > 0 && Math.random() < 0.36) {
        lowerEdgeCandidates.push({
          localX: x,
          x: textLeft + x,
          y: textTop + lowestYInCol + (isNarrow ? 3 : 4),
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

    let prevRevealX = 0;
    let edgeCursor = 0;
    const startTime = performance.now();
    let fadeTriggered = false;
    let doneTriggered = false;
    let raf = 0;

    playChime(3, 0.08);
    const tWipe = setTimeout(() => playGlassWipe(2.2), 1050);
    const tDrop1 = setTimeout(() => playWaterDrop(), 2350);
    const tDrop2 = setTimeout(() => playWaterDrop(), 3150);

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

      // Progressive left-to-right exact text-mask wipe of "To {herName}" (1.05s -> 3.45s)
      let currentRevealX = prevRevealX;
      if (elapsed > 1.05 && prevRevealX < tw) {
        const p = Math.min(1, (elapsed - 1.05) / 2.4);
        currentRevealX = Math.ceil(p * tw);
        const stripW = currentRevealX - prevRevealX;
        if (stripW > 0) {
          fogCtx.save();
          fogCtx.globalCompositeOperation = 'destination-out';
          // Stamp the exact crisp text mask slice so wiped strokes are 100% transparent and legible
          fogCtx.drawImage(
            off,
            prevRevealX,
            0,
            stripW,
            th,
            textLeft + prevRevealX,
            textTop,
            stripW,
            th
          );
          fogCtx.restore();
          prevRevealX = currentRevealX;
        }

        // Spawn condensation droplets along the lower edges as the wipe sweeps past
        while (
          edgeCursor < lowerEdgeCandidates.length &&
          lowerEdgeCandidates[edgeCursor].localX <= currentRevealX
        ) {
          const ep = lowerEdgeCandidates[edgeCursor];
          spawnDroplet(ep.x, ep.y, true);
          edgeCursor++;
        }
      }

      // Render subtle wet condensation rim around wiped letters + trickling water droplets
      dropCtx.clearRect(0, 0, w, h);

      if (prevRevealX > 0) {
        dropCtx.save();
        dropCtx.beginPath();
        dropCtx.rect(textLeft, textTop - 10, prevRevealX, th + 20);
        dropCtx.clip();
        dropCtx.font = font;
        dropCtx.textAlign = 'center';
        dropCtx.textBaseline = 'middle';
        dropCtx.lineWidth = isNarrow ? 1.4 : 1.9;
        dropCtx.strokeStyle = 'rgba(235, 248, 255, 0.32)';
        dropCtx.shadowColor = 'rgba(200, 230, 255, 0.25)';
        dropCtx.shadowBlur = 4;
        dropCtx.strokeText(labelText, w * 0.5, h * 0.48);
        dropCtx.restore();
      }

      for (let i = 0; i < droplets.length; i++) {
        const d = droplets[i];
        d.alpha = Math.min(0.95, d.alpha + 0.06);
        if (d.traveled < d.maxDrop) {
          d.y += d.vy;
          d.traveled += d.vy;
          // Heavy trickling droplets carve a thin clear water track through the fog
          if (d.vy > 0.12) {
            eraseFogCircle(d.x, d.y - d.r * 0.5, d.r * 0.72);
          }
        }
        drawDroplet(d);
      }

      // Fade out window & restore full background brightness smoothly after 5.15s
      if (elapsed > 5.15 && !fadeTriggered) {
        fadeTriggered = true;
        setFadingOut(true);
      }
      if (elapsed > 6.35 && !doneTriggered) {
        doneTriggered = true;
        onCompleteRef.current?.();
        return;
      }

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(enterRaf);
      cancelAnimationFrame(raf);
      clearTimeout(tWipe);
      clearTimeout(tDrop1);
      clearTimeout(tDrop2);
      dropCanvas.removeEventListener('pointerdown', onDown);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerup', onUp);
    };
  }, [active, herName]);

  if (!active) return null;

  return (
    <div
      className="fixed inset-0 z-45 transition-all duration-[1250ms]"
      style={{
        transitionTimingFunction: 'cubic-bezier(0.22, 1, 0.36, 1)',
        opacity: entered && !fadingOut ? 1 : 0,
        transform: fadingOut ? 'scale(1.18)' : entered ? 'scale(1)' : 'scale(0.96)',
        backgroundColor: 'rgba(2, 5, 12, 0.56)',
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

      {/* Delicate recessed winter window frame vignette around viewport edges */}
      <div
        aria-hidden
        className="pointer-events-none fixed inset-0 border-[6px] border-white/12 shadow-[inset_0_0_95px_rgba(6,12,24,0.48)]"
      />
    </div>
  );
}

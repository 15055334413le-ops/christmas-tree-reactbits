import { useEffect, useRef } from 'react';

function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Photorealistic Frozen Glass Frost & Thin Top Snow Cap Overlay:
 * - Sleek thin undulating snow crust resting cleanly along the top edge
 * - Dense dendritic crystalline ice needles, frost fern cracks & micro-crystal dust
 *   hugging the right/top-right edge and bottom-left corner, dissolving organically into dark glass
 */
export default function FrostedIceOverlay({
  roundedClass = 'rounded-3xl',
  snowInsetClass = 'left-4 right-4 w-[calc(100%-2rem)]',
  seed = 20261225,
  showTopSnow = true,
  intensity = 1,
}) {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const drawFrost = () => {
      const rect = canvas.getBoundingClientRect();
      const w = Math.max(1, Math.round(rect.width));
      const h = Math.max(1, Math.round(rect.height));
      const dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, w, h);

      const rand = mulberry32(seed);

      // Helper: recursive dendritic ice needle / frost fern branch
      const drawIceNeedle = (x, y, angle, length, depth, baseAlpha, lineWidth) => {
        if (length < 2.2 || depth < 0 || baseAlpha < 0.03) return;
        const ex = x + Math.cos(angle) * length;
        const ey = y + Math.sin(angle) * length;

        const g = ctx.createLinearGradient(x, y, ex, ey);
        g.addColorStop(0, `rgba(236, 247, 255, ${baseAlpha})`);
        g.addColorStop(0.65, `rgba(214, 236, 255, ${baseAlpha * 0.58})`);
        g.addColorStop(1, `rgba(195, 224, 252, 0)`);

        ctx.strokeStyle = g;
        ctx.lineWidth = lineWidth;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Sub-branches at natural hexagonal/dendritic frost angles (~38°-64°)
        if (depth > 0) {
          const branches = depth >= 2 ? 2 + Math.floor(rand() * 2) : 1 + Math.floor(rand() * 2);
          for (let b = 0; b < branches; b++) {
            const frac = 0.25 + rand() * 0.6;
            const bx = x + (ex - x) * frac;
            const by = y + (ey - y) * frac;
            const side = rand() < 0.5 ? -1 : 1;
            const bAng = angle + side * (0.58 + rand() * 0.52);
            drawIceNeedle(
              bx,
              by,
              bAng,
              length * (0.34 + rand() * 0.34),
              depth - 1,
              baseAlpha * (0.55 + rand() * 0.25),
              Math.max(0.35, lineWidth * 0.72)
            );
          }
        }
      };

      // Helper: frosted corner mist + dense needle-web + crystalline micro-dust
      const paintFrozenZone = ({
        originX,
        originY,
        radiusX,
        radiusY,
        needleCount,
        dustCount,
        angleMin,
        angleMax,
        edgePointsFn,
        mistAlpha,
      }) => {
        // 1. Soft frosty silver-ice mist base
        ctx.save();
        ctx.translate(originX, originY);
        ctx.scale(1, radiusY / Math.max(1, radiusX));
        const mist = ctx.createRadialGradient(0, 0, 0, 0, 0, radiusX);
        mist.addColorStop(0, `rgba(222, 238, 255, ${mistAlpha * intensity})`);
        mist.addColorStop(0.45, `rgba(198, 222, 248, ${mistAlpha * 0.45 * intensity})`);
        mist.addColorStop(0.78, `rgba(180, 210, 242, ${mistAlpha * 0.14 * intensity})`);
        mist.addColorStop(1, 'rgba(180, 210, 242, 0)');
        ctx.fillStyle = mist;
        ctx.beginPath();
        ctx.arc(0, 0, radiusX, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();

        // 2. Razor-thin intersecting dendritic ice needles creeping inward from the rim
        for (let i = 0; i < needleCount; i++) {
          const { px, py } = edgePointsFn();
          const ang = angleMin + rand() * (angleMax - angleMin);
          const len = (0.28 + Math.pow(rand(), 1.35) * 0.78) * Math.min(radiusX, radiusY * 1.15);
          const alpha = (0.22 + rand() * 0.46) * intensity;
          const lw = 0.42 + rand() * 0.55;
          drawIceNeedle(px, py, ang, len, rand() < 0.55 ? 2 : 1, alpha, lw);
        }

        // 3. Fine micro-crystal frost dust / ice speckles concentrated near border
        for (let i = 0; i < dustCount; i++) {
          const distFrac = Math.pow(rand(), 1.65);
          const ang = angleMin + (rand() - 0.1) * (angleMax - angleMin) * 1.15;
          const dx = originX + Math.cos(ang) * distFrac * radiusX * 1.05 + (rand() - 0.5) * 18;
          const dy = originY + Math.sin(ang) * distFrac * radiusY * 1.05 + (rand() - 0.5) * 14;
          const r = 0.35 + Math.pow(rand(), 2.0) * 0.95;
          const a = (1 - distFrac * 0.85) * (0.25 + rand() * 0.62) * intensity;
          ctx.fillStyle = rand() < 0.7 ? `rgba(242, 250, 255, ${a})` : `rgba(186, 226, 255, ${a})`;
          ctx.beginPath();
          ctx.arc(dx, dy, r, 0, Math.PI * 2);
          ctx.fill();
        }
      };

      // Zone A: Lush Right-Side & Top-Right Frozen Frost Patch (matches reference image's signature right frost)
      const rightRx = Math.min(w * 0.34, Math.max(105, h * 1.85));
      const rightRy = Math.max(h * 0.96, 56);
      paintFrozenZone({
        originX: w,
        originY: h * 0.28,
        radiusX: rightRx,
        radiusY: rightRy,
        needleCount: Math.round(34 * intensity),
        dustCount: Math.round(420 * intensity),
        angleMin: Math.PI * 0.58,
        angleMax: Math.PI * 1.18,
        mistAlpha: 0.22,
        edgePointsFn: () => {
          if (rand() < 0.62) {
            return { px: w - rand() * 4, py: rand() * h * 0.96 };
          }
          return { px: w - rand() * rightRx * 0.88, py: rand() * 4 };
        },
      });

      // Zone B: Delicate Bottom-Left Frozen Corner Frost Patch (matches reference image's lower-left frost)
      const leftRx = Math.min(w * 0.22, Math.max(68, h * 1.15));
      const leftRy = Math.max(h * 0.72, 42);
      paintFrozenZone({
        originX: 0,
        originY: h,
        radiusX: leftRx,
        radiusY: leftRy,
        needleCount: Math.round(20 * intensity),
        dustCount: Math.round(240 * intensity),
        angleMin: -Math.PI * 0.45,
        angleMax: 0.05,
        mistAlpha: 0.18,
        edgePointsFn: () => {
          if (rand() < 0.55) {
            return { px: rand() * 4, py: h - rand() * leftRy * 0.9 };
          }
          return { px: rand() * leftRx * 0.85, py: h - rand() * 4 };
        },
      });

      // Crisp subtle frost rim glint on top-right & bottom-left borders
      const rimGradR = ctx.createLinearGradient(w - rightRx * 0.7, 0, w, h * 0.65);
      rimGradR.addColorStop(0, 'rgba(224, 242, 254, 0)');
      rimGradR.addColorStop(0.55, `rgba(235, 248, 255, ${0.42 * intensity})`);
      rimGradR.addColorStop(1, 'rgba(224, 242, 254, 0.12)');
      ctx.strokeStyle = rimGradR;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      ctx.moveTo(w - rightRx * 0.6, 0.8);
      ctx.lineTo(w - 0.8, 0.8);
      ctx.lineTo(w - 0.8, h * 0.78);
      ctx.stroke();
    };

    drawFrost();
    const ro = new ResizeObserver(drawFrost);
    ro.observe(canvas);
    return () => ro.disconnect();
  }, [seed, intensity]);

  return (
    <>
      {/* Photorealistic dendritic ice-crystal frost clipped strictly inside the container */}
      <div
        aria-hidden
        className={`pointer-events-none absolute inset-0 overflow-hidden ${roundedClass}`}
      >
        <canvas ref={canvasRef} className="h-full w-full" />
      </div>

      {/* Sleek thin undulating snow crust resting cleanly along the top edge (matches reference image) */}
      {showTopSnow && (
        <svg
          aria-hidden
          viewBox="0 0 600 12"
          preserveAspectRatio="none"
          className={`pointer-events-none absolute -top-[4px] h-[9px] ${snowInsetClass}`}
          style={{ filter: 'drop-shadow(0 1px 3px rgba(190, 225, 255, 0.35))' }}
        >
          <defs>
            <linearGradient id={`thinSnow-${seed}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#f8fcff" stopOpacity="0.96" />
              <stop offset="55%" stopColor="#dceeff" stopOpacity="0.88" />
              <stop offset="100%" stopColor="#b8dcfa" stopOpacity="0.22" />
            </linearGradient>
          </defs>
          <path
            d="M 2 9 Q 24 3 56 5 Q 92 1 132 5 Q 178 2 224 4 Q 272 0 322 5 Q 372 2 418 4 Q 468 1 516 5 Q 558 2 598 9 Q 576 11 540 10 Q 485 11 430 10 Q 370 11 300 10 Q 225 11 160 10 Q 90 11 32 10 Z"
            fill={`url(#thinSnow-${seed})`}
          />
        </svg>
      )}
    </>
  );
}

import { useEffect, useRef, useState } from 'react';
import { DecryptedText, ShinyText, SplitText } from './KineticText';

/**
 * Standalone Theatrical Opening Sequence:
 * 1. Golden comet streaks across dark obsidian stage to center
 * 2. Detonates into a radiant North Star + expanding shockwave rings
 * 3. Kinetic editorial title illuminates
 * 4. Smooth iris/curtain reveal unveils the 3D Christmas Tree
 */
export default function IntroCurtain({
  triggerKey = 0,
  accentColor = '#e8c170',
  onRevealStart,
  onComplete,
}) {
  const canvasRef = useRef(null);
  const [phase, setPhase] = useState('comet'); // 'comet' | 'burst' | 'reveal' | 'done'
  const callbacksRef = useRef({ onRevealStart, onComplete });
  callbacksRef.current = { onRevealStart, onComplete };

  useEffect(() => {
    setPhase('comet');
    const t1 = setTimeout(() => setPhase('burst'), 780);
    const t2 = setTimeout(() => {
      setPhase('reveal');
      callbacksRef.current.onRevealStart?.();
    }, 2350);
    const t3 = setTimeout(() => {
      setPhase('done');
      callbacksRef.current.onComplete?.();
    }, 3350);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [triggerKey]);

  useEffect(() => {
    if (phase === 'done') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const start = performance.now();
    const trail = [];
    const burstParticles = [];
    let detonated = false;
    let raf = 0;

    const draw = (now) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w * 0.5;
      const cy = h * 0.48;
      const elapsed = (now - start) / 1000;

      ctx.clearRect(0, 0, w, h);

      // Phase 1: Comet streaking from bottom-left arc to center (0 -> 0.78s)
      if (elapsed < 0.82) {
        const p = Math.min(1, elapsed / 0.78);
        const eased = 1 - Math.pow(1 - p, 3);
        const sx = w * 0.12;
        const sy = h * 0.85;
        const ctrlX = w * 0.25;
        const ctrlY = h * 0.22;

        // Quadratic Bezier
        const x = (1 - eased) * (1 - eased) * sx + 2 * (1 - eased) * eased * ctrlX + eased * eased * cx;
        const y = (1 - eased) * (1 - eased) * sy + 2 * (1 - eased) * eased * ctrlY + eased * eased * cy;

        trail.push({ x, y, life: 1 });
        for (let i = 0; i < 3; i++) {
          trail.push({
            x: x + (Math.random() - 0.5) * 10,
            y: y + (Math.random() - 0.5) * 10,
            vx: (Math.random() - 0.5) * 1.4,
            vy: (Math.random() - 0.5) * 1.4,
            life: 0.85,
            spark: true,
          });
        }

        // Draw comet head
        ctx.save();
        ctx.shadowColor = accentColor;
        ctx.shadowBlur = 28;
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.arc(x, y, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      } else if (!detonated) {
        detonated = true;
        for (let i = 0; i < 110; i++) {
          const ang = (Math.PI * 2 * i) / 110 + (Math.random() - 0.5) * 0.15;
          const spd = 1.8 + Math.random() * 8.5;
          burstParticles.push({
            x: cx,
            y: cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            size: 1.2 + Math.random() * 2.4,
            life: 1,
            decay: 0.012 + Math.random() * 0.015,
            color: i % 3 === 0 ? '#ffffff' : accentColor,
          });
        }
      }

      // Update & draw comet trail
      for (let i = trail.length - 1; i >= 0; i--) {
        const pt = trail[i];
        pt.life -= 0.032;
        if (pt.spark) {
          pt.x += pt.vx;
          pt.y += pt.vy;
        }
        if (pt.life <= 0) {
          trail.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = pt.life;
        ctx.fillStyle = pt.spark ? accentColor : '#fff7e6';
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, pt.spark ? 1.6 : 3.2 * pt.life, 0, Math.PI * 2);
        ctx.fill();
      }

      // Phase 2: Expanding shockwave rings & star rays after detonation
      if (detonated) {
        const dt = elapsed - 0.78;
        const ringR = dt * 420;
        const ringAlpha = Math.max(0, 1 - dt * 0.75);
        if (ringAlpha > 0) {
          ctx.save();
          ctx.globalAlpha = ringAlpha * 0.75;
          ctx.strokeStyle = accentColor;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = ringAlpha * 0.35;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(cx, cy, ringR * 0.68, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }

        // Radiant North Star flare
        const starAlpha = Math.max(0, 1 - Math.max(0, dt - 1.1) * 1.1);
        if (starAlpha > 0) {
          ctx.save();
          ctx.globalAlpha = starAlpha;
          ctx.translate(cx, cy - 58);
          ctx.shadowColor = accentColor;
          ctx.shadowBlur = 30;
          ctx.fillStyle = '#fff9eb';
          const rayLen = 42 * Math.min(1, dt * 4);
          ctx.beginPath();
          ctx.moveTo(0, -rayLen);
          ctx.lineTo(4, -4);
          ctx.lineTo(rayLen * 0.85, 0);
          ctx.lineTo(4, 4);
          ctx.lineTo(0, rayLen);
          ctx.lineTo(-4, 4);
          ctx.lineTo(-rayLen * 0.85, 0);
          ctx.lineTo(-4, -4);
          ctx.closePath();
          ctx.fill();
          ctx.restore();
        }

        // Burst particles
        for (let i = burstParticles.length - 1; i >= 0; i--) {
          const bp = burstParticles[i];
          bp.x += bp.vx;
          bp.y += bp.vy;
          bp.vx *= 0.965;
          bp.vy *= 0.965;
          bp.life -= bp.decay;
          if (bp.life <= 0) {
            burstParticles.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = bp.life;
          ctx.fillStyle = bp.color;
          ctx.beginPath();
          ctx.arc(bp.x, bp.y, bp.size, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(draw);
    };

    raf = requestAnimationFrame(draw);
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
    };
  }, [triggerKey, phase, accentColor]);

  if (phase === 'done') return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040508] transition-all duration-1000 ease-out"
      style={{
        opacity: phase === 'reveal' ? 0 : 1,
        transform: phase === 'reveal' ? 'scale(1.06)' : 'scale(1)',
        pointerEvents: phase === 'reveal' ? 'none' : 'auto',
      }}
    >
      <canvas
        ref={canvasRef}
        className="pointer-events-none absolute inset-0 h-full w-full"
      />

      {/* Editorial Title Reveal inside the Curtain (fades out before curtain reveals tree) */}
      <div
        className="relative z-10 mt-8 flex flex-col items-center text-center transition-all duration-500"
        style={{
          opacity: phase === 'burst' ? 1 : 0,
          transform: phase === 'burst' ? 'translateY(0)' : 'translateY(-10px)',
        }}
      >
        <div className="text-[11px] font-mono tracking-[0.42em] text-white/60 uppercase">
          <DecryptedText text="WINTER SOLSTICE · MMXXVI" />
        </div>
        <h2
          className="mt-3 text-4xl italic tracking-wide text-white sm:text-6xl"
          style={{
            fontFamily: 'var(--font-serif)',
            textShadow: `0 0 40px ${accentColor}75`,
          }}
        >
          {phase !== 'comet' && <SplitText text="Merry Christmas" delay={38} />}
        </h2>
        <div className="mt-3 text-[11px] tracking-[0.3em] uppercase">
          <ShinyText text="IGNITING 32,000 STARS OF LIGHT" speed={3.2} />
        </div>
      </div>

      {/* Skip Intro Button */}
      <button
        type="button"
        onClick={() => {
          setPhase('reveal');
          callbacksRef.current.onRevealStart?.();
          setTimeout(() => {
            setPhase('done');
            callbacksRef.current.onComplete?.();
          }, 450);
        }}
        className="fixed bottom-8 right-8 z-20 cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[11px] font-mono tracking-widest text-white/65 backdrop-blur-md transition hover:border-white/30 hover:text-white"
      >
        SKIP INTRO →
      </button>
    </div>
  );
}

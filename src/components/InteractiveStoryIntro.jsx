import { useEffect, useRef, useState } from 'react';
import { DecryptedText, ShinyText, SplitText } from './KineticText';
import StarBorder from './StarBorder';
import { playChime, playStarBurst } from '../utils/soundEngine';

/**
 * Interactive 2-Act Opening Story:
 * - Act 1: Liquid Glass invitation asks for her name; empty submit gently shakes;
 *          submitting bursts stardust particles across the night sky.
 * - Act 2: Drag her glowing star into "我" to fuse them into the Bethlehem Star,
 *          triggering a shockwave that seamlessly hands off to the 3D Christmas tree!
 */
export default function InteractiveStoryIntro({
  triggerKey = 0,
  accentColor = '#f5c451',
  initialName = '',
  senderName = '我',
  giftMsg = '',
  onComplete,
}) {
  const [stage, setStage] = useState('ask'); // 'ask' | 'merge' | 'fused' | 'done'
  const [nameInput, setNameInput] = useState(initialName);
  const [herName, setHerName] = useState(initialName);
  const [shake, setShake] = useState(false);
  const [hint, setHint] = useState('');

  const canvasRef = useRef(null);
  const dragRef = useRef({
    dragging: false,
    herX: 0,
    herY: 0,
    meX: 0,
    meY: 0,
    fused: false,
    fusionAt: 0,
    particles: [],
  });
  const stageRef = useRef(stage);
  stageRef.current = stage;
  const herNameRef = useRef(herName);
  herNameRef.current = herName;

  useEffect(() => {
    setStage('ask');
    setNameInput(initialName);
    setHerName(initialName);
    setHint('');
    dragRef.current.fused = false;
    dragRef.current.particles = [];
  }, [triggerKey, initialName]);

  // Full-screen interactive Canvas for stardust burst, dual stars, gravitational threads & shockwave
  useEffect(() => {
    if (stage === 'done') return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    const initStarPositions = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const narrow = w < 640;
      if (!dragRef.current.dragging && !dragRef.current.fused) {
        dragRef.current.herX = w * (narrow ? 0.24 : 0.3);
        dragRef.current.herY = h * 0.54;
        dragRef.current.meX = w * (narrow ? 0.76 : 0.7);
        dragRef.current.meY = h * 0.54;
      }
    };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      initStarPositions();
    };
    resize();
    window.addEventListener('resize', resize);

    // Subtle background snow stars
    const bgSnow = Array.from({ length: 75 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.7 + Math.random() * 1.6,
      vy: 0.25 + Math.random() * 0.5,
      phase: Math.random() * Math.PI * 2,
    }));

    const triggerFusion = () => {
      if (dragRef.current.fused) return;
      dragRef.current.fused = true;
      dragRef.current.dragging = false;
      dragRef.current.fusionAt = performance.now();
      const cx = (dragRef.current.herX + dragRef.current.meX) * 0.5;
      const cy = (dragRef.current.herY + dragRef.current.meY) * 0.5;
      dragRef.current.herX = cx;
      dragRef.current.herY = cy;
      dragRef.current.meX = cx;
      dragRef.current.meY = cy;

      for (let i = 0; i < 120; i++) {
        const ang = (Math.PI * 2 * i) / 120 + (Math.random() - 0.5) * 0.15;
        const spd = 2.0 + Math.random() * 8.5;
        dragRef.current.particles.push({
          x: cx,
          y: cy,
          vx: Math.cos(ang) * spd,
          vy: Math.sin(ang) * spd,
          life: 1,
          decay: 0.014 + Math.random() * 0.014,
          size: 1.4 + Math.random() * 2.5,
          color: i % 3 === 0 ? '#ffffff' : i % 2 === 0 ? accentColor : '#6ee7b7',
        });
      }

      playStarBurst();
      setStage('fused');
      setTimeout(() => {
        onComplete?.(herNameRef.current || '你');
      }, 650);
      setTimeout(() => {
        setStage('done');
      }, 1350);
    };

    const onPointerDown = (e) => {
      if (stageRef.current !== 'merge' || dragRef.current.fused) return;
      const dHer = Math.hypot(e.clientX - dragRef.current.herX, e.clientY - dragRef.current.herY);
      const dMe = Math.hypot(e.clientX - dragRef.current.meX, e.clientY - dragRef.current.meY);
      if (dHer < 76) {
        dragRef.current.dragging = true;
        playChime(2, 0.08);
      } else if (dMe < 76) {
        // Clicking the target star gently pulls her star closer for accessibility
        dragRef.current.herX += (dragRef.current.meX - dragRef.current.herX) * 0.45;
        dragRef.current.herY += (dragRef.current.meY - dragRef.current.herY) * 0.45;
        playChime(4, 0.08);
        if (
          Math.hypot(dragRef.current.herX - dragRef.current.meX, dragRef.current.herY - dragRef.current.meY) < 75
        ) {
          triggerFusion();
        }
      }
    };

    const onPointerMove = (e) => {
      if (!dragRef.current.dragging || dragRef.current.fused) return;
      dragRef.current.herX = e.clientX;
      dragRef.current.herY = e.clientY;

      // Emit trailing stardust while dragging
      dragRef.current.particles.push({
        x: e.clientX + (Math.random() - 0.5) * 10,
        y: e.clientY + (Math.random() - 0.5) * 10,
        vx: (Math.random() - 0.5) * 1.2,
        vy: (Math.random() - 0.5) * 1.2,
        life: 0.9,
        decay: 0.032,
        size: 1.5 + Math.random() * 1.6,
        color: '#6ee7b7',
      });

      const dist = Math.hypot(
        dragRef.current.herX - dragRef.current.meX,
        dragRef.current.herY - dragRef.current.meY
      );
      if (dist < 68) {
        triggerFusion();
      }
    };

    const onPointerUp = () => {
      dragRef.current.dragging = false;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let raf = 0;
    const render = (now) => {
      const t = now * 0.001;
      const w = window.innerWidth;
      const h = window.innerHeight;
      ctx.clearRect(0, 0, w, h);

      // Soft ambient snowfall
      for (let i = 0; i < bgSnow.length; i++) {
        const s = bgSnow[i];
        s.y += s.vy;
        s.x += Math.sin(t + s.phase) * 0.28;
        if (s.y > h + 6) {
          s.y = -6;
          s.x = Math.random() * w;
        }
        ctx.fillStyle = `rgba(255,255,255,${0.25 + 0.3 * Math.sin(t * 1.5 + s.phase)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Act 2: Dual-star interactive constellation
      if (stageRef.current === 'merge' && !dragRef.current.fused) {
        const { herX, herY, meX, meY } = dragRef.current;
        const dist = Math.hypot(herX - meX, herY - meY);
        const maxDist = Math.max(w * 0.45, 280);
        const closeness = Math.max(0, 1 - dist / maxDist);

        // Dashed starlight bridge + gravitational pull lines
        ctx.save();
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = `rgba(255, 240, 200, ${0.22 + closeness * 0.55})`;
        ctx.lineWidth = 1.2 + closeness * 1.6;
        ctx.beginPath();
        ctx.moveTo(herX, herY);
        ctx.lineTo(meX, meY);
        ctx.stroke();
        ctx.setLineDash([]);

        if (closeness > 0.25) {
          ctx.strokeStyle = accentColor;
          ctx.globalAlpha = closeness * 0.45;
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(herX, herY);
          ctx.quadraticCurveTo(
            (herX + meX) * 0.5,
            (herY + meY) * 0.5 - 35 * closeness * Math.sin(t * 4),
            meX,
            meY
          );
          ctx.stroke();
        }
        ctx.restore();

        const drawStarOrb = (x, y, col, label, pulseScale, isDraggable) => {
          ctx.save();
          const r = (22 + closeness * 10) * pulseScale;
          const grad = ctx.createRadialGradient(x, y, 2, x, y, r * 2.1);
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.28, col);
          grad.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(x, y, r * 2.1, 0, Math.PI * 2);
          ctx.fill();

          // Orbiting ring
          ctx.strokeStyle = `${col}99`;
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.arc(x, y, r * 1.25 + Math.sin(t * 3) * 3, 0, Math.PI * 2);
          ctx.stroke();

          // Label below star
          ctx.fillStyle = 'rgba(255,255,255,0.92)';
          ctx.font = '500 13px "Space Grotesk", system-ui, sans-serif';
          ctx.textAlign = 'center';
          ctx.fillText(label, x, y + r * 1.8 + 14);
          if (isDraggable) {
            ctx.fillStyle = 'rgba(255,255,255,0.48)';
            ctx.font = '10px monospace';
            ctx.fillText('DRAG →', x, y + r * 1.8 + 30);
          }
          ctx.restore();
        };

        drawStarOrb(herX, herY, '#6ee7b7', herNameRef.current || '你', 1 + Math.sin(t * 2.8) * 0.06, true);
        drawStarOrb(meX, meY, accentColor, senderName, 1 + Math.cos(t * 2.8) * 0.06, false);
      }

      // Fusion shockwave rings
      if (dragRef.current.fused) {
        const dt = (now - dragRef.current.fusionAt) / 1000;
        const cx = dragRef.current.meX;
        const cy = dragRef.current.meY;
        const alpha = Math.max(0, 1 - dt * 1.15);
        if (alpha > 0) {
          ctx.save();
          ctx.globalAlpha = alpha * 0.85;
          ctx.strokeStyle = accentColor;
          ctx.lineWidth = 2.5;
          ctx.beginPath();
          ctx.arc(cx, cy, dt * 460, 0, Math.PI * 2);
          ctx.stroke();

          ctx.globalAlpha = alpha * 0.5;
          ctx.strokeStyle = '#6ee7b7';
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(cx, cy, dt * 310, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Stardust particles
      const pts = dragRef.current.particles;
      for (let i = pts.length - 1; i >= 0; i--) {
        const p = pts[i];
        p.x += p.vx;
        p.y += p.vy;
        p.vx *= 0.96;
        p.vy *= 0.96;
        p.life -= p.decay;
        if (p.life <= 0) {
          pts.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = p.life;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * p.life, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
    };
  }, [stage, accentColor, senderName]);

  if (stage === 'done') return null;

  const handleSubmitName = (e) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setShake(true);
      setHint('别害羞，告诉我你的名字呀 ❄️');
      playChime(0, 0.08);
      setTimeout(() => setShake(false), 450);
      return;
    }

    setHerName(trimmed);
    playChime(5, 0.14);

    // Burst golden stardust from center toward her star position
    const cx = window.innerWidth * 0.5;
    const cy = window.innerHeight * 0.5;
    for (let i = 0; i < 65; i++) {
      const ang = Math.random() * Math.PI * 2;
      const spd = 1.8 + Math.random() * 5.2;
      dragRef.current.particles.push({
        x: cx + (Math.random() - 0.5) * 140,
        y: cy + (Math.random() - 0.5) * 30,
        vx: Math.cos(ang) * spd - 1.5,
        vy: Math.sin(ang) * spd,
        life: 1,
        decay: 0.018 + Math.random() * 0.015,
        size: 1.5 + Math.random() * 2.2,
        color: i % 2 === 0 ? accentColor : '#6ee7b7',
      });
    }

    setStage('merge');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040508] transition-all duration-700 ease-out"
      style={{
        opacity: stage === 'fused' ? 0 : 1,
        transform: stage === 'fused' ? 'scale(1.05)' : 'scale(1)',
        pointerEvents: stage === 'fused' ? 'none' : 'auto',
      }}
    >
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full touch-none ${
          stage === 'merge' ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
        }`}
      />

      {/* Act 1: Liquid Glass Name Invitation */}
      {stage === 'ask' && (
        <div
          className={`relative z-10 mx-4 w-full max-w-md rounded-3xl border border-white/20 p-7 text-center shadow-2xl transition-transform ${
            shake ? 'animate-bounce' : ''
          }`}
          style={{
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.12) 0%, rgba(255,255,255,0.03) 100%)',
            backdropFilter: 'blur(28px) saturate(180%)',
            boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.38), 0 30px 70px rgba(0,0,0,0.65)',
          }}
        >
          <div className="mb-2 text-xl" style={{ textShadow: `0 0 20px ${accentColor}` }}>
            ❄️
          </div>
          <div className="text-[10px] font-mono tracking-[0.38em] text-white/55 uppercase">
            <DecryptedText text="WINTER SOLSTICE · 2026" />
          </div>
          <h2
            className="mt-3 text-3xl italic tracking-wide text-white/95 sm:text-4xl"
            style={{
              fontFamily: 'var(--font-serif)',
              textShadow: `0 0 30px ${accentColor}44`,
            }}
          >
            <SplitText text={giftMsg || 'Silent Night, Holy Light'} delay={28} />
          </h2>
          <p className="mt-3 text-xs leading-relaxed text-white/70">
            在这个下雪的冬夜，这棵树想记住你的名字
          </p>

          <form onSubmit={handleSubmitName} className="mt-6 space-y-4">
            <input
              type="text"
              autoFocus
              maxLength={16}
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (hint) setHint('');
              }}
              placeholder="请问怎么称呼你？"
              className="w-full rounded-2xl border border-white/18 bg-white/[0.06] px-4 py-3 text-center text-base text-white placeholder-white/40 outline-none transition focus:border-white/40 focus:bg-white/[0.1] sm:text-sm"
            />
            {hint && <div className="text-xs text-amber-200/90">{hint}</div>}

            <div className="flex justify-center pt-1">
              <StarBorder type="submit" color={accentColor} speed="3.4s">
                <span className="px-2 py-0.5 text-xs">推开冬夜之门 ✨</span>
              </StarBorder>
            </div>
          </form>
        </div>
      )}

      {/* Act 2: Header Prompt for Dual-Star Merge */}
      {stage === 'merge' && (
        <div className="pointer-events-none fixed inset-x-0 top-14 z-20 flex flex-col items-center px-6 text-center">
          <div className="text-[10px] font-mono tracking-[0.36em] text-white/55 uppercase">
            <ShinyText text="LIGHT THE CHRISTMAS TREE TOGETHER" speed={3.2} />
          </div>
          <h3 className="mt-2.5 text-lg font-medium tracking-wide text-white/95 sm:text-xl">
            {herName}，把你的星光拖到「{senderName}」身边，一起点亮圣诞树 ✨
          </h3>
          <p className="mt-1.5 text-xs text-white/50">
            （按住左侧星光向右拖动，或轻点右侧星光靠近）
          </p>
        </div>
      )}

      {/* Skip button */}
      <button
        type="button"
        onClick={() => {
          const finalName = nameInput.trim() || herName || '你';
          setStage('fused');
          onComplete?.(finalName);
          setTimeout(() => setStage('done'), 400);
        }}
        className="fixed bottom-8 right-8 z-20 cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[11px] font-mono tracking-widest text-white/60 backdrop-blur-md transition hover:border-white/30 hover:text-white"
      >
        SKIP →
      </button>
    </div>
  );
}

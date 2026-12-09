import { useEffect, useRef, useState } from 'react';
import { Snowflake } from 'lucide-react';
import { DecryptedText, ShinyText } from './KineticText';
import StarBorder from './StarBorder';
import { playChime, playStarBurst } from '../utils/soundEngine';

function easeInOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return c < 0.5 ? 4 * c * c * c : 1 - Math.pow(-2 * c + 2, 3) / 2;
}

function easeOutCubic(t) {
  const c = Math.max(0, Math.min(1, t));
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Sample crisp 2D particle coordinates from rendered text using an offscreen canvas.
 */
function sampleTextPoints(text, fontSize, centerX, centerY, step = 3) {
  const off = document.createElement('canvas');
  const ctx = off.getContext('2d');
  const font = `600 ${fontSize}px "Space Grotesk", "PingFang SC", "Microsoft YaHei", sans-serif`;
  ctx.font = font;
  const metrics = ctx.measureText(text);
  const w = Math.ceil(metrics.width + 40);
  const h = Math.ceil(fontSize * 1.6);
  off.width = Math.max(1, w);
  off.height = Math.max(1, h);

  ctx.font = font;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, w / 2, h / 2);

  const img = ctx.getImageData(0, 0, w, h).data;
  const pts = [];
  for (let y = 0; y < h; y += step) {
    for (let x = 0; x < w; x += step) {
      if (img[(y * w + x) * 4 + 3] > 128) {
        pts.push({
          x: centerX + (x - w / 2),
          y: centerY + (y - h / 2),
        });
      }
    }
  }
  return { pts, width: metrics.width };
}

/**
 * Draw an adorable minimalist hand-drawn doodle character (boy or girl).
 */
function drawDoodlePerson(ctx, x, y, scale, gender, holdingHands, isLeft, t, strokeColor = '#f8fafc') {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const bob = holdingHands ? Math.sin(t * 3.5) * 1.5 : Math.sin(t * 2.4 + (isLeft ? 0 : 1.5)) * 2.5;
  ctx.translate(0, bob);

  ctx.strokeStyle = strokeColor;
  ctx.fillStyle = strokeColor;
  ctx.lineWidth = 2.4;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Head
  ctx.beginPath();
  ctx.arc(0, -30, 12, 0, Math.PI * 2);
  ctx.stroke();

  // Cute face (eyes + smile + rosy cheeks)
  ctx.beginPath();
  ctx.arc(-4, -31, 1.3, 0, Math.PI * 2);
  ctx.arc(4, -31, 1.3, 0, Math.PI * 2);
  ctx.fill();

  ctx.beginPath();
  ctx.arc(0, -28.5, 4, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.lineWidth = 1.6;
  ctx.stroke();

  ctx.fillStyle = 'rgba(251, 113, 133, 0.55)';
  ctx.beginPath();
  ctx.arc(-7, -28, 2.2, 0, Math.PI * 2);
  ctx.arc(7, -28, 2.2, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = strokeColor;
  ctx.lineWidth = 2.2;

  // Hair by gender
  if (gender === 'female') {
    // Soft bangs + twin pigtails / bob curve
    ctx.beginPath();
    ctx.arc(0, -32, 13.5, Math.PI * 1.05, Math.PI * 1.95);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(-12, -31);
    ctx.quadraticCurveTo(-18, -22, -13, -15);
    ctx.moveTo(12, -31);
    ctx.quadraticCurveTo(18, -22, 13, -15);
    ctx.stroke();
  } else {
    // Playful short tufts on top
    ctx.beginPath();
    ctx.moveTo(-8, -41);
    ctx.lineTo(-4, -46);
    ctx.lineTo(0, -42);
    ctx.lineTo(5, -47);
    ctx.lineTo(9, -40);
    ctx.stroke();
  }

  // Body (dress for female, torso for male)
  if (gender === 'female') {
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(-12, 12);
    ctx.lineTo(12, 12);
    ctx.closePath();
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.moveTo(0, -18);
    ctx.lineTo(0, 10);
    ctx.stroke();
    // Little scarf accent
    ctx.strokeStyle = '#f5c451';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(-6, -16);
    ctx.lineTo(6, -16);
    ctx.lineTo(8, -10);
    ctx.stroke();
    ctx.strokeStyle = strokeColor;
    ctx.lineWidth = 2.2;
  }

  // Arms (reach out to hold hands when holdingHands is true!)
  ctx.beginPath();
  if (holdingHands) {
    if (isLeft) {
      // Left person reaches right arm out to meet partner
      ctx.moveTo(0, -12);
      ctx.lineTo(-13, 0);
      ctx.moveTo(0, -12);
      ctx.lineTo(17, -6);
    } else {
      // Right person reaches left arm out to meet partner
      ctx.moveTo(0, -12);
      ctx.lineTo(-17, -6);
      ctx.moveTo(0, -12);
      ctx.lineTo(13, 0);
    }
  } else {
    const wave = Math.sin(t * 4) * 3;
    ctx.moveTo(0, -12);
    ctx.lineTo(-14, -2 + wave);
    ctx.moveTo(0, -12);
    ctx.lineTo(14, -2 - wave);
  }
  ctx.stroke();

  // Legs
  ctx.beginPath();
  ctx.moveTo(-4, 12);
  ctx.lineTo(-6, 28);
  ctx.moveTo(4, 12);
  ctx.lineTo(6, 28);
  ctx.stroke();

  ctx.restore();
}

/**
 * Full Storyboard Interactive Intro:
 * 1. Ask Name & Gender -> Modal shatters into particles -> Converges into Shape 1 ({name})
 * 2. Shape 1 scales & shifts right (cubic easing) while Shape 2 ("你好呀") forms -> Shape 3 centered
 * 3. Shape 3 glides upward -> "今年圣诞节想不想和我一起？" appears -> All disperse
 * 4. Two Gendered Doodle Characters appear -> Drag together to hold hands
 * 5. Characters shrink onto appearing letter paper -> Paper folds into envelope & exits screen
 * 6. Hands off cleanly to 3D Christmas Tree entrance!
 */
export default function InteractiveStoryIntro({
  triggerKey = 0,
  accentColor = '#f5c451',
  initialName = '',
  senderName = '我',
  giftMsg = '',
  onComplete,
}) {
  const [phase, setPhase] = useState('ask'); // 'ask' | 'story' | 'doodle' | 'letter' | 'done'
  const [exiting, setExiting] = useState(false);
  const [nameInput, setNameInput] = useState(initialName);
  const [herName, setHerName] = useState(initialName);
  const [gender, setGender] = useState('female'); // 'female' | 'male'
  const [shake, setShake] = useState(false);
  const [hint, setHint] = useState('');
  const [modalGlow, setModalGlow] = useState({ x: 0, y: 0, active: false });

  const modalRef = useRef(null);
  const canvasRef = useRef(null);

  const animRef = useRef({
    phase: 'ask',
    subStage: 'none', // 'shatter' | 'combine' | 'question' | 'disperse' | 'doodle' | 'letter'
    stageStart: 0,
    particles: [],
    helloParticles: [],
    questionParticles: [],
    // Doodle state
    dragging: false,
    herX: 0,
    herY: 0,
    meX: 0,
    meY: 0,
    holdingHands: false,
    letterStart: 0,
    herGender: 'female',
    meGender: 'male',
    herName: initialName || '你',
    nameCenterOffset: 0,
    sparkTrail: [],
  });

  useEffect(() => {
    setPhase('ask');
    setExiting(false);
    setNameInput(initialName);
    setHerName(initialName);
    setHint('');
    const a = animRef.current;
    a.phase = 'ask';
    a.subStage = 'none';
    a.particles = [];
    a.helloParticles = [];
    a.questionParticles = [];
    a.holdingHands = false;
    a.dragging = false;
    a.sparkTrail = [];
  }, [triggerKey, initialName]);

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

    const bgSnow = Array.from({ length: 65 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.7 + Math.random() * 1.5,
      vy: 0.12 + Math.random() * 0.22,
      phase: Math.random() * Math.PI * 2,
    }));

    const triggerHoldHands = () => {
      const a = animRef.current;
      if (a.holdingHands) return;
      a.holdingHands = true;
      a.dragging = false;
      const cx = window.innerWidth * 0.5;
      const cy = window.innerHeight * 0.5;
      a.herX = cx - 18;
      a.herY = cy;
      a.meX = cx + 18;
      a.meY = cy;
      a.subStage = 'letter';
      a.letterStart = 0;
      playStarBurst();
      setPhase('letter');

      // Hand off to glowing 3D tree + fogged window right as sealed envelope exits
      setTimeout(() => {
        setExiting(true);
        onComplete?.(a.herName);
      }, 5050);
      setTimeout(() => {
        setPhase('done');
      }, 5800);
    };

    const onPointerDown = (e) => {
      const a = animRef.current;
      if (a.subStage !== 'doodle' || a.holdingHands) return;
      const dHer = Math.hypot(e.clientX - a.herX, e.clientY - a.herY);
      const dMe = Math.hypot(e.clientX - a.meX, e.clientY - a.meY);
      if (dHer < 76) {
        a.dragging = true;
        playChime(2, 0.08);
      } else if (dMe < 76) {
        a.herX += (a.meX - a.herX) * 0.45;
        a.herY += (a.meY - a.herY) * 0.45;
        playChime(4, 0.08);
        if (Math.hypot(a.herX - a.meX, a.herY - a.meY) < 65) {
          triggerHoldHands();
        }
      }
    };

    const onPointerMove = (e) => {
      const a = animRef.current;
      if (!a.dragging || a.holdingHands) return;
      a.herX = e.clientX;
      a.herY = e.clientY;
      a.sparkTrail.push({
        x: e.clientX + (Math.random() - 0.5) * 14,
        y: e.clientY + 20,
        vx: (Math.random() - 0.5) * 0.8,
        vy: -0.4 - Math.random() * 0.6,
        life: 0.9,
        size: 1.5 + Math.random() * 1.5,
        color: accentColor,
      });

      if (Math.hypot(a.herX - a.meX, a.herY - a.meY) < 62) {
        triggerHoldHands();
      }
    };

    const onPointerUp = () => {
      animRef.current.dragging = false;
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);

    let raf = 0;
    const render = (now) => {
      const t = now * 0.001;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const a = animRef.current;

      ctx.clearRect(0, 0, w, h);

      // Gentle ambient snowfall
      for (let i = 0; i < bgSnow.length; i++) {
        const s = bgSnow[i];
        s.y += s.vy;
        s.x += Math.sin(t + s.phase) * 0.25;
        if (s.y > h + 6) {
          s.y = -6;
          s.x = Math.random() * w;
        }
        ctx.fillStyle = `rgba(255,255,255,${0.22 + 0.25 * Math.sin(t * 1.4 + s.phase)})`;
        ctx.beginPath();
        ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // --- PARTICLE TEXT STORY STAGES ---
      if (
        a.subStage === 'shatter' ||
        a.subStage === 'combine' ||
        a.subStage === 'question' ||
        a.subStage === 'disperse'
      ) {
        if (!a.stageStart) a.stageStart = now;
        let dt = Math.max(0, (now - a.stageStart) / 1000);

        // Auto-advance choreography (reset dt = 0 immediately so the next stage never flashes at progress=1)
        if (a.subStage === 'shatter' && dt > 1.75) {
          a.subStage = 'combine';
          a.stageStart = now;
          dt = 0;
          playChime(4, 0.1);
        } else if (a.subStage === 'combine' && dt > 1.85) {
          a.subStage = 'question';
          a.stageStart = now;
          dt = 0;
          playChime(6, 0.1);
        } else if (a.subStage === 'question' && dt > 2.55) {
          a.subStage = 'disperse';
          a.stageStart = now;
          dt = 0;
        } else if (a.subStage === 'disperse' && dt > 1.05) {
          a.subStage = 'doodle';
          a.stageStart = now;
          dt = 0;
          const narrow = w < 640;
          a.herX = w * (narrow ? 0.24 : 0.32);
          a.herY = h * 0.54;
          a.meX = w * (narrow ? 0.76 : 0.68);
          a.meY = h * 0.54;
          setPhase('doodle');
        }

        if (a.subStage !== 'doodle') {
          const combineP = a.subStage === 'combine' ? easeInOutCubic(dt / 1.25) : a.subStage === 'shatter' ? 0 : 1;
          const upP = a.subStage === 'question' ? easeInOutCubic(dt / 0.95) : a.subStage === 'disperse' ? 1 : 0;
          const dispP = a.subStage === 'disperse' ? easeOutCubic(dt / 0.95) : 0;

          // Shape 1 ({name}) particles: shatter -> form center -> scale & shift right (cubic) -> move up -> disperse
          for (let i = 0; i < a.particles.length; i++) {
            const p = a.particles[i];
            let tx, ty;
            if (a.subStage === 'shatter') {
              const pT = easeOutCubic(Math.min(1, dt / 1.25));
              tx = p.sx + (p.nx - p.sx) * pT;
              ty = p.sy + (p.ny - p.sy) * pT;
            } else {
              // Interpolate from Shape 1 (center, scale 1) -> Shape 3 right-slot (scaled & shifted right with cubic easing)
              tx = p.nx + (p.c3x - p.nx) * combineP;
              ty = p.ny + (p.c3y - p.ny) * combineP - upP * (h < 700 ? 64 : 84);
            }

            if (dispP > 0) {
              tx += p.dvx * dispP * 90;
              ty += p.dvy * dispP * 90;
            }

            p.x += (tx - p.x) * 0.18;
            p.y += (ty - p.y) * 0.18;

            const alpha = (1 - dispP) * (0.75 + 0.25 * Math.sin(t * 4 + p.phase));
            if (alpha > 0.02) {
              ctx.globalAlpha = alpha;
              ctx.fillStyle = p.color;
              ctx.beginPath();
              ctx.arc(p.x, p.y, p.size * (1 - combineP * 0.12), 0, Math.PI * 2);
              ctx.fill();
            }
          }

          // Shape 2 ("你好呀") particles: appear during combine -> move up as Shape 3 -> disperse
          if (combineP > 0.01) {
            for (let i = 0; i < a.helloParticles.length; i++) {
              const p = a.helloParticles[i];
              let tx = p.sx + (p.tx - p.sx) * combineP;
              let ty = p.sy + (p.ty - p.sy) * combineP - upP * (h < 700 ? 64 : 84);
              if (dispP > 0) {
                tx += p.dvx * dispP * 90;
                ty += p.dvy * dispP * 90;
              }
              const alpha = combineP * (1 - dispP) * (0.75 + 0.25 * Math.sin(t * 4 + p.phase));
              if (alpha > 0.02) {
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(tx, ty, p.size, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }

          // Question particles ("今年圣诞节想不想和我一起？")
          if (a.subStage === 'question' || a.subStage === 'disperse') {
            const qP = a.subStage === 'question' ? easeOutCubic(Math.max(0, (dt - 0.35) / 1.1)) : 1;
            for (let i = 0; i < a.questionParticles.length; i++) {
              const p = a.questionParticles[i];
              let tx = p.sx + (p.tx - p.sx) * qP;
              let ty = p.sy + (p.ty - p.sy) * qP;
              if (dispP > 0) {
                tx += p.dvx * dispP * 95;
                ty += p.dvy * dispP * 95;
              }
              const alpha = qP * (1 - dispP) * 0.92;
              if (alpha > 0.02) {
                ctx.globalAlpha = alpha;
                ctx.fillStyle = p.color;
                ctx.beginPath();
                ctx.arc(tx, ty, p.size, 0, Math.PI * 2);
                ctx.fill();
              }
            }
          }
          ctx.globalAlpha = 1;
        }
      }

      // --- DOODLE CHARACTERS DRAG TO HOLD HANDS ---
      if (a.subStage === 'doodle') {
        const { herX, herY, meX, meY } = a;
        const dist = Math.hypot(herX - meX, herY - meY);
        const closeness = Math.max(0, 1 - dist / Math.max(w * 0.45, 240));

        // Dashed path between two doodles
        ctx.save();
        ctx.setLineDash([5, 7]);
        ctx.strokeStyle = `rgba(255, 240, 200, ${0.22 + closeness * 0.45})`;
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(herX, herY + 12);
        ctx.lineTo(meX, meY + 12);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.restore();

        const doodleScale = w < 500 ? 0.92 : 1.1;
        drawDoodlePerson(ctx, herX, herY, doodleScale, a.herGender, false, true, t, '#6ee7b7');
        drawDoodlePerson(ctx, meX, meY, doodleScale, a.meGender, false, false, t, accentColor);

        // Labels below doodles
        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = '500 13px "Space Grotesk", "PingFang SC", sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(a.herName, herX, herY + 54);
        ctx.fillStyle = 'rgba(255,255,255,0.48)';
        ctx.font = '10px monospace';
        ctx.fillText('DRAG →', herX, herY + 70);

        ctx.fillStyle = 'rgba(255,255,255,0.92)';
        ctx.font = '500 13px "Space Grotesk", "PingFang SC", sans-serif';
        ctx.fillText(senderName, meX, meY + 54);
      }

      // --- LETTER PAPER APPEAR -> FOLD -> SLIDE INTO ENVELOPE -> FLY OUT ---
      if (a.subStage === 'letter') {
        if (!a.letterStart) a.letterStart = now;
        const lt = Math.max(0, (now - a.letterStart) / 1000);
        const cx = w * 0.5;
        const cy = h * 0.5;

        // Sub-timings:
        // 0.0 -> 0.75s: Hold hands + heart pops above
        // 0.75 -> 1.80s: Parchment letter unfolds behind doodles as doodles settle onto lower half
        // 1.85 -> 2.85s: Authentic 3D hinged half-fold (top half folds 0° -> 180° over doodles with cast shadow)
        // 2.35 -> 2.95s: Luxury envelope rises underneath
        // 2.80 -> 3.50s: Folded letter slides cleanly down inside the open envelope pocket
        // 3.45 -> 4.18s: Envelope flap folds shut + 3D wax seal stamps down
        // 4.40 -> 5.45s: Sealed envelope glides upward & exits screen!
        const paperP = easeInOutCubic((lt - 0.72) / 1.05);
        const foldP = easeInOutCubic((lt - 1.85) / 1.0);
        const envAppearP = easeOutCubic((lt - 2.35) / 0.6);
        const slideP = easeInOutCubic((lt - 2.8) / 0.7);
        const flapCloseP = easeInOutCubic((lt - 3.45) / 0.72);
        const exitP = easeInOutCubic((lt - 4.4) / 1.05);

        const exitX = exitP * w * 0.42;
        const exitY = -exitP * h * 0.72;
        const exitRot = exitP * 0.24;
        const exitAlpha = Math.max(0, 1 - Math.max(0, (exitP - 0.55) / 0.45));

        ctx.save();
        ctx.globalAlpha = exitAlpha;
        ctx.translate(cx + exitX, cy + exitY);
        ctx.rotate(exitRot);

        const baseCardW = Math.min(276, w * 0.74);
        const baseCardH = 224;

        // 1. Luxury Envelope Back Body + Open Shimmering Inner Liner (appears as letter begins to fold)
        const envW = baseCardW + 24;
        const envH = 160;
        const topY = -envH / 2 + 24;
        const botY = envH / 2 + 24;

        if (envAppearP > 0.01) {
          ctx.save();
          ctx.globalAlpha = envAppearP * exitAlpha;

          // Deep ambient drop shadow behind envelope
          ctx.shadowColor = 'rgba(0, 0, 0, 0.65)';
          ctx.shadowBlur = 32;
          ctx.shadowOffsetY = 14;

          // Back envelope body (rich midnight velvet-navy paper stock)
          const backGrad = ctx.createLinearGradient(-envW / 2, topY, envW / 2, botY);
          backGrad.addColorStop(0, '#222940');
          backGrad.addColorStop(0.55, '#171c2e');
          backGrad.addColorStop(1, '#101422');
          ctx.fillStyle = backGrad;
          ctx.beginPath();
          ctx.roundRect(-envW / 2, topY, envW, envH, 9);
          ctx.fill();
          ctx.shadowBlur = 0;
          ctx.shadowOffsetY = 0;

          // Open upper flap back-side with warm champagne-gold starlight liner (visible before flap folds past horizontal)
          if (flapCloseP < 0.48) {
            const openTipY = topY - envH * 0.44 * (1 - flapCloseP * 2.08);
            ctx.save();
            ctx.beginPath();
            ctx.moveTo(-envW / 2 + 2, topY + 1);
            ctx.lineTo(0, openTipY);
            ctx.lineTo(envW / 2 - 2, topY + 1);
            ctx.closePath();

            const linerGrad = ctx.createLinearGradient(0, openTipY, 0, topY);
            linerGrad.addColorStop(0, '#5a3a26');
            linerGrad.addColorStop(0.5, '#3b2420');
            linerGrad.addColorStop(1, '#24151b');
            ctx.fillStyle = linerGrad;
            ctx.fill();

            // Inner gold-foil hairline trim on liner
            ctx.strokeStyle = 'rgba(245, 208, 128, 0.42)';
            ctx.lineWidth = 1;
            ctx.stroke();

            // Subtle gold foil starlight dots inside the liner
            ctx.clip();
            ctx.fillStyle = 'rgba(254, 240, 199, 0.36)';
            for (let si = -4; si <= 4; si++) {
              const sx = si * 24;
              const sy = topY - 12 - Math.abs(si % 2) * 14;
              ctx.beginPath();
              ctx.arc(sx, sy, 1.15, 0, Math.PI * 2);
              ctx.fill();
            }
            ctx.restore();
          }

          ctx.restore();
        }

        // 2 & 3. Authentic 3D Hinged Half-Fold Letter Sheet + Doodles Settling on Lower Half -> Sliding into Envelope
        const halfH = baseCardH / 2;
        const paperOriginY = -12 + slideP * 44; // slides down cleanly inside the envelope pocket
        const foldAngle = foldP * Math.PI; // 0 -> PI (0° -> 180°)
        const cosA = Math.cos(foldAngle);
        const sinA = Math.sin(foldAngle);
        const letterAlpha = exitAlpha * (1 - Math.max(0, (flapCloseP - 0.55) / 0.45));

        const drawStationeryFrontContent = (drawDoodlesHere = false) => {
          // Warm cream-to-ivory parchment gradient
          const paperGrad = ctx.createLinearGradient(-baseCardW / 2, -halfH, baseCardW / 2, halfH);
          paperGrad.addColorStop(0, '#fffdf7');
          paperGrad.addColorStop(0.55, '#fbf3e4');
          paperGrad.addColorStop(1, '#f3e5cc');
          ctx.fillStyle = paperGrad;
          ctx.beginPath();
          ctx.roundRect(-baseCardW / 2, -halfH, baseCardW, baseCardH, 7);
          ctx.fill();

          // Delicate gold stationery inner border
          ctx.strokeStyle = 'rgba(186, 148, 86, 0.45)';
          ctx.lineWidth = 1;
          ctx.strokeRect(-baseCardW / 2 + 9, -halfH + 9, baseCardW - 18, baseCardH - 18);

          // Subtle ruled letter lines
          ctx.strokeStyle = 'rgba(180, 150, 102, 0.22)';
          ctx.lineWidth = 0.9;
          for (let ly = -54; ly <= 84; ly += 26) {
            ctx.beginPath();
            ctx.moveTo(-baseCardW / 2 + 24, ly);
            ctx.lineTo(baseCardW / 2 - 24, ly);
            ctx.stroke();
          }

          // Header on upper half
          ctx.fillStyle = '#82613b';
          ctx.font = 'italic 14px Georgia, serif';
          ctx.textAlign = 'center';
          ctx.fillText(`Dear ${a.herName}, Merry Christmas`, 0, -68);

          // Tiny gold decorative divider below header
          ctx.strokeStyle = 'rgba(186, 148, 86, 0.5)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(-36, -50);
          ctx.lineTo(36, -50);
          ctx.stroke();

          if (drawDoodlesHere) {
            const dScale = 0.62;
            const dGap = 18 * (dScale / 1.1);
            const dY = 56;
            drawDoodlePerson(ctx, -dGap, dY, dScale, a.herGender, true, true, t, '#2d2620');
            drawDoodlePerson(ctx, dGap, dY, dScale, a.meGender, true, false, t, '#2d2620');

            // Floating vector heart above joined hands
            ctx.save();
            ctx.translate(0, dY - 50 * dScale);
            ctx.scale(0.75 * dScale, 0.75 * dScale);
            ctx.fillStyle = '#fb7185';
            ctx.beginPath();
            ctx.moveTo(0, 6);
            ctx.bezierCurveTo(-12, -2, -12, -14, 0, -6);
            ctx.bezierCurveTo(12, -14, 12, -2, 0, 6);
            ctx.fill();
            ctx.restore();
          }
        };

        // Pre-paper transition: hand-holding doodles shrink smoothly onto the lower half of the appearing sheet
        if (paperP < 0.99 && letterAlpha > 0.02) {
          // Appear full parchment behind doodles as paperP ramps 0 -> 1
          if (paperP > 0.01) {
            ctx.save();
            ctx.translate(0, paperOriginY);
            ctx.scale(0.92 + paperP * 0.08, 0.92 + paperP * 0.08);
            ctx.globalAlpha = paperP * letterAlpha;
            ctx.shadowColor = 'rgba(0,0,0,0.42)';
            ctx.shadowBlur = 24;
            drawStationeryFrontContent(false);
            ctx.restore();
          }

          const doodleScale = 1.1 - paperP * 0.48;
          const doodleGap = 18 * (doodleScale / 1.1);
          const doodleY = paperP * (paperOriginY + 56);
          const doodleStroke = paperP > 0.48 ? '#2d2620' : '#f8fafc';
          ctx.save();
          ctx.globalAlpha = letterAlpha;
          drawDoodlePerson(ctx, -doodleGap, doodleY, doodleScale, a.herGender, true, true, t, doodleStroke);
          drawDoodlePerson(ctx, doodleGap, doodleY, doodleScale, a.meGender, true, false, t, doodleStroke);

          const heartPop = Math.min(1, lt * 3) * doodleScale;
          ctx.save();
          ctx.translate(0, doodleY - 50 * doodleScale);
          ctx.scale(heartPop * 0.75, heartPop * 0.75);
          ctx.fillStyle = '#fb7185';
          ctx.beginPath();
          ctx.moveTo(0, 6);
          ctx.bezierCurveTo(-12, -2, -12, -14, 0, -6);
          ctx.bezierCurveTo(12, -14, 12, -2, 0, 6);
          ctx.fill();
          ctx.restore();
          ctx.restore();
        } else if (letterAlpha > 0.02) {
          // Authentic 3D hinged half-fold (clipped cleanly above envelope bottom so it slides inside)
          ctx.save();
          if (slideP > 0.01) {
            ctx.beginPath();
            ctx.rect(-baseCardW, -h, baseCardW * 2, h + botY - 4);
            ctx.clip();
          }
          ctx.translate(0, paperOriginY);
          ctx.globalAlpha = letterAlpha;

          // (A) Stationary Bottom Half (y = 0 -> +halfH) containing the hand-holding doodles
          ctx.save();
          ctx.beginPath();
          ctx.rect(-baseCardW / 2 - 4, 0, baseCardW + 8, halfH + 6);
          ctx.clip();
          ctx.shadowColor = 'rgba(0,0,0,0.42)';
          ctx.shadowBlur = 22;
          drawStationeryFrontContent(true);
          ctx.shadowBlur = 0;

          // Dynamic cast shadow thrown onto bottom half by the closing top flap
          if (foldP > 0.02) {
            const shadowDepth = Math.min(halfH, 16 + sinA * halfH * 0.72 + (foldAngle > Math.PI / 2 ? (-cosA) * halfH : 0));
            const castGrad = ctx.createLinearGradient(0, 0, 0, Math.max(12, shadowDepth));
            castGrad.addColorStop(0, `rgba(68, 48, 26, ${0.18 + sinA * 0.24})`);
            castGrad.addColorStop(0.65, `rgba(68, 48, 26, ${0.06 + sinA * 0.12})`);
            castGrad.addColorStop(1, 'rgba(68, 48, 26, 0)');
            ctx.fillStyle = castGrad;
            ctx.fillRect(-baseCardW / 2, 0, baseCardW, shadowDepth);
          }
          ctx.restore();

          // (B) Hinged Top Half rotating 0° -> 180° around the center crease (y = 0)
          if (cosA >= 0) {
            // 0° -> 90°: Front face foreshortening & tilting away from overhead light
            ctx.save();
            ctx.scale(1, Math.max(0.004, cosA));
            ctx.beginPath();
            ctx.rect(-baseCardW / 2 - 4, -halfH - 4, baseCardW + 8, halfH + 4);
            ctx.clip();
            drawStationeryFrontContent(false);

            // Progressive grazing-angle paper shading
            ctx.fillStyle = `rgba(92, 68, 38, ${(1 - cosA) * 0.3})`;
            ctx.fillRect(-baseCardW / 2, -halfH, baseCardW, halfH);
            ctx.restore();
          } else {
            // 90° -> 180°: Back side of the folded parchment closing down over the doodles
            const backH = Math.max(2, (-cosA) * halfH);
            ctx.save();

            // Soft shadow under the moving leading edge of the folded flap
            ctx.shadowColor = `rgba(48, 32, 16, ${0.28 * sinA + 0.12})`;
            ctx.shadowBlur = 12;
            ctx.shadowOffsetY = 4;

            const backGrad = ctx.createLinearGradient(0, 0, 0, backH);
            const lit = 0.72 + (-cosA) * 0.28;
            backGrad.addColorStop(0, `rgb(${Math.round(238 * lit)}, ${Math.round(224 * lit)}, ${Math.round(196 * lit)})`);
            backGrad.addColorStop(0.6, `rgb(${Math.round(248 * lit)}, ${Math.round(238 * lit)}, ${Math.round(216 * lit)})`);
            backGrad.addColorStop(1, `rgb(${Math.round(232 * lit)}, ${Math.round(216 * lit)}, ${Math.round(186 * lit)})`);
            ctx.fillStyle = backGrad;
            ctx.beginPath();
            ctx.roundRect(-baseCardW / 2, 0, baseCardW, backH, [2, 2, 7, 7]);
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            // Delicate inner gold border peeking on the folded paper back
            if (backH > 22) {
              ctx.strokeStyle = 'rgba(186, 148, 86, 0.32)';
              ctx.lineWidth = 0.9;
              ctx.strokeRect(-baseCardW / 2 + 9, 6, baseCardW - 18, backH - 14);
            }

            // Crisp paper-fold bevel highlight along the top crease (y = 0)
            ctx.strokeStyle = 'rgba(255, 252, 244, 0.65)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(-baseCardW / 2 + 2, 0.8);
            ctx.lineTo(baseCardW / 2 - 2, 0.8);
            ctx.stroke();

            ctx.restore();
          }

          ctx.restore();
        }

        // 4. Sculpted Multi-Panel Front Envelope + Gold Foil Piping + 3D Hand-Stamped Wax Seal
        if (envAppearP > 0.01) {
          ctx.save();
          ctx.globalAlpha = envAppearP * exitAlpha;

          // Clip all front pocket panels neatly to the rounded envelope silhouette
          ctx.save();
          ctx.beginPath();
          ctx.roundRect(-envW / 2, topY, envW, envH, 9);
          ctx.clip();

          // Left side wing flap (lit softly from top-left)
          const leftWingGrad = ctx.createLinearGradient(-envW / 2, topY, 0, topY + envH * 0.55);
          leftWingGrad.addColorStop(0, '#2a324d');
          leftWingGrad.addColorStop(1, '#1d2338');
          ctx.fillStyle = leftWingGrad;
          ctx.beginPath();
          ctx.moveTo(-envW / 2, topY);
          ctx.lineTo(0, topY + envH * 0.53);
          ctx.lineTo(-envW / 2, botY);
          ctx.closePath();
          ctx.fill();

          // Right side wing flap (slightly deeper shade for 3D depth)
          const rightWingGrad = ctx.createLinearGradient(envW / 2, topY, 0, topY + envH * 0.55);
          rightWingGrad.addColorStop(0, '#232a42');
          rightWingGrad.addColorStop(1, '#171c2e');
          ctx.fillStyle = rightWingGrad;
          ctx.beginPath();
          ctx.moveTo(envW / 2, topY);
          ctx.lineTo(0, topY + envH * 0.53);
          ctx.lineTo(envW / 2, botY);
          ctx.closePath();
          ctx.fill();

          // Subtle crease shadow cast by bottom overlapping flap
          ctx.save();
          ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
          ctx.shadowBlur = 10;
          ctx.shadowOffsetY = -3;

          // Bottom overlapping trapezoid flap
          const botFlapGrad = ctx.createLinearGradient(0, topY + envH * 0.42, 0, botY);
          botFlapGrad.addColorStop(0, '#2c3452');
          botFlapGrad.addColorStop(0.55, '#202740');
          botFlapGrad.addColorStop(1, '#171d31');
          ctx.fillStyle = botFlapGrad;
          ctx.beginPath();
          ctx.moveTo(-envW / 2, botY);
          ctx.lineTo(-envW * 0.14, topY + envH * 0.45);
          ctx.quadraticCurveTo(0, topY + envH * 0.39, envW * 0.14, topY + envH * 0.45);
          ctx.lineTo(envW / 2, botY);
          ctx.closePath();
          ctx.fill();
          ctx.restore();

          // Delicate gold foil crease accent along side & bottom fold lines
          ctx.strokeStyle = 'rgba(245, 208, 128, 0.24)';
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.moveTo(-envW / 2, topY);
          ctx.lineTo(0, topY + envH * 0.52);
          ctx.lineTo(envW / 2, topY);
          ctx.stroke();

          ctx.beginPath();
          ctx.moveTo(-envW / 2, botY);
          ctx.lineTo(-envW * 0.14, topY + envH * 0.45);
          ctx.quadraticCurveTo(0, topY + envH * 0.39, envW * 0.14, topY + envH * 0.45);
          ctx.lineTo(envW / 2, botY);
          ctx.stroke();

          // Subtle gold foil typography & tiny star mark on bottom-right of envelope
          ctx.fillStyle = 'rgba(245, 208, 128, 0.42)';
          ctx.font = 'italic 9.5px Georgia, serif';
          ctx.textAlign = 'right';
          ctx.fillText('Winter Solstice · Dec 25', envW / 2 - 14, botY - 11);

          // Top Flap folding shut (only rendered on front once it crosses horizontal at flapCloseP >= 0.45)
          if (flapCloseP >= 0.45) {
            const closeT = (flapCloseP - 0.45) / 0.55;
            const flapTipY = topY + closeT * (envH * 0.56);

            // Dynamic shadow cast by closing flap onto the envelope pocket
            ctx.save();
            ctx.shadowColor = 'rgba(0, 0, 0, 0.52)';
            ctx.shadowBlur = 14;
            ctx.shadowOffsetY = 5;

            const topFlapGrad = ctx.createLinearGradient(0, topY, 0, flapTipY);
            topFlapGrad.addColorStop(0, '#323b5c');
            topFlapGrad.addColorStop(0.65, '#252c47');
            topFlapGrad.addColorStop(1, '#1d2338');
            ctx.fillStyle = topFlapGrad;
            ctx.beginPath();
            ctx.moveTo(-envW / 2, topY);
            ctx.lineTo(-10, flapTipY - 5);
            ctx.quadraticCurveTo(0, flapTipY + 2, 10, flapTipY - 5);
            ctx.lineTo(envW / 2, topY);
            ctx.closePath();
            ctx.fill();
            ctx.restore();

            // Double champagne-gold foil piping along the closing triangular flap
            ctx.strokeStyle = 'rgba(245, 208, 128, 0.62)';
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.moveTo(-envW / 2 + 2, topY + 1);
            ctx.lineTo(-10, flapTipY - 5);
            ctx.quadraticCurveTo(0, flapTipY + 2, 10, flapTipY - 5);
            ctx.lineTo(envW / 2 - 2, topY + 1);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(245, 208, 128, 0.24)';
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.moveTo(-envW / 2 + 12, topY + 4);
            ctx.lineTo(-8, flapTipY - 12);
            ctx.quadraticCurveTo(0, flapTipY - 6, 8, flapTipY - 12);
            ctx.lineTo(envW / 2 - 12, topY + 4);
            ctx.stroke();
          }

          ctx.restore(); // end rounded envelope clip

          // Outer gold foil rim border around the entire envelope
          ctx.strokeStyle = 'rgba(245, 208, 128, 0.55)';
          ctx.lineWidth = 1.3;
          ctx.beginPath();
          ctx.roundRect(-envW / 2, topY, envW, envH, 9);
          ctx.stroke();

          // 5. Hand-Poured 3D Sculpted Crimson Wax Seal with Embossed 8-Point North Star
          if (flapCloseP > 0.65) {
            const sealScale = easeOutCubic((flapCloseP - 0.65) / 0.35);
            const sy = topY + envH * 0.53;
            const baseR = 16.5 * sealScale;

            ctx.save();
            ctx.translate(0, sy);

            // Soft warm halo + contact shadow underneath the wax seal
            ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
            ctx.shadowBlur = 10;
            ctx.shadowOffsetY = 3;

            // Organic hand-poured molten wax outer rim (gentle irregular scallop)
            const waxGrad = ctx.createRadialGradient(-baseR * 0.28, -baseR * 0.32, baseR * 0.1, 0, 0, baseR * 1.15);
            waxGrad.addColorStop(0, '#e11d48');
            waxGrad.addColorStop(0.55, '#9f1239');
            waxGrad.addColorStop(1, '#680b24');
            ctx.fillStyle = waxGrad;
            ctx.beginPath();
            for (let aIdx = 0; aIdx <= 36; aIdx++) {
              const ang = (aIdx / 36) * Math.PI * 2;
              const wobble = 1 + Math.sin(ang * 5) * 0.045 + Math.cos(ang * 3 + 1.1) * 0.035;
              const rx = Math.cos(ang) * baseR * wobble;
              const ry = Math.sin(ang) * baseR * wobble;
              if (aIdx === 0) ctx.moveTo(rx, ry);
              else ctx.lineTo(rx, ry);
            }
            ctx.closePath();
            ctx.fill();
            ctx.shadowBlur = 0;
            ctx.shadowOffsetY = 0;

            // Recessed stamped inner circle ridge (3D bevel)
            ctx.strokeStyle = 'rgba(255, 205, 215, 0.38)';
            ctx.lineWidth = 1.2 * sealScale;
            ctx.beginPath();
            ctx.arc(0, 0, baseR * 0.72, 0, Math.PI * 2);
            ctx.stroke();

            ctx.strokeStyle = 'rgba(70, 5, 22, 0.55)';
            ctx.lineWidth = 1.0 * sealScale;
            ctx.beginPath();
            ctx.arc(0, 0.7 * sealScale, baseR * 0.66, 0, Math.PI * 2);
            ctx.stroke();

            // Embossed champagne-gold 8-point North Star emblem in center
            ctx.fillStyle = '#fde68a';
            ctx.shadowColor = 'rgba(253, 230, 138, 0.65)';
            ctx.shadowBlur = 8;
            const sr = 7.4 * sealScale;
            const drawStar = (outerR, innerR, rot = 0) => {
              ctx.beginPath();
              for (let k = 0; k < 8; k++) {
                const rad = k % 2 === 0 ? outerR : innerR;
                const ang = rot + (k * Math.PI) / 4;
                const px = Math.cos(ang) * rad;
                const py = Math.sin(ang) * rad;
                if (k === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
              }
              ctx.closePath();
              ctx.fill();
            };
            drawStar(sr, sr * 0.24, -Math.PI / 2);
            ctx.globalAlpha = envAppearP * exitAlpha * 0.72;
            drawStar(sr * 0.62, sr * 0.18, -Math.PI / 4);

            // Tiny glossy specular highlight on top-left of wax bead
            ctx.shadowBlur = 0;
            ctx.fillStyle = 'rgba(255, 240, 245, 0.42)';
            ctx.beginPath();
            ctx.ellipse(-baseR * 0.36, -baseR * 0.38, baseR * 0.22, baseR * 0.11, -0.65, 0, Math.PI * 2);
            ctx.fill();

            ctx.restore();
          }
          ctx.restore();
        }

        ctx.restore();
      }

      // Dragging stardust trail
      for (let i = a.sparkTrail.length - 1; i >= 0; i--) {
        const sp = a.sparkTrail[i];
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.life -= 0.03;
        if (sp.life <= 0) {
          a.sparkTrail.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = sp.life;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size * sp.life, 0, Math.PI * 2);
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
  }, [phase, accentColor, senderName]);

  if (phase === 'done') return null;

  const handleSubmit = (e) => {
    e.preventDefault();
    const trimmed = nameInput.trim();
    if (!trimmed) {
      setShake(true);
      setHint('别害羞，告诉我你的名字呀');
      playChime(0, 0.08);
      setTimeout(() => setShake(false), 450);
      return;
    }

    const w = window.innerWidth;
    const h = window.innerHeight;
    const isNarrow = w < 640;
    const rect = modalRef.current?.getBoundingClientRect() || {
      left: w * 0.25,
      top: h * 0.25,
      width: w * 0.5,
      height: h * 0.5,
    };

    const nameFontSize = isNarrow ? 44 : 68;
    const comboFontSize = isNarrow ? 36 : 54;
    const questionFontSize = isNarrow ? 22 : 34;

    // Sample Shape 1 ({name} centered)
    const shape1 = sampleTextPoints(trimmed, nameFontSize, w * 0.5, h * 0.5, isNarrow ? 3 : 3);
    // Measure Shape 3 ("你好呀 " + {name}) centered as a single unified composition
    const shape2Sample = sampleTextPoints('你好呀', comboFontSize, 0, 0, isNarrow ? 3 : 3);
    const shape1Small = sampleTextPoints(trimmed, comboFontSize, 0, 0, isNarrow ? 3 : 3);
    const gap = isNarrow ? 16 : 24;
    const totalW = shape2Sample.width + gap + shape1Small.width;
    const helloCenterX = w * 0.5 - totalW / 2 + shape2Sample.width / 2;
    const nameRightCenterX = w * 0.5 + totalW / 2 - shape1Small.width / 2;

    const shape2Final = sampleTextPoints('你好呀', comboFontSize, helloCenterX, h * 0.5, isNarrow ? 3 : 3);
    const shape1InCombo = sampleTextPoints(trimmed, comboFontSize, nameRightCenterX, h * 0.5, isNarrow ? 3 : 3);

    // Sample Question ("今年圣诞节想不想和我一起？")
    const qSample = sampleTextPoints(
      '今年圣诞节想不想和我一起？',
      questionFontSize,
      w * 0.5,
      h * 0.5 + (isNarrow ? 34 : 44),
      isNarrow ? 2 : 3
    );

    const a = animRef.current;
    a.herName = trimmed;
    a.herGender = gender;
    a.meGender = 'male';

    // Shatter modal into particles that map to Shape 1 -> Shape 3 right-slot
    const count = Math.max(shape1.pts.length, shape1InCombo.pts.length);
    a.particles = Array.from({ length: count }, (_, i) => {
      const p1 = shape1.pts[i % shape1.pts.length];
      const p3 = shape1InCombo.pts[i % shape1InCombo.pts.length];
      const sx = rect.left + Math.random() * rect.width;
      const sy = rect.top + Math.random() * rect.height;
      const ang = Math.random() * Math.PI * 2;
      return {
        x: sx,
        y: sy,
        sx,
        sy,
        nx: p1.x,
        ny: p1.y,
        c3x: p3.x,
        c3y: p3.y,
        dvx: Math.cos(ang) * (0.6 + Math.random()),
        dvy: Math.sin(ang) * (0.6 + Math.random()),
        size: isNarrow ? 1.5 : 1.85,
        phase: Math.random() * Math.PI * 2,
        color: i % 3 === 0 ? '#ffffff' : accentColor,
      };
    });

    // Shape 2 ("你好呀") particles fly in from the left
    a.helloParticles = shape2Final.pts.map((pt, i) => {
      const ang = Math.random() * Math.PI * 2;
      return {
        sx: pt.x - 140 - Math.random() * 120,
        sy: pt.y + (Math.random() - 0.5) * 90,
        tx: pt.x,
        ty: pt.y,
        dvx: Math.cos(ang) * (0.6 + Math.random()),
        dvy: Math.sin(ang) * (0.6 + Math.random()),
        size: isNarrow ? 1.45 : 1.75,
        phase: Math.random() * Math.PI * 2,
        color: i % 3 === 0 ? '#ffffff' : '#6ee7b7',
      };
    });

    // Question particles float up softly from below
    a.questionParticles = qSample.pts.map((pt, i) => {
      const ang = Math.random() * Math.PI * 2;
      return {
        sx: pt.x + (Math.random() - 0.5) * 35,
        sy: pt.y + 50 + Math.random() * 40,
        tx: pt.x,
        ty: pt.y,
        dvx: Math.cos(ang) * (0.6 + Math.random()),
        dvy: Math.sin(ang) * (0.6 + Math.random()),
        size: isNarrow ? 1.25 : 1.55,
        color: i % 4 === 0 ? accentColor : '#f8fafc',
      };
    });

    setHerName(trimmed);
    a.subStage = 'shatter';
    a.stageStart = 0;
    playChime(5, 0.14);
    setPhase('story');
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040508] transition-opacity duration-700 ease-out"
      style={{ opacity: exiting ? 0 : 1, pointerEvents: exiting ? 'none' : 'auto' }}
    >
      <canvas
        ref={canvasRef}
        className={`absolute inset-0 h-full w-full touch-none ${
          phase === 'doodle' ? 'cursor-grab active:cursor-grabbing' : 'pointer-events-none'
        }`}
      />

      {/* Beat 1: Ask Name & Gender Modal */}
      {phase === 'ask' && (
        <div
          ref={modalRef}
          onMouseMove={(e) => {
            const r = modalRef.current?.getBoundingClientRect();
            if (!r) return;
            setModalGlow({ x: e.clientX - r.left, y: e.clientY - r.top, active: true });
          }}
          onMouseLeave={() => setModalGlow((g) => ({ ...g, active: false }))}
          className={`relative z-10 mx-4 w-full max-w-md rounded-3xl border border-white/20 p-7 text-center shadow-2xl transition-transform ${
            shake ? 'animate-bounce' : ''
          }`}
          style={{
            background:
              'linear-gradient(135deg, rgba(255,255,255,0.13) 0%, rgba(200,230,255,0.05) 55%, rgba(255,255,255,0.08) 100%)',
            backdropFilter: 'blur(28px) saturate(180%)',
            boxShadow:
              'inset 0 1px 1px rgba(255,255,255,0.45), inset 0 0 24px rgba(186,230,253,0.08), 0 30px 70px rgba(0,0,0,0.65)',
          }}
        >
          {/* Clipped inner cursor spotlight (never bleeds outside modal) */}
          <div
            aria-hidden
            className="pointer-events-none absolute inset-0 overflow-hidden rounded-3xl transition-opacity duration-300"
            style={{ opacity: modalGlow.active ? 1 : 0 }}
          >
            <div
              className="h-full w-full"
              style={{
                background: `radial-gradient(260px circle at ${modalGlow.x}px ${modalGlow.y}px, rgba(255, 248, 228, 0.16) 0%, rgba(186, 230, 253, 0.06) 45%, transparent 72%)`,
              }}
            />
          </div>

          {/* Thin Frosted Snow Cap along the top edge of the modal */}
          <svg
            aria-hidden
            viewBox="0 0 420 20"
            preserveAspectRatio="none"
            className="pointer-events-none absolute -top-[6px] left-5 right-5 h-[16px] w-[calc(100%-2.5rem)]"
            style={{ filter: 'drop-shadow(0 2px 5px rgba(200, 232, 255, 0.35))' }}
          >
            <defs>
              <linearGradient id="modalSnowGrad" x1="0" y1="0" x2="0" y2="1">
                <stop offset="0%" stopColor="#ffffff" stopOpacity="0.94" />
                <stop offset="65%" stopColor="#e0f2fe" stopOpacity="0.72" />
                <stop offset="100%" stopColor="#bae6fd" stopOpacity="0.14" />
              </linearGradient>
            </defs>
            <path
              d="M 2 8 Q 26 1 56 6 T 114 4 Q 148 0 186 6 T 248 4 Q 284 0 322 6 T 376 4 Q 398 1 418 8 Q 406 12 388 10 Q 370 15 352 9 Q 328 12 304 14 Q 282 9 258 11 Q 232 16 208 9 Q 180 12 154 14 Q 128 9 102 12 Q 76 15 52 9 Q 28 12 12 10 Z"
              fill="url(#modalSnowGrad)"
            />
            <circle cx="92" cy="5" r="1.2" fill="#ffffff" opacity="0.95" />
            <circle cx="222" cy="4.2" r="1.3" fill="#ffffff" opacity="0.9" />
            <circle cx="338" cy="5.4" r="1.1" fill="#ffffff" opacity="0.88" />
          </svg>

          {/* Top-Right Corner Frozen Frost & Ice Crystals */}
          <div
            aria-hidden
            className="pointer-events-none absolute right-0 top-0 h-20 w-28 overflow-hidden rounded-tr-3xl"
            style={{
              background:
                'radial-gradient(ellipse at 92% 8%, rgba(224, 242, 254, 0.4) 0%, rgba(186, 230, 253, 0.14) 48%, transparent 78%)',
            }}
          >
            <svg viewBox="0 0 112 80" fill="none" className="h-full w-full opacity-85">
              <path
                d="M 108 6 Q 86 14 70 28 M 96 12 L 88 26 M 82 20 L 70 18 M 102 18 Q 92 34 80 46 M 96 28 L 105 36 M 88 38 L 76 40"
                stroke="#e0f2fe"
                strokeWidth="1.05"
                strokeLinecap="round"
                opacity="0.72"
              />
              <path
                d="M 56 2 L 59 11 L 62 2 M 74 2 L 77 14 L 80 3 M 92 4 L 95 13 L 98 6"
                fill="rgba(224, 242, 254, 0.5)"
              />
              <circle cx="88" cy="14" r="1.2" fill="#ffffff" opacity="0.9" />
              <circle cx="98" cy="26" r="1" fill="#ffffff" opacity="0.8" />
            </svg>
          </div>

          {/* Bottom-Left Corner Frozen Frost & Ice Crystals */}
          <div
            aria-hidden
            className="pointer-events-none absolute bottom-0 left-0 h-20 w-28 overflow-hidden rounded-bl-3xl"
            style={{
              background:
                'radial-gradient(ellipse at 8% 92%, rgba(224, 242, 254, 0.38) 0%, rgba(186, 230, 253, 0.14) 48%, transparent 78%)',
            }}
          >
            <svg viewBox="0 0 112 80" fill="none" className="h-full w-full opacity-85">
              <path
                d="M 4 74 Q 26 66 42 52 M 16 68 L 24 54 M 30 60 L 42 62 M 10 62 Q 20 46 32 34 M 16 52 L 7 44 M 24 42 L 36 40"
                stroke="#e0f2fe"
                strokeWidth="1.05"
                strokeLinecap="round"
                opacity="0.72"
              />
              <path
                d="M 6 72 L 20 66 L 12 78 Z M 22 78 L 36 70 L 32 79 Z"
                fill="rgba(224, 242, 254, 0.32)"
              />
              <circle cx="24" cy="64" r="1.2" fill="#ffffff" opacity="0.9" />
              <circle cx="14" cy="52" r="1" fill="#ffffff" opacity="0.8" />
            </svg>
          </div>

          <div className="mb-2 flex justify-center" style={{ color: accentColor }}>
            <Snowflake size={20} />
          </div>
          <div className="text-[10px] font-mono tracking-[0.38em] text-white/55 uppercase">
            <DecryptedText text="WINTER SOLSTICE · 2026" />
          </div>
          <h2
            className="mt-2.5 text-2xl italic tracking-wide text-white/95 sm:text-3xl"
            style={{ fontFamily: 'var(--font-serif)' }}
          >
            {giftMsg || '在这个下雪的冬夜，先告诉我怎么称呼你'}
          </h2>

          <form onSubmit={handleSubmit} className="mt-5 space-y-4">
            <input
              type="text"
              autoFocus
              maxLength={10}
              value={nameInput}
              onChange={(e) => {
                setNameInput(e.target.value);
                if (hint) setHint('');
              }}
              placeholder="输入你的称呼..."
              className="w-full rounded-2xl border border-white/18 bg-white/[0.06] px-4 py-3 text-center text-base text-white placeholder-white/40 outline-none transition focus:border-white/40 focus:bg-white/[0.1] sm:text-sm"
            />

            {/* Gender Selector for Doodle Character */}
            <div className="flex items-center justify-center gap-3">
              {[
                { id: 'female', label: '女生' },
                { id: 'male', label: '男生' },
              ].map((opt) => {
                const active = gender === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setGender(opt.id)}
                    className="cursor-pointer rounded-full border px-4 py-1.5 text-xs font-medium transition"
                    style={{
                      borderColor: active ? accentColor : 'rgba(255,255,255,0.16)',
                      backgroundColor: active ? `${accentColor}26` : 'rgba(255,255,255,0.04)',
                      color: active ? '#ffffff' : 'rgba(255,255,255,0.65)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            {hint && <div className="text-xs text-amber-200/90">{hint}</div>}

            <div className="flex justify-center pt-1">
              <StarBorder type="submit" color={accentColor} speed="3.4s">
                <span className="px-2 py-0.5 text-xs">确认开启</span>
              </StarBorder>
            </div>
          </form>
        </div>
      )}

      {/* Beat 5: Prompt for dragging the two doodle characters together */}
      {phase === 'doodle' && (
        <div className="pointer-events-none fixed inset-x-0 top-14 z-20 flex flex-col items-center px-6 text-center">
          <div className="text-[10px] font-mono tracking-[0.36em] text-white/55 uppercase">
            <ShinyText text="BRING US TOGETHER" speed={3.2} />
          </div>
          <h3 className="mt-2.5 text-base font-medium tracking-wide text-white/95 sm:text-xl">
            {herName}，把左边的小人拖到「{senderName}」身边牵起手吧
          </h3>
          <p className="mt-1.5 text-xs text-white/50">（按住左侧小人向右拖动，或轻点右侧小人靠近）</p>
        </div>
      )}
    </div>
  );
}

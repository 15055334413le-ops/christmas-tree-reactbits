import { useEffect, useRef, useState } from 'react';
import { playChime, playStarBurst } from '../utils/soundEngine';

/**
 * Interactive 3D-Projected Christmas Tree Canvas
 * - 1,450+ foliage particles + 260 spiraling light ribbon particles + 3D ornaments
 * - Supports 3 morphing shapes: 'tree' | 'galaxy' | 'snowglobe'
 * - Drag-to-spin with momentum, hover ornament tooltips, click-to-chime + ripple
 * - Shooting star animation when a new wish ornament is launched
 */
export default function ChristmasTreeCanvas({
  theme,
  mode = 'tree',
  snowLevel = 'gentle',
  wishes = [],
  burstSignal = 0,
  beatPulse = 0,
  onSelectWish,
  onStatsUpdate,
}) {
  const canvasRef = useRef(null);
  const stateRef = useRef({
    rotY: 0,
    rotX: 0.08,
    velY: 0.0045,
    isDragging: false,
    lastX: 0,
    lastY: 0,
    zoom: 1,
    mouseX: -9999,
    mouseY: -9999,
    rippleTime: -1,
    rippleY: 0,
    pulseEnergy: 0,
    hoveredOrnament: null,
  });

  const propsRef = useRef({ theme, mode, snowLevel, wishes, onSelectWish, onStatsUpdate });
  propsRef.current = { theme, mode, snowLevel, wishes, onSelectWish, onStatsUpdate };

  const [tooltip, setTooltip] = useState(null);

  // Trigger supernova / fireworks burst when burstSignal increments
  const fireworksRef = useRef([]);
  const shootingStarsRef = useRef([]);
  const prevWishesCount = useRef(wishes.length);

  useEffect(() => {
    if (burstSignal > 0) {
      stateRef.current.pulseEnergy = 1.6;
      stateRef.current.rippleTime = performance.now();
      stateRef.current.rippleY = 180;
      const w = window.innerWidth;
      const h = window.innerHeight;
      for (let b = 0; b < 4; b++) {
        const cx = w * (0.25 + Math.random() * 0.5);
        const cy = h * (0.14 + Math.random() * 0.35);
        const col = theme.ornamentPalette[b % theme.ornamentPalette.length];
        for (let i = 0; i < 44; i++) {
          const ang = (Math.PI * 2 * i) / 44 + Math.random() * 0.15;
          const spd = 1.8 + Math.random() * 4.2;
          fireworksRef.current.push({
            x: cx,
            y: cy,
            vx: Math.cos(ang) * spd,
            vy: Math.sin(ang) * spd,
            alpha: 1,
            color: col,
            size: 1.5 + Math.random() * 2,
          });
        }
      }
    }
  }, [burstSignal, theme]);

  useEffect(() => {
    if (beatPulse > 0) {
      stateRef.current.pulseEnergy = Math.min(1.2, stateRef.current.pulseEnergy + 0.55);
    }
  }, [beatPulse]);

  // Spawn a shooting star when a new wish is added
  useEffect(() => {
    if (wishes.length > prevWishesCount.current) {
      const latest = wishes[wishes.length - 1];
      shootingStarsRef.current.push({
        x: Math.random() * window.innerWidth * 0.4,
        y: 40 + Math.random() * 90,
        tx: window.innerWidth * 0.5,
        ty: window.innerHeight * 0.45,
        progress: 0,
        color: latest?.color || '#fde047',
      });
      stateRef.current.pulseEnergy = 1.1;
    }
    prevWishesCount.current = wishes.length;
  }, [wishes]);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');

    // Generate static tree particles once
    const FOLIAGE_COUNT = 1400;
    const RIBBON_COUNT = 280;
    const STAR_FIELD_COUNT = 140;

    const foliage = Array.from({ length: FOLIAGE_COUNT }, (_, i) => {
      const t = i / FOLIAGE_COUNT; // 0 top -> 1 bottom
      const yTree = -220 + t * 420;
      const tierWave = Math.sin(t * Math.PI * 7) * 14 * t;
      const maxR = Math.pow(t, 0.88) * 185 + Math.max(0, tierWave);
      const r = maxR * (0.35 + 0.65 * Math.sqrt(Math.random()));
      const angle = Math.random() * Math.PI * 2;

      // Galaxy target coordinates
      const arm = i % 3;
      const gAngle = t * Math.PI * 5 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.5;
      const gRadius = 28 + t * 235;

      return {
        t,
        yTree,
        xTree: Math.cos(angle) * r,
        zTree: Math.sin(angle) * r,
        xGalaxy: Math.cos(gAngle) * gRadius,
        yGalaxy: (Math.random() - 0.5) * 55 * (1 - t * 0.5),
        zGalaxy: Math.sin(gAngle) * gRadius,
        x: Math.cos(angle) * r,
        y: yTree,
        z: Math.sin(angle) * r,
        size: 1.1 + Math.random() * 2.1,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % 5,
        isLight: Math.random() < 0.14,
      };
    });

    const ribbon = Array.from({ length: RIBBON_COUNT }, (_, i) => {
      const t = i / RIBBON_COUNT;
      const yTree = -212 + t * 408;
      const radius = Math.pow(t, 0.88) * 194 + 8;
      const angle = t * Math.PI * 11.5;

      const gAngle = t * Math.PI * 8;
      const gRadius = 20 + t * 245;

      return {
        t,
        xTree: Math.cos(angle) * radius,
        yTree,
        zTree: Math.sin(angle) * radius,
        xGalaxy: Math.cos(gAngle) * gRadius,
        yGalaxy: Math.sin(t * Math.PI * 4) * 32,
        zGalaxy: Math.sin(gAngle) * gRadius,
        x: Math.cos(angle) * radius,
        y: yTree,
        z: Math.sin(angle) * radius,
        phase: i * 0.25,
      };
    });

    const bgStars = Array.from({ length: STAR_FIELD_COUNT }, () => ({
      x: Math.random(),
      y: Math.random() * 0.85,
      r: 0.5 + Math.random() * 1.4,
      phase: Math.random() * Math.PI * 2,
    }));

    const snowflakes = Array.from({ length: 190 }, () => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      r: 0.8 + Math.random() * 2.4,
      vy: 0.4 + Math.random() * 1.4,
      vx: (Math.random() - 0.5) * 0.4,
      alpha: 0.25 + Math.random() * 0.65,
      phase: Math.random() * Math.PI * 2,
    }));

    // Built-in decorative ornaments
    const baseOrnaments = Array.from({ length: 18 }, (_, i) => {
      const t = 0.15 + (i / 18) * 0.78;
      const radius = Math.pow(t, 0.88) * 185 + 6;
      const angle = i * 2.39996; // Golden angle distribution
      return {
        id: `base-${i}`,
        t,
        xTree: Math.cos(angle) * radius,
        yTree: -210 + t * 400,
        zTree: Math.sin(angle) * radius,
        size: 5.5 + (i % 3) * 1.4,
        colorIdx: i % 5,
        label: [
          'Merry Christmas!',
          'Peace & Joy',
          'Warm Winter Wishes',
          'Starlight Magic',
          'Happy Holidays',
          'Season of Wonder',
        ][i % 6],
        isWish: false,
      };
    });

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = window.innerWidth * dpr;
      canvas.height = window.innerHeight * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let raf = 0;
    let lastStatsTick = 0;
    let renderedOrnaments = [];
    let renderedStar = { x: 0, y: 0, r: 22 };

    const render = (now) => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const s = stateRef.current;
      const { theme: th, mode: m, snowLevel: snowLvl, wishes: wishList, onStatsUpdate: statsCb } =
        propsRef.current;

      ctx.clearRect(0, 0, w, h);

      // Draw subtle twinkling background stars
      for (let i = 0; i < bgStars.length; i++) {
        const st = bgStars[i];
        const tw = 0.35 + 0.65 * Math.sin(now * 0.002 + st.phase);
        ctx.fillStyle = `rgba(255, 255, 255, ${tw * 0.55})`;
        ctx.beginPath();
        ctx.arc(st.x * w, st.y * h, st.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Physics for rotation & pulse
      if (!s.isDragging) {
        s.rotY += s.velY;
        s.velY += (0.0042 - s.velY) * 0.025;
      }
      s.pulseEnergy *= 0.94;

      const cx = w * 0.5;
      const cy = h * 0.52;
      const fov = 620 * s.zoom;
      const cosY = Math.cos(s.rotY);
      const sinY = Math.sin(s.rotY);
      const cosX = Math.cos(s.rotX);
      const sinX = Math.sin(s.rotX);

      const project = (px, py, pz) => {
        // Rotate Y
        const x1 = px * cosY - pz * sinY;
        const z1 = pz * cosY + px * sinY;
        // Rotate X
        const y2 = py * cosX - z1 * sinX;
        const z2 = z1 * cosX + py * sinX;
        const scale = fov / (fov + z2 + 240);
        return {
          sx: cx + x1 * scale,
          sy: cy + y2 * scale,
          z: z2,
          scale,
        };
      };

      const isGalaxy = m === 'galaxy';
      const lerpSpeed = 0.065;

      // Ambient glow behind tree
      const glowGrad = ctx.createRadialGradient(cx, cy, 10, cx, cy, 290 * s.zoom);
      glowGrad.addColorStop(0, th.spotlight);
      glowGrad.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = glowGrad;
      ctx.fillRect(0, 0, w, h);

      // Ground reflection ring (tree & snowglobe modes)
      if (!isGalaxy) {
        ctx.save();
        ctx.translate(cx, cy + 225 * s.zoom);
        ctx.scale(1, 0.28);
        const ringGrad = ctx.createRadialGradient(0, 0, 20, 0, 0, 220 * s.zoom);
        ringGrad.addColorStop(0, th.spotlight);
        ringGrad.addColorStop(0.65, 'rgba(255,255,255,0.03)');
        ringGrad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = ringGrad;
        ctx.beginPath();
        ctx.arc(0, 0, 220 * s.zoom, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Collect depth-sorted drawables
      const drawList = [];

      // Trunk particles in tree/snowglobe mode
      if (!isGalaxy) {
        for (let k = 0; k < 28; k++) {
          const ty = 195 + (k / 28) * 38;
          const ang = (k * 0.9) % (Math.PI * 2);
          const p = project(Math.cos(ang) * 14, ty, Math.sin(ang) * 14);
          drawList.push({
            z: p.z,
            sx: p.sx,
            sy: p.sy,
            r: 3.2 * p.scale,
            color: '#92400e',
            alpha: 0.72,
            glow: false,
          });
        }
      }

      // Ripple wave calculation
      const rippleElapsed = s.rippleTime > 0 ? (now - s.rippleTime) / 1000 : 99;
      const rippleFrontY = s.rippleY - rippleElapsed * 420;

      // Foliage particles
      for (let i = 0; i < foliage.length; i++) {
        const pt = foliage[i];
        const tx = isGalaxy ? pt.xGalaxy : pt.xTree;
        const ty = isGalaxy ? pt.yGalaxy : pt.yTree;
        const tz = isGalaxy ? pt.zGalaxy : pt.zTree;
        pt.x += (tx - pt.x) * lerpSpeed;
        pt.y += (ty - pt.y) * lerpSpeed;
        pt.z += (tz - pt.z) * lerpSpeed;

        const p = project(pt.x, pt.y, pt.z);
        if (p.scale <= 0) continue;

        let alpha = 0.5 + 0.45 * Math.sin(now * 0.003 + pt.phase);
        let radius = pt.size * p.scale;
        let color = th.foliageColors[pt.colorIdx % th.foliageColors.length];

        if (pt.isLight) {
          const twinkle = 0.5 + 0.5 * Math.sin(now * 0.006 + pt.phase * 2);
          alpha = 0.55 + 0.45 * twinkle;
          radius *= 1.35 + s.pulseEnergy * 0.45;
          color = th.ornamentPalette[i % th.ornamentPalette.length];
        }

        // Ripple highlight
        if (rippleElapsed < 1.3 && Math.abs(pt.y - rippleFrontY) < 36) {
          alpha = 1;
          radius *= 1.6;
          color = '#ffffff';
        }

        drawList.push({
          z: p.z,
          sx: p.sx,
          sy: p.sy,
          r: radius,
          color,
          alpha: Math.min(1, alpha + s.pulseEnergy * 0.25),
          glow: pt.isLight,
        });
      }

      // Spiraling garland ribbon particles
      for (let i = 0; i < ribbon.length; i++) {
        const rb = ribbon[i];
        const tx = isGalaxy ? rb.xGalaxy : rb.xTree;
        const ty = isGalaxy ? rb.yGalaxy : rb.yTree;
        const tz = isGalaxy ? rb.zGalaxy : rb.zTree;
        rb.x += (tx - rb.x) * lerpSpeed;
        rb.y += (ty - rb.y) * lerpSpeed;
        rb.z += (tz - rb.z) * lerpSpeed;

        const p = project(rb.x, rb.y, rb.z);
        if (p.scale <= 0) continue;
        const pulse = 0.65 + 0.35 * Math.sin(now * 0.005 - rb.phase);
        drawList.push({
          z: p.z,
          sx: p.sx,
          sy: p.sy,
          r: (1.9 + pulse * 0.9 + s.pulseEnergy * 0.8) * p.scale,
          color: th.ribbonColor,
          alpha: 0.72 + pulse * 0.28,
          glow: true,
        });
      }

      // Combine base ornaments + user wishes
      const allOrnaments = [
        ...baseOrnaments,
        ...wishList.map((wItem, idx) => {
          const t = 0.2 + ((idx * 0.17) % 0.72);
          const radius = Math.pow(t, 0.88) * 188 + 10;
          const angle = idx * 2.1 + 1.1;
          return {
            id: wItem.id,
            t,
            xTree: Math.cos(angle) * radius,
            yTree: -205 + t * 395,
            zTree: Math.sin(angle) * radius,
            size: 7.4,
            customColor: wItem.color,
            label: wItem.text,
            author: wItem.author,
            isWish: true,
          };
        }),
      ];

      renderedOrnaments = [];
      for (let i = 0; i < allOrnaments.length; i++) {
        const orn = allOrnaments[i];
        const ox = isGalaxy ? orn.xTree * 1.25 : orn.xTree;
        const oy = isGalaxy ? (i % 2 === 0 ? 18 : -18) : orn.yTree;
        const oz = isGalaxy ? orn.zTree * 1.25 : orn.zTree;
        const p = project(ox, oy, oz);
        if (p.scale <= 0) continue;

        const col = orn.customColor || th.ornamentPalette[orn.colorIdx % th.ornamentPalette.length];
        const isHovered = s.hoveredOrnament && s.hoveredOrnament.id === orn.id;
        const r = orn.size * p.scale * (isHovered ? 1.45 : 1);

        renderedOrnaments.push({
          ...orn,
          sx: p.sx,
          sy: p.sy,
          r: Math.max(r, 10),
          color: col,
          index: i,
        });

        drawList.push({
          z: p.z,
          sx: p.sx,
          sy: p.sy,
          r,
          color: col,
          alpha: 1,
          isOrnament: true,
          isWish: orn.isWish,
          isHovered,
        });
      }

      // Sort back-to-front
      drawList.sort((a, b) => b.z - a.z);

      for (let i = 0; i < drawList.length; i++) {
        const d = drawList[i];
        if (d.isOrnament) {
          ctx.save();
          if (d.isHovered || d.isWish) {
            ctx.shadowColor = d.color;
            ctx.shadowBlur = d.isHovered ? 22 : 14;
          }
          const grad = ctx.createRadialGradient(
            d.sx - d.r * 0.3,
            d.sy - d.r * 0.3,
            d.r * 0.1,
            d.sx,
            d.sy,
            d.r
          );
          grad.addColorStop(0, '#ffffff');
          grad.addColorStop(0.35, d.color);
          grad.addColorStop(1, 'rgba(0,0,0,0.45)');
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(d.sx, d.sy, d.r, 0, Math.PI * 2);
          ctx.fill();

          if (d.isWish) {
            ctx.strokeStyle = 'rgba(255,255,255,0.85)';
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(d.sx, d.sy, d.r + 3, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.restore();
        } else {
          ctx.globalAlpha = d.alpha;
          ctx.fillStyle = d.color;
          if (d.glow) {
            ctx.shadowColor = d.color;
            ctx.shadowBlur = 8;
          } else {
            ctx.shadowBlur = 0;
          }
          ctx.beginPath();
          ctx.arc(d.sx, d.sy, d.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.globalAlpha = 1;
      ctx.shadowBlur = 0;

      // Top North Star (hidden in galaxy center or glowing at apex)
      const starPos = project(0, isGalaxy ? 0 : -238, 0);
      renderedStar = { x: starPos.sx, y: starPos.sy, r: 24 * starPos.scale };
      const starPulse = 1 + 0.14 * Math.sin(now * 0.004) + s.pulseEnergy * 0.3;
      ctx.save();
      ctx.translate(starPos.sx, starPos.sy);
      ctx.shadowColor = th.starColor;
      ctx.shadowBlur = 28 * starPulse;
      ctx.fillStyle = th.starColor;

      // 4-point + 4-point star
      const outerR = 17 * starPos.scale * starPulse;
      const innerR = 5.5 * starPos.scale * starPulse;
      ctx.beginPath();
      for (let p = 0; p < 8; p++) {
        const ang = (p * Math.PI) / 4 + now * 0.0007;
        const rad = p % 2 === 0 ? outerR : innerR;
        const px = Math.cos(ang) * rad;
        const py = Math.sin(ang) * rad;
        if (p === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.closePath();
      ctx.fill();

      // Core white brilliance
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(0, 0, 4.5 * starPos.scale, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();

      // Snowglobe glass dome overlay
      if (m === 'snowglobe') {
        const globeR = 268 * s.zoom;
        ctx.save();
        const domeGrad = ctx.createRadialGradient(
          cx - globeR * 0.35,
          cy - globeR * 0.35,
          globeR * 0.1,
          cx,
          cy,
          globeR
        );
        domeGrad.addColorStop(0, 'rgba(255,255,255,0.12)');
        domeGrad.addColorStop(0.75, 'rgba(180,220,255,0.03)');
        domeGrad.addColorStop(1, 'rgba(255,255,255,0.22)');
        ctx.fillStyle = domeGrad;
        ctx.strokeStyle = 'rgba(255,255,255,0.28)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(cx, cy, globeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }

      // Snowfall particles
      const snowMult = snowLvl === 'blizzard' ? 2.6 : snowLvl === 'calm' ? 0 : 1;
      if (snowMult > 0) {
        const wind = s.mouseX > 0 ? ((s.mouseX - w / 2) / w) * 1.8 : 0;
        for (let i = 0; i < snowflakes.length; i++) {
          const sf = snowflakes[i];
          sf.y += sf.vy * snowMult;
          sf.x += sf.vx + wind + Math.sin(now * 0.0015 + sf.phase) * 0.35;
          if (sf.y > h + 10) {
            sf.y = -10;
            sf.x = Math.random() * w;
          }
          if (sf.x > w + 10) sf.x = -10;
          if (sf.x < -10) sf.x = w + 10;

          ctx.fillStyle = `rgba(255, 255, 255, ${sf.alpha})`;
          ctx.beginPath();
          ctx.arc(sf.x, sf.y, sf.r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      // Shooting stars
      shootingStarsRef.current = shootingStarsRef.current.filter((ss) => {
        ss.progress += 0.032;
        if (ss.progress >= 1) return false;
        const curX = ss.x + (ss.tx - ss.x) * ss.progress;
        const curY = ss.y + (ss.ty - ss.y) * ss.progress;
        const tailX = ss.x + (ss.tx - ss.x) * Math.max(0, ss.progress - 0.18);
        const tailY = ss.y + (ss.ty - ss.y) * Math.max(0, ss.progress - 0.18);

        const grad = ctx.createLinearGradient(tailX, tailY, curX, curY);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(1, ss.color);
        ctx.strokeStyle = grad;
        ctx.lineWidth = 3;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(curX, curY);
        ctx.stroke();
        return true;
      });

      // Fireworks particles
      fireworksRef.current = fireworksRef.current.filter((fw) => {
        fw.x += fw.vx;
        fw.y += fw.vy;
        fw.vy += 0.045;
        fw.vx *= 0.985;
        fw.alpha -= 0.014;
        if (fw.alpha <= 0) return false;
        ctx.globalAlpha = fw.alpha;
        ctx.fillStyle = fw.color;
        ctx.beginPath();
        ctx.arc(fw.x, fw.y, fw.size, 0, Math.PI * 2);
        ctx.fill();
        return true;
      });
      ctx.globalAlpha = 1;

      // Periodic stats update
      if (statsCb && now - lastStatsTick > 250) {
        lastStatsTick = now;
        statsCb({
          rpm: Math.abs(s.velY * 950).toFixed(1),
          ornaments: allOrnaments.length,
          particles: FOLIAGE_COUNT + RIBBON_COUNT,
        });
      }

      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    // Pointer interaction handlers
    const onPointerDown = (e) => {
      const s = stateRef.current;
      s.isDragging = true;
      s.lastX = e.clientX;
      s.lastY = e.clientY;

      // Check star click
      const dxStar = e.clientX - renderedStar.x;
      const dyStar = e.clientY - renderedStar.y;
      if (Math.hypot(dxStar, dyStar) <= renderedStar.r + 8) {
        playStarBurst();
        s.pulseEnergy = 1.6;
        s.rippleTime = performance.now();
        s.rippleY = -220;
        return;
      }

      // Check ornament click
      for (let i = renderedOrnaments.length - 1; i >= 0; i--) {
        const orn = renderedOrnaments[i];
        if (Math.hypot(e.clientX - orn.sx, e.clientY - orn.sy) <= orn.r + 4) {
          playChime(orn.index);
          s.rippleTime = performance.now();
          s.rippleY = orn.yTree;
          s.pulseEnergy = 0.85;
          if (propsRef.current.onSelectWish) {
            propsRef.current.onSelectWish(orn);
          }
          break;
        }
      }
    };

    const onPointerMove = (e) => {
      const s = stateRef.current;
      s.mouseX = e.clientX;
      s.mouseY = e.clientY;

      if (s.isDragging) {
        const dx = e.clientX - s.lastX;
        const dy = e.clientY - s.lastY;
        s.rotY += dx * 0.008;
        s.rotX = Math.max(-0.45, Math.min(0.55, s.rotX + dy * 0.004));
        s.velY = dx * 0.006;
        s.lastX = e.clientX;
        s.lastY = e.clientY;
        setTooltip(null);
        return;
      }

      // Hover hit-test on ornaments
      let found = null;
      for (let i = renderedOrnaments.length - 1; i >= 0; i--) {
        const orn = renderedOrnaments[i];
        if (Math.hypot(e.clientX - orn.sx, e.clientY - orn.sy) <= orn.r + 5) {
          found = orn;
          break;
        }
      }
      s.hoveredOrnament = found;
      if (found) {
        setTooltip({
          x: found.sx,
          y: found.sy - 20,
          text: found.label,
          author: found.author,
          color: found.color,
        });
        canvas.style.cursor = 'pointer';
      } else {
        const dxStar = e.clientX - renderedStar.x;
        const dyStar = e.clientY - renderedStar.y;
        if (Math.hypot(dxStar, dyStar) <= renderedStar.r + 8) {
          setTooltip({
            x: renderedStar.x,
            y: renderedStar.y - 28,
            text: '点击伯利恒之星点亮烟花 ✨',
            color: propsRef.current.theme.starColor,
          });
          canvas.style.cursor = 'pointer';
        } else {
          setTooltip(null);
          canvas.style.cursor = 'grab';
        }
      }
    };

    const onPointerUp = () => {
      stateRef.current.isDragging = false;
    };

    const onWheel = (e) => {
      e.preventDefault();
      stateRef.current.zoom = Math.max(
        0.65,
        Math.min(1.45, stateRef.current.zoom - e.deltaY * 0.0006)
      );
    };

    canvas.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      canvas.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('pointerup', onPointerUp);
      canvas.removeEventListener('wheel', onWheel);
    };
  }, []);

  return (
    <div className="relative h-full w-full">
      <canvas
        ref={canvasRef}
        className="block h-full w-full touch-none"
      />
      {tooltip && (
        <div
          className="glass-panel pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-full rounded-xl px-3 py-1.5 text-xs shadow-2xl"
          style={{
            left: tooltip.x,
            top: tooltip.y,
            borderColor: tooltip.color,
          }}
        >
          <div className="font-medium text-white">{tooltip.text}</div>
          {tooltip.author && (
            <div className="mt-0.5 text-[10px] text-white/60">— {tooltip.author}</div>
          )}
        </div>
      )}
    </div>
  );
}

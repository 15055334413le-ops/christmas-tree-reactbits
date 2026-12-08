import { useEffect, useRef } from 'react';

function hexToRgb(hex) {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [
    ((num >> 16) & 255) / 255,
    ((num >> 8) & 255) / 255,
    (num & 255) / 255,
  ];
}

/**
 * Rich Dual-Layer Interactive Background (React Bits Pro Color-Bends/Aurora + Interactive Starfield):
 * - Bottom WebGL GLSL Layer: Smooth iridescent color-bends aurora folds, cursor light-bend, click shockwave
 * - Top 2D HiDPI Layer: 35mm Bokeh orbs, diffraction-spike diamond stars, shooting meteors, cursor constellation
 */
export default function WinterSkyShader({
  bgStyle = 'aurora', // 'aurora' | 'prism' | 'cosmos'
  auroraColor = '#10b981',
  secondaryColor = '#0ea5e9',
  accentColor = '#f5c451',
  bgHex = '#04060a',
  speed = 0.45,
}) {
  const glCanvasRef = useRef(null);
  const fxCanvasRef = useRef(null);
  const propsRef = useRef({ bgStyle, auroraColor, secondaryColor, accentColor, bgHex, speed });
  propsRef.current = { bgStyle, auroraColor, secondaryColor, accentColor, bgHex, speed };

  useEffect(() => {
    const glCanvas = glCanvasRef.current;
    const fxCanvas = fxCanvasRef.current;
    if (!glCanvas || !fxCanvas) return;

    const gl = glCanvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    const ctx = fxCanvas.getContext('2d');
    if (!gl || !ctx) return;

    // --- WebGL Rich Iridescent Color-Bends + Aurora Shader ---
    const vertSrc = `
      attribute vec2 position;
      void main() { gl_Position = vec4(position, 0.0, 1.0); }
    `;

    const fragSrc = `
      precision highp float;
      uniform float uTime;
      uniform vec3 uWeights; // smooth crossfade weights: x=aurora, y=prism, z=cosmos
      uniform vec2 uResolution;
      uniform vec2 uMouse;
      uniform vec3 uClickRipple; // xy = pos, z = age (seconds)
      uniform vec3 uBg;
      uniform vec3 uC0;
      uniform vec3 uC1;
      uniform vec3 uC2;

      float hash(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
          mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      float fbm(vec2 p) {
        float v = 0.0;
        float a = 0.5;
        mat2 rot = mat2(0.8, 0.6, -0.6, 0.8);
        for (int i = 0; i < 5; i++) {
          v += a * noise(p);
          p = rot * p * 2.02;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / uResolution.xy;
        float aspect = uResolution.x / max(1.0, uResolution.y);
        vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
        float t = uTime;

        // Cursor distortion + click shockwave ripple
        vec2 mPos = (uMouse - 0.5) * vec2(aspect, 1.0);
        float mDist = length(p - mPos);
        vec2 warp = normalize(p - mPos + 0.0001) * exp(-mDist * 2.6) * 0.16;

        float rippleGlow = 0.0;
        if (uClickRipple.z > 0.0 && uClickRipple.z < 1.8) {
          vec2 rPos = (uClickRipple.xy - 0.5) * vec2(aspect, 1.0);
          float rDist = length(p - rPos);
          float ringR = uClickRipple.z * 0.95;
          float ring = exp(-pow((rDist - ringR) * 14.0, 2.0)) * (1.0 - uClickRipple.z / 1.8);
          warp += normalize(p - rPos + 0.0001) * ring * 0.08;
          rippleGlow = ring * 0.55;
        }

        // Keep center behind Christmas tree very faint (94% dimmed) so the tree pops crisply
        float centerQuiet = 1.0 - exp(-pow(p.x * 2.1, 2.0)) * exp(-pow(p.y * 1.35, 2.0)) * 0.94;

        vec3 col = uBg + vec3(0.006, 0.01, 0.02);

        if (uWeights.x > 0.002) {
          // Style 0: Iridescent Color-Bends Aurora
          vec2 q = vec2(
            fbm(p * 1.45 + warp + vec2(t * 0.12, -t * 0.08)),
            fbm(p * 1.45 + warp + vec2(4.2 - t * 0.1, 1.7 + t * 0.09))
          );
          float f = fbm(p * 1.8 + 2.4 * q + vec2(t * 0.07, 0.0));
          vec3 bandCol = mix(uC0, uC1, smoothstep(0.2, 0.65, f + uv.x * 0.2));
          bandCol = mix(bandCol, uC2, smoothstep(0.55, 0.9, f + sin(q.x * 3.14 + t * 0.25) * 0.2));
          float ridge = pow(1.0 - abs(sin(f * 6.283 + q.y * 2.5)), 3.0);
          col += (bandCol * smoothstep(0.18, 0.85, f) * 0.42 + mix(bandCol, vec3(1.0), 0.35) * ridge * 0.18) * centerQuiet * uWeights.x;
        }
        if (uWeights.y > 0.002) {
          // Style 1: React Bits Pro Prism Facets (rotating crystal refractions)
          vec2 rp = p + warp * 0.7;
          float ang = atan(rp.y, rp.x) + t * 0.15;
          float rad = length(rp);
          float facets = abs(sin(ang * 4.0 + rad * 2.2 - t * 0.3)) * abs(cos(ang * 3.0 - rad * 1.8 + t * 0.2));
          float prismEdge = pow(1.0 - facets, 5.0);
          float ringGlow = exp(-pow((rad - 0.58 - sin(t * 0.5) * 0.05) * 5.0, 2.0));
          vec3 prismCol = mix(uC0, uC1, 0.5 + 0.5 * sin(ang * 2.0 + t));
          prismCol = mix(prismCol, uC2, 0.5 + 0.5 * cos(rad * 4.0 - t));
          col += prismCol * (prismEdge * 0.35 + ringGlow * 0.22) * centerQuiet * uWeights.y;
        }
        if (uWeights.z > 0.002) {
          // Style 2: Deep Cosmos Orbital Rings & Nebula Dust
          vec2 cp = p + warp * 0.5;
          float rad = length(cp);
          float ang = atan(cp.y, cp.x);
          float swirl = fbm(vec2(rad * 3.5 - t * 0.18, ang * 1.5 + t * 0.1));
          float rings = pow(0.5 + 0.5 * sin(rad * 18.0 - t * 0.9 + swirl * 3.0), 4.0);
          vec3 cosCol = mix(uC1, uC0, swirl);
          cosCol = mix(cosCol, uC2, smoothstep(0.35, 0.8, swirl));
          col += cosCol * (swirl * 0.32 + rings * 0.18) * smoothstep(0.18, 0.75, rad) * centerQuiet * uWeights.z;
        }

        // Cursor spotlight aura & click shockwave ring (also softened over center tree)
        col += mix(uC0, uC2, 0.5) * exp(-mDist * 3.0) * 0.14 * (0.25 + 0.75 * centerQuiet);
        col += uC2 * rippleGlow * (0.3 + 0.7 * centerQuiet);

        // Subtle vignette & film grain
        float vig = smoothstep(1.5, 0.3, length(p * vec2(0.75, 1.0)));
        col *= 0.55 + 0.45 * vig;
        col += (hash(gl_FragCoord.xy + fract(t * 17.3)) - 0.5) * 0.015;

        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }
    `;

    const compile = (type, src) => {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    };
    const prog = gl.createProgram();
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, vertSrc));
    gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, fragSrc));
    gl.linkProgram(prog);
    gl.useProgram(prog);

    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]),
      gl.STATIC_DRAW
    );
    const posLoc = gl.getAttribLocation(prog, 'position');
    gl.enableVertexAttribArray(posLoc);
    gl.vertexAttribPointer(posLoc, 2, gl.FLOAT, false, 0, 0);

    const uTime = gl.getUniformLocation(prog, 'uTime');
    const uWeights = gl.getUniformLocation(prog, 'uWeights');
    const uRes = gl.getUniformLocation(prog, 'uResolution');
    const uMouse = gl.getUniformLocation(prog, 'uMouse');
    const uRipple = gl.getUniformLocation(prog, 'uClickRipple');
    const uBg = gl.getUniformLocation(prog, 'uBg');
    const uC0 = gl.getUniformLocation(prog, 'uC0');
    const uC1 = gl.getUniformLocation(prog, 'uC1');
    const uC2 = gl.getUniformLocation(prog, 'uC2');

    // --- Interactive 2D Overlay: Bokeh + Diffraction Stars + Shooting Meteors ---
    const mouse = { x: -9999, y: -9999, nx: 0.5, ny: 0.5, tnx: 0.5, tny: 0.5 };
    const clickState = { nx: 0.5, ny: 0.5, startTime: -99 };

    const bokehOrbs = Array.from({ length: 24 }, (_, i) => {
      const layer = (i % 5) / 4;
      return {
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        ox: 0,
        oy: 0,
        vx: (Math.random() - 0.5) * 0.24,
        vy: -(0.18 + layer * 0.34),
        r: 16 + Math.pow(layer, 1.3) * 44,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % 3,
      };
    });

    const stars = Array.from({ length: 95 }, (_, i) => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      ox: 0,
      oy: 0,
      r: 0.9 + Math.random() * 1.6,
      vx: (Math.random() - 0.5) * 0.14,
      vy: (Math.random() - 0.5) * 0.14,
      phase: Math.random() * Math.PI * 2,
      isDiamond: i % 6 === 0,
      colorIdx: i % 3,
    }));

    const meteors = [];
    let nextMeteorAt = 1.5;

    // Luminous Santa's Sleigh & Reindeer Silhouette gliding periodically across upper sky
    const sleigh = { active: false, x: -160, y: 120, nextAt: 4.5, trail: [] };

    const resize = () => {
      const glDpr = Math.min(window.devicePixelRatio || 1, 1.5);
      glCanvas.width = Math.floor(window.innerWidth * glDpr);
      glCanvas.height = Math.floor(window.innerHeight * glDpr);
      gl.viewport(0, 0, glCanvas.width, glCanvas.height);

      const fxDpr = Math.min(window.devicePixelRatio || 1, 2);
      fxCanvas.width = Math.floor(window.innerWidth * fxDpr);
      fxCanvas.height = Math.floor(window.innerHeight * fxDpr);
      ctx.setTransform(fxDpr, 0, 0, fxDpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    const onMove = (e) => {
      mouse.x = e.clientX;
      mouse.y = e.clientY;
      mouse.tnx = e.clientX / window.innerWidth;
      mouse.tny = 1.0 - e.clientY / window.innerHeight;
    };

    const onDown = (e) => {
      clickState.nx = e.clientX / window.innerWidth;
      clickState.ny = 1.0 - e.clientY / window.innerHeight;
      clickState.startTime = performance.now();
    };

    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerdown', onDown);

    const smoothState = {
      weights: [1, 0, 0],
      bg: hexToRgb(propsRef.current.bgHex),
      c0: hexToRgb(propsRef.current.auroraColor),
      c1: hexToRgb(propsRef.current.secondaryColor),
      c2: hexToRgb(propsRef.current.accentColor),
    };

    const lerpVec3 = (cur, target, alpha) => {
      cur[0] += (target[0] - cur[0]) * alpha;
      cur[1] += (target[1] - cur[1]) * alpha;
      cur[2] += (target[2] - cur[2]) * alpha;
    };

    let raf = 0;
    const start = performance.now();
    const render = (now) => {
      const elapsedSec = (now - start) / 1000;
      const {
        bgStyle: styleName,
        auroraColor: c0,
        secondaryColor: c1,
        accentColor: c2,
        bgHex: bg,
        speed: spd,
      } = propsRef.current;
      const t = elapsedSec * spd;

      const targetWeights =
        styleName === 'prism' ? [0, 1, 0] : styleName === 'cosmos' ? [0, 0, 1] : [1, 0, 0];
      lerpVec3(smoothState.weights, targetWeights, 0.055);
      lerpVec3(smoothState.bg, hexToRgb(bg), 0.06);
      lerpVec3(smoothState.c0, hexToRgb(c0), 0.06);
      lerpVec3(smoothState.c1, hexToRgb(c1), 0.06);
      lerpVec3(smoothState.c2, hexToRgb(c2), 0.06);

      mouse.nx += (mouse.tnx - mouse.nx) * 0.06;
      mouse.ny += (mouse.tny - mouse.ny) * 0.06;

      // Render WebGL Color-Bends Aurora / Prism / Cosmos with smooth crossfade
      const rippleAge = clickState.startTime > 0 ? (now - clickState.startTime) / 1000 : 99;
      gl.uniform1f(uTime, t);
      gl.uniform3fv(uWeights, smoothState.weights);
      gl.uniform2f(uRes, glCanvas.width, glCanvas.height);
      gl.uniform2f(uMouse, mouse.nx, mouse.ny);
      gl.uniform3f(uRipple, clickState.nx, clickState.ny, rippleAge);
      gl.uniform3fv(uBg, smoothState.bg);
      gl.uniform3fv(uC0, smoothState.c0);
      gl.uniform3fv(uC1, smoothState.c1);
      gl.uniform3fv(uC2, smoothState.c2);
      gl.drawArrays(gl.TRIANGLES, 0, 6);

      // Render 2D Bokeh + Diffraction Stars + Constellation + Meteors
      const w = window.innerWidth;
      const h = window.innerHeight;
      const palette = [c2, c0, c1];
      ctx.clearRect(0, 0, w, h);
      ctx.save();
      ctx.globalCompositeOperation = 'screen';

      for (let i = 0; i < bokehOrbs.length; i++) {
        const b = bokehOrbs[i];
        b.x += b.vx * spd + Math.sin(t + b.phase) * 0.18;
        b.y += b.vy * spd;
        if (b.y < -b.r * 2) {
          b.y = h + b.r * 2;
          b.x = Math.random() * w;
        }
        if (b.x < -b.r * 2) b.x = w + b.r * 2;
        if (b.x > w + b.r * 2) b.x = -b.r * 2;

        let boost = 0;
        if (mouse.x > 0) {
          const dx = b.x - mouse.x;
          const dy = b.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 210 && dist > 1) {
            const f = (1 - dist / 210) * 16;
            b.ox += ((dx / dist) * f - b.ox) * 0.08;
            b.oy += ((dy / dist) * f - b.oy) * 0.08;
            boost = (1 - dist / 210) * 0.22;
          } else {
            b.ox *= 0.94;
            b.oy *= 0.94;
          }
        }

        const drawX = b.x + b.ox;
        const drawY = b.y + b.oy;
        const col = palette[b.colorIdx];
        const pulse = 0.65 + 0.35 * Math.sin(t * 1.4 + b.phase);
        const cDist = Math.hypot((drawX - w * 0.5) / (w * 0.28), (drawY - h * 0.48) / (h * 0.42));
        const cMask = Math.min(1, Math.max(0.06, Math.pow(cDist, 1.8) * 0.85));

        const grad = ctx.createRadialGradient(drawX, drawY, b.r * 0.15, drawX, drawY, b.r);
        grad.addColorStop(0, `${col}55`);
        grad.addColorStop(0.75, `${col}22`);
        grad.addColorStop(0.94, `${col}66`);
        grad.addColorStop(1, 'rgba(0,0,0,0)');

        ctx.globalAlpha = Math.min(0.65, (0.11 + boost) * pulse * cMask);
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(drawX, drawY, b.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Stars & Cursor Constellation
      const nearby = [];
      for (let i = 0; i < stars.length; i++) {
        const s = stars[i];
        s.x += s.vx * spd;
        s.y += s.vy * spd;
        if (s.x < 0) s.x = w;
        if (s.x > w) s.x = 0;
        if (s.y < 0) s.y = h;
        if (s.y > h) s.y = 0;

        let hi = 0;
        if (mouse.x > 0) {
          const dx = mouse.x - s.x;
          const dy = mouse.y - s.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 170) {
            hi = 1 - dist / 170;
            nearby.push({ x: s.x, y: s.y, w: hi, col: palette[s.colorIdx] });
            s.ox += (dx * 0.08 - s.ox) * 0.08;
            s.oy += (dy * 0.08 - s.oy) * 0.08;
          } else {
            s.ox *= 0.92;
            s.oy *= 0.92;
          }
        }

        const sx = s.x + s.ox;
        const sy = s.y + s.oy;
        const tw = 0.45 + 0.55 * Math.sin(elapsedSec * 2.2 + s.phase);
        ctx.globalAlpha = Math.min(1, tw * 0.6 + hi * 0.4);
        ctx.fillStyle = hi > 0.2 ? palette[s.colorIdx] : '#f8fafc';

        if (s.isDiamond) {
          const len = s.r * (2.8 + hi * 2.5) * tw;
          ctx.beginPath();
          ctx.moveTo(sx, sy - len);
          ctx.lineTo(sx + 1.2, sy - 1.2);
          ctx.lineTo(sx + len, sy);
          ctx.lineTo(sx + 1.2, sy + 1.2);
          ctx.lineTo(sx, sy + len);
          ctx.lineTo(sx - 1.2, sy + 1.2);
          ctx.lineTo(sx - len, sy);
          ctx.lineTo(sx - 1.2, sy - 1.2);
          ctx.closePath();
          ctx.fill();
        } else {
          ctx.beginPath();
          ctx.arc(sx, sy, s.r * (1 + hi * 0.8), 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (mouse.x > 0 && nearby.length > 0) {
        ctx.lineWidth = 0.85;
        for (let i = 0; i < nearby.length; i++) {
          const a = nearby[i];
          ctx.strokeStyle = a.col;
          ctx.globalAlpha = a.w * 0.4;
          ctx.beginPath();
          ctx.moveTo(mouse.x, mouse.y);
          ctx.lineTo(a.x, a.y);
          ctx.stroke();
        }
      }

      // Periodic Shooting Meteors across the upper night sky
      if (elapsedSec > nextMeteorAt) {
        nextMeteorAt = elapsedSec + 3.2 + Math.random() * 3.5;
        const fromLeft = Math.random() > 0.5;
        meteors.push({
          x: fromLeft ? Math.random() * w * 0.4 : w * (0.6 + Math.random() * 0.4),
          y: Math.random() * h * 0.28,
          vx: (fromLeft ? 1 : -1) * (10 + Math.random() * 6),
          vy: 3.5 + Math.random() * 2.5,
          life: 1,
          color: palette[Math.floor(Math.random() * palette.length)],
        });
      }

      for (let i = meteors.length - 1; i >= 0; i--) {
        const m = meteors[i];
        m.x += m.vx;
        m.y += m.vy;
        m.life -= 0.024;
        if (m.life <= 0) {
          meteors.splice(i, 1);
          continue;
        }
        const grad = ctx.createLinearGradient(m.x - m.vx * 8, m.y - m.vy * 8, m.x, m.y);
        grad.addColorStop(0, 'rgba(255,255,255,0)');
        grad.addColorStop(1, m.color);
        ctx.globalAlpha = m.life;
        ctx.strokeStyle = grad;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(m.x - m.vx * 8, m.y - m.vy * 8);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
      }

      // Santa's Sleigh & Reindeer Stardust Silhouette
      if (!sleigh.active && elapsedSec > sleigh.nextAt) {
        sleigh.active = true;
        sleigh.x = -140;
        sleigh.y = h * (0.14 + Math.random() * 0.12);
        sleigh.trail = [];
      }
      if (sleigh.active) {
        sleigh.x += 0.95;
        const bobY = sleigh.y + Math.sin(sleigh.x * 0.015) * 8;
        sleigh.trail.push({ x: sleigh.x - 18, y: bobY + 4, life: 1 });

        // Draw sleigh & 2 reindeer silhouettes in soft champagne gold
        ctx.save();
        ctx.translate(sleigh.x, bobY);
        ctx.fillStyle = c2;
        ctx.shadowColor = c2;
        ctx.shadowBlur = 12;
        ctx.globalAlpha = 0.72;

        // Sleigh body & runners
        ctx.beginPath();
        ctx.moveTo(-22, 4);
        ctx.quadraticCurveTo(-24, -6, -12, -4);
        ctx.lineTo(4, -2);
        ctx.lineTo(6, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-24, 6, 32, 1.8);

        // Two leaping reindeer silhouettes ahead
        [24, 44].forEach((rx, rIdx) => {
          const ry = -3 + Math.sin(sleigh.x * 0.06 + rIdx) * 2.5;
          ctx.beginPath();
          ctx.ellipse(rx, ry, 6.5, 3.2, -0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.beginPath();
          ctx.arc(rx + 6, ry - 4, 2.4, 0, Math.PI * 2);
          ctx.fill();
        });
        ctx.restore();

        // Twinkling stardust trail behind sleigh
        for (let i = sleigh.trail.length - 1; i >= 0; i--) {
          const pt = sleigh.trail[i];
          pt.life -= 0.014;
          if (pt.life <= 0) {
            sleigh.trail.splice(i, 1);
            continue;
          }
          ctx.globalAlpha = pt.life * 0.65;
          ctx.fillStyle = c2;
          ctx.beginPath();
          ctx.arc(pt.x, pt.y + (Math.random() - 0.5) * 6, 1.4 * pt.life, 0, Math.PI * 2);
          ctx.fill();
        }

        if (sleigh.x > w + 160) {
          sleigh.active = false;
          sleigh.nextAt = elapsedSec + 14;
        }
      }

      ctx.restore();
      ctx.globalAlpha = 1;
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      gl.deleteProgram(prog);
    };
  }, []);

  return (
    <div className="pointer-events-none fixed inset-0 z-0 h-full w-full">
      <canvas ref={glCanvasRef} className="absolute inset-0 h-full w-full" />
      <canvas ref={fxCanvasRef} className="absolute inset-0 h-full w-full" />
    </div>
  );
}

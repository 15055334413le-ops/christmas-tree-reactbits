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
 * Oil-Painting & Hand-Drawn Sketchbook Night Sky Background:
 * - Bottom WebGL GLSL Layer: Woven linen oil-canvas texture, Van Gogh swirling impasto strokes,
 *   cursor paint-smudge warp, and smooth crossfade across 3 painterly styles.
 * - Top 2D HiDPI Layer: Hand-drawn chalk/pastel bokeh dabs, sketchy 4-point doodle stars,
 *   hand-sketched shooting stars, and Santa's sleigh chalk silhouette.
 */
export default function WinterSkyShader({
  bgStyle = 'aurora', // 'aurora' | 'prism' | 'cosmos'
  auroraColor = '#1e6b52',
  secondaryColor = '#2b5f8a',
  accentColor = '#f4c553',
  bgHex = '#0b1322',
  speed = 0.38,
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

    const vertSrc = `
      attribute vec2 position;
      void main() { gl_Position = vec4(position, 0.0, 1.0); }
    `;

    const fragSrc = `
      precision highp float;
      uniform float uTime;
      uniform vec3 uWeights;
      uniform vec2 uResolution;
      uniform vec2 uMouse;
      uniform vec3 uClickRipple;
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
        for (int i = 0; i < 4; i++) {
          v += a * noise(p);
          p = rot * p * 2.05;
          a *= 0.5;
        }
        return v;
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / uResolution.xy;
        float aspect = uResolution.x / max(1.0, uResolution.y);
        vec2 p = (uv - 0.5) * vec2(aspect, 1.0);
        float t = uTime;

        // Subtle woven linen canvas & paper grain texture
        vec2 px = gl_FragCoord.xy;
        float weave = (sin(px.x * 1.3) * 0.5 + 0.5) * 0.018 + (sin(px.y * 1.3) * 0.5 + 0.5) * 0.018;
        float paperGrain = (noise(px * 0.14) - 0.5) * 0.045;

        // Cursor brush-smudge warp + click watercolor ripple
        vec2 mPos = (uMouse - 0.5) * vec2(aspect, 1.0);
        float mDist = length(p - mPos);
        vec2 warp = normalize(p - mPos + 0.0001) * exp(-mDist * 2.5) * 0.14;

        float rippleGlow = 0.0;
        if (uClickRipple.z > 0.0 && uClickRipple.z < 1.8) {
          vec2 rPos = (uClickRipple.xy - 0.5) * vec2(aspect, 1.0);
          float rDist = length(p - rPos);
          float ringR = uClickRipple.z * 0.9;
          float ring = exp(-pow((rDist - ringR) * 12.0, 2.0)) * (1.0 - uClickRipple.z / 1.8);
          warp += normalize(p - rPos + 0.0001) * ring * 0.07;
          rippleGlow = ring * 0.35;
        }

        // Keep center behind Christmas tree calm for strong figure-ground contrast
        float centerQuiet = 1.0 - exp(-pow(p.x * 2.2, 2.0)) * exp(-pow(p.y * 1.4, 2.0)) * 0.85;

        vec3 col = uBg + vec3(weave + paperGrain);

        // Style 0: Van Gogh Starry Night Swirling Oil Strokes
        if (uWeights.x > 0.002) {
          vec2 q = vec2(
            fbm(p * 1.8 + warp + vec2(t * 0.08, -t * 0.05)),
            fbm(p * 1.8 + warp + vec2(3.1 - t * 0.07, 1.4 + t * 0.06))
          );
          float swirl = fbm(p * 2.6 + 2.6 * q + vec2(t * 0.05, 0.0));
          // Brushstroke directional hatching ridges
          float strokes = sin(swirl * 22.0 + p.x * 10.0) * 0.5 + 0.5;
          vec3 paintCol = mix(uC1, uC0, smoothstep(0.2, 0.7, swirl));
          paintCol = mix(paintCol, uC2, smoothstep(0.62, 0.92, swirl) * 0.65);
          col += paintCol * (0.28 + strokes * 0.16) * smoothstep(0.18, 0.85, swirl) * centerQuiet * uWeights.x;
        }

        // Style 1: Gouache Watercolor Geometric Wash
        if (uWeights.y > 0.002) {
          vec2 rp = p + warp * 0.6;
          float ang = atan(rp.y, rp.x) + t * 0.1;
          float rad = length(rp);
          float brush = fbm(vec2(ang * 2.5, rad * 4.0 - t * 0.12));
          float bands = smoothstep(0.3, 0.75, sin(rad * 10.0 + brush * 4.0 - t * 0.4) * 0.5 + 0.5);
          vec3 gouache = mix(uC0, uC1, brush);
          gouache = mix(gouache, uC2, bands * 0.45);
          col += gouache * (0.24 + bands * 0.12) * centerQuiet * uWeights.y;
        }

        // Style 2: Charcoal Sketchbook Spiral Cosmos
        if (uWeights.z > 0.002) {
          vec2 cp = p + warp * 0.5;
          float rad = length(cp);
          float ang = atan(cp.y, cp.x);
          float hatch = sin((rad * 28.0 + ang * 3.0) - t * 0.6) * 0.5 + 0.5;
          float cloud = fbm(vec2(rad * 3.0 - t * 0.12, ang * 1.5));
          vec3 chalkCol = mix(uC1, uC2, cloud * 0.7);
          col += chalkCol * (cloud * 0.28 + hatch * 0.09) * smoothstep(0.18, 0.78, rad) * centerQuiet * uWeights.z;
        }

        // Warm oil-lamp cursor glow & watercolor click ripple
        col += mix(uC0, uC2, 0.6) * exp(-mDist * 3.2) * 0.12 * (0.3 + 0.7 * centerQuiet);
        col += uC2 * rippleGlow * (0.35 + 0.65 * centerQuiet);

        // Soft painterly vignette
        float vig = smoothstep(1.5, 0.35, length(p * vec2(0.75, 1.0)));
        col *= 0.62 + 0.38 * vig;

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

    // Hand-drawn chalk/pastel bokeh dabs & sketchy doodle stars
    const mouse = { x: -9999, y: -9999, nx: 0.5, ny: 0.5, tnx: 0.5, tny: 0.5 };
    const clickState = { nx: 0.5, ny: 0.5, startTime: -99 };

    const pastelDabs = Array.from({ length: 22 }, (_, i) => {
      const layer = (i % 5) / 4;
      return {
        x: Math.random() * window.innerWidth,
        y: Math.random() * window.innerHeight,
        ox: 0,
        oy: 0,
        vx: (Math.random() - 0.5) * 0.2,
        vy: -(0.14 + layer * 0.26),
        r: 14 + Math.pow(layer, 1.3) * 34,
        rot: Math.random() * Math.PI,
        phase: Math.random() * Math.PI * 2,
        colorIdx: i % 3,
      };
    });

    const doodleStars = Array.from({ length: 72 }, (_, i) => ({
      x: Math.random() * window.innerWidth,
      y: Math.random() * window.innerHeight,
      ox: 0,
      oy: 0,
      r: 2.2 + Math.random() * 4.5,
      vx: (Math.random() - 0.5) * 0.1,
      vy: (Math.random() - 0.5) * 0.1,
      phase: Math.random() * Math.PI * 2,
      isCross: i % 3 === 0,
      colorIdx: i % 3,
    }));

    const meteors = [];
    let nextMeteorAt = 2.0;
    const sleigh = { active: false, x: -160, y: 120, nextAt: 5.5, trail: [] };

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

      // 2D Hand-Drawn Chalk / Pastel Overlay
      const w = window.innerWidth;
      const h = window.innerHeight;
      const palette = [c2, c0, c1];
      ctx.clearRect(0, 0, w, h);

      // Soft pastel brush dabs (oval painterly bokeh)
      for (let i = 0; i < pastelDabs.length; i++) {
        const b = pastelDabs[i];
        b.x += b.vx * spd + Math.sin(t + b.phase) * 0.16;
        b.y += b.vy * spd;
        if (b.y < -b.r * 2) {
          b.y = h + b.r * 2;
          b.x = Math.random() * w;
        }
        if (b.x < -b.r * 2) b.x = w + b.r * 2;
        if (b.x > w + b.r * 2) b.x = -b.r * 2;

        if (mouse.x > 0) {
          const dx = b.x - mouse.x;
          const dy = b.y - mouse.y;
          const dist = Math.hypot(dx, dy);
          if (dist < 190 && dist > 1) {
            const f = (1 - dist / 190) * 14;
            b.ox += ((dx / dist) * f - b.ox) * 0.08;
            b.oy += ((dy / dist) * f - b.oy) * 0.08;
          } else {
            b.ox *= 0.94;
            b.oy *= 0.94;
          }
        }

        const drawX = b.x + b.ox;
        const drawY = b.y + b.oy;
        const cDist = Math.hypot((drawX - w * 0.5) / (w * 0.28), (drawY - h * 0.48) / (h * 0.42));
        const cMask = Math.min(1, Math.max(0.08, Math.pow(cDist, 1.6) * 0.85));

        ctx.save();
        ctx.translate(drawX, drawY);
        ctx.rotate(b.rot + Math.sin(t * 0.3 + b.phase) * 0.12);
        ctx.strokeStyle = palette[b.colorIdx];
        ctx.fillStyle = `${palette[b.colorIdx]}22`;
        ctx.lineWidth = 1.4;
        ctx.globalAlpha = 0.24 * cMask;
        // Hand-sketched loose double oval ring
        ctx.beginPath();
        ctx.ellipse(0, 0, b.r, b.r * 0.72, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(2, -1.5, b.r * 0.88, b.r * 0.64, 0.25, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();
      }

      // Hand-drawn doodle cross/asterisk stars & sketchy cursor lines
      const nearby = [];
      for (let i = 0; i < doodleStars.length; i++) {
        const s = doodleStars[i];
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
          if (dist < 160) {
            hi = 1 - dist / 160;
            nearby.push({ x: s.x, y: s.y, w: hi, col: palette[s.colorIdx] });
          }
        }

        const tw = 0.45 + 0.55 * Math.sin(elapsedSec * 2.0 + s.phase);
        ctx.save();
        ctx.globalAlpha = Math.min(0.9, tw * 0.55 + hi * 0.4);
        ctx.strokeStyle = hi > 0.2 ? palette[s.colorIdx] : '#f7edd4';
        ctx.lineWidth = 1.1;
        ctx.lineCap = 'round';

        const len = s.r * (0.8 + hi * 0.6);
        if (s.isCross) {
          // Hand-drawn sketchy 6-stroke asterisk star
          ctx.beginPath();
          ctx.moveTo(s.x - len, s.y);
          ctx.lineTo(s.x + len, s.y + 0.6);
          ctx.moveTo(s.x, s.y - len);
          ctx.lineTo(s.x + 0.5, s.y + len);
          ctx.moveTo(s.x - len * 0.6, s.y - len * 0.6);
          ctx.lineTo(s.x + len * 0.6, s.y + len * 0.6);
          ctx.stroke();
        } else {
          ctx.fillStyle = '#f7edd4';
          ctx.beginPath();
          ctx.arc(s.x, s.y, 1.3 + hi, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }

      if (mouse.x > 0 && nearby.length > 0) {
        ctx.save();
        ctx.setLineDash([4, 5]);
        ctx.lineWidth = 0.9;
        for (let i = 0; i < nearby.length; i++) {
          const a = nearby[i];
          ctx.strokeStyle = a.col;
          ctx.globalAlpha = a.w * 0.42;
          ctx.beginPath();
          ctx.moveTo(mouse.x, mouse.y);
          ctx.lineTo(a.x, a.y);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Sketchy chalk shooting stars
      if (elapsedSec > nextMeteorAt) {
        nextMeteorAt = elapsedSec + 3.5 + Math.random() * 3.5;
        const fromLeft = Math.random() > 0.5;
        meteors.push({
          x: fromLeft ? Math.random() * w * 0.4 : w * (0.6 + Math.random() * 0.4),
          y: Math.random() * h * 0.28,
          vx: (fromLeft ? 1 : -1) * (9 + Math.random() * 5),
          vy: 3.2 + Math.random() * 2.0,
          life: 1,
          color: c2,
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
        ctx.save();
        ctx.globalAlpha = m.life * 0.85;
        ctx.strokeStyle = m.color;
        ctx.setLineDash([6, 4]);
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(m.x - m.vx * 8, m.y - m.vy * 8);
        ctx.lineTo(m.x, m.y);
        ctx.stroke();
        ctx.restore();
      }

      // Santa's Sleigh Chalk Silhouette gliding slowly across upper sky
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

        ctx.save();
        ctx.translate(sleigh.x, bobY);
        ctx.fillStyle = c2;
        ctx.globalAlpha = 0.78;
        ctx.beginPath();
        ctx.moveTo(-22, 4);
        ctx.quadraticCurveTo(-24, -6, -12, -4);
        ctx.lineTo(4, -2);
        ctx.lineTo(6, 5);
        ctx.closePath();
        ctx.fill();
        ctx.fillRect(-24, 6, 32, 1.8);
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
          ctx.arc(pt.x, pt.y + (Math.random() - 0.5) * 6, 1.5 * pt.life, 0, Math.PI * 2);
          ctx.fill();
        }
        if (sleigh.x > w + 160) {
          sleigh.active = false;
          sleigh.nextAt = elapsedSec + 14;
        }
      }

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

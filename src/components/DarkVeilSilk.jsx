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
 * React Bits Pro-inspired WebGL Domain-Warped DarkVeil + Silk + Aurora Shader.
 * Features multi-octave FBM liquid-silk folds, finite-difference surface normals
 * for specular sheen, cursor-reactive warping, and anti-banding film grain.
 */
export default function DarkVeilSilk({
  colorStops = ['#10b981', '#0ea5e9', '#d97706'],
  bgHex = '#04060a',
  speed = 0.35,
  intensity = 1.0,
}) {
  const canvasRef = useRef(null);
  const mouseRef = useRef({ x: 0.5, y: 0.5, tx: 0.5, ty: 0.5 });
  const propsRef = useRef({ colorStops, bgHex, speed, intensity });
  propsRef.current = { colorStops, bgHex, speed, intensity };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const gl = canvas.getContext('webgl', {
      alpha: false,
      antialias: true,
      powerPreference: 'high-performance',
    });
    if (!gl) return;

    const vertSrc = `
      attribute vec2 position;
      varying vec2 vUv;
      void main() {
        vUv = position * 0.5 + 0.5;
        gl_Position = vec4(position, 0.0, 1.0);
      }
    `;

    const fragSrc = `
      precision highp float;
      varying vec2 vUv;

      uniform float uTime;
      uniform float uIntensity;
      uniform vec2 uResolution;
      uniform vec2 uMouse;
      uniform vec3 uBg;
      uniform vec3 uColor0;
      uniform vec3 uColor1;
      uniform vec3 uColor2;

      float hash(vec2 p) {
        p = fract(p * vec2(123.34, 456.21));
        p += dot(p, p + 45.32);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        float a = hash(i);
        float b = hash(i + vec2(1.0, 0.0));
        float c = hash(i + vec2(0.0, 1.0));
        float d = hash(i + vec2(1.0, 1.0));
        return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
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

      // Domain-warped silk/veil heightfield
      float silkField(vec2 p, float t, vec2 mouseOffset) {
        vec2 q = vec2(
          fbm(p + vec2(0.0, t * 0.32) + mouseOffset * 0.4),
          fbm(p + vec2(5.2, 1.3) - vec2(t * 0.24, 0.0))
        );
        vec2 r = vec2(
          fbm(p + 3.6 * q + vec2(1.7, 9.2) + 0.18 * t),
          fbm(p + 3.4 * q + vec2(8.3, 2.8) - 0.15 * t)
        );
        return fbm(p + 2.8 * r);
      }

      void main() {
        vec2 uv = gl_FragCoord.xy / uResolution.xy;
        float aspect = uResolution.x / max(1.0, uResolution.y);
        vec2 p = (uv - 0.5) * vec2(aspect, 1.0) * 2.1;

        vec2 mouseP = (uMouse - 0.5) * vec2(aspect, 1.0);
        float mouseDist = length((uv - uMouse) * vec2(aspect, 1.0));
        vec2 mouseWarp = normalize((uv - uMouse) + 0.0001) * exp(-mouseDist * 2.4) * 0.35;

        float t = uTime;
        float h = silkField(p + mouseWarp, t, mouseP);

        // Finite-difference surface normal for glossy silk/veil specular folds
        float eps = 0.018;
        float hx = silkField(p + mouseWarp + vec2(eps, 0.0), t, mouseP);
        float hy = silkField(p + mouseWarp + vec2(0.0, eps), t, mouseP);
        vec3 normal = normalize(vec3((h - hx) / eps, (h - hy) / eps, 1.6));

        vec3 lightDir = normalize(vec3(mouseP.x * 1.4, mouseP.y * 1.4 + 0.6, 1.0));
        float diff = max(dot(normal, lightDir), 0.0);
        float spec = pow(max(dot(reflect(-lightDir, normal), vec3(0.0, 0.0, 1.0)), 0.0), 14.0);

        // Multi-stop veil color blend
        float band = smoothstep(0.22, 0.82, h);
        vec3 veilCol = mix(uColor0, uColor1, smoothstep(0.15, 0.65, h + uv.x * 0.25));
        veilCol = mix(veilCol, uColor2, smoothstep(0.55, 0.95, h + sin(t * 0.25 + uv.y) * 0.15));

        // Vertical aurora curtain modulation + soft vignette
        float curtain = smoothstep(0.05, 0.85, uv.y) * 0.75 + 0.25;
        float vignette = smoothstep(1.35, 0.25, length((uv - 0.5) * vec2(aspect * 0.75, 1.0)));

        vec3 col = uBg;
        col += veilCol * band * (0.28 + diff * 0.32) * curtain * uIntensity;
        col += mix(veilCol, vec3(1.0), 0.55) * spec * 0.26 * uIntensity;

        // Subtle cursor radial aura
        col += uColor2 * exp(-mouseDist * 3.2) * 0.08 * uIntensity;

        col *= (0.45 + 0.55 * vignette);

        // Anti-banding film grain
        float grain = (hash(gl_FragCoord.xy + fract(t * 17.3)) - 0.5) * 0.018;
        col += grain;

        gl_FragColor = vec4(max(col, 0.0), 1.0);
      }
    `;

    function compile(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      return s;
    }

    const vs = compile(gl.VERTEX_SHADER, vertSrc);
    const fs = compile(gl.FRAGMENT_SHADER, fragSrc);
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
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
    const uInt = gl.getUniformLocation(prog, 'uIntensity');
    const uRes = gl.getUniformLocation(prog, 'uResolution');
    const uMouse = gl.getUniformLocation(prog, 'uMouse');
    const uBg = gl.getUniformLocation(prog, 'uBg');
    const uC0 = gl.getUniformLocation(prog, 'uColor0');
    const uC1 = gl.getUniformLocation(prog, 'uColor1');
    const uC2 = gl.getUniformLocation(prog, 'uColor2');

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(window.innerWidth * dpr);
      canvas.height = Math.floor(window.innerHeight * dpr);
      gl.viewport(0, 0, canvas.width, canvas.height);
    };
    resize();
    window.addEventListener('resize', resize);

    const onMove = (e) => {
      mouseRef.current.tx = e.clientX / window.innerWidth;
      mouseRef.current.ty = 1.0 - e.clientY / window.innerHeight;
    };
    window.addEventListener('pointermove', onMove);

    let raf = 0;
    const start = performance.now();
    const render = (now) => {
      const { colorStops: cs, bgHex: bg, speed: spd, intensity: inten } = propsRef.current;
      const elapsed = ((now - start) / 1000) * spd;

      mouseRef.current.x += (mouseRef.current.tx - mouseRef.current.x) * 0.05;
      mouseRef.current.y += (mouseRef.current.ty - mouseRef.current.y) * 0.05;

      gl.uniform1f(uTime, elapsed);
      gl.uniform1f(uInt, inten);
      gl.uniform2f(uRes, canvas.width, canvas.height);
      gl.uniform2f(uMouse, mouseRef.current.x, mouseRef.current.y);
      gl.uniform3fv(uBg, hexToRgb(bg));
      gl.uniform3fv(uC0, hexToRgb(cs[0] || '#10b981'));
      gl.uniform3fv(uC1, hexToRgb(cs[1] || '#0ea5e9'));
      gl.uniform3fv(uC2, hexToRgb(cs[2] || '#d97706'));

      gl.drawArrays(gl.TRIANGLES, 0, 6);
      raf = requestAnimationFrame(render);
    };
    raf = requestAnimationFrame(render);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      window.removeEventListener('pointermove', onMove);
      gl.deleteProgram(prog);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}

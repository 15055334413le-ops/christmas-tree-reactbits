import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { ArrowLeft, Palette } from 'lucide-react';
import { playChime } from '../utils/soundEngine';

const OIL_PALETTES = [
  {
    id: 'vangogh',
    name: '梵高星夜 · Starry Night',
    skyTop: '#0b1d45',
    skyMid: '#193b78',
    skyHorizon: '#2a5a96',
    pineDark: '#0a3322',
    pineMid: '#15693c',
    pineLight: '#34a85c',
    snowColor: '#eef4ff',
    shadowTint: '#11254d',
    gold: '#f5b82e',
    crimson: '#d12c38',
    cobalt: '#3b82f6',
    bgHex: '#0a1938',
  },
  {
    id: 'monet',
    name: '莫奈雪霁 · Monet Winter',
    skyTop: '#24345c',
    skyMid: '#4c6594',
    skyHorizon: '#9eb4d4',
    pineDark: '#174036',
    pineMid: '#2d7560',
    pineLight: '#69b398',
    snowColor: '#f7f5ff',
    shadowTint: '#364470',
    gold: '#f2c572',
    crimson: '#d96b7c',
    cobalt: '#7aa5e8',
    bgHex: '#1f2e4f',
  },
  {
    id: 'baroque',
    name: '古典暖烛 · Classic Oil',
    skyTop: '#140c08',
    skyMid: '#2b1810',
    skyHorizon: '#4a2b18',
    pineDark: '#0a2915',
    pineMid: '#18592b',
    pineLight: '#3a8c47',
    snowColor: '#f7eedc',
    shadowTint: '#1f100a',
    gold: '#f5b038',
    crimson: '#b81d2a',
    cobalt: '#d97706',
    bgHex: '#120b07',
  },
];

// Procedural 3D Impasto Oil-Painting Shader:
// Thick directional oil-paint bristle ridges + palette-knife color quantization + warm/cool pigment shift + linen canvas weave
const OIL_IMPASTO_VERTEX = `
  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vHeight;

  void main() {
    vUv = uv;
    vec4 wp = modelMatrix * vec4(position, 1.0);
    vWorldPos = wp.xyz;
    vHeight = wp.y;
    vWorldNormal = normalize(mat3(modelMatrix) * normal);
    gl_Position = projectionMatrix * viewMatrix * wp;
  }
`;

const OIL_IMPASTO_FRAGMENT = `
  uniform vec3 uColorDark;
  uniform vec3 uColorMid;
  uniform vec3 uColorLight;
  uniform vec3 uSnowColor;
  uniform vec3 uShadowTint;
  uniform vec3 uLightDir;
  uniform float uSnowAmount;
  uniform float uBrushScale;
  uniform float uTime;

  varying vec3 vWorldPos;
  varying vec3 vWorldNormal;
  varying vec2 vUv;
  varying float vHeight;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    float a = hash(i);
    float b = hash(i + vec2(1.0, 0.0));
    float c = hash(i + vec2(0.0, 1.0));
    float d = hash(i + vec2(1.0, 1.0));
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 4; i++) {
      v += a * noise(p);
      p *= 2.05;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    // Directional impasto bristle coordinates (curved along 3D surface)
    vec2 strokeCoord = vec2(vUv.x * 16.0, vUv.y * 5.0) * uBrushScale;
    float swirl = fbm(strokeCoord * 0.45 + vec2(vWorldPos.y * 0.6, vWorldPos.x * 0.4));
    vec2 brushUv = strokeCoord + vec2(swirl * 2.2, -swirl * 1.4);

    // Thick raised oil-paint bristle ridges
    float bristle = fbm(vec2(brushUv.x * 3.8, brushUv.y * 0.95));
    float dab = noise(brushUv * 1.35);

    // Perturb surface normal with oil-paint ridge gradient for real 3D impasto specular highlights!
    float bx = fbm(vec2(brushUv.x * 3.8 + 0.12, brushUv.y * 0.95)) - bristle;
    float by = fbm(vec2(brushUv.x * 3.8, brushUv.y * 0.95 + 0.12)) - bristle;
    vec3 N = normalize(vWorldNormal + vec3(bx, by, bx - by) * 1.65);

    vec3 L = normalize(uLightDir);
    vec3 V = normalize(cameraPosition - vWorldPos);
    float ndl = dot(N, L) * 0.5 + 0.5;

    // Painterly palette-knife tonal quantization (soft stepped oil-paint bands)
    float stepped = floor(ndl * 5.5 + bristle * 0.65) / 5.5;
    float shade = mix(ndl, stepped, 0.58);

    // Rich oil pigment mixing: dark shadow -> mid pigment -> sunlit impasto highlight
    vec3 pigment = shade < 0.48
      ? mix(uColorDark, uColorMid, shade / 0.48)
      : mix(uColorMid, uColorLight, (shade - 0.48) / 0.52);

    // Paint thick titanium-white snow dabs on upward-facing bough ledges
    float upFacing = smoothstep(0.28, 0.72, N.y + (dab - 0.5) * 0.42);
    float snowMask = upFacing * uSnowAmount * smoothstep(0.32, 0.68, bristle + 0.18);
    pigment = mix(pigment, uSnowColor, clamp(snowMask, 0.0, 0.92));

    // Cool complementary shadow tint (classic Impressionist color theory!)
    float shadowFactor = smoothstep(0.45, 0.08, ndl);
    pigment = mix(pigment, uShadowTint, shadowFactor * 0.42);

    // Glossy thick oil-paint impasto rim & bristle specular sheen
    vec3 H = normalize(L + V);
    float spec = pow(max(dot(N, H), 0.0), 18.0) * (0.25 + bristle * 0.45);
    float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0) * 0.22;
    pigment += vec3(1.0, 0.95, 0.84) * (spec * 0.35 + rim);

    // Subtle woven linen canvas micro-texture
    float weaveX = sin(gl_FragCoord.x * 1.75) * 0.5 + 0.5;
    float weaveY = sin(gl_FragCoord.y * 1.75) * 0.5 + 0.5;
    float canvasGrain = (weaveX * 0.5 + weaveY * 0.5 - 0.5) * 0.055;
    pigment += canvasGrain;

    gl_FragColor = vec4(pigment, 1.0);
  }
`;

// Van Gogh Starry Night Swirling Oil-Painting Sky Dome Shader
const OIL_SKY_VERTEX = `
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const OIL_SKY_FRAGMENT = `
  uniform vec3 uSkyTop;
  uniform vec3 uSkyMid;
  uniform vec3 uSkyHorizon;
  uniform vec3 uGold;
  uniform float uTime;
  varying vec3 vDir;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }

  void main() {
    vec3 d = normalize(vDir);
    float elev = clamp(d.y * 0.5 + 0.5, 0.0, 1.0);
    float az = atan(d.z, d.x);

    // Van Gogh swirling brushstroke bands across the winter night sky
    vec2 uv = vec2(az * 2.2, d.y * 4.5);
    float swirl1 = sin(uv.x * 2.5 + sin(uv.y * 3.0 + uTime * 0.12) * 1.8);
    float swirl2 = cos(uv.y * 4.2 - sin(uv.x * 1.8 - uTime * 0.09) * 1.5);
    float strokes = noise(vec2(uv.x * 9.0 + swirl1 * 2.0, uv.y * 14.0 + swirl2 * 2.0));

    vec3 col = elev > 0.52
      ? mix(uSkyMid, uSkyTop, (elev - 0.52) / 0.48)
      : mix(uSkyHorizon, uSkyMid, elev / 0.52);

    // Painterly cobalt & golden brush ribbons swirling across sky
    col += (strokes - 0.5) * 0.16;
    float ribbon = smoothstep(0.65, 0.98, sin(uv.y * 5.0 + swirl1 * 1.4) * 0.5 + 0.5);
    col = mix(col, mix(uSkyHorizon, uGold, 0.25), ribbon * 0.18 * smoothstep(0.15, 0.85, elev));

    // Painted concentric-halo stars in the upper sky
    vec2 cell = floor(vec2(az * 4.5, d.y * 7.0));
    vec2 f = fract(vec2(az * 4.5, d.y * 7.0)) - 0.5;
    float rnd = hash(cell);
    if (rnd > 0.78 && d.y > 0.08) {
      float dist = length(f);
      float core = smoothstep(0.14, 0.02, dist);
      float haloRing = smoothstep(0.38, 0.22, dist) * (0.5 + 0.5 * sin(dist * 34.0 - uTime * 1.4));
      col = mix(col, uGold * 1.15, core * 0.9 + haloRing * 0.34);
    }

    // Linen canvas weave
    float weave = (sin(gl_FragCoord.x * 1.75) + sin(gl_FragCoord.y * 1.75)) * 0.018;
    col += weave;

    gl_FragColor = vec4(col, 1.0);
  }
`;

export default function OilPaintingTreeScene({ open, onClose }) {
  const mountRef = useRef(null);
  const [paletteIdx, setPaletteIdx] = useState(0);
  const paletteRef = useRef(OIL_PALETTES[0]);
  paletteRef.current = OIL_PALETTES[paletteIdx];

  useEffect(() => {
    if (!open) return;
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;
    const isPortrait = width / height < 0.85;

    const scene = new THREE.Scene();
    const pal = paletteRef.current;
    scene.background = new THREE.Color(pal.bgHex);
    scene.fog = new THREE.FogExp2(pal.bgHex, 0.032);

    const heroDist = isPortrait ? 13.8 : 10.6;
    const camera = new THREE.PerspectiveCamera(isPortrait ? 46 : 40, width / height, 0.1, 120);
    camera.position.set(0, -0.4, heroDist + 4.2);

    const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.05;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.5;
    controls.minDistance = 5.4;
    controls.maxDistance = isPortrait ? 16.0 : 13.5;
    controls.minPolarAngle = Math.PI * 0.18;
    controls.maxPolarAngle = Math.PI * 0.51;
    controls.target.set(0, 0.4, 0);

    // 1. Van Gogh Swirling Oil-Painting Sky Dome
    const skyGeo = new THREE.SphereGeometry(55, 48, 32);
    const skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      vertexShader: OIL_SKY_VERTEX,
      fragmentShader: OIL_SKY_FRAGMENT,
      uniforms: {
        uSkyTop: { value: new THREE.Color(pal.skyTop) },
        uSkyMid: { value: new THREE.Color(pal.skyMid) },
        uSkyHorizon: { value: new THREE.Color(pal.skyHorizon) },
        uGold: { value: new THREE.Color(pal.gold) },
        uTime: { value: 0 },
      },
    });
    const skyDome = new THREE.Mesh(skyGeo, skyMat);
    scene.add(skyDome);

    const sharedLightDir = new THREE.Vector3(0.55, 0.85, 0.65).normalize();

    const makeImpastoMat = ({ dark, mid, light, snow = 0.45, brushScale = 1.0 }) =>
      new THREE.ShaderMaterial({
        vertexShader: OIL_IMPASTO_VERTEX,
        fragmentShader: OIL_IMPASTO_FRAGMENT,
        uniforms: {
          uColorDark: { value: new THREE.Color(dark) },
          uColorMid: { value: new THREE.Color(mid) },
          uColorLight: { value: new THREE.Color(light) },
          uSnowColor: { value: new THREE.Color(pal.snowColor) },
          uShadowTint: { value: new THREE.Color(pal.shadowTint) },
          uLightDir: { value: sharedLightDir },
          uSnowAmount: { value: snow },
          uBrushScale: { value: brushScale },
          uTime: { value: 0 },
        },
      });

    const disposableGeos = [skyGeo];
    const disposableMats = [skyMat];

    // 2. Sculpted 3D Oil-Painting Christmas Tree Group
    const treeGroup = new THREE.Group();
    scene.add(treeGroup);

    // Sculpted Cedar Bark Trunk with thick umber/sienna impasto strokes
    const trunkGeo = new THREE.CylinderGeometry(0.14, 0.42, 2.2, 18, 6);
    const trunkMat = makeImpastoMat({
      dark: '#24130a',
      mid: '#4f2c17',
      light: '#7a4826',
      snow: 0.08,
      brushScale: 1.4,
    });
    disposableGeos.push(trunkGeo);
    disposableMats.push(trunkMat);
    const trunkMesh = new THREE.Mesh(trunkGeo, trunkMat);
    trunkMesh.position.y = -2.1;
    treeGroup.add(trunkMesh);

    // 9 Ruffled Layered 3D Oil-Painted Spruce Bough Tiers
    const pineMat = makeImpastoMat({
      dark: pal.pineDark,
      mid: pal.pineMid,
      light: pal.pineLight,
      snow: 0.62,
      brushScale: 1.35,
    });
    disposableMats.push(pineMat);

    const TIERS = 9;
    for (let t = 0; t < TIERS; t++) {
      const frac = t / (TIERS - 1); // 0 top -> 1 bottom
      const tierH = 0.95 + frac * 0.72;
      const tierR = 0.42 + Math.pow(frac, 0.88) * 2.38;
      const yPos = 2.75 - frac * 4.55;

      const coneGeo = new THREE.ConeGeometry(tierR, tierH, 36, 8, false);
      const posAttr = coneGeo.attributes.position;
      const lobes = 7 + Math.round(frac * 5);
      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const r = Math.hypot(vx, vz);
        if (r > 0.01) {
          const ang = Math.atan2(vz, vx);
          const normH = (vy + tierH * 0.5) / tierH; // 0 skirt bottom -> 1 tier apex
          const skirt = 1.0 - normH;
          // Organic scalloped pine bough lobes + slightly upswept painted tips
          const lobeWave = Math.sin(ang * lobes + t * 1.7) * 0.14 + Math.cos(ang * (lobes * 2) - t) * 0.05;
          const radialScale = 1.0 + lobeWave * skirt;
          const droop = -Math.sin(ang * lobes + t * 1.7) * 0.12 * skirt;
          posAttr.setXYZ(i, vx * radialScale, vy + droop, vz * radialScale);
        }
      }
      coneGeo.computeVertexNormals();
      disposableGeos.push(coneGeo);

      const tierMesh = new THREE.Mesh(coneGeo, pineMat);
      tierMesh.position.y = yPos;
      tierMesh.rotation.y = t * 0.9;
      treeGroup.add(tierMesh);
    }

    // 3. Swirling 3D Impasto Golden Ribbon spiraling gracefully around the tree
    const ribbonPts = [];
    const RIBBON_STEPS = 120;
    for (let i = 0; i <= RIBBON_STEPS; i++) {
      const u = i / RIBBON_STEPS;
      const ang = u * Math.PI * 2 * 5.2;
      const r = 0.34 + Math.pow(u, 0.88) * 2.48;
      const y = 2.9 - u * 5.05 - Math.abs(Math.sin(ang * 2.5)) * 0.08;
      ribbonPts.push(new THREE.Vector3(Math.cos(ang) * r, y, Math.sin(ang) * r));
    }
    const ribbonCurve = new THREE.CatmullRomCurve3(ribbonPts);
    const ribbonGeo = new THREE.TubeGeometry(ribbonCurve, 180, 0.052, 8, false);
    const goldMat = makeImpastoMat({
      dark: '#9c6211',
      mid: pal.gold,
      light: '#fff2b2',
      snow: 0.0,
      brushScale: 1.8,
    });
    disposableGeos.push(ribbonGeo);
    disposableMats.push(goldMat);
    const ribbonMesh = new THREE.Mesh(ribbonGeo, goldMat);
    treeGroup.add(ribbonMesh);

    // 4. 30 Hand-Painted 3D Impasto Ornaments (Crimson, Cadmium Gold & Cobalt)
    const crimsonMat = makeImpastoMat({
      dark: '#6e0d18',
      mid: pal.crimson,
      light: '#ff8a95',
      snow: 0.0,
      brushScale: 2.2,
    });
    const cobaltMat = makeImpastoMat({
      dark: '#162f66',
      mid: pal.cobalt,
      light: '#93c5fd',
      snow: 0.0,
      brushScale: 2.2,
    });
    disposableMats.push(crimsonMat, cobaltMat);

    const orbGeo = new THREE.SphereGeometry(0.135, 18, 16);
    disposableGeos.push(orbGeo);
    const orbMats = [crimsonMat, goldMat, cobaltMat];
    for (let i = 0; i < 30; i++) {
      const u = 0.14 + (i / 30) * 0.8;
      const ang = i * 2.399963;
      const r = 0.34 + Math.pow(u, 0.88) * 2.42;
      const y = 2.85 - u * 4.95;
      const orb = new THREE.Mesh(orbGeo, orbMats[i % orbMats.length]);
      orb.position.set(Math.cos(ang) * r, y, Math.sin(ang) * r);
      orb.scale.setScalar(0.85 + (i % 3) * 0.16);
      treeGroup.add(orb);
    }

    // 5. 3D Sculpted Impasto North Star at Apex + Swirling Painted Star Halo
    const starGroup = new THREE.Group();
    starGroup.position.set(0, 3.38, 0);
    const spikeGeo = new THREE.OctahedronGeometry(0.28, 0);
    disposableGeos.push(spikeGeo);
    const sV = new THREE.Mesh(spikeGeo, goldMat);
    sV.scale.set(0.5, 1.85, 0.5);
    const sH = new THREE.Mesh(spikeGeo, goldMat);
    sH.scale.set(1.7, 0.45, 0.45);
    const sZ = new THREE.Mesh(spikeGeo, goldMat);
    sZ.scale.set(0.45, 0.45, 1.45);
    starGroup.add(sV, sH, sZ);

    const haloRingGeo = new THREE.TorusGeometry(0.58, 0.025, 8, 48);
    const haloRingMat = new THREE.MeshBasicMaterial({
      color: pal.gold,
      transparent: true,
      opacity: 0.55,
    });
    disposableGeos.push(haloRingGeo);
    disposableMats.push(haloRingMat);
    const haloRing = new THREE.Mesh(haloRingGeo, haloRingMat);
    starGroup.add(haloRing);
    treeGroup.add(starGroup);

    // 6. Rolling 3D Impasto Snowfield Clearing
    const groundGeo = new THREE.CircleGeometry(18, 64);
    groundGeo.rotateX(-Math.PI / 2);
    const gPos = groundGeo.attributes.position;
    for (let i = 0; i < gPos.count; i++) {
      const gx = gPos.getX(i);
      const gz = gPos.getZ(i);
      const r = Math.hypot(gx, gz);
      const hill =
        Math.sin(gx * 0.45) * Math.cos(gz * 0.45) * 0.35 +
        Math.exp(-r * r * 0.14) * 0.22 +
        Math.max(0, (r - 6) * 0.12) * (0.5 + 0.5 * Math.sin(Math.atan2(gz, gx) * 3.0));
      gPos.setY(i, hill);
    }
    groundGeo.computeVertexNormals();
    const snowGroundMat = makeImpastoMat({
      dark: pal.shadowTint,
      mid: '#b8cbe6',
      light: pal.snowColor,
      snow: 0.85,
      brushScale: 0.85,
    });
    disposableGeos.push(groundGeo);
    disposableMats.push(snowGroundMat);
    const groundMesh = new THREE.Mesh(groundGeo, snowGroundMat);
    groundMesh.position.y = -2.85;
    scene.add(groundMesh);

    // 7. Distant Painted Cypress / Pine Trees surrounding the winter clearing
    const bgPineGeo = new THREE.ConeGeometry(0.9, 3.6, 12, 4);
    disposableGeos.push(bgPineGeo);
    for (let i = 0; i < 12; i++) {
      const ang = (i / 12) * Math.PI * 2 + 0.25;
      const dist = 7.8 + (i % 3) * 1.9;
      const bgTree = new THREE.Mesh(bgPineGeo, pineMat);
      const sc = 0.72 + (i % 4) * 0.2;
      bgTree.scale.set(sc, sc * (0.9 + (i % 3) * 0.18), sc);
      bgTree.position.set(Math.cos(ang) * dist, -1.25 * sc, Math.sin(ang) * dist);
      scene.add(bgTree);
    }

    // 8. Soft Painterly Snow Dabs drifting gently through the 3D gallery
    const SNOW_N = 900;
    const sPos = new Float32Array(SNOW_N * 3);
    const sSpd = new Float32Array(SNOW_N);
    for (let i = 0; i < SNOW_N; i++) {
      sPos[i * 3] = (Math.random() - 0.5) * 20;
      sPos[i * 3 + 1] = Math.random() * 12 - 3;
      sPos[i * 3 + 2] = (Math.random() - 0.5) * 20;
      sSpd[i] = 0.14 + Math.random() * 0.24;
    }
    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(sPos, 3));
    const snowMat = new THREE.PointsMaterial({
      color: pal.snowColor,
      size: 0.12,
      transparent: true,
      opacity: 0.82,
      depthWrite: false,
    });
    disposableGeos.push(snowGeo);
    disposableMats.push(snowMat);
    const snowPts = new THREE.Points(snowGeo, snowMat);
    scene.add(snowPts);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    let lastPalId = pal.id;
    let introDone = false;
    let raf = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const curPal = paletteRef.current;

      // Hollywood Gallery Entrance Crane Swoop (0.0s -> 2.4s)
      if (!introDone) {
        controls.enabled = false;
        const p = Math.min(1, elapsed / 2.4);
        const ease = 1 - Math.pow(1 - p, 3);
        const ang = (1 - ease) * Math.PI * 0.68;
        const rad = THREE.MathUtils.lerp(heroDist + 4.2, heroDist, ease);
        const camY = THREE.MathUtils.lerp(-0.4, 1.6, ease) + Math.sin(ease * Math.PI) * 1.1;
        camera.position.set(Math.sin(ang) * rad, camY, Math.cos(ang) * rad);
        camera.lookAt(0, THREE.MathUtils.lerp(1.4, 0.4, ease), 0);
        if (p >= 1) {
          introDone = true;
          controls.enabled = true;
          controls.target.set(0, 0.4, 0);
        }
      }

      // Live palette switching
      if (curPal.id !== lastPalId) {
        lastPalId = curPal.id;
        scene.background.set(curPal.bgHex);
        scene.fog.color.set(curPal.bgHex);
        skyMat.uniforms.uSkyTop.value.set(curPal.skyTop);
        skyMat.uniforms.uSkyMid.value.set(curPal.skyMid);
        skyMat.uniforms.uSkyHorizon.value.set(curPal.skyHorizon);
        skyMat.uniforms.uGold.value.set(curPal.gold);

        pineMat.uniforms.uColorDark.value.set(curPal.pineDark);
        pineMat.uniforms.uColorMid.value.set(curPal.pineMid);
        pineMat.uniforms.uColorLight.value.set(curPal.pineLight);
        pineMat.uniforms.uSnowColor.value.set(curPal.snowColor);
        pineMat.uniforms.uShadowTint.value.set(curPal.shadowTint);

        goldMat.uniforms.uColorMid.value.set(curPal.gold);
        crimsonMat.uniforms.uColorMid.value.set(curPal.crimson);
        cobaltMat.uniforms.uColorMid.value.set(curPal.cobalt);
        haloRingMat.color.set(curPal.gold);
        snowGroundMat.uniforms.uColorDark.value.set(curPal.shadowTint);
        snowGroundMat.uniforms.uColorLight.value.set(curPal.snowColor);
        snowGroundMat.uniforms.uSnowColor.value.set(curPal.snowColor);
        snowMat.color.set(curPal.snowColor);
      }

      skyMat.uniforms.uTime.value = elapsed;
      starGroup.rotation.y = elapsed * 0.45;
      haloRing.rotation.x = Math.sin(elapsed * 0.6) * 0.35;
      haloRing.rotation.y = elapsed * 0.7;

      // Gentle falling painterly snow dabs (counter-rotated so snow doesn't orbit tree)
      const pArr = snowGeo.attributes.position.array;
      for (let i = 0; i < SNOW_N; i++) {
        pArr[i * 3 + 1] -= sSpd[i] * dt;
        pArr[i * 3] += Math.sin(elapsed * 0.4 + i) * 0.002;
        if (pArr[i * 3 + 1] < -3) pArr[i * 3 + 1] = 9;
      }
      snowGeo.attributes.position.needsUpdate = true;

      controls.update();
      snowPts.rotation.y = controls.getAzimuthalAngle();
      renderer.render(scene, camera);
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      controls.dispose();
      disposableGeos.forEach((g) => g.dispose());
      disposableMats.forEach((m) => m.dispose());
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [open]);

  if (!open) return null;

  const currentPalette = OIL_PALETTES[paletteIdx];

  return (
    <div className="fixed inset-0 z-50 h-[100dvh] w-screen bg-[#0a1938]">
      <div ref={mountRef} className="h-full w-full" />

      {/* Top Floating Gallery Bar */}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-10 flex items-center justify-between px-4 py-4 sm:px-7 sm:py-6">
        <button
          type="button"
          onClick={() => {
            playChime(2, 0.08);
            onClose?.();
          }}
          className="pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-[#0a1224]/70 px-4 py-2 text-xs font-medium text-white/95 shadow-xl backdrop-blur-xl transition hover:border-white/45 hover:bg-[#0a1224]/85"
        >
          <ArrowLeft size={14} />
          <span>返回粒子圣诞树</span>
        </button>

        <div className="pointer-events-auto flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => {
              const next = (paletteIdx + 1) % OIL_PALETTES.length;
              setPaletteIdx(next);
              playChime(next + 4, 0.08);
            }}
            className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-[#0a1224]/70 px-4 py-2 text-xs font-medium text-white/95 shadow-xl backdrop-blur-xl transition hover:border-white/45 hover:bg-[#0a1224]/85"
          >
            <Palette size={14} className="text-amber-300" />
            <span>画风：{currentPalette.name}</span>
          </button>
        </div>
      </div>

      {/* Subtle Gallery Plaquette Bottom-Left */}
      <div className="pointer-events-none fixed bottom-5 left-5 z-10 rounded-2xl border border-white/15 bg-[#0a1224]/60 px-4 py-2.5 backdrop-blur-xl">
        <div className="font-mono text-[10px] tracking-[0.26em] text-amber-200/80 uppercase">
          3D IMPASTO OIL ON CANVAS
        </div>
        <div className="mt-0.5 text-xs text-white/85">
          3D 厚涂油画圣诞树 · 拖拽 360° 欣赏笔触光影
        </div>
      </div>
    </div>
  );
}

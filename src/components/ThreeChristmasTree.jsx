import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { buildAlpineVillage } from '../utils/buildAlpineVillage';
import { playChime, playStarBurst } from '../utils/soundEngine';

// Hollywood Panavision 65mm Cinema Optics Pass:
// - Horizontal Anamorphic Golden Lens Flare Streaks on bright highlights
// - Ultra-subtle edge-only optical Chromatic Aberration (razor-sharp center)
// - 35mm Photochemical Filmic Grain (eliminates 8-bit banding) & Lens Vignette
const CINEMA_OPTICS_SHADER = {
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uFlareStrength: { value: 0.34 },
    uChromatic: { value: 0.0022 },
    uGrain: { value: 0.016 },
  },
  vertexShader: `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uFlareStrength;
    uniform float uChromatic;
    uniform float uGrain;
    varying vec2 vUv;

    float rand(vec2 co) {
      return fract(sin(dot(co.xy, vec2(12.9898, 78.233))) * 43758.5453);
    }

    vec3 brightSample(vec2 uv) {
      vec3 c = texture2D(tDiffuse, clamp(uv, 0.001, 0.999)).rgb;
      float l = dot(c, vec3(0.299, 0.587, 0.114));
      return c * smoothstep(0.78, 1.25, l);
    }

    void main() {
      vec2 centered = vUv - vec2(0.5);
      float r2 = dot(centered, centered);

      // Edge-only optical lens chromatic aberration (center stays 100% crisp)
      vec2 caOffset = centered * r2 * uChromatic * 4.5;
      float r = texture2D(tDiffuse, vUv + caOffset).r;
      float g = texture2D(tDiffuse, vUv).g;
      float b = texture2D(tDiffuse, vUv - caOffset).b;
      vec4 base = texture2D(tDiffuse, vUv);
      vec3 col = vec3(r, g, b);

      // Panavision Horizontal Anamorphic Lens Flare Streaks
      vec3 streak = vec3(0.0);
      streak += brightSample(vUv + vec2(0.014, 0.0)) * 0.24;
      streak += brightSample(vUv - vec2(0.014, 0.0)) * 0.24;
      streak += brightSample(vUv + vec2(0.032, 0.0)) * 0.16;
      streak += brightSample(vUv - vec2(0.032, 0.0)) * 0.16;
      streak += brightSample(vUv + vec2(0.062, 0.0)) * 0.09;
      streak += brightSample(vUv - vec2(0.062, 0.0)) * 0.09;
      vec3 flareTint = vec3(1.0, 0.89, 0.72);
      col += streak * flareTint * uFlareStrength;

      // Subtle cinematic S-curve contrast & optical lens vignette
      float vig = 1.0 - smoothstep(0.28, 0.92, r2 * 1.35) * 0.28;
      col *= vig;

      // Compute premultiplied-safe luminance-keyed alpha so faint dark edges NEVER create a black fringe
      // over WinterSkyShader while lush evergreen foliage & cedar bark stay 100% rich & solid!
      float peak = max(col.r, max(col.g, col.b));
      float outAlpha = smoothstep(0.0, 0.30, peak);

      // Ultra-fine 35mm organic film grain (only on visible scene pixels, never clouding empty sky)
      float grain = (rand(vUv * vec2(800.0, 450.0) + fract(uTime * 17.3)) - 0.5) * uGrain;
      col += grain * outAlpha;

      gl_FragColor = vec4(max(col, 0.0), outAlpha);
    }
  `,
};

const TREE_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uMorph;
  uniform float uHeart;
  uniform float uIntro;
  uniform float uWaveProgress;
  uniform float uBeat;
  uniform float uPixelRatio;

  attribute vec3 aGalaxyPos;
  attribute vec3 aHeartPos;
  attribute float aSize;
  attribute float aPhase;
  attribute float aIsLight;
  attribute float aRole;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsLight;
  varying float vRole;
  varying float vPhase;

  void main() {
    vec3 treePos = position;
    vec3 nebulaPos = aGalaxyPos;

    // Living Nebula: differential orbital swirl + 3D volumetric roaming across space
    if (uMorph > 0.001) {
      float orbitSpeed = 0.22 + fract(aPhase * 1.37) * 0.32;
      float orbAng = uTime * orbitSpeed * uMorph;
      float os = sin(orbAng);
      float oc = cos(orbAng);
      nebulaPos = vec3(
        nebulaPos.x * oc - nebulaPos.z * os,
        nebulaPos.y,
        nebulaPos.x * os + nebulaPos.z * oc
      );

      vec3 swim = vec3(
        sin(uTime * 0.62 + aPhase * 2.3 + nebulaPos.z * 0.45) * 1.55,
        cos(uTime * 0.48 + aPhase * 1.7 + nebulaPos.x * 0.4) * 1.25,
        sin(uTime * 0.55 + aPhase * 2.9 + nebulaPos.y * 0.5) * 1.55
      );
      nebulaPos += swim * uMorph;
    }

    vec3 baseTarget = mix(treePos, nebulaPos, uMorph);
    // 3D Sculpted Name morph with gentle starlight float
    float nameFloat = sin(uTime * 1.4 + aPhase * 0.4) * 0.035;
    vec3 nameTarget = aHeartPos + vec3(0.0, nameFloat, 0.0);
    vec3 targetPos = mix(baseTarget, nameTarget, uHeart);

    // One-Take Opening: cascades downward from the apex star (y=3.1 -> y=-2.7)
    float cascadeT = clamp((3.2 - targetPos.y) / 6.0, 0.0, 1.0); // 0 at apex, 1 at base
    float localIntro = smoothstep(cascadeT * 0.55, cascadeT * 0.55 + 0.45, uIntro);

    // Subtle helical expansion before crystallizing into the pine bough
    float swirlAngle = (1.0 - localIntro) * 2.6;
    float s = sin(swirlAngle);
    float c = cos(swirlAngle);
    vec3 swirled = vec3(
      targetPos.x * c - targetPos.z * s,
      targetPos.y + (1.0 - localIntro) * 0.65,
      targetPos.x * s + targetPos.z * c
    );
    swirled.xz *= (0.25 + 0.75 * localIntro);
    vec3 pos = mix(swirled, targetPos, localIntro);

    // Gentle organic wind sway on outer boughs (subtle height + radial phase)
    float radialDist = length(pos.xz);
    float sway = sin(uTime * 0.85 + pos.y * 0.85 + aPhase) * 0.042 * (1.0 - uMorph * 0.5) * uIntro;
    float radialFlex = smoothstep(0.15, 2.4, radialDist);
    pos.x += sway * (0.35 + radialFlex * 0.65) * (1.0 - smoothstep(-2.0, 3.2, pos.y));
    pos.z += cos(uTime * 0.72 + pos.y * 0.7 + aPhase) * 0.022 * radialFlex * (1.0 - uMorph * 0.5) * uIntro;

    // Gentle traveling golden shimmer gliding down the fairy-light garlands (role == 3)
    float garlandWave = 0.0;
    if (aRole > 2.5) {
      float normH = clamp((3.1 - pos.y) / 6.0, 0.0, 1.0);
      float flow = fract(normH * 2.2 - uTime * 0.18);
      garlandWave = smoothstep(0.16, 0.0, abs(flow - 0.5)) * 0.42;
    }

    // Upward golden light wave when ignited or ornament clicked
    float waveDist = abs(pos.y - mix(-3.2, 3.8, uWaveProgress));
    float waveHit = smoothstep(0.85, 0.0, waveDist) * step(0.001, uWaveProgress) * step(uWaveProgress, 0.999);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkleFreq = aIsLight > 0.5 ? 2.8 : (aRole > 1.5 && aRole < 2.5 ? 2.1 : 1.05);
    float twinkle = 0.70 + 0.30 * sin(uTime * twinkleFreq + aPhase);
    float igniteFlash = smoothstep(0.0, 0.4, localIntro) * (1.0 - smoothstep(0.5, 1.0, localIntro));
    float sizeBoost = (1.0 + waveHit * 0.95 + garlandWave * 0.55 + uBeat * 0.38 * aIsLight + igniteFlash * 0.85) * localIntro;

    gl_PointSize = aSize * sizeBoost * twinkle * uPixelRatio * (248.0 / -mvPosition.z);

    vec3 nameCol = mix(vec3(1.0, 0.84, 0.46), vec3(1.0, 0.97, 0.88), aIsLight);
    vec3 mixedCol = mix(aColor, nameCol, uHeart * 0.88);
    vColor = mix(mixedCol, vec3(1.0, 0.95, 0.80), waveHit * 0.65 + igniteFlash * 0.65 + garlandWave * 0.48);
    vAlpha = (aIsLight > 0.5 ? 0.92 : (aRole > 1.5 && aRole < 2.5 ? 0.86 : 0.78)) * twinkle * localIntro;
    vIsLight = aIsLight;
    vRole = aRole;
    vPhase = aPhase;
  }
`;

const FOLIAGE_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsLight;
  varying float vRole;
  varying float vPhase;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.46 || vAlpha < 0.18) discard;

    // Crisp opaque velvety pine needle / cedar bark / snow-dust disc (zero semi-transparent black fringe!)
    float sheen = exp(-d * d * 18.0);
    vec3 highlight = vRole > 1.5 && vRole < 2.5 ? vec3(1.0, 1.0, 1.0) : vColor * 1.24;
    vec3 col = mix(vColor, highlight, sheen * 0.3);
    gl_FragColor = vec4(col, 1.0);
  }
`;

const TREE_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsLight;
  varying float vRole;
  varying float vPhase;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Luminous HDR fairy-light core + 4-point lens diffraction starburst
    float soft = exp(-d * d * 13.0);
    float core = exp(-d * d * 48.0);
    float ang = atan(uv.y, uv.x) + vPhase * 0.15;
    float cross4 = pow(abs(cos(ang * 2.0)), 14.0);
    float starRay = cross4 * smoothstep(0.5, 0.02, d) * 0.55;

    float alpha = (soft * 0.85 + core * 0.65 + starRay) * vAlpha;
    vec3 col = mix(vColor, vec3(1.0, 0.98, 0.90), clamp(core * 0.72 + starRay * 0.45, 0.0, 1.0));
    gl_FragColor = vec4(col, alpha);
  }
`;

const SNOW_VERTEX_SHADER = `
  uniform float uTime;
  uniform float uSnowBoost;
  uniform float uPixelRatio;
  attribute float aSpeed;
  attribute float aPhase;
  attribute float aSize;
  varying float vAlpha;
  varying float vPhase;

  void main() {
    vec3 pos = position;
    float speedMult = 1.0 + uSnowBoost * 2.8;
    pos.y = mod(pos.y - uTime * aSpeed * speedMult + 7.0, 14.0) - 6.0;
    pos.x += sin(uTime * (0.32 + uSnowBoost * 1.4) + aPhase) * (0.55 + uSnowBoost * 1.1);
    pos.z += cos(uTime * (0.26 + uSnowBoost * 1.2) + aPhase) * (0.45 + uSnowBoost * 1.0);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = aSize * (1.0 + uSnowBoost * 0.35) * uPixelRatio * (175.0 / -mvPosition.z);

    float heightFade = smoothstep(-6.0, -3.5, pos.y) * smoothstep(8.0, 5.0, pos.y);
    vAlpha = heightFade * min(1.0, 0.82 + uSnowBoost * 0.18);
    vPhase = aPhase;
  }
`;

const SNOW_FRAGMENT_SHADER = `
  uniform float uGoldSnow;
  varying float vAlpha;
  varying float vPhase;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // 6-point subtle crystal glint + soft bokeh halo
    float ang = atan(uv.y, uv.x) + vPhase;
    float crystal = pow(abs(cos(ang * 3.0)), 6.0) * smoothstep(0.5, 0.05, d);
    float bokeh = exp(-d * d * 9.5);
    float alpha = (bokeh * 0.72 + crystal * 0.45) * vAlpha;

    gl_FragColor = vec4(1.0, 1.0, 1.0, alpha);
  }
`;

function sample3DNamePositions(text, count, outArray) {
  const label = (text || '').trim() || 'Merry Xmas';
  const off = document.createElement('canvas');
  const ctx = off.getContext('2d');
  const fontSize = label.length <= 3 ? 132 : label.length <= 6 ? 104 : 82;
  const font = `700 ${fontSize}px "PingFang SC", "Microsoft YaHei", "Space Grotesk", sans-serif`;
  ctx.font = font;
  const tw = Math.max(64, Math.ceil(ctx.measureText(label).width + 48));
  const th = Math.max(64, Math.ceil(fontSize * 1.55));
  off.width = tw;
  off.height = th;

  ctx.font = font;
  ctx.fillStyle = '#ffffff';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, tw / 2, th / 2);

  const img = ctx.getImageData(0, 0, tw, th).data;
  const pts = [];
  const step = tw > 420 ? 3 : 2;
  for (let y = 0; y < th; y += step) {
    for (let x = 0; x < tw; x += step) {
      if (img[(y * tw + x) * 4 + 3] > 110) {
        pts.push([x - tw / 2, th / 2 - y]);
      }
    }
  }

  if (pts.length === 0) {
    pts.push([0, 0]);
  }

  // Fit cleanly within [-3.5, +3.5] horizontally and [-1.2, +2.0] vertically
  const scale = Math.min(6.8 / tw, 2.5 / th);
  for (let i = 0; i < count; i++) {
    const pt = pts[i % pts.length];
    const i3 = i * 3;
    const jitter = 0.032;
    outArray[i3] = pt[0] * scale + (Math.random() - 0.5) * jitter;
    outArray[i3 + 1] = pt[1] * scale + 0.55 + (Math.random() - 0.5) * jitter;
    outArray[i3 + 2] = (Math.random() - 0.5) * 0.34;
  }
}

export default function ThreeChristmasTree({
  theme,
  mode = 'tree',
  herName = '',
  wishes = [],
  burstSignal = 0,
  beatPulse = 0,
  introSignal = 0,
  introPaused = false,
  focusWishId = null,
  snowTrigger = 0,
  goldSnow = false,
  heartMode = false,
  cinemaMode = false,
  wideShotSignal = 0,
  audioEnergyRef,
  gestureRef,
  onIntroComplete,
  onSelectWish,
  onGiftUnlocked,
  onSnowShake,
  onCelebration,
  onRegisterCanvas,
}) {
  const mountRef = useRef(null);
  const [tooltip, setTooltip] = useState(null);

  const controlsDataRef = useRef({
    targetMorph: 0,
    targetHeart: 0,
    herName: '',
    modeTransitionUntil: 0,
    modeTransitionType: 'tree',
    waveProgress: 0,
    waveActive: false,
    beatEnergy: 0,
    snowBoost: 0,
    goldSnow: 0,
    introTime: 0,
    introDone: false,
    introPaused,
    focusTarget: null,
    focusUntil: 0,
    wideShotUntil: 0,
    villageActive: false,
    villageReveal: 0,
    finaleTourActive: false,
    finaleTourTime: 0,
    finaleSecondFwFired: false,
    triggerFireworks: false,
    theme,
    wishes,
    onIntroComplete,
    onSelectWish,
    onGiftUnlocked,
    onSnowShake,
    onCelebration,
  });

  controlsDataRef.current.targetMorph = mode === 'galaxy' ? 1 : 0;
  controlsDataRef.current.targetHeart = heartMode || mode === 'name' ? 1 : 0;
  controlsDataRef.current.herName = herName;
  controlsDataRef.current.introPaused = introPaused;
  controlsDataRef.current.goldSnow = goldSnow ? 1 : 0;
  controlsDataRef.current.theme = theme;
  controlsDataRef.current.wishes = wishes;
  controlsDataRef.current.onIntroComplete = onIntroComplete;
  controlsDataRef.current.onSelectWish = onSelectWish;
  controlsDataRef.current.onGiftUnlocked = onGiftUnlocked;
  controlsDataRef.current.onSnowShake = onSnowShake;
  controlsDataRef.current.onCelebration = onCelebration;

  useEffect(() => {
    if (controlsDataRef.current.introDone) {
      controlsDataRef.current.modeTransitionUntil = performance.now() + 1850;
      controlsDataRef.current.modeTransitionType = mode;
    }
  }, [mode]);

  useEffect(() => {
    if (focusWishId) {
      controlsDataRef.current.focusWishId = focusWishId;
    }
  }, [focusWishId]);

  useEffect(() => {
    if (snowTrigger > 0) {
      controlsDataRef.current.snowBoost = 1.0;
    }
  }, [snowTrigger]);

  useEffect(() => {
    if (wideShotSignal > 0) {
      controlsDataRef.current.focusUntil = 0;
      controlsDataRef.current.wideShotUntil = 0;
      controlsDataRef.current.villageActive = true;
      controlsDataRef.current.finaleTourActive = true;
      controlsDataRef.current.finaleTourTime = 0;
      controlsDataRef.current.finaleSecondFwFired = false;
      controlsDataRef.current.triggerFireworks = true;
    }
  }, [wideShotSignal]);

  useEffect(() => {
    if (introSignal > 0) {
      controlsDataRef.current.introTime = 0;
      controlsDataRef.current.introDone = false;
      controlsDataRef.current.villageActive = false;
      controlsDataRef.current.villageReveal = 0;
      controlsDataRef.current.finaleTourActive = false;
      controlsDataRef.current.finaleTourTime = 0;
    }
  }, [introSignal]);

  useEffect(() => {
    if (burstSignal > 0) {
      controlsDataRef.current.waveActive = true;
      controlsDataRef.current.waveProgress = 0.01;
    }
  }, [burstSignal]);

  useEffect(() => {
    if (beatPulse > 0) {
      controlsDataRef.current.beatEnergy = 1.0;
    }
  }, [beatPulse]);

  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;

    const width = container.clientWidth || window.innerWidth;
    const height = container.clientHeight || window.innerHeight;

    const scene = new THREE.Scene();
    scene.fog = new THREE.FogExp2(theme.bgHex, 0.042);

    const isPortrait = width / height < 0.85;
    const heroDist = isPortrait ? 14.2 : 10.8;

    const camera = new THREE.PerspectiveCamera(isPortrait ? 46 : 42, width / height, 0.1, 100);
    camera.position.set(0, 1.4, heroDist);

    const renderer = new THREE.WebGLRenderer({
      antialias: !isPortrait,
      powerPreference: 'high-performance',
      alpha: true,
      preserveDrawingBuffer: true,
    });
    renderer.setSize(width, height);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, isPortrait ? 1.5 : 2));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.06;
    container.appendChild(renderer.domElement);
    onRegisterCanvas?.(renderer.domElement);

    // Post-processing HDR Bloom (balanced golden glow without washout)
    const composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    const bloomPass = new UnrealBloomPass(
      new THREE.Vector2(width, height),
      theme.bloomStrength || 0.56,
      0.52,
      0.50
    );
    composer.addPass(bloomPass);

    // Hollywood Panavision Anamorphic Optics + Subtle Film Grain + Lens Vignette
    const cinemaPass = new ShaderPass(CINEMA_OPTICS_SHADER);
    cinemaPass.uniforms.uFlareStrength.value = isPortrait ? 0.18 : 0.24;
    composer.addPass(cinemaPass);

    // Smooth 3D OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.045;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.55;
    controls.minDistance = 5.8;
    controls.maxDistance = isPortrait ? 15.0 : 12.2;
    controls.minPolarAngle = Math.PI * 0.22;
    controls.maxPolarAngle = Math.PI * 0.51;
    controls.target.set(0, 0.35, 0);

    // Lighting for metallic ornaments & floor
    const ambientLight = new THREE.AmbientLight('#ffffff', 0.45);
    scene.add(ambientLight);

    const apexLight = new THREE.PointLight(theme.goldLight, 3.2, 13, 1.45);
    apexLight.position.set(0, 3.45, 0);
    scene.add(apexLight);

    const warmFill = new THREE.PointLight(theme.accent, 2.2, 12, 1.5);
    warmFill.position.set(2.8, 0.5, 3.2);
    scene.add(warmFill);

    const coolRim = new THREE.PointLight('#64748b', 1.8, 14, 1.6);
    coolRim.position.set(-3.5, 2.0, -3.0);
    scene.add(coolRim);

    // Botanically sculpted ultra-detailed particle Christmas tree (56k desktop / 26k mobile)
    // Split into NormalBlending Foliage/Bark/Snow (rich deep evergreen green, zero white washout!)
    // + AdditiveBlending Festive Lights/Garlands (HDR glowing gold, ruby red, emerald & candlelight!)
    const isMobile = width < 768;
    const PARTICLE_COUNT = isMobile ? 26000 : 56000;
    const TRUNK_COUNT = isMobile ? 800 : 1600;
    const CROWN_COUNT = isMobile ? 700 : 1500;
    const FOLIAGE_COUNT = isMobile ? 19000 : 41000;
    const SNOW_DUST_COUNT = isMobile ? 1700 : 3700;
    const FOLIAGE_SPLIT = TRUNK_COUNT + CROWN_COUNT + FOLIAGE_COUNT + SNOW_DUST_COUNT;
    const INNER_LIGHTS_COUNT = isMobile ? 1100 : 2400;

    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const galaxyPos = new Float32Array(PARTICLE_COUNT * 3);
    const heartPos = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const sizes = new Float32Array(PARTICLE_COUNT);
    const phases = new Float32Array(PARTICLE_COUNT);
    const isLight = new Float32Array(PARTICLE_COUNT);
    const roles = new Float32Array(PARTICLE_COUNT);
    const particleRole = new Uint8Array(PARTICLE_COUNT); // 0=trunk, 1=foliage, 2=snowDust, 3=garland/light
    const particleRadial = new Float32Array(PARTICLE_COUNT); // 0=deep inner -> 1=outer frosted tip

    const colShadow = new THREE.Color('#042412');
    const colCore = new THREE.Color(theme.pineCore);
    const colTip = new THREE.Color(theme.pineTip);
    const colGold = new THREE.Color(theme.goldLight);
    const colWarm = new THREE.Color(theme.warmWhite);
    const colRuby = new THREE.Color('#ef4444');
    const colBark = new THREE.Color('#4a2810');
    const colSnowWhite = new THREE.Color('#f0f9ff');

    // Pre-generate 16 phyllotactic branch whorls (real Norway Spruce / Fraser Fir architecture)
    const WHORLS = 16;
    const branches = [];
    const GOLDEN_ANGLE = 2.39996323;
    for (let w = 0; w < WHORLS; w++) {
      const wt = w / (WHORLS - 1); // 0 crown -> 1 base
      const yWhorl = 3.02 - wt * 5.56;
      const limbCount = Math.round(5 + wt * 8.5);
      // Natural tiered conifer silhouette with gentle skirt flare at the base
      const skirtFlare = 1.0 + Math.pow(wt, 3.2) * 0.14;
      const tierWave = 0.93 + Math.sin(wt * Math.PI * 4) * 0.07;
      const maxLimbLen = (0.24 + Math.pow(wt, 0.86) * 2.58) * skirtFlare * tierWave;
      const whorlOffset = w * GOLDEN_ANGLE;

      for (let b = 0; b < limbCount; b++) {
        const angle = whorlOffset + (b / limbCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.19;
        const len = maxLimbLen * (0.86 + Math.random() * 0.24);
        branches.push({ wt, yWhorl, angle, len });
      }
    }

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      let x = 0;
      let y = 0;
      let z = 0;
      let tNorm = 0.5;

      if (i < TRUNK_COUNT) {
        // Layer 1: Tapered bark trunk core with subtle flared root collar
        const u = i / TRUNK_COUNT;
        tNorm = u;
        y = 2.65 - u * 5.5;
        const rootFlare = u > 0.88 ? Math.pow((u - 0.88) / 0.12, 1.6) * 0.12 : 0;
        const trunkR = 0.03 + Math.pow(u, 1.18) * 0.21 + rootFlare;
        const ang = Math.random() * Math.PI * 2;
        x = Math.cos(ang) * trunkR * (0.7 + Math.random() * 0.3);
        z = Math.sin(ang) * trunkR * (0.7 + Math.random() * 0.3);
        const bc = colBark.clone().multiplyScalar(0.72 + Math.random() * 0.38);
        colors[i3] = bc.r;
        colors[i3 + 1] = bc.g;
        colors[i3 + 2] = bc.b;
        sizes[i] = 0.15 + Math.random() * 0.08;
        isLight[i] = 0.0;
        particleRole[i] = 0;
        roles[i] = 0.0;
        particleRadial[i] = 0.0;
      } else if (i < TRUNK_COUNT + CROWN_COUNT) {
        // Layer 1.5: Sculpted Crown Leader Spire tapering gracefully into the Apex North Star
        const cu = (i - TRUNK_COUNT) / CROWN_COUNT; // 0 very tip -> 1 upper crown merge
        tNorm = cu * 0.1;
        y = 3.28 - cu * 0.58;
        const spireR = Math.pow(cu, 0.85) * 0.36;
        const ang = i * GOLDEN_ANGLE + (Math.random() - 0.5) * 0.35;
        const r = spireR * (0.35 + Math.random() * 0.65);
        x = Math.cos(ang) * r;
        z = Math.sin(ang) * r;

        if (Math.random() < 0.18) {
          colors[i3] = colSnowWhite.r;
          colors[i3 + 1] = colSnowWhite.g;
          colors[i3 + 2] = colSnowWhite.b;
          sizes[i] = 0.13 + Math.random() * 0.1;
          isLight[i] = 0.0;
          particleRole[i] = 2;
          roles[i] = 2.0;
          particleRadial[i] = 1.0;
        } else {
          const rad = spireR > 0.001 ? r / spireR : 0.8;
          const c = colCore.clone().lerp(colTip, rad);
          colors[i3] = c.r;
          colors[i3 + 1] = c.g;
          colors[i3 + 2] = c.b;
          sizes[i] = 0.13 + Math.random() * 0.12;
          isLight[i] = 0.0;
          particleRole[i] = 1;
          roles[i] = 1.0;
          particleRadial[i] = 0.45 + rad * 0.55;
        }
      } else if (i < TRUNK_COUNT + CROWN_COUNT + FOLIAGE_COUNT) {
        // Layer 2: Feathered phyllotactic pine boughs with hierarchical secondary sub-twigs & upswept fir tips
        const br = branches[i % branches.length];
        tNorm = br.wt;
        const s = Math.pow(Math.random(), 0.7); // 0 at trunk -> 1 at branch tip
        const lateralSide = Math.random() < 0.5 ? -1 : 1;
        // Primary lateral frond fan + secondary sub-twig fork
        const subFork = Math.random() < 0.45 ? (Math.random() - 0.5) * 0.42 : 0;
        const twigSpread = (1 - s * 0.42) * (0.14 + br.len * 0.19) * Math.pow(Math.random(), 0.78);
        const twigAngle = br.angle + lateralSide * (0.48 + subFork);

        // Catenary droop in middle + graceful upswept spruce tip
        const droop = -0.35 * s * (1 - s * 0.44) * (0.38 + br.wt * 0.82) + Math.pow(s, 2.8) * 0.21;
        const radial = s * br.len;
        const needleClusterY = (Math.random() - 0.5) * (0.11 + (1 - s) * 0.085);
        x = Math.cos(br.angle) * radial + Math.cos(twigAngle) * twigSpread;
        z = Math.sin(br.angle) * radial + Math.sin(twigAngle) * twigSpread;
        y = br.yWhorl + droop + needleClusterY;

        // Ambient occlusion: deep forest interior -> rich classic Christmas green -> vibrant sunlit spruce tips
        const hueJitter = (Math.random() - 0.5) * 0.08;
        const c =
          s < 0.35
            ? colShadow.clone().lerp(colCore, s / 0.35)
            : colCore.clone().lerp(colTip, (s - 0.35) / 0.65);
        c.offsetHSL(hueJitter * 0.3, 0.04, hueJitter * 0.4);
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;
        sizes[i] = 0.16 + Math.random() * 0.18;
        isLight[i] = 0.0;
        particleRole[i] = 1;
        roles[i] = 1.0;
        particleRadial[i] = s;
      } else if (i < FOLIAGE_SPLIT) {
        // Layer 3: Crisp pure-white snow dusted delicately on upper boughs + frost icicle tips
        const br = branches[i % branches.length];
        tNorm = br.wt;
        const isIcicleWisp = Math.random() < 0.1 && br.wt > 0.2;
        const s = isIcicleWisp ? 0.8 + Math.random() * 0.2 : 0.45 + Math.random() * 0.55;
        const lateral = (Math.random() - 0.5) * (isIcicleWisp ? 0.07 : 0.09 + br.len * 0.14);
        const perpAng = br.angle + Math.PI * 0.5;
        const droop = -0.35 * s * (1 - s * 0.44) * (0.38 + br.wt * 0.82) + Math.pow(s, 2.8) * 0.21;
        const radial = s * br.len;
        x = Math.cos(br.angle) * radial + Math.cos(perpAng) * lateral;
        z = Math.sin(br.angle) * radial + Math.sin(perpAng) * lateral;
        y = isIcicleWisp
          ? br.yWhorl + droop - 0.03 - Math.random() * 0.13
          : br.yWhorl + droop + 0.07 + Math.random() * 0.045;

        colors[i3] = colSnowWhite.r;
        colors[i3 + 1] = colSnowWhite.g;
        colors[i3 + 2] = colSnowWhite.b;
        sizes[i] = isIcicleWisp ? 0.09 + Math.random() * 0.06 : 0.14 + Math.random() * 0.11;
        isLight[i] = 0.0;
        particleRole[i] = 2;
        roles[i] = 2.0;
        particleRadial[i] = s;
      } else if (i < FOLIAGE_SPLIT + INNER_LIGHTS_COUNT) {
        // Layer 4A: Festive Jewel Micro-Lights tucked inside outer pine boughs (Ruby Red, Warm Gold & Candlelight!)
        const br = branches[i % branches.length];
        tNorm = br.wt;
        const s = 0.45 + Math.random() * 0.55;
        const lateral = (Math.random() - 0.5) * (0.12 + br.len * 0.16);
        const perpAng = br.angle + Math.PI * 0.5;
        const droop = -0.35 * s * (1 - s * 0.44) * (0.38 + br.wt * 0.82) + Math.pow(s, 2.8) * 0.21;
        const radial = s * br.len;
        x = Math.cos(br.angle) * radial + Math.cos(perpAng) * lateral;
        z = Math.sin(br.angle) * radial + Math.sin(perpAng) * lateral;
        y = br.yWhorl + droop + (Math.random() - 0.5) * 0.12;

        const pick = Math.random();
        const c = pick < 0.3 ? colRuby : pick < 0.7 ? colGold : colWarm;
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;
        sizes[i] = pick < 0.3 ? 0.3 : 0.24 + Math.random() * 0.06;
        isLight[i] = 1.0;
        particleRole[i] = 3;
        roles[i] = 3.0;
        particleRadial[i] = s;
      } else {
        // Layer 4B: Draped Catenary Fairy-Light Garlands (warm gold + occasional ruby/candlelight hero bulbs)
        const gIdx = i - (FOLIAGE_SPLIT + INNER_LIGHTS_COUNT);
        const gTotal = PARTICLE_COUNT - (FOLIAGE_SPLIT + INNER_LIGHTS_COUNT);
        const t = gIdx / gTotal;
        tNorm = t;
        const strand = gIdx % 2;
        const spiralTurns = 8.5;
        const angle = t * Math.PI * 2 * spiralTurns + strand * Math.PI;
        const skirtFlare = 1.0 + Math.pow(t, 3.2) * 0.14;
        const coneR = (0.22 + Math.pow(t, 0.86) * 2.6) * skirtFlare;
        const scallopSag = -Math.abs(Math.sin(angle * 3.5)) * 0.14 * (0.3 + t * 0.7);
        const r = coneR + 0.075 + (Math.random() - 0.5) * 0.06;

        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = 3.04 - t * 5.6 + scallopSag + (Math.random() - 0.5) * 0.04;

        const c = gIdx % 9 === 0 ? colRuby : gIdx % 3 === 0 ? colWarm : colGold;
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;
        sizes[i] = gIdx % 6 === 0 ? 0.34 : 0.2;
        isLight[i] = 1.0;
        particleRole[i] = 3;
        roles[i] = 3.0;
        particleRadial[i] = 1.0;
      }

      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;

      // Galaxy / Nebula roaming target (wider 3D volume)
      const arm = i % 3;
      const gAngle = tNorm * Math.PI * 4.5 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.75;
      const gRadius = 0.4 + tNorm * 5.8;
      galaxyPos[i3] = Math.cos(gAngle) * gRadius;
      galaxyPos[i3 + 1] = 0.4 + (Math.random() - 0.5) * 2.8;
      galaxyPos[i3 + 2] = Math.sin(gAngle) * gRadius;

      phases[i] = Math.random() * Math.PI * 2;
    }

    // Populate 3D Name Morph target positions for all particles
    sample3DNamePositions(controlsDataRef.current.herName || 'Merry Xmas', PARTICLE_COUNT, heartPos);

    const sharedTreeUniforms = {
      uTime: { value: 0 },
      uMorph: { value: 0 },
      uHeart: { value: 0 },
      uIntro: { value: 0 },
      uWaveProgress: { value: 0 },
      uBeat: { value: 0 },
      uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
    };

    // Pass 1: Lush Evergreen Pine Foliage, Cedar Bark & Upper-Bough Snow (NormalBlending + depthWrite -> NEVER washes out to white!)
    const foliageGeo = new THREE.BufferGeometry();
    foliageGeo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(0, FOLIAGE_SPLIT * 3), 3));
    foliageGeo.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPos.subarray(0, FOLIAGE_SPLIT * 3), 3));
    foliageGeo.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPos.subarray(0, FOLIAGE_SPLIT * 3), 3));
    foliageGeo.setAttribute('aColor', new THREE.BufferAttribute(colors.subarray(0, FOLIAGE_SPLIT * 3), 3));
    foliageGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes.subarray(0, FOLIAGE_SPLIT), 1));
    foliageGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases.subarray(0, FOLIAGE_SPLIT), 1));
    foliageGeo.setAttribute('aIsLight', new THREE.BufferAttribute(isLight.subarray(0, FOLIAGE_SPLIT), 1));
    foliageGeo.setAttribute('aRole', new THREE.BufferAttribute(roles.subarray(0, FOLIAGE_SPLIT), 1));

    const foliageMat = new THREE.ShaderMaterial({
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: FOLIAGE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: true,
      blending: THREE.NormalBlending,
      uniforms: sharedTreeUniforms,
    });
    const foliagePoints = new THREE.Points(foliageGeo, foliageMat);
    scene.add(foliagePoints);

    // Pass 2: Sparkling Festive Lights & Warm-Gold Catenary Garlands (AdditiveBlending -> true HDR jewel bloom!)
    const lightsGeo = new THREE.BufferGeometry();
    lightsGeo.setAttribute('position', new THREE.BufferAttribute(positions.subarray(FOLIAGE_SPLIT * 3), 3));
    lightsGeo.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPos.subarray(FOLIAGE_SPLIT * 3), 3));
    lightsGeo.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPos.subarray(FOLIAGE_SPLIT * 3), 3));
    lightsGeo.setAttribute('aColor', new THREE.BufferAttribute(colors.subarray(FOLIAGE_SPLIT * 3), 3));
    lightsGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes.subarray(FOLIAGE_SPLIT), 1));
    lightsGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases.subarray(FOLIAGE_SPLIT), 1));
    lightsGeo.setAttribute('aIsLight', new THREE.BufferAttribute(isLight.subarray(FOLIAGE_SPLIT), 1));
    lightsGeo.setAttribute('aRole', new THREE.BufferAttribute(roles.subarray(FOLIAGE_SPLIT), 1));

    const treeMat = new THREE.ShaderMaterial({
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: sharedTreeUniforms,
    });
    const treePoints = new THREE.Points(lightsGeo, treeMat);
    scene.add(treePoints);

    // 3D Sculpted Multi-Faceted Bethlehem North Star at Apex
    const starGroup = new THREE.Group();
    starGroup.position.set(0, 3.38, 0);

    const starMat = new THREE.MeshStandardMaterial({
      color: theme.warmWhite,
      emissive: theme.goldLight,
      emissiveIntensity: 1.85,
      metalness: 0.92,
      roughness: 0.1,
    });

    const spikeGeo = new THREE.OctahedronGeometry(0.24, 0);
    const spikeV = new THREE.Mesh(spikeGeo, starMat);
    spikeV.scale.set(0.52, 1.92, 0.52);
    const spikeH = new THREE.Mesh(spikeGeo, starMat);
    spikeH.scale.set(1.7, 0.45, 0.45);
    const spikeZ = new THREE.Mesh(spikeGeo, starMat);
    spikeZ.scale.set(0.45, 0.45, 1.42);

    // 4 diagonal secondary crystalline rays for true 8-pointed star silhouette
    const diagRay1 = new THREE.Mesh(spikeGeo, starMat);
    diagRay1.scale.set(0.28, 1.18, 0.28);
    diagRay1.rotation.z = Math.PI / 4;
    const diagRay2 = new THREE.Mesh(spikeGeo, starMat);
    diagRay2.scale.set(0.28, 1.18, 0.28);
    diagRay2.rotation.z = -Math.PI / 4;
    const diagRay3 = new THREE.Mesh(spikeGeo, starMat);
    diagRay3.scale.set(0.26, 1.05, 0.26);
    diagRay3.rotation.x = Math.PI / 4;
    const diagRay4 = new THREE.Mesh(spikeGeo, starMat);
    diagRay4.scale.set(0.26, 1.05, 0.26);
    diagRay4.rotation.x = -Math.PI / 4;

    // Soft additive luminous aura hugging the North Star
    const starHaloGeo = new THREE.SphereGeometry(0.42, 20, 20);
    const starHaloMat = new THREE.MeshBasicMaterial({
      color: theme.goldLight,
      transparent: true,
      opacity: 0.18,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const starHalo = new THREE.Mesh(starHaloGeo, starHaloMat);

    starGroup.add(spikeV, spikeH, spikeZ, diagRay1, diagRay2, diagRay3, diagRay4, starHalo);
    starGroup.userData = { isStar: true, label: '点击点亮圣诞树礼赞' };
    scene.add(starGroup);

    // Volumetric Tyndall God-Ray Light Shafts descending softly from the Apex North Star
    const godRaysGeo = new THREE.ConeGeometry(3.45, 7.2, 44, 1, true);
    const godRaysMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(theme.goldLight) },
        uIntensity: { value: 0.16 },
      },
      vertexShader: `
        varying vec2 vUv;
        varying vec3 vNormalDir;
        varying vec3 vViewDir;
        void main() {
          vUv = uv;
          vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
          vNormalDir = normalize(normalMatrix * normal);
          vViewDir = normalize(-mvPos.xyz);
          gl_Position = projectionMatrix * mvPos;
        }
      `,
      fragmentShader: `
        uniform float uTime;
        uniform vec3 uColor;
        uniform float uIntensity;
        varying vec2 vUv;
        varying vec3 vNormalDir;
        varying vec3 vViewDir;
        void main() {
          // Soft Fresnel edge fade so cone silhouettes are completely invisible
          float fresnel = pow(abs(dot(normalize(vNormalDir), normalize(vViewDir))), 1.7);
          // Smooth vertical falloff: brightest near apex star (vUv.y = 1), fading out softly near snowfield
          float vertical = smoothstep(0.0, 0.45, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
          // Animated Tyndall volumetric light shafts
          float ang = vUv.x * 6.2831853;
          float shafts = 0.55 + 0.45 * sin(ang * 7.0 + uTime * 0.25) * cos(ang * 4.0 - uTime * 0.18);
          float alpha = fresnel * vertical * shafts * uIntensity;
          gl_FragColor = vec4(uColor, alpha);
        }
      `,
    });
    const godRaysMesh = new THREE.Mesh(godRaysGeo, godRaysMat);
    godRaysMesh.position.set(0, -0.15, 0);
    scene.add(godRaysMesh);

    // Genesis Star Descent Comet Tail (120 golden stardust particles trailing the falling star)
    const COMET_COUNT = 120;
    const cometPos = new Float32Array(COMET_COUNT * 3);
    const cometOffsets = new Float32Array(COMET_COUNT * 3);
    for (let i = 0; i < COMET_COUNT; i++) {
      const f = i / COMET_COUNT;
      cometOffsets[i * 3] = (Math.random() - 0.5) * (0.14 + f * 0.42);
      cometOffsets[i * 3 + 1] = f * 3.4 + Math.random() * 0.35;
      cometOffsets[i * 3 + 2] = (Math.random() - 0.5) * (0.14 + f * 0.42);
    }
    const cometGeo = new THREE.BufferGeometry();
    cometGeo.setAttribute('position', new THREE.BufferAttribute(cometPos, 3));
    const cometMat = new THREE.PointsMaterial({
      color: theme.goldLight,
      size: 0.14,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const cometPoints = new THREE.Points(cometGeo, cometMat);
    scene.add(cometPoints);

    // 3D Shockwave Ring at Apex when Genesis Star lands
    const ringGeo = new THREE.RingGeometry(0.18, 0.25, 64);
    const ringMat = new THREE.MeshBasicMaterial({
      color: theme.goldLight,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
    });
    const shockwaveRing = new THREE.Mesh(ringGeo, ringMat);
    shockwaveRing.rotation.x = Math.PI / 2;
    shockwaveRing.position.set(0, 3.35, 0);
    scene.add(shockwaveRing);

    // Pure luminous star-core ornaments & wish crystals (100% ethereal light aesthetic)
    const ornamentGroup = new THREE.Group();
    scene.add(ornamentGroup);

    const baubleGeo = new THREE.OctahedronGeometry(0.088, 1);
    const haloGeo = new THREE.SphereGeometry(0.145, 16, 16);
    const wishCrystalGeo = new THREE.OctahedronGeometry(0.125, 0);

    const ornamentMeshes = [];
    const buildOrnaments = (currentWishes, currentTheme) => {
      while (ornamentGroup.children.length > 0) {
        const child = ornamentGroup.children[0];
        ornamentGroup.remove(child);
      }
      ornamentMeshes.length = 0;

      const baseLabels = [
        'Winter Solstice',
        'Champagne Glow',
        'Silent Night',
        'Evergreen',
        'Starlight',
        'Warmth & Joy',
      ];

      // 18 ethereal luminous star-core orbs
      for (let i = 0; i < 18; i++) {
        const t = 0.22 + (i / 18) * 0.72;
        const r = Math.pow(t, 0.86) * 2.52 + 0.05;
        const angle = i * 2.39996;
        const col = currentTheme.ornamentColors[i % currentTheme.ornamentColors.length];

        const coreMat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.9,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const haloMat = new THREE.MeshBasicMaterial({
          color: col,
          transparent: true,
          opacity: 0.22,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });

        const mesh = new THREE.Mesh(baubleGeo, coreMat);
        const halo = new THREE.Mesh(haloGeo, haloMat);
        mesh.add(halo);
        const baseY = 3.05 - t * 5.65;
        mesh.position.set(Math.cos(angle) * r, baseY, Math.sin(angle) * r);
        mesh.userData = {
          index: i,
          label: baseLabels[i % baseLabels.length],
          isWish: false,
          baseScale: 1,
          baseY,
          phase: i * 0.87,
        };
        ornamentGroup.add(mesh);
        ornamentMeshes.push(mesh);
      }

      // User wish crystal ornaments with luminous halo
      currentWishes.forEach((w, idx) => {
        const t = 0.25 + ((idx * 0.19) % 0.65);
        const r = Math.pow(t, 0.86) * 2.55 + 0.14;
        const angle = idx * 2.1 + 0.8;
        const mat = new THREE.MeshStandardMaterial({
          color: w.color,
          emissive: w.color,
          emissiveIntensity: 1.4,
          metalness: 0.6,
          roughness: 0.1,
        });
        const wishHaloMat = new THREE.MeshBasicMaterial({
          color: w.color,
          transparent: true,
          opacity: 0.26,
          blending: THREE.AdditiveBlending,
          depthWrite: false,
        });
        const mesh = new THREE.Mesh(wishCrystalGeo, mat);
        const wishHalo = new THREE.Mesh(haloGeo, wishHaloMat);
        wishHalo.scale.setScalar(1.25);
        mesh.add(wishHalo);
        const baseY = 3.05 - t * 5.65;
        mesh.position.set(Math.cos(angle) * r, baseY, Math.sin(angle) * r);
        mesh.userData = {
          id: w.id,
          index: 18 + idx,
          label: w.text,
          author: w.author,
          isWish: true,
          baseScale: 1,
          baseY,
          phase: idx * 1.31 + 0.5,
        };
        ornamentGroup.add(mesh);
        ornamentMeshes.push(mesh);
      });
    };

    buildOrnaments(wishes, theme);

    // Subtle dark reflective floor pool (expansive winter clearing)
    const floorGeo = new THREE.CircleGeometry(15.5, 64);
    const floorMat = new THREE.MeshStandardMaterial({
      color: '#07090d',
      metalness: 0.85,
      roughness: 0.35,
      transparent: true,
      opacity: 0.65,
    });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -2.85;
    scene.add(floor);

    // Warm Golden Ambient Radiance Pool cast by the Christmas tree onto the snowfield
    const glowPoolGeo = new THREE.PlaneGeometry(10.5, 10.5);
    const glowPoolMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uColor: { value: new THREE.Color(theme.goldLight) },
        uTime: { value: 0 },
        uBeat: { value: 0 },
      },
      vertexShader: `
        varying vec2 vUv;
        void main() {
          vUv = uv;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uTime;
        uniform float uBeat;
        varying vec2 vUv;
        void main() {
          float d = length(vUv - vec2(0.5)) * 2.0;
          if (d > 1.0) discard;
          float breath = 0.86 + 0.14 * sin(uTime * 1.15) + uBeat * 0.25;
          float falloff = exp(-d * d * 4.2) * (1.0 - smoothstep(0.65, 1.0, d));
          gl_FragColor = vec4(uColor, falloff * 0.22 * breath);
        }
      `,
    });
    const glowPool = new THREE.Mesh(glowPoolGeo, glowPoolMat);
    glowPool.rotation.x = -Math.PI / 2;
    glowPool.position.y = -2.84;
    scene.add(glowPool);

    // Gentle Upward-Drifting Golden Stardust Fireflies rising softly around the tree silhouette
    const MOTES_COUNT = isMobile ? 110 : 220;
    const mPos = new Float32Array(MOTES_COUNT * 3);
    const mPhase = new Float32Array(MOTES_COUNT);
    const mSpeed = new Float32Array(MOTES_COUNT);
    const mSize = new Float32Array(MOTES_COUNT);
    for (let i = 0; i < MOTES_COUNT; i++) {
      const h = Math.random(); // 0 base -> 1 crown
      const ang = Math.random() * Math.PI * 2;
      const baseR = (1.0 - h * 0.72) * 3.2 + 0.45 + Math.random() * 0.95;
      mPos[i * 3] = Math.cos(ang) * baseR;
      mPos[i * 3 + 1] = -2.5 + h * 6.0;
      mPos[i * 3 + 2] = Math.sin(ang) * baseR;
      mPhase[i] = Math.random() * Math.PI * 2;
      mSpeed[i] = 0.14 + Math.random() * 0.24;
      mSize[i] = 0.08 + Math.random() * 0.14;
    }
    const motesGeo = new THREE.BufferGeometry();
    motesGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    motesGeo.setAttribute('aPhase', new THREE.BufferAttribute(mPhase, 1));
    motesGeo.setAttribute('aSpeed', new THREE.BufferAttribute(mSpeed, 1));
    motesGeo.setAttribute('aSize', new THREE.BufferAttribute(mSize, 1));
    const motesMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uColor: { value: new THREE.Color(theme.goldLight) },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, isPortrait ? 1.5 : 2) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aPhase;
        attribute float aSpeed;
        attribute float aSize;
        varying float vAlpha;
        void main() {
          vec3 p = position;
          float cycle = mod(p.y + 2.5 + uTime * aSpeed, 6.2);
          p.y = cycle - 2.5;
          float swirl = uTime * 0.18 + aPhase;
          float rScale = 1.0 - (cycle / 6.2) * 0.48;
          p.x = p.x * rScale + sin(swirl) * 0.22;
          p.z = p.z * rScale + cos(swirl * 0.85) * 0.22;
          vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float fade = smoothstep(0.0, 1.2, cycle) * smoothstep(6.2, 4.6, cycle);
          float pulse = 0.45 + 0.55 * sin(uTime * 2.4 + aPhase * 2.0);
          gl_PointSize = aSize * (0.85 + pulse * 0.35) * uPixelRatio * (190.0 / -mvPosition.z);
          vAlpha = fade * pulse * 0.72;
        }
      `,
      fragmentShader: `
        uniform vec3 uColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float glow = exp(-d * d * 14.0);
          float core = exp(-d * d * 48.0);
          vec3 col = mix(uColor, vec3(1.0, 0.98, 0.92), core * 0.7);
          gl_FragColor = vec4(col, (glow * 0.75 + core * 0.5) * vAlpha);
        }
      `,
    });
    const motesPoints = new THREE.Points(motesGeo, motesMat);
    scene.add(motesPoints);

    // 3D Particle Accumulated Ground Snow (expansive undulating snowfield to horizon)
    const GROUND_SNOW_COUNT = isMobile ? 2600 : 5200;
    const gsPos = new Float32Array(GROUND_SNOW_COUNT * 3);
    const gsPhase = new Float32Array(GROUND_SNOW_COUNT);
    const gsSize = new Float32Array(GROUND_SNOW_COUNT);
    for (let i = 0; i < GROUND_SNOW_COUNT; i++) {
      const r = Math.pow(Math.random(), 0.56) * 14.2;
      const ang = Math.random() * Math.PI * 2;
      const gx = Math.cos(ang) * r;
      const gz = Math.sin(ang) * r;
      const mound = Math.exp(-r * r * 0.16) * 0.25;
      const outerHills = Math.max(0, (r - 5.5) * 0.08) * (0.6 + 0.4 * Math.sin(ang * 3.0));
      const drift = Math.sin(gx * 0.55) * Math.cos(gz * 0.55) * 0.18;
      gsPos[i * 3] = gx;
      gsPos[i * 3 + 1] = -2.86 + mound + outerHills + drift + Math.random() * 0.06;
      gsPos[i * 3 + 2] = gz;
      gsPhase[i] = Math.random() * Math.PI * 2;
      gsSize[i] = 0.08 + Math.pow(Math.random(), 1.8) * 0.14;
    }
    const groundSnowGeo = new THREE.BufferGeometry();
    groundSnowGeo.setAttribute('position', new THREE.BufferAttribute(gsPos, 3));
    groundSnowGeo.setAttribute('aPhase', new THREE.BufferAttribute(gsPhase, 1));
    groundSnowGeo.setAttribute('aSize', new THREE.BufferAttribute(gsSize, 1));

    const groundSnowMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, isPortrait ? 1.5 : 2) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute float aPhase;
        attribute float aSize;
        varying float vAlpha;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float r = length(position.xz);
          float edgeFade = smoothstep(14.5, 4.5, r);
          float sparkle = 0.62 + 0.38 * sin(uTime * 1.8 + aPhase);
          gl_PointSize = aSize * uPixelRatio * (210.0 / -mvPosition.z);
          vAlpha = edgeFade * sparkle * 0.72;
        }
      `,
      fragmentShader: `
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = exp(-d * d * 10.0);
          gl_FragColor = vec4(1.0, 1.0, 1.0, soft * vAlpha);
        }
      `,
    });
    const groundSnowPoints = new THREE.Points(groundSnowGeo, groundSnowMat);
    scene.add(groundSnowPoints);

    // Distant Pure-Particle Winter Pine Forest Ring surrounding the clearing
    const FOREST_TREES = isMobile ? 10 : 16;
    const PTS_PER_PINE = isMobile ? 130 : 200;
    const FOREST_COUNT = FOREST_TREES * PTS_PER_PINE;
    const fPos = new Float32Array(FOREST_COUNT * 3);
    const fCol = new Float32Array(FOREST_COUNT * 3);
    const fSize = new Float32Array(FOREST_COUNT);
    const fPhase = new Float32Array(FOREST_COUNT);
    const forestPineDark = new THREE.Color('#0c3527');
    const forestPineFrost = new THREE.Color('#cbd5e1');

    let fi = 0;
    for (let tr = 0; tr < FOREST_TREES; tr++) {
      const baseAng = (tr / FOREST_TREES) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
      const dist = 6.8 + (tr % 3) * 1.65 + Math.random() * 0.9;
      const tx = Math.cos(baseAng) * dist;
      const tz = Math.sin(baseAng) * dist;
      const treeH = 2.4 + Math.random() * 2.1;
      const treeR = 0.7 + treeH * 0.22;

      for (let p = 0; p < PTS_PER_PINE; p++) {
        const u = Math.pow(Math.random(), 0.85); // 0 top -> 1 bottom
        const ang = Math.random() * Math.PI * 2;
        const rad = u * treeR * (0.4 + 0.6 * Math.sqrt(Math.random()));
        fPos[fi * 3] = tx + Math.cos(ang) * rad;
        fPos[fi * 3 + 1] = -2.85 + (1 - u) * treeH;
        fPos[fi * 3 + 2] = tz + Math.sin(ang) * rad;

        const isSnowTip = Math.random() < 0.28;
        const c = isSnowTip
          ? forestPineFrost
          : forestPineDark.clone().lerp(colTip, Math.random() * 0.65);
        fCol[fi * 3] = c.r;
        fCol[fi * 3 + 1] = c.g;
        fCol[fi * 3 + 2] = c.b;
        fSize[fi] = isSnowTip ? 0.2 : 0.16 + Math.random() * 0.12;
        fPhase[fi] = Math.random() * Math.PI * 2;
        fi++;
      }
    }

    const forestGeo = new THREE.BufferGeometry();
    forestGeo.setAttribute('position', new THREE.BufferAttribute(fPos, 3));
    forestGeo.setAttribute('aColor', new THREE.BufferAttribute(fCol, 3));
    forestGeo.setAttribute('aSize', new THREE.BufferAttribute(fSize, 1));
    forestGeo.setAttribute('aPhase', new THREE.BufferAttribute(fPhase, 1));

    const forestMat = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, isPortrait ? 1.5 : 2) },
      },
      vertexShader: `
        uniform float uTime;
        uniform float uPixelRatio;
        attribute vec3 aColor;
        attribute float aSize;
        attribute float aPhase;
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
          gl_Position = projectionMatrix * mvPosition;
          float distFade = smoothstep(26.0, 9.0, -mvPosition.z);
          float shimmer = 0.65 + 0.35 * sin(uTime * 1.2 + aPhase);
          gl_PointSize = aSize * uPixelRatio * (215.0 / -mvPosition.z);
          vColor = aColor;
          vAlpha = distFade * shimmer * 0.58;
        }
      `,
      fragmentShader: `
        varying vec3 vColor;
        varying float vAlpha;
        void main() {
          float d = length(gl_PointCoord - vec2(0.5));
          if (d > 0.5) discard;
          float soft = exp(-d * d * 10.5);
          gl_FragColor = vec4(vColor, soft * vAlpha);
        }
      `,
    });
    const forestPoints = new THREE.Points(forestGeo, forestMat);
    scene.add(forestPoints);

    // 3D Alpine Snow-Mountain Village Estate (revealed after accepting the Christmas note!)
    const alpineVillage = buildAlpineVillage({ isMobile });
    scene.add(alpineVillage.group);

    // Glowing Concentric Orbital Rings on the Floor
    const orbitalRings = [];
    [2.85, 3.65, 4.55].forEach((r, idx) => {
      const rGeo = new THREE.RingGeometry(r, r + 0.018, 96);
      const rMat = new THREE.MeshBasicMaterial({
        color: idx === 1 ? theme.accent : theme.goldLight,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.28 - idx * 0.06,
        blending: THREE.AdditiveBlending,
      });
      const rMesh = new THREE.Mesh(rGeo, rMat);
      rMesh.rotation.x = -Math.PI / 2;
      rMesh.position.y = -2.83;
      scene.add(rMesh);
      orbitalRings.push({ mesh: rMesh, mat: rMat, geo: rGeo });
    });

    // 3D Crystalline & Bokeh Snowfall (adaptive for mobile)
    const SNOW_COUNT = isMobile ? 1100 : 2200;
    const snowPositions = new Float32Array(SNOW_COUNT * 3);
    const snowSpeeds = new Float32Array(SNOW_COUNT);
    const snowPhases = new Float32Array(SNOW_COUNT);
    const snowSizes = new Float32Array(SNOW_COUNT);

    for (let i = 0; i < SNOW_COUNT; i++) {
      snowPositions[i * 3] = (Math.random() - 0.5) * 22;
      snowPositions[i * 3 + 1] = Math.random() * 14 - 6;
      snowPositions[i * 3 + 2] = (Math.random() - 0.5) * 20;
      snowSpeeds[i] = 0.12 + Math.random() * 0.24;
      snowPhases[i] = Math.random() * Math.PI * 2;
      // Natural size distribution: mostly fine tiny flakes, occasional medium & delicate larger flakes
      snowSizes[i] = 0.055 + Math.pow(Math.random(), 2.2) * 0.19;
    }

    // Distant Night Starfield
    const STAR_COUNT = 750;
    const starPositions = new Float32Array(STAR_COUNT * 3);
    for (let i = 0; i < STAR_COUNT; i++) {
      const r = 24 + Math.random() * 25;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = Math.abs(r * Math.cos(phi)) - 2;
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const bgStarGeo = new THREE.BufferGeometry();
    bgStarGeo.setAttribute('position', new THREE.BufferAttribute(starPositions, 3));
    const bgStarMat = new THREE.PointsMaterial({
      color: '#e2e8f0',
      size: 0.12,
      transparent: true,
      opacity: 0.55,
      sizeAttenuation: true,
    });
    const bgStarPoints = new THREE.Points(bgStarGeo, bgStarMat);
    scene.add(bgStarPoints);

    const snowGeo = new THREE.BufferGeometry();
    snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
    snowGeo.setAttribute('aSpeed', new THREE.BufferAttribute(snowSpeeds, 1));
    snowGeo.setAttribute('aPhase', new THREE.BufferAttribute(snowPhases, 1));
    snowGeo.setAttribute('aSize', new THREE.BufferAttribute(snowSizes, 1));

    const snowMat = new THREE.ShaderMaterial({
      vertexShader: SNOW_VERTEX_SHADER,
      fragmentShader: SNOW_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uSnowBoost: { value: 0 },
        uGoldSnow: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
    });
    const snowPoints = new THREE.Points(snowGeo, snowMat);
    scene.add(snowPoints);

    // 3D Celebration Fireworks Burst System (for North Star triple-click)
    const FW_COUNT = 420;
    const fwPos = new Float32Array(FW_COUNT * 3);
    const fwVel = new Float32Array(FW_COUNT * 3);
    const fwCol = new Float32Array(FW_COUNT * 3);
    const fwGeo = new THREE.BufferGeometry();
    fwGeo.setAttribute('position', new THREE.BufferAttribute(fwPos, 3));
    fwGeo.setAttribute('color', new THREE.BufferAttribute(fwCol, 3));
    const fwMat = new THREE.PointsMaterial({
      size: 0.16,
      vertexColors: true,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    const fwPoints = new THREE.Points(fwGeo, fwMat);
    scene.add(fwPoints);
    let fwLife = 0;

    const launchCelebration = (currentTheme) => {
      fwLife = 1.0;
      fwMat.opacity = 1.0;
      const palette = currentTheme.ornamentColors.map((c) => new THREE.Color(c));
      const centers = [
        [0, 3.6, 0],
        [-2.2, 2.2, 1.0],
        [2.2, 2.4, -0.8],
      ];
      for (let i = 0; i < FW_COUNT; i++) {
        const c = centers[i % centers.length];
        fwPos[i * 3] = c[0];
        fwPos[i * 3 + 1] = c[1];
        fwPos[i * 3 + 2] = c[2];
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const spd = 1.8 + Math.random() * 4.2;
        fwVel[i * 3] = Math.sin(phi) * Math.cos(theta) * spd;
        fwVel[i * 3 + 1] = Math.cos(phi) * spd + 1.2;
        fwVel[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * spd;
        const col = palette[i % palette.length];
        fwCol[i * 3] = col.r;
        fwCol[i * 3 + 1] = col.g;
        fwCol[i * 3 + 2] = col.b;
      }
      fwGeo.attributes.position.needsUpdate = true;
      fwGeo.attributes.color.needsUpdate = true;
    };

    // Raycaster + Shake Snowglobe + Triple-Click Star
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let hoveredMesh = null;
    const shakeTracker = { lastX: 0, lastDir: 0, flips: 0, windowStart: 0, cooldown: 0 };
    const starClicks = { count: 0, lastAt: 0 };

    const onPointerMove = (e) => {
      const now = performance.now();
      const dx = e.clientX - shakeTracker.lastX;
      if (Math.abs(dx) > 26 && shakeTracker.lastX > 0) {
        const dir = Math.sign(dx);
        if (dir !== shakeTracker.lastDir) {
          if (now - shakeTracker.windowStart > 700) {
            shakeTracker.flips = 1;
            shakeTracker.windowStart = now;
          } else {
            shakeTracker.flips += 1;
          }
          shakeTracker.lastDir = dir;
          if (shakeTracker.flips >= 5 && now > shakeTracker.cooldown) {
            shakeTracker.flips = 0;
            shakeTracker.cooldown = now + 3500;
            controlsDataRef.current.snowBoost = 1.0;
            controlsDataRef.current.onSnowShake?.();
          }
        }
      }
      shakeTracker.lastX = e.clientX;

      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...ornamentMeshes, spikeV, spikeH, spikeZ], false);

      if (hits.length > 0) {
        const hitObj = hits[0].object;
        const target = hitObj.parent === starGroup ? starGroup : hitObj;
        hoveredMesh = target;
        renderer.domElement.style.cursor = 'pointer';
        setTooltip({
          x: e.clientX,
          y: e.clientY - 18,
          text: target.userData.label,
          author: target.userData.author,
        });
      } else {
        hoveredMesh = null;
        renderer.domElement.style.cursor = 'grab';
        setTooltip(null);
      }
    };

    const onPointerDown = (e) => {
      // Allow user to seamlessly take manual camera control at any time during the village finale tour
      if (controlsDataRef.current.finaleTourActive) {
        controlsDataRef.current.finaleTourActive = false;
      }
      const rect = renderer.domElement.getBoundingClientRect();
      pointer.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...ornamentMeshes, spikeV, spikeH, spikeZ], false);
      if (hits.length > 0) {
        const hitObj = hits[0].object;
        if (hitObj.parent === starGroup) {
          const now = performance.now();
          if (now - starClicks.lastAt < 1500) {
            starClicks.count += 1;
          } else {
            starClicks.count = 1;
          }
          starClicks.lastAt = now;

          playStarBurst();
          controlsDataRef.current.waveActive = true;
          controlsDataRef.current.waveProgress = 0.01;

          if (starClicks.count >= 3) {
            starClicks.count = 0;
            controlsDataRef.current.triggerFireworks = true;
            controlsDataRef.current.onCelebration?.();
          }
        } else {
          playChime(hitObj.userData.index || 0, 0.14);
          controlsDataRef.current.waveActive = true;
          controlsDataRef.current.waveProgress = 0.01;
          const worldPos = new THREE.Vector3();
          hitObj.getWorldPosition(worldPos);
          controlsDataRef.current.focusTarget = worldPos;
          controlsDataRef.current.focusUntil = performance.now() + 2400;
          if (hitObj.userData.isGift) {
            controlsDataRef.current.onGiftUnlocked?.(hitObj.userData.giftIdx, hitObj.userData);
          } else if (hitObj.userData.isSnowman) {
            controlsDataRef.current.snowBoost = 1.0;
            controlsDataRef.current.onSelectWish?.(hitObj.userData);
          } else {
            controlsDataRef.current.onSelectWish?.(hitObj.userData);
          }
        }
      } else {
        controlsDataRef.current.focusUntil = 0;
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Track changes in wishes/theme/herName to update scene dynamically
    let lastWishLen = wishes.length;
    let lastThemeId = theme.id;
    let lastHerName = controlsDataRef.current.herName || '';

    let raf = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const data = controlsDataRef.current;

      // Update 3D Name morph particle coordinates if herName changed
      if ((data.herName || '') !== lastHerName) {
        lastHerName = data.herName || '';
        sample3DNamePositions(lastHerName || 'Merry Xmas', PARTICLE_COUNT, heartPos);
        foliageGeo.attributes.aHeartPos.needsUpdate = true;
        lightsGeo.attributes.aHeartPos.needsUpdate = true;
      }

      // Rebuild ornaments and particle colors if wishes or theme changed
      if (data.wishes.length !== lastWishLen || data.theme.id !== lastThemeId) {
        buildOrnaments(data.wishes, data.theme);
        if (data.theme.id !== lastThemeId) {
          const cCore = new THREE.Color(data.theme.pineCore);
          const cTip = new THREE.Color(data.theme.pineTip);
          const cGold = new THREE.Color(data.theme.goldLight);
          const cWarm = new THREE.Color(data.theme.warmWhite);
          const cAccent = new THREE.Color(data.theme.ornamentColors[0] || '#ef4444');
          for (let i = 0; i < PARTICLE_COUNT; i++) {
            const role = particleRole[i];
            if (role === 0 || role === 2) continue; // Keep bark trunk & white snow dust natural
            const i3 = i * 3;
            if (role === 3) {
              const c = i % 9 === 0 ? cAccent : i % 3 === 0 ? cWarm : cGold;
              colors[i3] = c.r;
              colors[i3 + 1] = c.g;
              colors[i3 + 2] = c.b;
            } else {
              const s = particleRadial[i];
              const c =
                s < 0.35
                  ? colShadow.clone().lerp(cCore, s / 0.35)
                  : cCore.clone().lerp(cTip, (s - 0.35) / 0.65);
              colors[i3] = c.r;
              colors[i3 + 1] = c.g;
              colors[i3 + 2] = c.b;
            }
          }
          foliageGeo.attributes.aColor.needsUpdate = true;
          lightsGeo.attributes.aColor.needsUpdate = true;
        }
        scene.fog.color.set(data.theme.bgHex);
        apexLight.color.set(data.theme.goldLight);
        warmFill.color.set(data.theme.accent);
        starMat.color.set(data.theme.warmWhite);
        starMat.emissive.set(data.theme.goldLight);
        starHaloMat.color.set(data.theme.goldLight);
        godRaysMat.uniforms.uColor.value.set(data.theme.goldLight);
        cometMat.color.set(data.theme.goldLight);
        glowPoolMat.uniforms.uColor.value.set(data.theme.goldLight);
        motesMat.uniforms.uColor.value.set(data.theme.goldLight);
        ringMat.color.set(data.theme.goldLight);
        bloomPass.strength = data.theme.bloomStrength || 0.42;
        lastWishLen = data.wishes.length;
        lastThemeId = data.theme.id;
      }

      // Hollywood 3-Act One-Take Opening Steadicam Sequence:
      // Act 1 (0.0s -> 1.6s): Low-angle crane tracking the falling Genesis Star & comet tail
      // Act 2 (1.6s -> 4.1s): Sweeping IMAX spiral orbit + subtle cinema bank past cascading 56k spruce boughs
      // Act 3 (4.1s -> 5.6s): Silky hero dolly settle to golden-ratio framing
      if (!data.introPaused) {
        data.introTime += dt;
      }
      const starDropT = Math.min(1, data.introTime / 1.45);
      const starDropEase = 1 - Math.pow(1 - starDropT, 3);
      const treeCascadeT = Math.max(0, Math.min(1, (data.introTime - 1.35) / 2.25));
      const treeCascadeEase = 1 - Math.pow(1 - treeCascadeT, 2.4);

      if (!data.introDone) {
        controls.enabled = false;
        const totalIntro = 5.4;
        const p = Math.min(1, data.introTime / totalIntro);
        const smoothP = p * p * (3 - 2 * p);

        // Sweeping 190° technocrane arc + vertical S-curve crane boom
        const angle = (1 - smoothP) * Math.PI * 1.05;
        const radius =
          THREE.MathUtils.lerp(heroDist + 2.8, heroDist, smoothP) -
          Math.sin(smoothP * Math.PI) * 1.85;
        // Start low looking up at falling star -> boom high over boughs -> settle to hero eye level
        const camY =
          p < 0.32
            ? THREE.MathUtils.lerp(-0.9, 1.85, p / 0.32)
            : THREE.MathUtils.lerp(1.85 + Math.sin(((p - 0.32) / 0.68) * Math.PI) * 1.65, 1.4, (p - 0.32) / 0.68);
        camera.position.set(Math.sin(angle) * radius, camY, Math.cos(angle) * radius);

        // Follow-cam target: tracks falling Genesis Star first, then glides smoothly to tree heart
        const starCurY = THREE.MathUtils.lerp(10.5, 3.38, starDropEase);
        const lookY = p < 0.28 ? THREE.MathUtils.lerp(starCurY * 0.72, 2.4, p / 0.28) : THREE.MathUtils.lerp(2.4, 0.35, (p - 0.28) / 0.72);
        camera.lookAt(0, lookY, 0);

        // Subtle Hollywood Dutch-roll bank during the high-speed spiral crane sweep
        const rollAmount = Math.sin(smoothP * Math.PI) * 0.042 * (1 - smoothP * 0.5);
        camera.rotation.z += rollAmount;

        if (data.introTime >= totalIntro) {
          data.introDone = true;
          controls.enabled = true;
          controls.target.set(0, 0.35, 0);
          data.onIntroComplete?.();
        }
      }

      // Update Genesis Star Descent Comet Tail during opening
      const cometVis = !data.introPaused && data.introTime < 2.2 ? Math.max(0, 1 - Math.max(0, (data.introTime - 1.35) / 0.85)) : 0;
      cometPoints.visible = cometVis > 0.01;
      if (cometPoints.visible) {
        const starCurY = THREE.MathUtils.lerp(10.5, 3.38, starDropEase);
        const tailStretch = 0.25 + (1 - starDropEase) * 1.35;
        cometMat.opacity = cometVis * 0.85;
        for (let i = 0; i < COMET_COUNT; i++) {
          const i3 = i * 3;
          cometPos[i3] = cometOffsets[i3] * (1 + (1 - cometVis) * 2.2) + Math.sin(elapsed * 8 + i) * 0.04;
          cometPos[i3 + 1] = starCurY + cometOffsets[i3 + 1] * tailStretch;
          cometPos[i3 + 2] = cometOffsets[i3 + 2] * (1 + (1 - cometVis) * 2.2) + Math.cos(elapsed * 8 + i) * 0.04;
        }
        cometGeo.attributes.position.needsUpdate = true;
      }

      // Shockwave ring right after star lands at 1.4s
      const ringElapsed = data.introTime - 1.4;
      if (ringElapsed > 0 && ringElapsed < 1.35) {
        const rp = ringElapsed / 1.35;
        shockwaveRing.scale.setScalar(1 + rp * 19);
        ringMat.opacity = (1 - rp) * 0.78;
      } else {
        ringMat.opacity = 0;
      }

      treeMat.uniforms.uIntro.value = treeCascadeEase;
      treeMat.uniforms.uTime.value = elapsed;
      snowMat.uniforms.uTime.value = elapsed;
      groundSnowMat.uniforms.uTime.value = elapsed;
      forestMat.uniforms.uTime.value = elapsed;
      glowPoolMat.uniforms.uTime.value = elapsed;
      glowPoolMat.uniforms.uBeat.value = data.beatEnergy;
      motesMat.uniforms.uTime.value = elapsed;
      treeMat.uniforms.uMorph.value += (data.targetMorph - treeMat.uniforms.uMorph.value) * 0.045;
      treeMat.uniforms.uHeart.value += (data.targetHeart - treeMat.uniforms.uHeart.value) * 0.055;

      if (data.waveActive) {
        data.waveProgress += 0.016;
        if (data.waveProgress >= 1.0) {
          data.waveActive = false;
          data.waveProgress = 0;
        }
      }
      treeMat.uniforms.uWaveProgress.value = data.waveProgress;

      const micEnergy = audioEnergyRef?.current ? audioEnergyRef.current() : 0;
      data.beatEnergy = Math.max(data.beatEnergy * 0.92, micEnergy);
      treeMat.uniforms.uBeat.value = data.beatEnergy;

      // Snowglobe shake blizzard & golden snow blind-box decay
      data.snowBoost = Math.max(0, data.snowBoost - dt * 0.28);
      snowMat.uniforms.uSnowBoost.value = data.snowBoost;
      snowMat.uniforms.uGoldSnow.value += (data.goldSnow - snowMat.uniforms.uGoldSnow.value) * 0.05;

      // Celebration 3D fireworks update
      if (data.triggerFireworks) {
        data.triggerFireworks = false;
        launchCelebration(data.theme);
      }
      if (fwLife > 0) {
        fwLife = Math.max(0, fwLife - dt * 0.42);
        fwMat.opacity = fwLife;
        for (let i = 0; i < FW_COUNT; i++) {
          fwVel[i * 3 + 1] -= 2.8 * dt;
          fwPos[i * 3] += fwVel[i * 3] * dt;
          fwPos[i * 3 + 1] += fwVel[i * 3 + 1] * dt;
          fwPos[i * 3 + 2] += fwVel[i * 3 + 2] * dt;
        }
        fwGeo.attributes.position.needsUpdate = true;
      }

      // External Wish Drawer focus request
      if (data.focusWishId) {
        const targetMesh = ornamentMeshes.find((m) => m.userData.id === data.focusWishId);
        if (targetMesh) {
          const wp = new THREE.Vector3();
          targetMesh.getWorldPosition(wp);
          data.focusTarget = wp;
          data.focusUntil = performance.now() + 2600;
          data.waveActive = true;
          data.waveProgress = 0.01;
        }
        data.focusWishId = null;
      }

      // Genesis Star position, rotation & firefly-like organic breathing glow
      starGroup.position.y = THREE.MathUtils.lerp(10.5, 3.38, starDropEase);
      starGroup.rotation.y = elapsed * 0.45 + (1 - starDropEase) * 6.0;
      const breathWave = 0.5 + 0.5 * Math.sin(elapsed * 1.35 + Math.sin(elapsed * 0.65) * 0.45);
      const firefly = Math.pow(breathWave, 1.85);
      starMat.emissiveIntensity = 0.42 + firefly * 2.25 + data.beatEnergy * 0.85;
      starHaloMat.opacity = 0.08 + firefly * 0.2 + data.beatEnergy * 0.1;
      apexLight.intensity = 0.95 + firefly * 3.5 + data.beatEnergy * 1.2;
      const starPulse = 0.92 + firefly * 0.22 + data.beatEnergy * 0.16;
      starGroup.scale.setScalar(hoveredMesh === starGroup ? starPulse * 1.2 : starPulse);

      // Volumetric God-Rays & Panavision Anamorphic Lens Flare dynamic intensity
      godRaysMat.uniforms.uTime.value = elapsed;
      godRaysMat.uniforms.uIntensity.value = (0.09 + firefly * 0.09 + data.beatEnergy * 0.06) * treeCascadeEase;
      cinemaPass.uniforms.uTime.value = elapsed;
      cinemaPass.uniforms.uFlareStrength.value =
        (isPortrait ? 0.18 : 0.24) + firefly * 0.08 + fwLife * 0.22 + (data.waveActive ? 0.14 : 0);

      const hideTreeProps = treeMat.uniforms.uMorph.value > 0.65 || treeMat.uniforms.uHeart.value > 0.35;
      starGroup.visible = !hideTreeProps;
      godRaysMesh.visible = !hideTreeProps && treeCascadeEase > 0.2;
      ornamentGroup.visible = !hideTreeProps && treeCascadeEase > 0.45;
      groundSnowPoints.visible = !hideTreeProps && treeCascadeEase > 0.35;
      forestPoints.visible = !hideTreeProps && treeCascadeEase > 0.45 && data.villageReveal < 0.65;
      glowPool.visible = !hideTreeProps && treeCascadeEase > 0.35;
      motesPoints.visible = !hideTreeProps && treeCascadeEase > 0.4;

      // Smoothly reveal the 3D Alpine Snow-Mountain Village & open up camera/fog range
      const targetVillage = data.villageActive && !hideTreeProps ? 1 : 0;
      data.villageReveal += (targetVillage - data.villageReveal) * Math.min(1, dt * 1.45);
      alpineVillage.update(elapsed, dt, data.villageReveal);
      const targetFog = data.villageActive ? 0.015 : 0.042;
      scene.fog.density += (targetFog - scene.fog.density) * 0.04;
      const targetMaxDist = data.villageActive ? (isPortrait ? 26.5 : 23.5) : (isPortrait ? 15.0 : 12.2);
      controls.maxDistance += (targetMaxDist - controls.maxDistance) * 0.05;

      for (let i = 0; i < ornamentMeshes.length; i++) {
        const m = ornamentMeshes[i];
        const ph = m.userData.phase || i;
        if (m.userData.isWish) {
          m.rotation.y = elapsed * 0.8 + i;
        }
        // Subtle living hover bob & starlight pulse
        if (typeof m.userData.baseY === 'number') {
          m.position.y = m.userData.baseY + Math.sin(elapsed * 1.45 + ph) * 0.025;
        }
        const breath = 0.92 + 0.14 * Math.sin(elapsed * 2.1 + ph * 1.4);
        const targetScale = hoveredMesh === m ? 1.45 : breath;
        m.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.15);
      }

      // Hollywood Transition Camera Choreography (Alpine Village 4-Shot Finale Tour, Mode Swoops & Arc Tracking)
      const nowMs = performance.now();
      if (data.introDone && data.finaleTourActive) {
        data.finaleTourTime += dt;
        const ft = data.finaleTourTime;

        // Fire a second celebratory fireworks wave over the snow mountains at 3.4s
        if (ft > 3.4 && !data.finaleSecondFwFired) {
          data.finaleSecondFwFired = true;
          data.triggerFireworks = true;
        }

        // 4 seamless Hollywood shots over 24 seconds:
        // Shot 1 (0-6s): Grand Reveal Pull-Back Crane (tree -> alpine village -> snow mountains)
        // Shot 2 (6-12s): Low-Angle Village Street Fly-Through (past glowing chalets, lamps & chimney smoke)
        // Shot 3 (12-18s): High Aerial Drone Orbit (soaring over snowy roofs & glowing plaza)
        // Shot 4 (18-24s): Mountain-Backdrop Hero Tracking Settle (framing tree + village + peaks)
        let desDist = isPortrait ? 22.0 : 19.0;
        let desY = 4.6;
        let desTargetY = 0.6;
        let desAz = ft * 0.24;

        if (ft < 6.0) {
          const p = ft / 6.0;
          const e = p * p * (3 - 2 * p);
          desDist = THREE.MathUtils.lerp(heroDist, isPortrait ? 22.5 : 19.2, e);
          desY = THREE.MathUtils.lerp(1.5, 4.9, e);
          desTargetY = THREE.MathUtils.lerp(0.35, 0.9, e);
          desAz = e * 0.85;
        } else if (ft < 12.0) {
          const p = (ft - 6.0) / 6.0;
          const e = p * p * (3 - 2 * p);
          desDist = THREE.MathUtils.lerp(isPortrait ? 14.5 : 11.4, isPortrait ? 13.8 : 11.0, e);
          desY = THREE.MathUtils.lerp(1.2, 0.55, e) + Math.sin(p * Math.PI) * 0.35;
          desTargetY = THREE.MathUtils.lerp(0.9, 1.35, e);
          desAz = 0.85 + p * 1.45;
        } else if (ft < 18.0) {
          const p = (ft - 12.0) / 6.0;
          const e = p * p * (3 - 2 * p);
          desDist = THREE.MathUtils.lerp(isPortrait ? 18.0 : 15.5, isPortrait ? 21.5 : 18.8, e);
          desY = THREE.MathUtils.lerp(5.2, 7.6, Math.sin(p * Math.PI * 0.85));
          desTargetY = 0.25;
          desAz = 2.3 + p * 1.65;
        } else if (ft < 24.0) {
          const p = (ft - 18.0) / 6.0;
          const e = p * p * (3 - 2 * p);
          desDist = THREE.MathUtils.lerp(isPortrait ? 20.0 : 17.5, isPortrait ? 17.2 : 14.4, e);
          desY = THREE.MathUtils.lerp(4.8, 1.95, e);
          desTargetY = THREE.MathUtils.lerp(0.4, 0.75, e);
          desAz = 3.95 + p * 1.2;
        } else {
          data.finaleTourActive = false;
        }

        controls.autoRotate = false;
        const desiredPos = new THREE.Vector3(
          Math.sin(desAz) * desDist,
          desY,
          Math.cos(desAz) * desDist
        );
        camera.position.lerp(desiredPos, 0.032);
        controls.target.lerp(new THREE.Vector3(0, desTargetY, 0), 0.04);
      } else if (data.introDone && nowMs < data.wideShotUntil) {
        const wideTarget = new THREE.Vector3(0, 0.25, 0);
        controls.target.lerp(wideTarget, 0.05);
        const dir = camera.position.clone().sub(controls.target).normalize();
        const curDist = camera.position.distanceTo(controls.target);
        const targetWideDist = isPortrait ? 14.9 : 12.1;
        const nextDist = THREE.MathUtils.lerp(curDist, targetWideDist, 0.045);
        camera.position.copy(controls.target).addScaledVector(dir, nextDist);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, isPortrait ? 2.8 : 2.35, 0.04);
      } else if (data.introDone && nowMs < data.modeTransitionUntil) {
        const tType = data.modeTransitionType;
        const dir = camera.position.clone().sub(controls.target).normalize();
        const curDist = camera.position.distanceTo(controls.target);
        if (tType === 'galaxy') {
          // Sweeping pullback + upward crane arc as particles burst into Nebula
          const nextDist = THREE.MathUtils.lerp(curDist, isPortrait ? 14.4 : 11.8, 0.05);
          camera.position.copy(controls.target).addScaledVector(dir, nextDist);
          camera.position.y = THREE.MathUtils.lerp(camera.position.y, 2.45, 0.045);
          camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.014);
        } else if (tType === 'name') {
          // Silky front-and-center dolly-in framing the sculpted 3D particle name
          const nextDist = THREE.MathUtils.lerp(curDist, heroDist * 0.92, 0.055);
          camera.position.copy(controls.target).addScaledVector(dir, nextDist);
          camera.position.y = THREE.MathUtils.lerp(camera.position.y, 0.75, 0.05);
          controls.target.lerp(new THREE.Vector3(0, 0.55, 0), 0.06);
        } else {
          // Heroic dolly settle back into golden-ratio Christmas tree framing
          const nextDist = THREE.MathUtils.lerp(curDist, heroDist, 0.05);
          camera.position.copy(controls.target).addScaledVector(dir, nextDist);
          camera.position.y = THREE.MathUtils.lerp(camera.position.y, 1.4, 0.045);
          camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.01);
        }
      } else if (data.introDone && data.focusTarget && nowMs < data.focusUntil) {
        // Curved Steadicam arc tracking around clicked ornament / wish crystal
        controls.target.lerp(data.focusTarget, 0.06);
        const dir = camera.position.clone().sub(controls.target).normalize();
        const curDist = camera.position.distanceTo(controls.target);
        const nextDist = THREE.MathUtils.lerp(curDist, 6.4, 0.045);
        camera.position.copy(controls.target).addScaledVector(dir, nextDist);
        camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), 0.008);
      } else if (data.introDone) {
        // Subtle ARRI Alexa handheld breathing micro-float in standard view
        const breathY = 0.35 + Math.sin(elapsed * 0.55) * 0.028;
        const breathX = Math.cos(elapsed * 0.38) * 0.022;
        controls.target.lerp(new THREE.Vector3(breathX, breathY, 0), 0.04);
      }

      // Hand gesture camera orbit & zoom override
      const g = gestureRef?.current;
      if (g && g.active) {
        controls.autoRotate = false;
        const targetAzimuth = g.x * Math.PI * 0.9;
        const currentAzimuth = controls.getAzimuthalAngle();
        const deltaAngle = Math.atan2(
          Math.sin(targetAzimuth - currentAzimuth),
          Math.cos(targetAzimuth - currentAzimuth)
        );
        camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), deltaAngle * 0.08);

        if (g.type === 'pinch') {
          const desiredDist = THREE.MathUtils.clamp(6.2 + g.pinchRatio * 10, 5.8, isPortrait ? 15.0 : 12.2);
          const dir = camera.position.clone().sub(controls.target).normalize();
          const curDist = camera.position.distanceTo(controls.target);
          const nextDist = THREE.MathUtils.lerp(curDist, desiredDist, 0.1);
          camera.position.copy(controls.target).addScaledVector(dir, nextDist);
        }
      } else if (data.targetHeart < 0.5 && !data.finaleTourActive) {
        controls.autoRotate = true;
      } else if (data.targetHeart >= 0.5) {
        controls.autoRotate = false;
        // Gently face the 3D name front-on so text is always crisp and legible (never mirrored)
        const curAz = controls.getAzimuthalAngle();
        if (Math.abs(curAz) > 0.02) {
          camera.position.applyAxisAngle(new THREE.Vector3(0, 1, 0), -curAz * 0.06);
        }
      }

      controls.update();
      // Keep falling snow aligned with camera azimuth so snow falls naturally instead of orbiting the tree
      snowPoints.rotation.y = controls.getAzimuthalAngle();
      composer.render();
      raf = requestAnimationFrame(animate);
    };
    raf = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      renderer.domElement.removeEventListener('pointermove', onPointerMove);
      renderer.domElement.removeEventListener('pointerdown', onPointerDown);
      controls.dispose();
      foliageGeo.dispose();
      foliageMat.dispose();
      lightsGeo.dispose();
      treeMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      groundSnowGeo.dispose();
      groundSnowMat.dispose();
      forestGeo.dispose();
      forestMat.dispose();
      alpineVillage.dispose();
      glowPoolGeo.dispose();
      glowPoolMat.dispose();
      motesGeo.dispose();
      motesMat.dispose();
      starHaloGeo.dispose();
      starHaloMat.dispose();
      godRaysGeo.dispose();
      godRaysMat.dispose();
      cometGeo.dispose();
      cometMat.dispose();
      bgStarGeo.dispose();
      bgStarMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      fwGeo.dispose();
      fwMat.dispose();
      orbitalRings.forEach((o) => {
        o.geo.dispose();
        o.mat.dispose();
      });
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  return (
    <div ref={mountRef} className="relative h-full w-full">
      {tooltip && (
        <div
          className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-full rounded-full border border-white/15 bg-[#08090e]/85 px-3.5 py-1.5 text-xs text-white/95 shadow-2xl backdrop-blur-md"
          style={{ left: tooltip.x, top: tooltip.y }}
        >
          <span className="font-medium">{tooltip.text}</span>
          {tooltip.author && (
            <span className="ml-2 text-[10px] text-white/50">— {tooltip.author}</span>
          )}
        </div>
      )}
    </div>
  );
}

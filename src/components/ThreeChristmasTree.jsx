import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { playChime, playStarBurst } from '../utils/soundEngine';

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
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsLight;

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
    // Heart morph with gentle heartbeat scale pulse
    float heartBeat = 1.0 + sin(uTime * 3.6) * 0.045;
    vec3 targetPos = mix(baseTarget, aHeartPos * heartBeat, uHeart);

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

    // Gentle organic wind sway on outer boughs
    float sway = sin(uTime * 0.9 + pos.y * 0.8 + aPhase) * 0.045 * (1.0 - uMorph * 0.5) * uIntro;
    pos.x += sway * (1.0 - smoothstep(-2.0, 3.2, pos.y));

    // Upward golden light wave when ignited or ornament clicked
    float waveDist = abs(pos.y - mix(-3.2, 3.8, uWaveProgress));
    float waveHit = smoothstep(0.85, 0.0, waveDist) * step(0.001, uWaveProgress) * step(uWaveProgress, 0.999);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.68 + 0.32 * sin(uTime * (aIsLight > 0.5 ? 2.8 : 1.1) + aPhase);
    float igniteFlash = smoothstep(0.0, 0.4, localIntro) * (1.0 - smoothstep(0.5, 1.0, localIntro));
    float sizeBoost = (1.0 + waveHit * 0.95 + uBeat * 0.35 * aIsLight + igniteFlash * 0.85) * localIntro;

    gl_PointSize = aSize * sizeBoost * twinkle * uPixelRatio * (245.0 / -mvPosition.z);

    vec3 heartCol = mix(vec3(1.0, 0.45, 0.62), vec3(1.0, 0.85, 0.65), aIsLight);
    vec3 mixedCol = mix(aColor, heartCol, uHeart * 0.82);
    vColor = mix(mixedCol, vec3(1.0, 0.92, 0.72), waveHit * 0.65 + igniteFlash * 0.65);
    vAlpha = (aIsLight > 0.5 ? 0.88 : 0.78) * twinkle * localIntro;
    vIsLight = aIsLight;
  }
`;

const TREE_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsLight;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;

    // Soft optical bokeh falloff + luminous core
    float soft = exp(-d * d * 12.0);
    float core = exp(-d * d * 42.0);
    float alpha = (soft * 0.85 + core * 0.6) * vAlpha;

    vec3 col = mix(vColor, vec3(1.0, 0.98, 0.92), core * (vIsLight > 0.5 ? 0.75 : 0.2));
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

export default function ThreeChristmasTree({
  theme,
  mode = 'tree',
  wishes = [],
  burstSignal = 0,
  beatPulse = 0,
  introSignal = 0,
  introPaused = false,
  focusWishId = null,
  snowTrigger = 0,
  goldSnow = false,
  heartMode = false,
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
  const [chargeUI, setChargeUI] = useState(null); // { x, y, progress }

  const controlsDataRef = useRef({
    targetMorph: 0,
    targetHeart: 0,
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
  controlsDataRef.current.targetHeart = heartMode ? 1 : 0;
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
      controlsDataRef.current.wideShotUntil = performance.now() + 2600;
      controlsDataRef.current.triggerFireworks = true;
    }
  }, [wideShotSignal]);

  useEffect(() => {
    if (introSignal > 0) {
      controlsDataRef.current.introTime = 0;
      controlsDataRef.current.introDone = false;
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
      theme.bloomStrength || 0.62,
      0.55,
      0.38
    );
    composer.addPass(bloomPass);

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

    // Botanically sculpted ultra-detailed particle Christmas tree (46k desktop / 22k mobile)
    const isMobile = width < 768;
    const PARTICLE_COUNT = isMobile ? 22000 : 46000;
    const TRUNK_COUNT = isMobile ? 700 : 1400;
    const FOLIAGE_COUNT = isMobile ? 16200 : 34000;
    const SNOW_DUST_COUNT = isMobile ? 2200 : 4600;
    const FOLIAGE_SPLIT = TRUNK_COUNT + FOLIAGE_COUNT + SNOW_DUST_COUNT;

    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const galaxyPos = new Float32Array(PARTICLE_COUNT * 3);
    const heartPos = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const sizes = new Float32Array(PARTICLE_COUNT);
    const phases = new Float32Array(PARTICLE_COUNT);
    const isLight = new Float32Array(PARTICLE_COUNT);
    const particleRole = new Uint8Array(PARTICLE_COUNT); // 0=trunk, 1=foliage, 2=snowDust, 3=garland/light

    const colShadow = new THREE.Color('#041b13');
    const colCore = new THREE.Color(theme.pineCore);
    const colTip = new THREE.Color(theme.pineTip);
    const colGold = new THREE.Color(theme.goldLight);
    const colWarm = new THREE.Color(theme.warmWhite);
    const colBark = new THREE.Color('#3b2314');
    const colSnowWhite = new THREE.Color('#ffffff');

    // Pre-generate 13 phyllotactic branch whorls (real Norway Spruce / Fraser Fir architecture)
    const WHORLS = 13;
    const branches = [];
    const GOLDEN_ANGLE = 2.39996323;
    for (let w = 0; w < WHORLS; w++) {
      const wt = w / (WHORLS - 1); // 0 crown -> 1 base
      const yWhorl = 2.95 - wt * 5.45;
      const limbCount = Math.round(4 + wt * 8);
      const maxLimbLen = (0.28 + Math.pow(wt, 0.88) * 2.65) * (0.92 + Math.sin(wt * Math.PI * 3) * 0.08);
      const whorlOffset = w * GOLDEN_ANGLE;

      for (let b = 0; b < limbCount; b++) {
        const angle = whorlOffset + (b / limbCount) * Math.PI * 2 + (Math.random() - 0.5) * 0.22;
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
        // Layer 1: Tapered bark trunk core
        const u = i / TRUNK_COUNT;
        tNorm = u;
        y = 2.4 - u * 5.25;
        const trunkR = 0.035 + Math.pow(u, 1.2) * 0.22;
        const ang = Math.random() * Math.PI * 2;
        x = Math.cos(ang) * trunkR * (0.7 + Math.random() * 0.3);
        z = Math.sin(ang) * trunkR * (0.7 + Math.random() * 0.3);
        const bc = colBark.clone().multiplyScalar(0.75 + Math.random() * 0.35);
        colors[i3] = bc.r;
        colors[i3 + 1] = bc.g;
        colors[i3 + 2] = bc.b;
        sizes[i] = 0.16 + Math.random() * 0.08;
        isLight[i] = 0.0;
        particleRole[i] = 0;
      } else if (i < TRUNK_COUNT + FOLIAGE_COUNT) {
        // Layer 2: Feathered phyllotactic pine boughs with upswept fir tips & lateral twigs
        const br = branches[i % branches.length];
        tNorm = br.wt;
        const s = Math.pow(Math.random(), 0.72); // 0 at trunk -> 1 at branch tip
        const lateralSide = Math.random() < 0.5 ? -1 : 1;
        const twigSpread = (1 - s * 0.45) * (0.14 + br.len * 0.18) * Math.random();
        const twigAngle = br.angle + lateralSide * 0.52;

        // Catenary droop in middle + graceful upswept spruce tip
        const droop = -0.34 * s * (1 - s * 0.42) * (0.4 + br.wt * 0.8) + Math.pow(s, 3.0) * 0.18;
        const radial = s * br.len;
        x = Math.cos(br.angle) * radial + Math.cos(twigAngle) * twigSpread;
        z = Math.sin(br.angle) * radial + Math.sin(twigAngle) * twigSpread;
        y = br.yWhorl + droop + (Math.random() - 0.5) * (0.12 + (1 - s) * 0.08);

        // Inner micro-lights tucked inside boughs (3.2%)
        if (Math.random() < 0.032 && s > 0.35) {
          const c = Math.random() < 0.48 ? colWarm : colGold;
          colors[i3] = c.r;
          colors[i3 + 1] = c.g;
          colors[i3 + 2] = c.b;
          sizes[i] = 0.28;
          isLight[i] = 1.0;
          particleRole[i] = 3;
        } else {
          // Ambient occlusion: dark core -> rich spruce mid -> bright frosted tip
          const c =
            s < 0.35
              ? colShadow.clone().lerp(colCore, s / 0.35)
              : colCore.clone().lerp(colTip, (s - 0.35) / 0.65);
          colors[i3] = c.r;
          colors[i3 + 1] = c.g;
          colors[i3 + 2] = c.b;
          sizes[i] = 0.15 + Math.random() * 0.16;
          isLight[i] = 0.0;
          particleRole[i] = 1;
        }
      } else if (i < FOLIAGE_SPLIT) {
        // Layer 3: Pure white snow dusted on the UPPER surface of outer pine boughs
        const br = branches[i % branches.length];
        tNorm = br.wt;
        const s = 0.42 + Math.random() * 0.58;
        const lateral = (Math.random() - 0.5) * (0.1 + br.len * 0.14);
        const perpAng = br.angle + Math.PI * 0.5;
        const droop = -0.34 * s * (1 - s * 0.42) * (0.4 + br.wt * 0.8) + Math.pow(s, 3.0) * 0.18;
        const radial = s * br.len;
        x = Math.cos(br.angle) * radial + Math.cos(perpAng) * lateral;
        z = Math.sin(br.angle) * radial + Math.sin(perpAng) * lateral;
        y = br.yWhorl + droop + 0.07 + Math.random() * 0.05;

        colors[i3] = colSnowWhite.r;
        colors[i3 + 1] = colSnowWhite.g;
        colors[i3 + 2] = colSnowWhite.b;
        sizes[i] = 0.15 + Math.random() * 0.14;
        isLight[i] = 0.0;
        particleRole[i] = 2;
      } else {
        // Layer 4: Draped Catenary Fairy-Light Garlands (natural scalloped sag between boughs)
        const gIdx = i - FOLIAGE_SPLIT;
        const gTotal = PARTICLE_COUNT - FOLIAGE_SPLIT;
        const t = gIdx / gTotal;
        tNorm = t;
        const strand = gIdx % 2;
        const spiralTurns = 8.0;
        const angle = t * Math.PI * 2 * spiralTurns + strand * Math.PI;
        const coneR = 0.25 + Math.pow(t, 0.88) * 2.68;
        const scallopSag = -Math.abs(Math.sin(angle * 3.5)) * 0.14 * (0.3 + t * 0.7);
        const r = coneR + 0.06 + (Math.random() - 0.5) * 0.08;

        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = 2.98 - t * 5.55 + scallopSag + (Math.random() - 0.5) * 0.05;

        const c = gIdx % 3 === 0 ? colWarm : colGold;
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;
        sizes[i] = gIdx % 7 === 0 ? 0.34 : 0.2;
        isLight[i] = 1.0;
        particleRole[i] = 3;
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

      // Volumetric 3D Heart target
      const ht = Math.random() * Math.PI * 2;
      const fill = Math.pow(Math.random(), 0.42);
      const hx = 16 * Math.pow(Math.sin(ht), 3);
      const hy = 13 * Math.cos(ht) - 5 * Math.cos(2 * ht) - 2 * Math.cos(3 * ht) - Math.cos(4 * ht);
      const hScale = 0.16 * fill;
      heartPos[i3] = hx * hScale;
      heartPos[i3 + 1] = hy * hScale + 0.55;
      heartPos[i3 + 2] = (Math.random() - 0.5) * 1.15 * (1.0 - Math.abs(fill - 0.5));

      phases[i] = Math.random() * Math.PI * 2;
    }

    const treeGeo = new THREE.BufferGeometry();
    treeGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    treeGeo.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPos, 3));
    treeGeo.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPos, 3));
    treeGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    treeGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    treeGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    treeGeo.setAttribute('aIsLight', new THREE.BufferAttribute(isLight, 1));

    const treeMat = new THREE.ShaderMaterial({
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      uniforms: {
        uTime: { value: 0 },
        uMorph: { value: 0 },
        uHeart: { value: 0 },
        uIntro: { value: 0 },
        uWaveProgress: { value: 0 },
        uBeat: { value: 0 },
        uPixelRatio: { value: Math.min(window.devicePixelRatio, 2) },
      },
    });

    const treePoints = new THREE.Points(treeGeo, treeMat);
    scene.add(treePoints);

    // 3D Sculpted North Star at Apex
    const starGroup = new THREE.Group();
    starGroup.position.set(0, 3.35, 0);

    const starMat = new THREE.MeshStandardMaterial({
      color: theme.warmWhite,
      emissive: theme.goldLight,
      emissiveIntensity: 1.85,
      metalness: 0.9,
      roughness: 0.12,
    });

    const spikeGeo = new THREE.OctahedronGeometry(0.24, 0);
    const spikeV = new THREE.Mesh(spikeGeo, starMat);
    spikeV.scale.set(0.55, 1.85, 0.55);
    const spikeH = new THREE.Mesh(spikeGeo, starMat);
    spikeH.scale.set(1.65, 0.48, 0.48);
    const spikeZ = new THREE.Mesh(spikeGeo, starMat);
    spikeZ.scale.set(0.48, 0.48, 1.35);

    starGroup.add(spikeV, spikeH, spikeZ);
    starGroup.userData = { isStar: true, label: '点击点亮圣诞树礼赞' };
    scene.add(starGroup);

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

    // 3D Metallic Baubles & Interactive Wish Ornaments
    const ornamentGroup = new THREE.Group();
    scene.add(ornamentGroup);

    const baubleGeo = new THREE.SphereGeometry(0.115, 24, 24);
    const wishCrystalGeo = new THREE.OctahedronGeometry(0.145, 0);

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

      // 18 metallic ornaments
      for (let i = 0; i < 18; i++) {
        const t = 0.22 + (i / 18) * 0.72;
        const r = Math.pow(t, 0.86) * 2.5 + 0.04;
        const angle = i * 2.39996;
        const col = currentTheme.ornamentColors[i % currentTheme.ornamentColors.length];

        const mat = new THREE.MeshStandardMaterial({
          color: col,
          emissive: col,
          emissiveIntensity: 0.35,
          metalness: 0.92,
          roughness: 0.14,
        });

        const mesh = new THREE.Mesh(baubleGeo, mat);
        mesh.position.set(Math.cos(angle) * r, 3.05 - t * 5.65, Math.sin(angle) * r);
        mesh.userData = {
          index: i,
          label: baseLabels[i % baseLabels.length],
          isWish: false,
          baseScale: 1,
        };
        ornamentGroup.add(mesh);
        ornamentMeshes.push(mesh);
      }

      // User wish crystal ornaments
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
        const mesh = new THREE.Mesh(wishCrystalGeo, mat);
        mesh.position.set(Math.cos(angle) * r, 3.05 - t * 5.65, Math.sin(angle) * r);
        mesh.userData = {
          id: w.id,
          index: 18 + idx,
          label: w.text,
          author: w.author,
          isWish: true,
          baseScale: 1,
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

    // Raycaster + Shake Snowglobe + Hold-to-Charge + Triple-Click Star
    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2(-99, -99);
    let hoveredMesh = null;
    const shakeTracker = { lastX: 0, lastDir: 0, flips: 0, windowStart: 0, cooldown: 0 };
    const starClicks = { count: 0, lastAt: 0 };
    const holdState = { active: false, downX: 0, downY: 0, startAt: 0, progress: 0 };

    const onPointerMove = (e) => {
      if (holdState.active && Math.hypot(e.clientX - holdState.downX, e.clientY - holdState.downY) > 12) {
        holdState.active = false;
        holdState.progress = 0;
        setChargeUI(null);
      }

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
        holdState.active = true;
        holdState.downX = e.clientX;
        holdState.downY = e.clientY;
        holdState.startAt = performance.now();
        holdState.progress = 0;
      }
    };

    const onPointerUp = () => {
      if (holdState.active) {
        if (holdState.progress >= 0.45) {
          playStarBurst();
          controlsDataRef.current.waveActive = true;
          controlsDataRef.current.waveProgress = 0.01;
          controlsDataRef.current.triggerFireworks = true;
          controlsDataRef.current.onCelebration?.();
        }
        holdState.active = false;
        holdState.progress = 0;
        setChargeUI(null);
      }
    };

    renderer.domElement.addEventListener('pointermove', onPointerMove);
    renderer.domElement.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('pointerup', onPointerUp);

    const onResize = () => {
      const w = container.clientWidth || window.innerWidth;
      const h = container.clientHeight || window.innerHeight;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      composer.setSize(w, h);
    };
    window.addEventListener('resize', onResize);

    // Track changes in wishes/theme to update scene dynamically
    let lastWishLen = wishes.length;
    let lastThemeId = theme.id;

    let raf = 0;
    const clock = new THREE.Clock();

    const animate = () => {
      const dt = Math.min(clock.getDelta(), 0.05);
      const elapsed = clock.elapsedTime;
      const data = controlsDataRef.current;

      // Rebuild ornaments and particle colors if wishes or theme changed
      if (data.wishes.length !== lastWishLen || data.theme.id !== lastThemeId) {
        buildOrnaments(data.wishes, data.theme);
        if (data.theme.id !== lastThemeId) {
          const cCore = new THREE.Color(data.theme.pineCore);
          const cTip = new THREE.Color(data.theme.pineTip);
          const cGold = new THREE.Color(data.theme.goldLight);
          const cWarm = new THREE.Color(data.theme.warmWhite);
          const colAttr = treeGeo.getAttribute('aColor');
          for (let i = 0; i < PARTICLE_COUNT; i++) {
            const role = particleRole[i];
            if (role === 0 || role === 2) continue; // Keep bark trunk & white snow dust natural
            if (role === 3) {
              const c = i % 3 === 0 ? cWarm : cGold;
              colAttr.setXYZ(i, c.r, c.g, c.b);
            } else {
              const c = cCore.clone().lerp(cTip, ((i * 17) % 100) / 100);
              colAttr.setXYZ(i, c.r, c.g, c.b);
            }
          }
          colAttr.needsUpdate = true;
        }
        scene.fog.color.set(data.theme.bgHex);
        apexLight.color.set(data.theme.goldLight);
        warmFill.color.set(data.theme.accent);
        starMat.color.set(data.theme.warmWhite);
        starMat.emissive.set(data.theme.goldLight);
        ringMat.color.set(data.theme.goldLight);
        bloomPass.strength = data.theme.bloomStrength || 0.42;
        lastWishLen = data.wishes.length;
        lastThemeId = data.theme.id;
      }

      // One-Take Opening Sequence (waits for PrologueOverlay to finish):
      // 0.0s -> 1.1s: Genesis Star descends from high above (y=9.5 -> y=3.35)
      // 1.1s -> 3.0s: Shockwave ring + 32k tree cascades downward + camera swoops to hero angle
      if (!data.introPaused) {
        data.introTime += dt;
      }
      const starDropT = Math.min(1, data.introTime / 1.1);
      const starDropEase = 1 - Math.pow(1 - starDropT, 3);
      const treeCascadeT = Math.max(0, Math.min(1, (data.introTime - 1.05) / 1.95));
      const treeCascadeEase = 1 - Math.pow(1 - treeCascadeT, 2.5);

      if (!data.introDone) {
        controls.enabled = false;
        const swoopT = Math.min(1, data.introTime / 3.0);
        const swoopEase = 1 - Math.pow(1 - swoopT, 3);
        const angle = (1 - swoopEase) * Math.PI * 0.75;
        const radius = THREE.MathUtils.lerp(heroDist + 4.5, heroDist, swoopEase);
        const camY = THREE.MathUtils.lerp(5.2, 1.4, swoopEase);
        camera.position.set(Math.sin(angle) * radius, camY, Math.cos(angle) * radius);
        camera.lookAt(0, THREE.MathUtils.lerp(2.4, 0.35, swoopEase), 0);

        if (data.introTime >= 3.0) {
          data.introDone = true;
          controls.enabled = true;
          controls.target.set(0, 0.35, 0);
          data.onIntroComplete?.();
        }
      }

      // Shockwave ring right after star lands at 1.05s
      const ringElapsed = data.introTime - 1.05;
      if (ringElapsed > 0 && ringElapsed < 1.3) {
        const rp = ringElapsed / 1.3;
        shockwaveRing.scale.setScalar(1 + rp * 18);
        ringMat.opacity = (1 - rp) * 0.75;
      } else {
        ringMat.opacity = 0;
      }

      treeMat.uniforms.uIntro.value = treeCascadeEase;
      treeMat.uniforms.uTime.value = elapsed;
      snowMat.uniforms.uTime.value = elapsed;
      groundSnowMat.uniforms.uTime.value = elapsed;
      forestMat.uniforms.uTime.value = elapsed;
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

      // Hold-to-charge ring progress
      if (holdState.active) {
        const heldMs = performance.now() - holdState.startAt;
        if (heldMs > 240) {
          holdState.progress = Math.min(1, (heldMs - 240) / 1150);
          controlsDataRef.current.snowBoost = Math.max(controlsDataRef.current.snowBoost, holdState.progress * 0.65);
          setChargeUI({ x: holdState.downX, y: holdState.downY, progress: holdState.progress });
        }
      }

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
      starGroup.position.y = THREE.MathUtils.lerp(9.5, 3.35, starDropEase);
      starGroup.rotation.y = elapsed * 0.45 + (1 - starDropEase) * 6.0;
      const breathWave = 0.5 + 0.5 * Math.sin(elapsed * 1.35 + Math.sin(elapsed * 0.65) * 0.45);
      const firefly = Math.pow(breathWave, 1.85);
      starMat.emissiveIntensity = 0.42 + firefly * 2.25 + data.beatEnergy * 0.85;
      apexLight.intensity = 0.95 + firefly * 3.5 + data.beatEnergy * 1.2;
      const starPulse = 0.92 + firefly * 0.22 + data.beatEnergy * 0.16;
      starGroup.scale.setScalar(hoveredMesh === starGroup ? starPulse * 1.2 : starPulse);
      const hideTreeProps = treeMat.uniforms.uMorph.value > 0.65 || treeMat.uniforms.uHeart.value > 0.35;
      starGroup.visible = !hideTreeProps;
      ornamentGroup.visible = !hideTreeProps && treeCascadeEase > 0.45;
      groundSnowPoints.visible = !hideTreeProps && treeCascadeEase > 0.35;
      forestPoints.visible = !hideTreeProps && treeCascadeEase > 0.45;

      for (let i = 0; i < ornamentMeshes.length; i++) {
        const m = ornamentMeshes[i];
        if (m.userData.isWish) {
          m.rotation.y = elapsed * 0.8 + i;
        }
        const targetScale = hoveredMesh === m ? 1.45 : 1.0;
        m.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.15);
      }

      // Smooth camera focus OR panoramic wide-shot zoom-out
      const nowMs = performance.now();
      if (data.introDone && nowMs < data.wideShotUntil) {
        const wideTarget = new THREE.Vector3(0, 0.25, 0);
        controls.target.lerp(wideTarget, 0.05);
        const dir = camera.position.clone().sub(controls.target).normalize();
        const curDist = camera.position.distanceTo(controls.target);
        const targetWideDist = isPortrait ? 14.9 : 12.1;
        const nextDist = THREE.MathUtils.lerp(curDist, targetWideDist, 0.045);
        camera.position.copy(controls.target).addScaledVector(dir, nextDist);
        camera.position.y = THREE.MathUtils.lerp(camera.position.y, isPortrait ? 2.8 : 2.35, 0.04);
      } else if (data.introDone && data.focusTarget && nowMs < data.focusUntil) {
        controls.target.lerp(data.focusTarget, 0.06);
        const dir = camera.position.clone().sub(controls.target).normalize();
        const curDist = camera.position.distanceTo(controls.target);
        const nextDist = THREE.MathUtils.lerp(curDist, 6.4, 0.045);
        camera.position.copy(controls.target).addScaledVector(dir, nextDist);
      } else if (data.introDone) {
        controls.target.lerp(new THREE.Vector3(0, 0.35, 0), 0.05);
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
      } else {
        controls.autoRotate = true;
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
      window.removeEventListener('pointerup', onPointerUp);
      controls.dispose();
      treeGeo.dispose();
      treeMat.dispose();
      snowGeo.dispose();
      snowMat.dispose();
      groundSnowGeo.dispose();
      groundSnowMat.dispose();
      forestGeo.dispose();
      forestMat.dispose();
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
      {chargeUI && (
        <div
          className="pointer-events-none fixed z-40 -translate-x-1/2 -translate-y-1/2"
          style={{ left: chargeUI.x, top: chargeUI.y }}
        >
          <svg width="76" height="76" viewBox="0 0 76 76" className="-rotate-90">
            <circle
              cx="38"
              cy="38"
              r="30"
              fill="none"
              stroke="rgba(255,255,255,0.16)"
              strokeWidth="2.5"
            />
            <circle
              cx="38"
              cy="38"
              r="30"
              fill="none"
              stroke={theme.goldLight}
              strokeWidth="3"
              strokeLinecap="round"
              strokeDasharray={188.5}
              strokeDashoffset={188.5 * (1 - chargeUI.progress)}
            />
          </svg>
          <div className="mt-1 text-center font-mono text-[10px] tracking-widest text-white/90">
            {chargeUI.progress >= 0.45 ? '松手释放奇迹' : '蓄力中...'}
          </div>
        </div>
      )}
    </div>
  );
}

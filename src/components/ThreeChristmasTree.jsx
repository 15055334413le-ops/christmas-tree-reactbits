import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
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
  attribute float aAngle;
  attribute float aIsLight;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsLight;
  varying float vAngle;
  varying float vPhase;

  void main() {
    vec3 treePos = position;
    vec3 nebulaPos = aGalaxyPos;

    // Living Nebula: painterly swirl across space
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
    float heartBeat = 1.0 + sin(uTime * 3.6) * 0.045;
    vec3 targetPos = mix(baseTarget, aHeartPos * heartBeat, uHeart);

    // One-Take Opening: cascades downward from the apex star
    float cascadeT = clamp((3.2 - targetPos.y) / 6.0, 0.0, 1.0);
    float localIntro = smoothstep(cascadeT * 0.55, cascadeT * 0.55 + 0.45, uIntro);

    float swirlAngle = (1.0 - localIntro) * 2.4;
    float s = sin(swirlAngle);
    float c = cos(swirlAngle);
    vec3 swirled = vec3(
      targetPos.x * c - targetPos.z * s,
      targetPos.y + (1.0 - localIntro) * 0.6,
      targetPos.x * s + targetPos.z * c
    );
    swirled.xz *= (0.25 + 0.75 * localIntro);
    vec3 pos = mix(swirled, targetPos, localIntro);

    // Gentle hand-animated wiggle (stop-motion sketchbook charm)
    float sway = sin(uTime * 1.0 + pos.y * 0.9 + aPhase) * 0.04 * (1.0 - uMorph * 0.5) * uIntro;
    pos.x += sway * (1.0 - smoothstep(-2.0, 3.2, pos.y));

    float waveDist = abs(pos.y - mix(-3.2, 3.8, uWaveProgress));
    float waveHit = smoothstep(0.85, 0.0, waveDist) * step(0.001, uWaveProgress) * step(uWaveProgress, 0.999);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float twinkle = 0.86 + 0.14 * sin(uTime * (aIsLight > 0.5 ? 2.6 : 1.0) + aPhase);
    float igniteFlash = smoothstep(0.0, 0.4, localIntro) * (1.0 - smoothstep(0.5, 1.0, localIntro));
    float sizeBoost = (1.0 + waveHit * 0.65 + uBeat * 0.3 * aIsLight + igniteFlash * 0.5) * localIntro;

    gl_PointSize = aSize * sizeBoost * twinkle * uPixelRatio * (265.0 / -mvPosition.z);

    vec3 heartCol = mix(vec3(0.86, 0.28, 0.36), vec3(0.96, 0.78, 0.45), aIsLight);
    vec3 mixedCol = mix(aColor, heartCol, uHeart * 0.85);
    vColor = mix(mixedCol, vec3(0.99, 0.94, 0.78), waveHit * 0.55 + igniteFlash * 0.45);
    vAlpha = (aIsLight > 0.5 ? 0.96 : 0.88) * localIntro;
    vIsLight = aIsLight;
    vAngle = aAngle + sin(uTime * 0.4 + aPhase) * 0.08;
    vPhase = aPhase;
  }
`;

const TREE_FRAGMENT_SHADER = `
  varying vec3 vColor;
  varying float vAlpha;
  varying float vIsLight;
  varying float vAngle;
  varying float vPhase;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);

    // Rotate each sprite into an expressive angled oil-paint brushstroke
    float ca = cos(vAngle);
    float sa = sin(vAngle);
    vec2 rot = vec2(uv.x * ca - uv.y * sa, uv.x * sa + uv.y * ca);

    // Elongated brushstroke dab for foliage, chunky pastel dab for fairy lights
    vec2 brushUv = vIsLight > 0.5 ? vec2(rot.x * 1.35, rot.y * 1.75) : vec2(rot.x * 1.05, rot.y * 2.55);
    float d = length(brushUv);
    if (d > 0.48) discard;

    // Bristle grooves & impasto pigment relief
    float bristles = sin(rot.y * 36.0 + vPhase * 5.0) * 0.12 + cos(rot.x * 18.0 + vPhase) * 0.06;
    float edge = smoothstep(0.48, 0.31, d + bristles * 0.18);

    // Impasto paint highlight on upper ridge + darker oil shadow on lower edge
    vec3 pigment = vColor * (0.92 + rot.y * 0.35 + bristles);
    if (vIsLight > 0.5) {
      pigment = mix(pigment, vec3(1.0, 0.97, 0.86), smoothstep(0.35, 0.05, d) * 0.55);
    }

    gl_FragColor = vec4(pigment, edge * vAlpha);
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
    pos.x += sin(uTime * (0.55 + uSnowBoost * 1.4) + aPhase) * (0.65 + uSnowBoost * 1.1);
    pos.z += cos(uTime * (0.4 + uSnowBoost * 1.2) + aPhase) * (0.55 + uSnowBoost * 1.0);

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    gl_PointSize = aSize * (1.0 + uSnowBoost * 0.45) * uPixelRatio * (240.0 / -mvPosition.z);

    float heightFade = smoothstep(-6.0, -3.5, pos.y) * smoothstep(8.0, 5.0, pos.y);
    vAlpha = heightFade * min(1.0, 0.85 + uSnowBoost * 0.15);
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
    if (d > 0.48) discard;

    // Hand-painted chalk/gouache snow dab with slightly irregular edge
    float wobble = sin(atan(uv.y, uv.x) * 5.0 + vPhase) * 0.05;
    float dab = smoothstep(0.46, 0.24, d + wobble);
    vec3 snowCol = mix(vec3(0.98, 0.96, 0.91), vec3(0.98, 0.82, 0.44), uGoldSnow);
    gl_FragColor = vec4(snowCol, dab * vAlpha);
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
    scene.fog = new THREE.FogExp2(theme.bgHex, 0.026);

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
    renderer.setClearColor(0x000000, 0);
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.08;
    container.appendChild(renderer.domElement);
    onRegisterCanvas?.(renderer.domElement);

    // Smooth 3D OrbitControls
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.045;
    controls.enablePan = false;
    controls.autoRotate = true;
    controls.autoRotateSpeed = 0.55;
    controls.minDistance = 6.2;
    controls.maxDistance = 17.5;
    controls.minPolarAngle = Math.PI * 0.2;
    controls.maxPolarAngle = Math.PI * 0.54;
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

    // Adaptive impasto brushstroke count: 18,000 on desktop, 10,000 on mobile
    const isMobile = width < 768;
    const PARTICLE_COUNT = isMobile ? 10000 : 18000;
    const FOLIAGE_SPLIT = isMobile ? 8600 : 15400;
    const positions = new Float32Array(PARTICLE_COUNT * 3);
    const galaxyPos = new Float32Array(PARTICLE_COUNT * 3);
    const heartPos = new Float32Array(PARTICLE_COUNT * 3);
    const colors = new Float32Array(PARTICLE_COUNT * 3);
    const sizes = new Float32Array(PARTICLE_COUNT);
    const phases = new Float32Array(PARTICLE_COUNT);
    const angles = new Float32Array(PARTICLE_COUNT);
    const isLight = new Float32Array(PARTICLE_COUNT);

    const colCore = new THREE.Color(theme.pineCore);
    const colTip = new THREE.Color(theme.pineTip);
    const colGold = new THREE.Color(theme.goldLight);
    const colWarm = new THREE.Color(theme.warmWhite);

    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const i3 = i * 3;
      const isGarland = i >= FOLIAGE_SPLIT;
      const t = isGarland
        ? (i - FOLIAGE_SPLIT) / (PARTICLE_COUNT - FOLIAGE_SPLIT)
        : Math.pow(i / FOLIAGE_SPLIT, 0.92);

      // Vertical range: -2.65 (base) to +3.1 (apex)
      const yBase = 3.08 - t * 5.75;

      // Sculpted tiered boughs (9 dense whorls)
      const tier = Math.sin(t * Math.PI * 9.0);
      const coneR = Math.pow(t, 0.85) * 2.75;

      let x, y, z;
      if (isGarland) {
        const spiralTurns = 7.5;
        const strand = i % 2;
        const angle = t * Math.PI * 2 * spiralTurns + strand * Math.PI;
        const r = coneR + 0.09 + (Math.random() - 0.5) * 0.14;
        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = yBase + (Math.random() - 0.5) * 0.09;

        const c = i % 3 === 0 ? colWarm : colGold;
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;
        sizes[i] = i % 5 === 0 ? 0.44 : 0.3;
        isLight[i] = 1.0;
      } else {
        const angle = Math.random() * Math.PI * 2;
        const radialFill = 0.12 + 0.88 * Math.pow(Math.random(), 0.48);
        const branchFlare = Math.max(0, tier) * 0.26 * t;
        const r = (coneR + branchFlare) * radialFill;
        const droop = -0.2 * radialFill * t;

        x = Math.cos(angle) * r;
        z = Math.sin(angle) * r;
        y = yBase + droop + (Math.random() - 0.5) * 0.18;

        const isMicroLed = Math.random() < 0.045;
        if (isMicroLed) {
          const c = Math.random() < 0.45 ? colWarm : colGold;
          colors[i3] = c.r;
          colors[i3 + 1] = c.g;
          colors[i3 + 2] = c.b;
          sizes[i] = 0.38;
          isLight[i] = 1.0;
        } else {
          const c = colCore.clone().lerp(colTip, radialFill * 0.88 + Math.random() * 0.12);
          colors[i3] = c.r;
          colors[i3 + 1] = c.g;
          colors[i3 + 2] = c.b;
          sizes[i] = 0.42 + Math.random() * 0.36;
          isLight[i] = 0.0;
        }
      }

      positions[i3] = x;
      positions[i3 + 1] = y;
      positions[i3 + 2] = z;

      // Galaxy / Nebula roaming target (wider 3D volume)
      const arm = i % 3;
      const gAngle = t * Math.PI * 4.5 + (arm * Math.PI * 2) / 3 + (Math.random() - 0.5) * 0.75;
      const gRadius = 0.4 + t * 5.8;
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
      angles[i] = (Math.random() - 0.5) * Math.PI;
    }

    const treeGeo = new THREE.BufferGeometry();
    treeGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    treeGeo.setAttribute('aGalaxyPos', new THREE.BufferAttribute(galaxyPos, 3));
    treeGeo.setAttribute('aHeartPos', new THREE.BufferAttribute(heartPos, 3));
    treeGeo.setAttribute('aColor', new THREE.BufferAttribute(colors, 3));
    treeGeo.setAttribute('aSize', new THREE.BufferAttribute(sizes, 1));
    treeGeo.setAttribute('aPhase', new THREE.BufferAttribute(phases, 1));
    treeGeo.setAttribute('aAngle', new THREE.BufferAttribute(angles, 1));
    treeGeo.setAttribute('aIsLight', new THREE.BufferAttribute(isLight, 1));

    const treeMat = new THREE.ShaderMaterial({
      vertexShader: TREE_VERTEX_SHADER,
      fragmentShader: TREE_FRAGMENT_SHADER,
      transparent: true,
      depthWrite: false,
      blending: THREE.NormalBlending,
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

    // Hand-Drawn 3D Chalk / Ink Doodle Sketch Contour Lines around the tree
    const sketchGroup = new THREE.Group();
    scene.add(sketchGroup);
    const sketchMat = new THREE.LineBasicMaterial({
      color: theme.sketchColor || '#f7e7c4',
      transparent: true,
      opacity: 0.48,
    });
    const sketchGeos = [];

    // 3 loose hand-sketched spiral doodle contours
    for (let s = 0; s < 3; s++) {
      const pts = [];
      const steps = 160;
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        const y = 3.12 - u * 5.85;
        const r = Math.pow(u, 0.85) * 2.86 + 0.08 + (Math.random() - 0.5) * 0.14;
        const ang = u * Math.PI * 2 * 5.2 + (s * Math.PI * 2) / 3;
        pts.push(
          new THREE.Vector3(
            Math.cos(ang) * r + (Math.random() - 0.5) * 0.06,
            y + (Math.random() - 0.5) * 0.07,
            Math.sin(ang) * r + (Math.random() - 0.5) * 0.06
          )
        );
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      sketchGeos.push(g);
      sketchGroup.add(new THREE.Line(g, sketchMat));
    }

    // 8 sketchy vertical cone construction lines (drafting aesthetic)
    for (let v = 0; v < 8; v++) {
      const baseAng = (v * Math.PI * 2) / 8 + (Math.random() - 0.5) * 0.12;
      const pts = [];
      for (let k = 0; k <= 18; k++) {
        const u = k / 18;
        const y = 3.18 - u * 5.95;
        const r = Math.pow(u, 0.85) * 2.88 + (Math.random() - 0.5) * 0.11;
        pts.push(new THREE.Vector3(Math.cos(baseAng) * r, y, Math.sin(baseAng) * r));
      }
      const g = new THREE.BufferGeometry().setFromPoints(pts);
      sketchGeos.push(g);
      sketchGroup.add(new THREE.Line(g, sketchMat));
    }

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

    // 3D Wrapped Gift Boxes beneath the Christmas tree
    const giftGroup = new THREE.Group();
    scene.add(giftGroup);
    const giftMeshes = [];
    const giftConfigs = [
      { x: -1.15, z: 0.95, w: 0.44, h: 0.36, d: 0.44, rot: 0.35, col: '#9e1b32', rib: '#f5c451', msg: '🎁 拆开礼盒：愿你冬夜温暖，岁岁常安' },
      { x: 1.05, z: 1.1, w: 0.5, h: 0.42, d: 0.46, rot: -0.45, col: '#14533c', rib: '#ffebb3', msg: '🎁 拆开礼盒：2026 万事顺意，星河长明' },
      { x: 0.15, z: 1.45, w: 0.36, h: 0.3, d: 0.36, rot: 0.15, col: '#d99b38', rib: '#9e1b32', msg: '🎁 拆开礼盒：愿所有美好都如期而至' },
      { x: -1.35, z: -0.75, w: 0.48, h: 0.38, d: 0.48, rot: 0.8, col: '#1e3a5f', rib: '#f5c451', msg: '🎁 拆开礼盒：平安喜乐，好运常伴' },
      { x: 1.28, z: -0.65, w: 0.4, h: 0.34, d: 0.4, rot: -0.7, col: '#7f1d1d', rib: '#ffebb3', msg: '🎁 拆开礼盒：Merry Christmas & Happy New Year!' },
    ];

    giftConfigs.forEach((g, idx) => {
      const box = new THREE.Group();
      const boxMat = new THREE.MeshStandardMaterial({
        color: g.col,
        metalness: 0.45,
        roughness: 0.32,
      });
      const ribMat = new THREE.MeshStandardMaterial({
        color: g.rib,
        emissive: g.rib,
        emissiveIntensity: 0.3,
        metalness: 0.85,
        roughness: 0.18,
      });

      const body = new THREE.Mesh(new THREE.BoxGeometry(g.w, g.h, g.d), boxMat);
      const rib1 = new THREE.Mesh(new THREE.BoxGeometry(g.w + 0.02, g.h + 0.015, g.d * 0.18), ribMat);
      const rib2 = new THREE.Mesh(new THREE.BoxGeometry(g.w * 0.18, g.h + 0.015, g.d + 0.02), ribMat);
      const bow = new THREE.Mesh(new THREE.OctahedronGeometry(0.08, 0), ribMat);
      bow.position.y = g.h * 0.5 + 0.04;

      body.userData = { index: 30 + idx, giftIdx: idx, label: g.msg, isGift: true };
      box.add(body, rib1, rib2, bow);
      box.position.set(g.x, -2.85 + g.h * 0.5, g.z);
      box.rotation.y = g.rot;
      giftGroup.add(box);
      giftMeshes.push(body);
    });

    // 3D Orbiting Miniature Glowing Christmas Train on middle orbital ring (r = 3.65)
    const trainPivot = new THREE.Group();
    scene.add(trainPivot);
    const trainGroup = new THREE.Group();
    trainGroup.position.set(3.65, -2.72, 0);
    trainPivot.add(trainGroup);

    const trainBodyMat = new THREE.MeshStandardMaterial({
      color: '#9e1b32',
      metalness: 0.65,
      roughness: 0.25,
    });
    const trainGoldMat = new THREE.MeshStandardMaterial({
      color: theme.goldLight,
      emissive: theme.goldLight,
      emissiveIntensity: 0.9,
      metalness: 0.9,
      roughness: 0.15,
    });
    const trainWinMat = new THREE.MeshBasicMaterial({ color: '#fff3c4' });

    // Locomotive + 2 carriages curved along Z
    const loco = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.16, 0.32), trainBodyMat);
    const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.045, 0.12, 12), trainGoldMat);
    chimney.position.set(0, 0.12, 0.09);
    const headlight = new THREE.Mesh(new THREE.SphereGeometry(0.04, 12, 12), trainWinMat);
    headlight.position.set(0, 0.02, 0.17);
    trainGroup.add(loco, chimney, headlight);

    [-0.36, -0.72].forEach((zOff) => {
      const car = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.28), trainBodyMat);
      car.position.set(0, -0.01, zOff);
      const win = new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.05, 0.18), trainWinMat);
      win.position.set(0, 0.02, zOff);
      trainGroup.add(car, win);
    });

    // 3D Interactive Snowman beside the tree
    const snowmanGroup = new THREE.Group();
    snowmanGroup.position.set(2.05, -2.85, 1.35);
    snowmanGroup.rotation.y = -0.55;
    scene.add(snowmanGroup);

    const snowMat3D = new THREE.MeshStandardMaterial({
      color: '#f8fafc',
      roughness: 0.45,
      metalness: 0.08,
    });
    const scarfMat = new THREE.MeshStandardMaterial({
      color: '#be123c',
      roughness: 0.6,
    });
    const hatMat = new THREE.MeshStandardMaterial({
      color: '#18181b',
      roughness: 0.4,
      metalness: 0.3,
    });

    const smBase = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 20), snowMat3D);
    smBase.position.y = 0.26;
    const smMid = new THREE.Mesh(new THREE.SphereGeometry(0.2, 20, 20), snowMat3D);
    smMid.position.y = 0.64;
    const smHead = new THREE.Mesh(new THREE.SphereGeometry(0.14, 20, 20), snowMat3D);
    smHead.position.y = 0.92;
    const smScarf = new THREE.Mesh(new THREE.TorusGeometry(0.15, 0.035, 10, 24), scarfMat);
    smScarf.rotation.x = Math.PI / 2;
    smScarf.position.y = 0.8;
    const smNose = new THREE.Mesh(
      new THREE.ConeGeometry(0.028, 0.12, 10),
      new THREE.MeshStandardMaterial({ color: '#f97316', roughness: 0.5 })
    );
    smNose.rotation.x = Math.PI / 2;
    smNose.position.set(0, 0.92, 0.16);
    const smHatBrim = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 0.025, 18), hatMat);
    smHatBrim.position.y = 1.04;
    const smHatTop = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.11, 0.16, 18), hatMat);
    smHatTop.position.y = 1.13;

    smMid.userData = { index: 40, label: '⛄ 雪人祝福：冬天快乐，注意保暖！', isSnowman: true };
    snowmanGroup.add(smBase, smMid, smHead, smScarf, smNose, smHatBrim, smHatTop);

    // 3D Candy Canes & Mini Frosted Pine Cones around the outer base
    const candyGroup = new THREE.Group();
    scene.add(candyGroup);
    const candyPositions = [
      { x: -2.05, z: 1.25, rot: 0.5 },
      { x: -1.85, z: -1.55, rot: -0.6 },
      { x: 1.95, z: -1.35, rot: 2.1 },
    ];
    const candyRedMat = new THREE.MeshStandardMaterial({
      color: '#e11d48',
      emissive: '#881337',
      emissiveIntensity: 0.3,
      roughness: 0.25,
    });
    const candyWhiteMat = new THREE.MeshStandardMaterial({ color: '#ffffff', roughness: 0.2 });

    candyPositions.forEach((cp) => {
      const cane = new THREE.Group();
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.62, 10), candyWhiteMat);
      stem.position.y = 0.31;
      const hook = new THREE.Mesh(
        new THREE.TorusGeometry(0.085, 0.032, 10, 18, Math.PI),
        candyRedMat
      );
      hook.position.set(0.085, 0.62, 0);
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.16, 10), candyRedMat);
      stripe.position.y = 0.28;
      cane.add(stem, hook, stripe);
      cane.position.set(cp.x, -2.85, cp.z);
      cane.rotation.y = cp.rot;
      candyGroup.add(cane);
    });

    // Subtle dark reflective floor pool
    const floorGeo = new THREE.CircleGeometry(5.5, 64);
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
      snowSpeeds[i] = 0.35 + Math.random() * 0.75;
      snowPhases[i] = Math.random() * Math.PI * 2;
      snowSizes[i] = 0.18 + Math.random() * 0.36;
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
      const hits = raycaster.intersectObjects([...ornamentMeshes, ...giftMeshes, smMid, spikeV, spikeH, spikeZ], false);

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
      const hits = raycaster.intersectObjects([...ornamentMeshes, ...giftMeshes, smMid, spikeV, spikeH, spikeZ], false);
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
            const isGarland = i >= FOLIAGE_SPLIT;
            if (isGarland) {
              const c = i % 3 === 0 ? cWarm : cGold;
              colAttr.setXYZ(i, c.r, c.g, c.b);
            } else if (isLight[i] > 0.5) {
              const c = i % 2 === 0 ? cGold : cWarm;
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
        sketchMat.color.set(data.theme.sketchColor || '#f7e7c4');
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

      // Genesis Star position & rotation
      starGroup.position.y = THREE.MathUtils.lerp(9.5, 3.35, starDropEase);
      starGroup.rotation.y = elapsed * 0.45 + (1 - starDropEase) * 6.0;
      const starPulse = 1 + Math.sin(elapsed * 2.2) * 0.06 + data.beatEnergy * 0.18;
      starGroup.scale.setScalar(hoveredMesh === starGroup ? starPulse * 1.2 : starPulse);
      const hideTreeProps = treeMat.uniforms.uMorph.value > 0.65 || treeMat.uniforms.uHeart.value > 0.35;
      starGroup.visible = !hideTreeProps;
      sketchGroup.visible = !hideTreeProps && treeCascadeEase > 0.4;
      ornamentGroup.visible = !hideTreeProps && treeCascadeEase > 0.45;
      giftGroup.visible = !hideTreeProps && treeCascadeEase > 0.6;
      snowmanGroup.visible = !hideTreeProps && treeCascadeEase > 0.65;
      candyGroup.visible = !hideTreeProps && treeCascadeEase > 0.65;
      trainPivot.visible = !hideTreeProps && treeCascadeEase > 0.65;
      trainPivot.rotation.y = elapsed * 0.34;
      snowmanGroup.rotation.y = -0.55 + Math.sin(elapsed * 1.4) * 0.08;

      for (let i = 0; i < ornamentMeshes.length; i++) {
        const m = ornamentMeshes[i];
        if (m.userData.isWish) {
          m.rotation.y = elapsed * 0.8 + i;
        }
        const targetScale = hoveredMesh === m ? 1.45 : 1.0;
        m.scale.lerp(new THREE.Vector3(targetScale, targetScale, targetScale), 0.15);
      }

      // Smooth camera focus on clicked ornament/gift or Wish Drawer selection
      if (data.introDone && data.focusTarget && performance.now() < data.focusUntil) {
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
          const desiredDist = THREE.MathUtils.clamp(6.5 + g.pinchRatio * 14, 6.2, 16.5);
          const dir = camera.position.clone().sub(controls.target).normalize();
          const curDist = camera.position.distanceTo(controls.target);
          const nextDist = THREE.MathUtils.lerp(curDist, desiredDist, 0.1);
          camera.position.copy(controls.target).addScaledVector(dir, nextDist);
        }
      } else {
        controls.autoRotate = true;
      }

      controls.update();
      renderer.render(scene, camera);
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
      bgStarGeo.dispose();
      bgStarMat.dispose();
      ringGeo.dispose();
      ringMat.dispose();
      fwGeo.dispose();
      fwMat.dispose();
      sketchGeos.forEach((g) => g.dispose());
      sketchMat.dispose();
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
            {chargeUI.progress >= 0.45 ? '松手释放奇迹 ✨' : '蓄力中...'}
          </div>
        </div>
      )}
    </div>
  );
}

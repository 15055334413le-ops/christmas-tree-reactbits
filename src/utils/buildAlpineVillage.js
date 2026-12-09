import * as THREE from 'three';

/**
 * Builds a rich, atmospheric 3D Alpine Snow-Mountain Village Estate surrounding the Christmas Tree:
 * - Towering 360° snow-capped Alpine mountain peaks with custom snowline + moonlight rim shader
 * - 7 cozy timber Alpine chalets with pitched snow-covered roofs, glowing warm windows & stone chimneys
 * - Rising curling chimney smoke particles drifting into the night sky
 * - 10 vintage warm-lit Alpine street lamps + draped golden plaza string lights
 * - Moonlit frozen village ice pond & arched wooden footbridge
 * - 24 snow-dusted Alpine spruce trees nestled among the chalets and foothills
 */
export function buildAlpineVillage({ isMobile = false } = {}) {
  const group = new THREE.Group();
  group.visible = false;

  const geos = [];
  const mats = [];
  const trackGeo = (g) => {
    geos.push(g);
    return g;
  };
  const trackMat = (m) => {
    mats.push(m);
    return m;
  };

  // 1. Expanded Snowy Alpine Valley Floor (extends cleanly out to the mountain foothills)
  const valleyGeo = trackGeo(new THREE.CircleGeometry(38, 64));
  valleyGeo.rotateX(-Math.PI / 2);
  const vPos = valleyGeo.attributes.position;
  for (let i = 0; i < vPos.count; i++) {
    const x = vPos.getX(i);
    const z = vPos.getZ(i);
    const r = Math.hypot(x, z);
    const ang = Math.atan2(z, x);
    // Keep central tree plaza flat; gentle rolling snowy hills further out; rise into foothills
    const plazaFlat = THREE.MathUtils.smoothstep(r, 4.5, 11.5);
    const hills = (Math.sin(x * 0.22) * Math.cos(z * 0.22) * 0.55 + Math.sin(ang * 5.0) * 0.25) * plazaFlat;
    const foothill = Math.max(0, (r - 17.5) * 0.22);
    vPos.setY(i, -2.86 + hills + foothill);
  }
  valleyGeo.computeVertexNormals();

  const valleyMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#cbd9ec',
      emissive: '#132038',
      emissiveIntensity: 0.45,
      roughness: 0.85,
      metalness: 0.08,
    })
  );
  const valleyMesh = new THREE.Mesh(valleyGeo, valleyMat);
  group.add(valleyMesh);

  // 2. Towering 360° Snow-Capped Alpine Mountain Peaks (custom snowline + moonlight rim shader)
  const mountainMat = trackMat(
    new THREE.ShaderMaterial({
      vertexShader: `
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vLocalY;
        void main() {
          vLocalY = position.y;
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          vNormal = normalize(mat3(modelMatrix) * normal);
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: `
        varying vec3 vWorldPos;
        varying vec3 vNormal;
        varying float vLocalY;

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
          vec3 N = normalize(vNormal);
          vec3 L = normalize(vec3(-0.35, 0.82, 0.45));
          vec3 V = normalize(cameraPosition - vWorldPos);
          float ndl = max(dot(N, L), 0.0);

          float rockNoise = noise(vWorldPos.xz * 0.25 + vec2(vWorldPos.y * 0.3));
          // Deep alpine slate granite on steep lower cliffs
          vec3 rockCol = mix(vec3(0.05, 0.08, 0.15), vec3(0.14, 0.20, 0.32), ndl * 0.8 + rockNoise * 0.25);
          // Crisp moonlit snow cap on upper ridges & upward-facing slopes
          vec3 snowCol = mix(vec3(0.42, 0.56, 0.76), vec3(0.92, 0.96, 1.0), ndl * 0.85 + 0.15);

          float snowLine = smoothstep(0.6, 5.8, vWorldPos.y + (rockNoise - 0.5) * 3.2);
          float slopeSnow = smoothstep(0.32, 0.68, N.y + 0.15);
          float snowMask = clamp(max(snowLine * 0.95, slopeSnow * smoothstep(-1.5, 2.5, vWorldPos.y)), 0.0, 1.0);

          vec3 col = mix(rockCol, snowCol, snowMask);
          // Silver-blue moonlit alpine ridge rim
          float rim = pow(1.0 - max(dot(N, V), 0.0), 3.0);
          col += vec3(0.45, 0.68, 0.95) * rim * 0.38;

          // Gentle warm village ambient bounce on lower foothills
          float baseWarm = smoothstep(3.5, -2.5, vWorldPos.y) * smoothstep(34.0, 18.0, length(vWorldPos.xz));
          col += vec3(0.28, 0.18, 0.08) * baseWarm * 0.28;

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    })
  );

  const PEAK_COUNT = isMobile ? 16 : 24;
  for (let i = 0; i < PEAK_COUNT; i++) {
    const ang = (i / PEAK_COUNT) * Math.PI * 2 + (i % 2) * 0.11;
    const isBackRow = i % 2 === 1;
    const dist = isBackRow ? 28.5 + (i % 3) * 2.4 : 23.0 + (i % 4) * 1.6;
    const peakH = isBackRow ? 13.5 + (i % 4) * 2.4 : 8.5 + (i % 3) * 2.2;
    const peakR = isBackRow ? 8.2 + (i % 3) * 1.4 : 6.2 + (i % 3) * 1.1;

    const pGeo = trackGeo(new THREE.ConeGeometry(peakR, peakH, 7, 5));
    const pp = pGeo.attributes.position;
    for (let j = 0; j < pp.count; j++) {
      const vx = pp.getX(j);
      const vy = pp.getY(j);
      const vz = pp.getZ(j);
      const r = Math.hypot(vx, vz);
      if (r > 0.25) {
        const a = Math.atan2(vz, vx);
        const crag = 1.0 + Math.sin(a * 3.0 + i * 1.9) * 0.18 + Math.cos(vy * 0.7 + i) * 0.1;
        pp.setXYZ(j, vx * crag, vy, vz * crag);
      }
    }
    pGeo.computeVertexNormals();
    const peakMesh = new THREE.Mesh(pGeo, mountainMat);
    peakMesh.position.set(Math.cos(ang) * dist, -2.9 + peakH * 0.44, Math.sin(ang) * dist);
    peakMesh.rotation.y = i * 0.85;
    group.add(peakMesh);
  }

  // 3. Cozy Warm-Lit Alpine Timber Chalets / Mountain Villas (7 distinct chalets around the plaza)
  const woodMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#4a2e1d',
      emissive: '#1a0e07',
      emissiveIntensity: 0.35,
      roughness: 0.85,
    })
  );
  const stoneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#525b6e',
      emissive: '#141926',
      emissiveIntensity: 0.35,
      roughness: 0.9,
    })
  );
  const roofSnowMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#f1f7ff',
      emissive: '#283d5e',
      emissiveIntensity: 0.42,
      roughness: 0.7,
    })
  );
  const warmWindowMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffd27a',
    })
  );
  const windowGlowHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#ffae42',
      transparent: true,
      opacity: 0.28,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const chaletConfigs = [
    { angle: -0.68, dist: 9.8, scale: 1.08, floors: 2 },
    { angle: -1.45, dist: 11.4, scale: 0.96, floors: 1 },
    { angle: -2.28, dist: 10.6, scale: 1.15, floors: 2 },
    { angle: 2.95, dist: 12.2, scale: 1.02, floors: 1 },
    { angle: 2.18, dist: 10.2, scale: 1.12, floors: 2 },
    { angle: 1.32, dist: 11.8, scale: 0.94, floors: 1 },
    { angle: 0.56, dist: 10.5, scale: 1.06, floors: 2 },
  ];

  const chimneyTips = [];

  const baseBoxGeo = trackGeo(new THREE.BoxGeometry(2.5, 1.55, 2.1));
  const roofGeo = trackGeo(new THREE.ConeGeometry(2.05, 1.35, 4));
  roofGeo.rotateY(Math.PI / 4);
  const chimneyGeo = trackGeo(new THREE.BoxGeometry(0.32, 0.95, 0.32));
  const winGeo = trackGeo(new THREE.PlaneGeometry(0.36, 0.42));
  const doorGeo = trackGeo(new THREE.PlaneGeometry(0.44, 0.72));
  const porchHaloGeo = trackGeo(new THREE.SphereGeometry(0.62, 12, 12));

  chaletConfigs.forEach((cfg) => {
    const chalet = new THREE.Group();
    const cx = Math.cos(cfg.angle) * cfg.dist;
    const cz = Math.sin(cfg.angle) * cfg.dist;

    const hMult = cfg.floors === 2 ? 1.28 : 0.95;

    // Stone foundation + warm timber walls
    const body = new THREE.Mesh(baseBoxGeo, woodMat);
    body.scale.set(1, hMult, 1);
    body.position.y = 0.77 * hMult;
    chalet.add(body);

    // Steep snow-covered Alpine pitched roof
    const roof = new THREE.Mesh(roofGeo, roofSnowMat);
    roof.scale.set(1.16, 1.05, 1.0);
    roof.position.y = 1.55 * hMult + 0.56;
    chalet.add(roof);

    // Stone chimney
    const chimney = new THREE.Mesh(chimneyGeo, stoneMat);
    chimney.position.set(0.55, 1.55 * hMult + 0.85, 0.25);
    chalet.add(chimney);

    // Glowing warm fireplace windows (front + side walls)
    const winPositions = [
      [-0.65, 0.85 * hMult, 1.06, 0],
      [0.65, 0.85 * hMult, 1.06, 0],
      [-1.26, 0.85 * hMult, 0.3, -Math.PI / 2],
      [1.26, 0.85 * hMult, -0.2, Math.PI / 2],
    ];
    if (cfg.floors === 2) {
      winPositions.push(
        [-0.55, 1.48 * hMult, 1.06, 0],
        [0.55, 1.48 * hMult, 1.06, 0]
      );
    }
    winPositions.forEach(([wx, wy, wz, ry]) => {
      const win = new THREE.Mesh(winGeo, warmWindowMat);
      win.position.set(wx, wy, wz);
      win.rotation.y = ry;
      chalet.add(win);
    });

    // Warm lit cabin doorway + cozy porch light glow halo
    const door = new THREE.Mesh(doorGeo, warmWindowMat);
    door.position.set(0, 0.42, 1.06);
    chalet.add(door);

    const porchHalo = new THREE.Mesh(porchHaloGeo, windowGlowHaloMat);
    porchHalo.position.set(0, 0.72, 1.35);
    chalet.add(porchHalo);

    chalet.position.set(cx, -2.86, cz);
    chalet.scale.setScalar(cfg.scale);
    // Face each chalet warmly toward the Christmas tree plaza
    chalet.lookAt(0, -2.86, 0);
    group.add(chalet);

    // Compute world position of chimney tip for curling smoke
    chalet.updateMatrixWorld(true);
    const tipWorld = new THREE.Vector3(0.55, 1.55 * hMult + 1.36, 0.25).applyMatrix4(chalet.matrixWorld);
    chimneyTips.push(tipWorld);
  });

  // 4. Gently Rising Curling Chimney Smoke Particles
  const SMOKE_PER_CHIMNEY = isMobile ? 16 : 26;
  const TOTAL_SMOKE = chimneyTips.length * SMOKE_PER_CHIMNEY;
  const smokePos = new Float32Array(TOTAL_SMOKE * 3);
  const smokeSeed = new Float32Array(TOTAL_SMOKE);
  const smokeOrigin = new Float32Array(TOTAL_SMOKE * 3);
  for (let c = 0; c < chimneyTips.length; c++) {
    const tip = chimneyTips[c];
    for (let s = 0; s < SMOKE_PER_CHIMNEY; s++) {
      const idx = c * SMOKE_PER_CHIMNEY + s;
      smokeOrigin[idx * 3] = tip.x;
      smokeOrigin[idx * 3 + 1] = tip.y;
      smokeOrigin[idx * 3 + 2] = tip.z;
      smokeSeed[idx] = s / SMOKE_PER_CHIMNEY + Math.random() * 0.08;
      smokePos[idx * 3] = tip.x;
      smokePos[idx * 3 + 1] = tip.y;
      smokePos[idx * 3 + 2] = tip.z;
    }
  }
  const smokeGeo = trackGeo(new THREE.BufferGeometry());
  smokeGeo.setAttribute('position', new THREE.BufferAttribute(smokePos, 3));
  const smokeMat = trackMat(
    new THREE.PointsMaterial({
      color: '#dce8f8',
      size: 0.38,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  const smokePoints = new THREE.Points(smokeGeo, smokeMat);
  group.add(smokePoints);

  // 5. 10 Vintage Warm-Lit Alpine Street Lamps + Draped Golden Plaza String Lights
  const lampPostMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#1e2433',
      metalness: 0.7,
      roughness: 0.35,
    })
  );
  const lampBulbMat = trackMat(new THREE.MeshBasicMaterial({ color: '#ffe39f' }));
  const lampHaloMat = trackMat(
    new THREE.MeshBasicMaterial({
      color: '#fbbf24',
      transparent: true,
      opacity: 0.34,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );

  const poleGeo = trackGeo(new THREE.CylinderGeometry(0.032, 0.052, 2.05, 8));
  const lanternGeo = trackGeo(new THREE.OctahedronGeometry(0.11, 0));
  const lampHaloGeo = trackGeo(new THREE.SphereGeometry(0.32, 12, 12));

  const LAMP_COUNT = 10;
  const lampTops = [];
  for (let i = 0; i < LAMP_COUNT; i++) {
    const ang = (i / LAMP_COUNT) * Math.PI * 2 + 0.18;
    const dist = 6.2 + (i % 2) * 0.9;
    const lx = Math.cos(ang) * dist;
    const lz = Math.sin(ang) * dist;

    const pole = new THREE.Mesh(poleGeo, lampPostMat);
    pole.position.set(lx, -2.86 + 1.02, lz);
    group.add(pole);

    const bulb = new THREE.Mesh(lanternGeo, lampBulbMat);
    bulb.position.set(lx, -2.86 + 2.1, lz);
    group.add(bulb);

    const halo = new THREE.Mesh(lampHaloGeo, lampHaloMat);
    halo.position.set(lx, -2.86 + 2.1, lz);
    group.add(halo);

    lampTops.push(new THREE.Vector3(lx, -2.86 + 2.06, lz));
  }

  // Draped catenary golden fairy-light strings connecting the village street lamps
  const STRING_BULBS = LAMP_COUNT * 10;
  const strPos = new Float32Array(STRING_BULBS * 3);
  let si = 0;
  for (let i = 0; i < LAMP_COUNT; i++) {
    const a = lampTops[i];
    const b = lampTops[(i + 1) % LAMP_COUNT];
    for (let k = 1; k <= 10; k++) {
      const u = k / 11;
      const sag = Math.sin(u * Math.PI) * 0.42;
      strPos[si * 3] = THREE.MathUtils.lerp(a.x, b.x, u);
      strPos[si * 3 + 1] = THREE.MathUtils.lerp(a.y, b.y, u) - sag;
      strPos[si * 3 + 2] = THREE.MathUtils.lerp(a.z, b.z, u);
      si++;
    }
  }
  const strGeo = trackGeo(new THREE.BufferGeometry());
  strGeo.setAttribute('position', new THREE.BufferAttribute(strPos, 3));
  const strMat = trackMat(
    new THREE.PointsMaterial({
      color: '#ffd984',
      size: 0.16,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  const stringLights = new THREE.Points(strGeo, strMat);
  group.add(stringLights);

  // 6. Moonlit Frozen Village Ice Pond & Arched Wooden Footbridge
  const pondGeo = trackGeo(new THREE.CircleGeometry(2.35, 32));
  pondGeo.rotateX(-Math.PI / 2);
  const pondMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#3b6696',
      emissive: '#173254',
      emissiveIntensity: 0.55,
      metalness: 0.88,
      roughness: 0.14,
    })
  );
  const pond = new THREE.Mesh(pondGeo, pondMat);
  pond.scale.set(1.35, 1, 0.85);
  pond.position.set(-4.6, -2.81, 4.9);
  pond.rotation.y = 0.45;
  group.add(pond);

  // Arched wooden footbridge spanning the frozen pond
  const bridgeCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-6.4, -2.76, 4.2),
    new THREE.Vector3(-4.6, -2.26, 4.9),
    new THREE.Vector3(-2.8, -2.76, 5.6),
  ]);
  const bridgeDeckGeo = trackGeo(new THREE.TubeGeometry(bridgeCurve, 20, 0.24, 6, false));
  const bridgeDeck = new THREE.Mesh(bridgeDeckGeo, woodMat);
  bridgeDeck.scale.set(1, 0.28, 1);
  group.add(bridgeDeck);

  // 7. 24 Snow-Dusted Alpine Village Spruce Trees framing the chalets & foothills
  const villagePineMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: '#114a2b',
      emissive: '#061c11',
      emissiveIntensity: 0.4,
      roughness: 0.85,
    })
  );
  const pineTier1Geo = trackGeo(new THREE.ConeGeometry(0.95, 1.8, 7));
  const pineTier2Geo = trackGeo(new THREE.ConeGeometry(0.72, 1.5, 7));
  const pineSnowCapGeo = trackGeo(new THREE.ConeGeometry(0.54, 1.15, 7));

  const VILLAGE_PINES = isMobile ? 16 : 24;
  for (let i = 0; i < VILLAGE_PINES; i++) {
    const ang = (i / VILLAGE_PINES) * Math.PI * 2 + 0.09;
    const dist = 13.8 + (i % 3) * 2.4 + Math.sin(i * 2.3) * 0.8;
    const sc = 0.8 + (i % 4) * 0.24;

    const pTree = new THREE.Group();
    const t1 = new THREE.Mesh(pineTier1Geo, villagePineMat);
    t1.position.y = 0.9;
    const t2 = new THREE.Mesh(pineTier2Geo, villagePineMat);
    t2.position.y = 1.85;
    const cap = new THREE.Mesh(pineSnowCapGeo, roofSnowMat);
    cap.position.y = 2.62;
    pTree.add(t1, t2, cap);

    pTree.position.set(Math.cos(ang) * dist, -2.86, Math.sin(ang) * dist);
    pTree.scale.setScalar(sc);
    group.add(pTree);
  }

  // Smooth reveal + curling chimney smoke animation
  const update = (elapsed, _dt, reveal) => {
    group.visible = reveal > 0.005;
    if (!group.visible) return;

    // Gently rise the alpine village out of the winter mist on reveal
    const ease = 1 - Math.pow(1 - Math.min(1, reveal), 3);
    group.position.y = THREE.MathUtils.lerp(-2.2, 0, ease);

    // Animate curling chimney smoke drifting upward into the starry sky
    const arr = smokeGeo.attributes.position.array;
    for (let i = 0; i < TOTAL_SMOKE; i++) {
      const cycle = (smokeSeed[i] + elapsed * 0.14) % 1.0;
      const ox = smokeOrigin[i * 3];
      const oy = smokeOrigin[i * 3 + 1];
      const oz = smokeOrigin[i * 3 + 2];
      arr[i * 3] = ox + Math.sin(elapsed * 0.9 + cycle * 6.0 + i) * (0.14 + cycle * 0.55);
      arr[i * 3 + 1] = oy + cycle * 2.85;
      arr[i * 3 + 2] = oz + Math.cos(elapsed * 0.75 + cycle * 5.0 + i) * (0.14 + cycle * 0.45);
    }
    smokeGeo.attributes.position.needsUpdate = true;

    // Gentle cozy flicker on lamp & window halos
    lampHaloMat.opacity = 0.28 + 0.08 * Math.sin(elapsed * 2.4);
    windowGlowHaloMat.opacity = 0.22 + 0.07 * Math.sin(elapsed * 1.9 + 1.1);
  };

  const dispose = () => {
    geos.forEach((g) => g.dispose());
    mats.forEach((m) => m.dispose());
  };

  return { group, update, dispose };
}

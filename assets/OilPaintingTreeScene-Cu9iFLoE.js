import{a as e,i as t,n,o as r,t as i}from"./index-BGWqwPog.js";import{C as a,D as o,F as s,L as c,M as l,N as u,O as ee,P as te,_ as ne,a as re,b as d,d as ie,f as ae,g as oe,h as se,j as ce,l as le,m as f,o as ue,p as de,u as fe,v as p,w as pe,x as me,y as m}from"./three-D_40uwIe.js";var h={name:`arrow-left`,size:24,node:[[`path`,{d:`m12 19-7-7 7-7`,key:`1l729n`}],[`path`,{d:`M19 12H5`,key:`x3x0zl`}]]};h.node;var g=e(h),_=r(),v=n(),y=[{id:`vangogh`,name:`梵高星夜 · Starry Night`,skyTop:`#0b1d45`,skyMid:`#193b78`,skyHorizon:`#2a5a96`,pineDark:`#0a3322`,pineMid:`#15693c`,pineLight:`#34a85c`,snowColor:`#eef4ff`,shadowTint:`#11254d`,gold:`#f5b82e`,crimson:`#d12c38`,cobalt:`#3b82f6`,bgHex:`#0a1938`},{id:`monet`,name:`莫奈雪霁 · Monet Winter`,skyTop:`#24345c`,skyMid:`#4c6594`,skyHorizon:`#9eb4d4`,pineDark:`#174036`,pineMid:`#2d7560`,pineLight:`#69b398`,snowColor:`#f7f5ff`,shadowTint:`#364470`,gold:`#f2c572`,crimson:`#d96b7c`,cobalt:`#7aa5e8`,bgHex:`#1f2e4f`},{id:`baroque`,name:`古典暖烛 · Classic Oil`,skyTop:`#140c08`,skyMid:`#2b1810`,skyHorizon:`#4a2b18`,pineDark:`#0a2915`,pineMid:`#18592b`,pineLight:`#3a8c47`,snowColor:`#f7eedc`,shadowTint:`#1f100a`,gold:`#f5b038`,crimson:`#b81d2a`,cobalt:`#d97706`,bgHex:`#120b07`}],he=`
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
`,ge=`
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
`,_e=`
  varying vec3 vDir;
  void main() {
    vDir = normalize(position);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`,ve=`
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
`;function b({open:e,onClose:n}){let r=(0,_.useRef)(null),[h,b]=(0,_.useState)(0),x=(0,_.useRef)(y[0]);if(x.current=y[h],(0,_.useEffect)(()=>{if(!e)return;let t=r.current;if(!t)return;let n=t.clientWidth||window.innerWidth,i=t.clientHeight||window.innerHeight,h=n/i<.85,g=new ce,_=x.current;g.background=new f(_.bgHex),g.fog=new ne(_.bgHex,.032);let v=h?13.8:10.6,y=new pe(h?46:40,n/i,.1,120);y.position.set(0,-.4,v+4.2);let b=new ue({antialias:!0,powerPreference:`high-performance`});b.setSize(n,i),b.setPixelRatio(Math.min(window.devicePixelRatio,2)),b.toneMapping=4,b.toneMappingExposure=1.08,t.appendChild(b.domElement);let S=new re(y,b.domElement);S.enableDamping=!0,S.dampingFactor=.05,S.enablePan=!1,S.autoRotate=!0,S.autoRotateSpeed=.5,S.minDistance=5.4,S.maxDistance=h?16:13.5,S.minPolarAngle=Math.PI*.18,S.maxPolarAngle=Math.PI*.51,S.target.set(0,.4,0);let ye=new u(55,48,32),C=new l({side:1,depthWrite:!1,vertexShader:_e,fragmentShader:ve,uniforms:{uSkyTop:{value:new f(_.skyTop)},uSkyMid:{value:new f(_.skyMid)},uSkyHorizon:{value:new f(_.skyHorizon)},uGold:{value:new f(_.gold)},uTime:{value:0}}}),be=new d(ye,C);g.add(be);let xe=new c(.55,.85,.65).normalize(),w=({dark:e,mid:t,light:n,snow:r=.45,brushScale:i=1})=>new l({vertexShader:he,fragmentShader:ge,uniforms:{uColorDark:{value:new f(e)},uColorMid:{value:new f(t)},uColorLight:{value:new f(n)},uSnowColor:{value:new f(_.snowColor)},uShadowTint:{value:new f(_.shadowTint)},uLightDir:{value:xe},uSnowAmount:{value:r},uBrushScale:{value:i},uTime:{value:0}}}),T=[ye],E=[C],D=new p;g.add(D);let O=new oe(.14,.42,2.2,18,6),k=w({dark:`#24130a`,mid:`#4f2c17`,light:`#7a4826`,snow:.08,brushScale:1.4});T.push(O),E.push(k);let A=new d(O,k);A.position.y=-2.1,D.add(A);let j=w({dark:_.pineDark,mid:_.pineMid,light:_.pineLight,snow:.62,brushScale:1.35});E.push(j);for(let e=0;e<9;e++){let t=e/8,n=.95+t*.72,r=.42+t**.88*2.38,i=2.75-t*4.55,a=new se(r,n,36,8,!1),o=a.attributes.position,s=7+Math.round(t*5);for(let t=0;t<o.count;t++){let r=o.getX(t),i=o.getY(t),a=o.getZ(t);if(Math.hypot(r,a)>.01){let c=Math.atan2(a,r),l=1-(i+n*.5)/n,u=1+(Math.sin(c*s+e*1.7)*.14+Math.cos(s*2*c-e)*.05)*l,ee=-Math.sin(c*s+e*1.7)*.12*l;o.setXYZ(t,r*u,i+ee,a*u)}}a.computeVertexNormals(),T.push(a);let c=new d(a,j);c.position.y=i,c.rotation.y=e*.9,D.add(c)}let M=[];for(let e=0;e<=120;e++){let t=e/120,n=t*Math.PI*2*5.2,r=.34+t**.88*2.48,i=2.9-t*5.05-Math.abs(Math.sin(n*2.5))*.08;M.push(new c(Math.cos(n)*r,i,Math.sin(n)*r))}let Se=new ie(M),N=new s(Se,180,.052,8,!1),P=w({dark:`#9c6211`,mid:_.gold,light:`#fff2b2`,snow:0,brushScale:1.8});T.push(N),E.push(P);let Ce=new d(N,P);D.add(Ce);let F=w({dark:`#6e0d18`,mid:_.crimson,light:`#ff8a95`,snow:0,brushScale:2.2}),I=w({dark:`#162f66`,mid:_.cobalt,light:`#93c5fd`,snow:0,brushScale:2.2});E.push(F,I);let L=new u(.135,18,16);T.push(L);let R=[F,P,I];for(let e=0;e<30;e++){let t=.14+e/30*.8,n=e*2.399963,r=.34+t**.88*2.42,i=2.85-t*4.95,a=new d(L,R[e%R.length]);a.position.set(Math.cos(n)*r,i,Math.sin(n)*r),a.scale.setScalar(.85+e%3*.16),D.add(a)}let z=new p;z.position.set(0,3.38,0);let B=new a(.28,0);T.push(B);let V=new d(B,P);V.scale.set(.5,1.85,.5);let H=new d(B,P);H.scale.set(1.7,.45,.45);let we=new d(B,P);we.scale.set(.45,.45,1.45),z.add(V,H,we);let Te=new te(.58,.025,8,48),U=new me({color:_.gold,transparent:!0,opacity:.55});T.push(Te),E.push(U);let W=new d(Te,U);z.add(W),D.add(z);let G=new ae(18,64);G.rotateX(-Math.PI/2);let K=G.attributes.position;for(let e=0;e<K.count;e++){let t=K.getX(e),n=K.getZ(e),r=Math.hypot(t,n),i=Math.sin(t*.45)*Math.cos(n*.45)*.35+Math.exp(-r*r*.14)*.22+Math.max(0,(r-6)*.12)*(.5+.5*Math.sin(Math.atan2(n,t)*3));K.setY(e,i)}G.computeVertexNormals();let q=w({dark:_.shadowTint,mid:`#b8cbe6`,light:_.snowColor,snow:.85,brushScale:.85});T.push(G),E.push(q);let Ee=new d(G,q);Ee.position.y=-2.85,g.add(Ee);let De=new se(.9,3.6,12,4);T.push(De);for(let e=0;e<12;e++){let t=e/12*Math.PI*2+.25,n=7.8+e%3*1.9,r=new d(De,j),i=.72+e%4*.2;r.scale.set(i,i*(.9+e%3*.18),i),r.position.set(Math.cos(t)*n,-1.25*i,Math.sin(t)*n),g.add(r)}let J=new Float32Array(2700),Y=new Float32Array(900);for(let e=0;e<900;e++)J[e*3]=(Math.random()-.5)*20,J[e*3+1]=Math.random()*12-3,J[e*3+2]=(Math.random()-.5)*20,Y[e]=.14+Math.random()*.24;let X=new fe;X.setAttribute(`position`,new le(J,3));let Z=new ee({color:_.snowColor,size:.12,transparent:!0,opacity:.82,depthWrite:!1});T.push(X),E.push(Z);let Oe=new o(X,Z);g.add(Oe);let ke=()=>{let e=t.clientWidth||window.innerWidth,n=t.clientHeight||window.innerHeight;y.aspect=e/n,y.updateProjectionMatrix(),b.setSize(e,n)};window.addEventListener(`resize`,ke);let Ae=_.id,je=!1,Q=0,Me=new de,$=()=>{let e=Math.min(Me.getDelta(),.05),t=Me.elapsedTime,n=x.current;if(!je){S.enabled=!1;let e=Math.min(1,t/2.4),n=1-(1-e)**3,r=(1-n)*Math.PI*.68,i=m.lerp(v+4.2,v,n),a=m.lerp(-.4,1.6,n)+Math.sin(n*Math.PI)*1.1;y.position.set(Math.sin(r)*i,a,Math.cos(r)*i),y.lookAt(0,m.lerp(1.4,.4,n),0),e>=1&&(je=!0,S.enabled=!0,S.target.set(0,.4,0))}n.id!==Ae&&(Ae=n.id,g.background.set(n.bgHex),g.fog.color.set(n.bgHex),C.uniforms.uSkyTop.value.set(n.skyTop),C.uniforms.uSkyMid.value.set(n.skyMid),C.uniforms.uSkyHorizon.value.set(n.skyHorizon),C.uniforms.uGold.value.set(n.gold),j.uniforms.uColorDark.value.set(n.pineDark),j.uniforms.uColorMid.value.set(n.pineMid),j.uniforms.uColorLight.value.set(n.pineLight),j.uniforms.uSnowColor.value.set(n.snowColor),j.uniforms.uShadowTint.value.set(n.shadowTint),P.uniforms.uColorMid.value.set(n.gold),F.uniforms.uColorMid.value.set(n.crimson),I.uniforms.uColorMid.value.set(n.cobalt),U.color.set(n.gold),q.uniforms.uColorDark.value.set(n.shadowTint),q.uniforms.uColorLight.value.set(n.snowColor),q.uniforms.uSnowColor.value.set(n.snowColor),Z.color.set(n.snowColor)),C.uniforms.uTime.value=t,z.rotation.y=t*.45,W.rotation.x=Math.sin(t*.6)*.35,W.rotation.y=t*.7;let r=X.attributes.position.array;for(let n=0;n<900;n++)r[n*3+1]-=Y[n]*e,r[n*3]+=Math.sin(t*.4+n)*.002,r[n*3+1]<-3&&(r[n*3+1]=9);X.attributes.position.needsUpdate=!0,S.update(),Oe.rotation.y=S.getAzimuthalAngle(),b.render(g,y),Q=requestAnimationFrame($)};return Q=requestAnimationFrame($),()=>{cancelAnimationFrame(Q),window.removeEventListener(`resize`,ke),S.dispose(),T.forEach(e=>e.dispose()),E.forEach(e=>e.dispose()),b.dispose(),b.domElement.parentNode===t&&t.removeChild(b.domElement)}},[e]),!e)return null;let S=y[h];return(0,v.jsxs)(`div`,{className:`fixed inset-0 z-50 h-[100dvh] w-screen bg-[#0a1938]`,children:[(0,v.jsx)(`div`,{ref:r,className:`h-full w-full`}),(0,v.jsxs)(`div`,{className:`pointer-events-none fixed inset-x-0 top-0 z-10 flex items-center justify-between px-4 py-4 sm:px-7 sm:py-6`,children:[(0,v.jsxs)(`button`,{type:`button`,onClick:()=>{i(2,.08),n?.()},className:`pointer-events-auto inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-[#0a1224]/70 px-4 py-2 text-xs font-medium text-white/95 shadow-xl backdrop-blur-xl transition hover:border-white/45 hover:bg-[#0a1224]/85`,children:[(0,v.jsx)(g,{size:14}),(0,v.jsx)(`span`,{children:`返回粒子圣诞树`})]}),(0,v.jsx)(`div`,{className:`pointer-events-auto flex items-center gap-2.5`,children:(0,v.jsxs)(`button`,{type:`button`,onClick:()=>{let e=(h+1)%y.length;b(e),i(e+4,.08)},className:`inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/25 bg-[#0a1224]/70 px-4 py-2 text-xs font-medium text-white/95 shadow-xl backdrop-blur-xl transition hover:border-white/45 hover:bg-[#0a1224]/85`,children:[(0,v.jsx)(t,{size:14,className:`text-amber-300`}),(0,v.jsxs)(`span`,{children:[`画风：`,S.name]})]})})]}),(0,v.jsxs)(`div`,{className:`pointer-events-none fixed bottom-5 left-5 z-10 rounded-2xl border border-white/15 bg-[#0a1224]/60 px-4 py-2.5 backdrop-blur-xl`,children:[(0,v.jsx)(`div`,{className:`font-mono text-[10px] tracking-[0.26em] text-amber-200/80 uppercase`,children:`3D IMPASTO OIL ON CANVAS`}),(0,v.jsx)(`div`,{className:`mt-0.5 text-xs text-white/85`,children:`3D 厚涂油画圣诞树 · 拖拽 360° 欣赏笔触光影`})]})]})}export{b as default};
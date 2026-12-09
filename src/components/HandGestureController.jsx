import { useEffect, useRef, useState } from 'react';
import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { Loader2, VideoOff, X } from 'lucide-react';

const HAND_CONNECTIONS = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20],
  [0, 17],
];

const FINGERTIPS = [4, 8, 12, 16, 20];

const GESTURE_GUIDE = [
  { key: 'move', tag: '01', label: '挥手 · 旋转视角' },
  { key: 'open', tag: '02', label: '张开 · 星云游动' },
  { key: 'fist', tag: '03', label: '握拳 · 聚拢成树' },
  { key: 'pinch', tag: '04', label: '捏合 · 缩放远近' },
  { key: 'point', tag: '05', label: '单指 · 点亮光波' },
  { key: 'victory', tag: '06', label: '比耶 · 切换主题' },
  { key: 'thumb', tag: '07', label: '点赞 · 烟花盛典' },
  { key: 'wave', tag: '08', label: '快挥 · 触发暴雪' },
  { key: 'name', tag: '09', label: '三指 · 粒子变名字' },
];

function dist2D(a, b) {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function classifyGesture(lm) {
  const wrist = lm[0];
  const palmSize = Math.max(0.05, dist2D(wrist, lm[9]));

  const isExtended = (tipIdx, pipIdx) =>
    dist2D(lm[tipIdx], wrist) > dist2D(lm[pipIdx], wrist) * 1.14;

  const thumbUp = dist2D(lm[4], lm[17]) > palmSize * 1.05 && lm[4].y < lm[2].y - 0.04;
  const indexUp = isExtended(8, 6);
  const middleUp = isExtended(12, 10);
  const ringUp = isExtended(16, 14);
  const pinkyUp = isExtended(20, 18);

  const pinchRatio = dist2D(lm[4], lm[8]) / palmSize;
  if (pinchRatio < 0.36 && !middleUp && !ringUp) {
    return { type: 'pinch', pinchRatio };
  }

  const extendedCount = [indexUp, middleUp, ringUp, pinkyUp].filter(Boolean).length;

  if (thumbUp && extendedCount === 0) return { type: 'thumb', pinchRatio };
  if (extendedCount >= 4) return { type: 'open', pinchRatio };
  if (extendedCount === 0) return { type: 'fist', pinchRatio };
  if (indexUp && !middleUp && !ringUp && !pinkyUp) return { type: 'point', pinchRatio };
  if (indexUp && middleUp && !ringUp && !pinkyUp) return { type: 'victory', pinchRatio };
  if ((indexUp && middleUp && ringUp && !pinkyUp) || (indexUp && !middleUp && !ringUp && pinkyUp)) {
    return { type: 'name', pinchRatio };
  }

  return { type: 'move', pinchRatio };
}

export default function HandGestureController({
  enabled,
  accentColor = '#f5c451',
  onClose,
  onGestureState,
  onDiscreteGesture,
}) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const [status, setStatus] = useState('loading');
  const [errorMsg, setErrorMsg] = useState('');
  const [gestureLabel, setGestureLabel] = useState('请将手掌置于镜头前（30~60cm）');
  const [activeType, setActiveType] = useState(null);

  const lastTriggerRef = useRef({ type: null, time: 0 });
  const callbacksRef = useRef({ onGestureState, onDiscreteGesture });
  callbacksRef.current = { onGestureState, onDiscreteGesture };

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    let stream = null;
    let handLandmarker = null;
    let raf = 0;

    const tipTrail = [];
    const waveTracker = { lastX: 0, lastDir: 0, flips: 0, windowStart: 0, cooldown: 0 };

    const init = async () => {
      try {
        setStatus('loading');
        setErrorMsg('');

        stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: 'user', width: 320, height: 240 },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          await video.play();
        }

        const vision = await FilesetResolver.forVisionTasks(
          'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision/wasm'
        );

        try {
          handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
              delegate: 'GPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
          });
        } catch {
          handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: {
              modelAssetPath:
                'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
              delegate: 'CPU',
            },
            runningMode: 'VIDEO',
            numHands: 1,
          });
        }

        if (cancelled) {
          handLandmarker.close();
          return;
        }

        setStatus('ready');

        let lastVideoTime = -1;
        const loop = () => {
          if (cancelled) return;
          const v = videoRef.current;
          const c = canvasRef.current;
          if (v && c && v.readyState >= 2) {
            if (v.currentTime !== lastVideoTime) {
              lastVideoTime = v.currentTime;
              const now = performance.now();
              const res = handLandmarker.detectForVideo(v, now);

              const ctx = c.getContext('2d');
              ctx.clearRect(0, 0, c.width, c.height);

              if (res.landmarks && res.landmarks.length > 0) {
                const lm = res.landmarks[0];

                // Index fingertip luminous motion trail
                const tipX = (1 - lm[8].x) * c.width;
                const tipY = lm[8].y * c.height;
                tipTrail.push({ x: tipX, y: tipY, life: 1 });
                if (tipTrail.length > 18) tipTrail.shift();

                for (let i = 0; i < tipTrail.length; i++) {
                  const pt = tipTrail[i];
                  pt.life -= 0.06;
                  if (pt.life > 0) {
                    ctx.fillStyle = accentColor;
                    ctx.globalAlpha = pt.life * 0.55;
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, 2.5 * pt.life, 0, Math.PI * 2);
                    ctx.fill();
                  }
                }
                ctx.globalAlpha = 1;

                // Draw mirrored hand skeleton
                ctx.strokeStyle = accentColor;
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                for (const [a, b] of HAND_CONNECTIONS) {
                  ctx.moveTo((1 - lm[a].x) * c.width, lm[a].y * c.height);
                  ctx.lineTo((1 - lm[b].x) * c.width, lm[b].y * c.height);
                }
                ctx.stroke();

                for (let i = 0; i < lm.length; i++) {
                  const isTip = FINGERTIPS.includes(i);
                  const lx = (1 - lm[i].x) * c.width;
                  const ly = lm[i].y * c.height;
                  if (isTip) {
                    ctx.fillStyle = accentColor;
                    ctx.globalAlpha = 0.35;
                    ctx.beginPath();
                    ctx.arc(lx, ly, 5.5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.globalAlpha = 1;
                  }
                  ctx.fillStyle = isTip ? '#ffffff' : 'rgba(255,255,255,0.85)';
                  ctx.beginPath();
                  ctx.arc(lx, ly, isTip ? 2.6 : 1.8, 0, Math.PI * 2);
                  ctx.fill();
                }

                const { type, pinchRatio } = classifyGesture(lm);
                const nx = (1 - lm[9].x) * 2 - 1;
                const ny = lm[9].y * 2 - 1;

                // Rapid horizontal wave detection -> Snowglobe Blizzard
                const dx = nx - waveTracker.lastX;
                let detectedType = type;
                if (Math.abs(dx) > 0.08 && waveTracker.lastX !== 0) {
                  const dir = Math.sign(dx);
                  if (dir !== waveTracker.lastDir) {
                    if (now - waveTracker.windowStart > 900) {
                      waveTracker.flips = 1;
                      waveTracker.windowStart = now;
                    } else {
                      waveTracker.flips += 1;
                    }
                    waveTracker.lastDir = dir;
                    if (waveTracker.flips >= 4 && now > waveTracker.cooldown) {
                      waveTracker.flips = 0;
                      waveTracker.cooldown = now + 3500;
                      detectedType = 'wave';
                      callbacksRef.current.onDiscreteGesture?.('wave');
                    }
                  }
                }
                waveTracker.lastX = nx;

                const matched = GESTURE_GUIDE.find((g) => g.key === detectedType);
                setActiveType(detectedType);
                setGestureLabel(matched ? matched.label : '隔空旋转');

                callbacksRef.current.onGestureState?.({
                  active: true,
                  x: nx,
                  y: ny,
                  pinchRatio,
                  type: detectedType,
                });

                // Discrete triggers with debounce cooldown
                if (
                  type === 'open' ||
                  type === 'fist' ||
                  type === 'point' ||
                  type === 'victory' ||
                  type === 'thumb' ||
                  type === 'name'
                ) {
                  const cooldown = type === 'open' || type === 'fist' || type === 'name' ? 700 : 1400;
                  if (
                    now - lastTriggerRef.current.time > cooldown ||
                    lastTriggerRef.current.type !== type
                  ) {
                    if (
                      type === 'open' ||
                      type === 'fist' ||
                      type === 'name' ||
                      now - lastTriggerRef.current.time > cooldown
                    ) {
                      lastTriggerRef.current = { type, time: now };
                      callbacksRef.current.onDiscreteGesture?.(type);
                    }
                  }
                }
              } else {
                setActiveType(null);
                setGestureLabel('未检测到手掌，请将手放入镜头中');
                callbacksRef.current.onGestureState?.({ active: false });
              }
            }
          }
          raf = requestAnimationFrame(loop);
        };
        raf = requestAnimationFrame(loop);
      } catch (err) {
        if (!cancelled) {
          setStatus('error');
          setErrorMsg(
            err?.name === 'NotAllowedError'
              ? '摄像头权限被拒绝，请在浏览器地址栏允许访问'
              : '未检测到可用摄像头或模型加载失败'
          );
        }
      }
    };

    init();

    return () => {
      cancelled = true;
      cancelAnimationFrame(raf);
      callbacksRef.current.onGestureState?.({ active: false });
      if (handLandmarker) handLandmarker.close();
      if (stream) stream.getTracks().forEach((t) => t.stop());
    };
  }, [enabled, accentColor]);

  if (!enabled) return null;

  return (
    <div
      className="fixed bottom-24 right-3 z-40 w-56 overflow-hidden rounded-2xl border border-white/20 shadow-2xl sm:right-5 sm:w-68"
      style={{
        background:
          'linear-gradient(135deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 100%)',
        backdropFilter: 'blur(26px) saturate(180%)',
        boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.35), 0 20px 50px rgba(0,0,0,0.55)',
      }}
    >
      <div className="flex items-center justify-between border-b border-white/12 px-3 py-1.5 text-[10px] font-mono text-white/80">
        <span className="flex items-center gap-1.5">
          <span
            className="h-1.5 w-1.5 rounded-full"
            style={{
              backgroundColor: status === 'ready' ? '#34d399' : accentColor,
            }}
          />
          HAND GESTURE GUIDE
        </span>
        <button
          type="button"
          onClick={onClose}
          className="cursor-pointer rounded p-0.5 text-white/60 transition hover:bg-white/15 hover:text-white"
        >
          <X size={12} />
        </button>
      </div>

      <div className="relative h-36 w-full bg-black/55">
        <video
          ref={videoRef}
          playsInline
          muted
          className="h-full w-full -scale-x-100 object-cover opacity-55"
        />
        <canvas
          ref={canvasRef}
          width={272}
          height={144}
          className="pointer-events-none absolute inset-0 h-full w-full"
        />

        {status === 'loading' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/70 text-[11px] text-white/80">
            <Loader2 size={18} className="animate-spin" style={{ color: accentColor }} />
            <span>正在加载手势识别模型...</span>
          </div>
        )}

        {status === 'error' && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-black/80 px-3 text-center text-[11px] text-rose-300">
            <VideoOff size={18} />
            <span>{errorMsg}</span>
          </div>
        )}
      </div>

      <div className="border-t border-white/12 px-3 py-1.5 text-[11px] font-medium text-white/95">
        {gestureLabel}
      </div>

      <div className="grid grid-cols-2 gap-1 border-t border-white/10 bg-black/20 p-2">
        {GESTURE_GUIDE.map((item) => {
          const isCurrent = activeType === item.key;
          return (
            <div
              key={item.key}
              className="flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[10px] transition-colors"
              style={{
                borderColor: isCurrent ? accentColor : 'rgba(255,255,255,0.08)',
                backgroundColor: isCurrent ? `${accentColor}26` : 'rgba(255,255,255,0.03)',
                color: isCurrent ? '#ffffff' : 'rgba(255,255,255,0.7)',
              }}
            >
              <span className="font-mono text-[9px] opacity-55">{item.tag}</span>
              <span className="truncate">{item.label}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}

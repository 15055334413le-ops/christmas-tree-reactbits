import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  Camera,
  Eye,
  EyeOff,
  Film,
  Hand,
  Heart,
  Layers,
  Mic,
  Music,
  Palette,
  RotateCcw,
  Send,
  Share2,
  SkipForward,
  Sparkles,
  TreePine,
  Wand2,
  X,
} from 'lucide-react';
import ClickSpark from './components/ClickSpark';
import Dock from './components/Dock';
import FestiveCornerGarland from './components/FestiveCornerGarland';
import FoggedWindowScene from './components/FoggedWindowScene';
import InteractiveStoryIntro from './components/InteractiveStoryIntro';
import PlayfulChristmasNote from './components/PlayfulChristmasNote';
import StarBorder from './components/StarBorder';
import ThreeChristmasTree from './components/ThreeChristmasTree';
import WinterSkyShader from './components/WinterSkyShader';

const HandGestureController = lazy(() => import('./components/HandGestureController'));
const OilPaintingTreeScene = lazy(() => import('./components/OilPaintingTreeScene'));
import { INITIAL_WISHES, THEMES } from './themes';
import {
  CAROLS,
  MicAudioAnalyzer,
  MusicBoxPlayer,
  playChime,
  playStarBurst,
} from './utils/soundEngine';

const THEME_KEYS = Object.keys(THEMES);
const BG_STYLES = [
  { id: 'aurora', label: '极光流萤 Aurora' },
  { id: 'prism', label: '水晶棱镜 Prism' },
  { id: 'cosmos', label: '深空星轨 Cosmos' },
];
const XMAS_QUOTES = [
  '愿圣诞的星光照亮你的整个冬夜',
  '平安喜乐，万事胜意',
  '铃声响起，好运正悄悄降临',
  'May your days be merry and bright',
];
const STORAGE_KEY = 'noel_wishes_2026_v1';

export default function App() {
  const urlParams = useMemo(() => {
    if (typeof window === 'undefined') return {};
    const sp = new URLSearchParams(window.location.search);
    return {
      to: sp.get('to') || '',
      from: sp.get('from') || '我',
      msg: sp.get('msg') || '',
      theme: sp.get('theme') || '',
      bg: sp.get('bg') || '',
    };
  }, []);

  const [herName, setHerName] = useState(urlParams.to || '');
  const [noteOpen, setNoteOpen] = useState(false);
  const [noteShownOnce, setNoteShownOnce] = useState(false);
  const [wideShotSignal, setWideShotSignal] = useState(0);

  const [themeKey, setThemeKey] = useState(() =>
    urlParams.theme && THEMES[urlParams.theme] ? urlParams.theme : 'champagne'
  );
  const [bgStyleIdx, setBgStyleIdx] = useState(() => {
    const idx = BG_STYLES.findIndex((b) => b.id === urlParams.bg);
    return idx >= 0 ? idx : 0;
  });
  const [mode, setMode] = useState('tree'); // 'tree' | 'galaxy'
  const [wishes, setWishes] = useState(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return INITIAL_WISHES;
  });
  const [wishInput, setWishInput] = useState('');
  const [wishColorIdx, setWishColorIdx] = useState(0);
  const [isWishOpen, setIsWishOpen] = useState(false);
  const [wishDrawerOpen, setWishDrawerOpen] = useState(false);
  const [focusWishId, setFocusWishId] = useState(null);
  const [focusMode, setFocusMode] = useState(false);
  const [cinemaMode, setCinemaMode] = useState(false);
  const [oilTreeOpen, setOilTreeOpen] = useState(false);

  const [burstSignal, setBurstSignal] = useState(0);
  const [beatPulse, setBeatPulse] = useState(0);
  const [isMusicPlaying, setIsMusicPlaying] = useState(false);
  const [carolIdx, setCarolIdx] = useState(0);
  const [micActive, setMicActive] = useState(false);
  const [goldSnow, setGoldSnow] = useState(false);
  const [gestureEnabled, setGestureEnabled] = useState(false);
  const [handOrb, setHandOrb] = useState(null); // { x, y, type }
  const [snowTrigger, setSnowTrigger] = useState(0);
  const [introKey, setIntroKey] = useState(0);
  const [prologueActive, setPrologueActive] = useState(true);
  const [windowFogActive, setWindowFogActive] = useState(false);
  const [hudVisible, setHudVisible] = useState(false);
  const [toast, setToast] = useState(null);

  const theme = THEMES[themeKey];
  const musicRef = useRef(null);
  const micRef = useRef(null);
  const audioEnergyRef = useRef(null);
  const treeCanvasRef = useRef(null);
  const gestureRef = useRef({ active: false, x: 0, y: 0, pinchRatio: 1, type: 'move' });

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(wishes));
    } catch {
      // ignore storage errors
    }
  }, [wishes]);

  const daysToXmas = useMemo(() => {
    const now = new Date();
    const xmas = new Date(now.getFullYear(), 11, 25);
    if (now > xmas) xmas.setFullYear(now.getFullYear() + 1);
    return Math.ceil((xmas - now) / (1000 * 60 * 60 * 24));
  }, []);

  useEffect(() => {
    musicRef.current = new MusicBoxPlayer(() => {
      setBeatPulse((p) => p + 1);
    });
    micRef.current = new MicAudioAnalyzer();
    audioEnergyRef.current = () => (micRef.current?.active ? micRef.current.getEnergy() : 0);
    return () => {
      musicRef.current?.stop();
      micRef.current?.stop();
    };
  }, []);

  const toggleMic = async () => {
    if (!micRef.current) return;
    if (micActive) {
      micRef.current.stop();
      setMicActive(false);
      setToast('麦克风声浪律动已关闭');
    } else {
      try {
        await micRef.current.start();
        setMicActive(true);
        setToast('声浪律动已开启：播放音乐或拍手试试');
      } catch {
        setToast('未检测到麦克风或权限被拒绝');
      }
    }
  };

  const copyShareGiftLink = async () => {
    const customMsg = wishInput.trim() || '愿这棵圣诞树点亮你的冬夜';
    const params = new URLSearchParams({
      to: 'You',
      msg: customMsg,
      theme: themeKey,
      bg: BG_STYLES[bgStyleIdx].id,
    });
    const url = `${window.location.origin}${window.location.pathname}?${params.toString()}`;
    try {
      await navigator.clipboard.writeText(url);
      playStarBurst();
      setToast('专属圣诞信物链接已复制，发给 TA 即可查看');
    } catch {
      setToast(`信物链接已生成：${url}`);
    }
  };

  const handleGiftUnlocked = (giftIdx, giftData) => {
    if (giftIdx === 0) {
      setGoldSnow((g) => !g);
      setToast(`盲盒彩蛋：${!goldSnow ? '金色星雪模式已开启' : '已恢复银白雪花'}`);
    } else if (giftIdx === 1) {
      setSnowTrigger((s) => s + 1);
      setToast('盲盒彩蛋：冬夜暴雪降临');
    } else if (giftIdx === 2) {
      playStarBurst();
      setBurstSignal((s) => s + 1);
      setToast('盲盒彩蛋：星光礼赞烟花');
    } else if (giftIdx === 3) {
      nextCarol();
    } else {
      setToast(giftData?.label || 'Merry Christmas');
    }
  };

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  const toggleMusic = () => {
    if (!musicRef.current) return;
    if (isMusicPlaying) {
      musicRef.current.stop();
      setIsMusicPlaying(false);
      setToast('音乐盒已暂停');
    } else {
      musicRef.current.setTrack(carolIdx);
      musicRef.current.start();
      setIsMusicPlaying(true);
      setToast(`正在演奏 · ${CAROLS[carolIdx].name}`);
    }
  };

  const nextCarol = () => {
    const next = (carolIdx + 1) % CAROLS.length;
    setCarolIdx(next);
    musicRef.current?.setTrack(next);
    if (!isMusicPlaying) {
      musicRef.current?.start();
      setIsMusicPlaying(true);
    }
    setToast(`切换曲目 · ${CAROLS[next].name}`);
  };

  const triggerIgnite = () => {
    playStarBurst();
    setBurstSignal((s) => s + 1);
    setToast('星光礼赞已点亮');
  };

  const cycleTheme = () => {
    const idx = THEME_KEYS.indexOf(themeKey);
    const nextKey = THEME_KEYS[(idx + 1) % THEME_KEYS.length];
    setThemeKey(nextKey);
    playChime(idx + 2, 0.1);
    setToast(`${THEMES[nextKey].name} · ${THEMES[nextKey].en}`);
  };

  const handleAddWish = (e) => {
    e.preventDefault();
    const trimmed = wishInput.trim();
    if (!trimmed) return;
    const col = theme.ornamentColors[wishColorIdx % theme.ornamentColors.length];
    const newId = `wish-${Date.now()}`;
    setWishes((prev) => [
      ...prev,
      { id: newId, text: trimmed, author: 'You', color: col },
    ]);
    setWishInput('');
    setIsWishOpen(false);
    playStarBurst();
    setBurstSignal((s) => s + 1);
    setFocusWishId(newId);
    setToast('心愿星辰已挂上树梢');
  };

  const exportChristmasCard = () => {
    const treeCanvas = treeCanvasRef.current;
    if (!treeCanvas) return;

    const out = document.createElement('canvas');
    const w = window.innerWidth;
    const h = window.innerHeight;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    out.width = w * dpr;
    out.height = h * dpr;
    const ctx = out.getContext('2d');
    ctx.scale(dpr, dpr);

    // Draw all background canvases + 3D tree canvas
    const bgCanvases = document.querySelectorAll('canvas');
    bgCanvases.forEach((c) => {
      if (c !== treeCanvas && c.width > 0 && c.height > 0) {
        try {
          ctx.drawImage(c, 0, 0, w, h);
        } catch {
          // ignore tainted canvas if any
        }
      }
    });

    ctx.save();
    ctx.globalCompositeOperation = 'screen';
    ctx.drawImage(treeCanvas, 0, 0, w, h);
    ctx.restore();

    // Editorial holiday card typography watermark
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)';
    ctx.font = 'italic 36px Georgia, serif';
    ctx.fillText(herName ? `Merry Christmas, ${herName}` : 'Merry Christmas', 42, 64);
    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    ctx.font = '11px monospace';
    ctx.fillText(`THE WINTER SOLSTICE TREE · ${new Date().getFullYear()}`, 42, 86);

    const link = document.createElement('a');
    link.download = `merry-christmas-${new Date().getFullYear()}.png`;
    link.href = out.toDataURL('image/png');
    link.click();
    playChime(5, 0.12);
    setToast('圣诞贺卡已保存为高清 PNG');
  };

  const dockItems = useMemo(
    () => [
      {
        id: 'mode',
        label: mode === 'tree' ? '星云形态 Nebula' : '圣诞树形态 Tree',
        icon: mode === 'tree' ? <Sparkles size={18} /> : <TreePine size={18} />,
        active: mode === 'galaxy',
        activeColor: theme.accent,
        onClick: () => {
          setMode((m) => (m === 'tree' ? 'galaxy' : 'tree'));
          playChime(2, 0.09);
        },
      },
      {
        id: 'cinema',
        label: cinemaMode ? '退出电影运镜' : '好莱坞电影运镜',
        icon: <Film size={18} />,
        active: cinemaMode,
        activeColor: theme.accent,
        onClick: () => {
          setCinemaMode((c) => {
            const next = !c;
            setToast(next ? '好莱坞导演运镜已开启 · 2.39:1 宽银幕' : '已切回自由交互视角');
            return next;
          });
          playChime(6, 0.09);
        },
      },
      {
        id: 'oilTree',
        label: '3D 油画圣诞树',
        icon: <Brush size={18} />,
        active: oilTreeOpen,
        activeColor: '#f5b82e',
        onClick: () => {
          setOilTreeOpen(true);
          playChime(5, 0.1);
        },
      },
      {
        id: 'theme',
        label: `氛围 · ${theme.name}`,
        icon: <Palette size={18} />,
        active: false,
        onClick: cycleTheme,
      },
      {
        id: 'bgStyle',
        label: `背景 · ${BG_STYLES[bgStyleIdx].label}`,
        icon: <Layers size={18} />,
        active: false,
        onClick: () => {
          const next = (bgStyleIdx + 1) % BG_STYLES.length;
          setBgStyleIdx(next);
          playChime(next + 4, 0.08);
          setToast(`背景款式：${BG_STYLES[next].label}`);
        },
      },
      {
        id: 'music',
        label: isMusicPlaying ? `暂停 · ${CAROLS[carolIdx].name}` : `八音盒 · ${CAROLS[carolIdx].name}`,
        icon: <Music size={18} />,
        active: isMusicPlaying,
        activeColor: theme.accent,
        onClick: toggleMusic,
      },
      {
        id: 'mic',
        label: micActive ? '关闭声浪律动' : '声浪律动模式',
        icon: <Mic size={18} />,
        active: micActive,
        activeColor: theme.accent,
        onClick: toggleMic,
      },
      {
        id: 'wish',
        label: '挂上许愿星',
        icon: <Send size={18} />,
        active: isWishOpen,
        activeColor: theme.accent,
        onClick: () => setIsWishOpen((o) => !o),
      },
      {
        id: 'ignite',
        label: '点亮光波',
        icon: <Wand2 size={18} />,
        active: false,
        onClick: triggerIgnite,
      },
      {
        id: 'card',
        label: '导出圣诞贺卡',
        icon: <Camera size={18} />,
        active: false,
        onClick: exportChristmasCard,
      },
      {
        id: 'share',
        label: '分享圣诞信物链接',
        icon: <Share2 size={18} />,
        active: false,
        onClick: copyShareGiftLink,
      },
      {
        id: 'focus',
        label: '纯净观赏模式',
        icon: <EyeOff size={18} />,
        active: false,
        onClick: () => {
          setFocusMode(true);
          setIsWishOpen(false);
          setWishDrawerOpen(false);
        },
      },
      {
        id: 'gesture',
        label: gestureEnabled ? '关闭手势控制' : '摄像头手势控制',
        icon: <Hand size={18} />,
        active: gestureEnabled,
        activeColor: theme.accent,
        onClick: () => setGestureEnabled((g) => !g),
      },
      {
        id: 'note',
        label: '圣诞小纸条',
        icon: <Heart size={18} />,
        active: noteOpen,
        activeColor: '#fb7185',
        onClick: () => setNoteOpen((o) => !o),
      },
      {
        id: 'replay',
        label: '重播开场动画',
        icon: <RotateCcw size={17} />,
        active: false,
        onClick: () => {
          setMode('tree');
          setCinemaMode(false);
          setNoteOpen(false);
          setNoteShownOnce(false);
          setHudVisible(false);
          setWindowFogActive(false);
          setPrologueActive(true);
          setIntroKey((k) => k + 1);
        },
      },
    ],
    [mode, cinemaMode, oilTreeOpen, theme, bgStyleIdx, isMusicPlaying, carolIdx, micActive, isWishOpen, gestureEnabled, noteOpen]
  );

  return (
    <ClickSpark sparkColor={theme.accent} sparkRadius={24} sparkCount={8} sparkSize={9}>
      <div
        className="relative h-[100dvh] w-screen overflow-hidden transition-colors duration-700"
        style={{ backgroundColor: theme.bgHex }}
      >
        {/* Dual-Layer Interactive Background (Aurora / Prism / Cosmos + Bokeh + Stars + Meteors) */}
        <WinterSkyShader
          bgStyle={BG_STYLES[bgStyleIdx].id}
          auroraColor={theme.auroraStops[0]}
          secondaryColor={theme.auroraStops[1]}
          accentColor={theme.goldLight}
          bgHex={theme.bgHex}
          speed={isMusicPlaying ? 0.58 : 0.42}
        />

        {/* Part 1 & 2: Interactive Name Shatter + Gendered Doodles + Envelope Exit */}
        <InteractiveStoryIntro
          triggerKey={introKey}
          accentColor={theme.accent}
          initialName={urlParams.to}
          senderName={urlParams.from}
          giftMsg={urlParams.msg}
          onComplete={(enteredName) => {
            setHerName(enteredName);
            setPrologueActive(false);
            setWindowFogActive(true);
          }}
        />

        {/* Part 3: Steamy Glass Window gently overlaying the glowing 3D tree & wiping out "To {herName}" */}
        <FoggedWindowScene
          active={windowFogActive}
          herName={herName}
          onComplete={() => {
            setWindowFogActive(false);
            setHudVisible(true);
            if (!isMusicPlaying && musicRef.current) {
              musicRef.current.setTrack(carolIdx);
              musicRef.current.start();
              setIsMusicPlaying(true);
            }
            if (herName) {
              setToast(`${herName}，圣诞快乐，这棵树是为你点亮的`);
            }
            if (!noteShownOnce) {
              setNoteShownOnce(true);
              setTimeout(() => setNoteOpen(true), 3200);
            }
          }}
        />

        {/* Part 4: Fullscreen 3D WebGL HDR Christmas Tree (true NormalBlending evergreen depth over aurora sky) */}
        <div className="relative z-10 h-full w-full">
          <ThreeChristmasTree
            theme={theme}
            mode={mode}
            herName={herName}
            wishes={wishes}
            burstSignal={burstSignal}
            beatPulse={beatPulse}
            introSignal={introKey}
            introPaused={prologueActive}
            focusWishId={focusWishId}
            snowTrigger={snowTrigger}
            goldSnow={goldSnow}
            cinemaMode={cinemaMode}
            wideShotSignal={wideShotSignal}
            audioEnergyRef={audioEnergyRef}
            gestureRef={gestureRef}
            onIntroComplete={() => {
              if (!windowFogActive) {
                setHudVisible(true);
              }
            }}
            onSelectWish={(orn) => setToast(`${orn.label}`)}
            onGiftUnlocked={handleGiftUnlocked}
            onSnowShake={() => setToast('摇晃雪球 · 暴雪漫天模式已触发')}
            onCelebration={() => {
              setBurstSignal((s) => s + 1);
              setToast('北极星盛典 · 圣诞烟花齐放');
            }}
            onRegisterCanvas={(el) => {
              treeCanvasRef.current = el;
            }}
          />
        </div>

        {/* Act 3: Playful Interactive Christmas Note with Runaway Button */}
        {/* Hollywood 2.39:1 Anamorphic Cinema Letterbox Bars (glides smoothly in during Cinema Cut) */}
        <div
          aria-hidden
          className="pointer-events-none fixed inset-x-0 top-0 z-35 flex h-[7.5vh] items-center justify-between bg-black/92 px-6 transition-transform duration-1000 ease-out"
          style={{ transform: cinemaMode ? 'translateY(0)' : 'translateY(-100%)' }}
        >
          <span className="font-mono text-[10px] tracking-[0.28em] text-white/50">
            ANAMORPHIC 2.39:1 · DIRECTOR CAM
          </span>
          <span className="font-mono text-[10px] tracking-[0.22em] text-amber-200/60">
            65MM OPTICS · LIVE
          </span>
        </div>
        <div
          aria-hidden
          className="pointer-events-none fixed inset-x-0 bottom-0 z-35 h-[7.5vh] bg-black/92 transition-transform duration-1000 ease-out"
          style={{ transform: cinemaMode ? 'translateY(0)' : 'translateY(100%)' }}
        />

        {/* Standalone 3D Impasto Oil-Painting Christmas Tree Gallery (lazy-loaded on demand) */}
        {oilTreeOpen && (
          <Suspense fallback={null}>
            <OilPaintingTreeScene open={oilTreeOpen} onClose={() => setOilTreeOpen(false)} />
          </Suspense>
        )}

        <PlayfulChristmasNote
          open={noteOpen && !focusMode}
          herName={herName || '你'}
          accentColor={theme.accent}
          onClose={() => setNoteOpen(false)}
          onAccept={() => {
            setNoteOpen(false);
            setMode('tree');
            setWideShotSignal((s) => s + 1);
            playStarBurst();
            setBurstSignal((s) => s + 1);
            const loveId = `love-${Date.now()}`;
            setWishes((prev) => [
              ...prev,
              {
                id: loveId,
                text: `${herName || '你'} & ${urlParams.from} · 一起看雪`,
                author: urlParams.from,
                color: '#fb7185',
              },
            ]);
            setToast(`${herName || '你'}，约定好了一起看雪`);
          }}
        />

        {/* Corner Draped Fairy-Light Garland */}
        {hudVisible && !focusMode && (
          <FestiveCornerGarland accentColor={theme.goldLight} beatPulse={beatPulse} />
        )}

        {/* Restore HUD button in Pure Focus / Wallpaper Mode */}
        {focusMode && (
          <button
            type="button"
            onClick={() => setFocusMode(false)}
            className="fixed right-6 top-6 z-40 flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1.5 text-[11px] font-mono text-white/70 opacity-45 backdrop-blur-xl transition hover:opacity-100"
          >
            <Eye size={13} />
            <span>退出纯净模式</span>
          </button>
        )}

        {/* Top Floating Pills (header title text removed for a cleaner stage) */}
        {!focusMode && (
          <div
            className="pointer-events-none fixed inset-x-0 top-0 z-30 flex items-start justify-between px-7 pt-6 transition-all duration-1000 md:px-10 md:pt-8"
            style={{
              opacity: hudVisible ? 1 : 0,
              transform: hudVisible ? 'translateY(0px)' : 'translateY(-14px)',
            }}
          >
            <div className="pointer-events-auto flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => {
                  setOilTreeOpen(true);
                  playChime(5, 0.1);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-amber-300/35 bg-[#0b1020]/65 px-3.5 py-1.5 text-xs font-medium text-amber-100 shadow-lg backdrop-blur-xl transition hover:border-amber-200/65 hover:bg-[#0b1020]/85"
                style={{ boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.28), 0 8px 24px rgba(0,0,0,0.45)' }}
              >
                <Brush size={13} className="text-amber-300" />
                <span>3D 油画圣诞树</span>
              </button>

              {isMusicPlaying && (
                <button
                  type="button"
                  onClick={nextCarol}
                  className="inline-flex cursor-pointer items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-[10px] font-mono text-white/90 backdrop-blur-xl transition hover:bg-white/20"
                >
                  <Music size={11} style={{ color: theme.accent }} />
                  <span>{CAROLS[carolIdx].name}</span>
                  <SkipForward size={11} className="opacity-70" />
                </button>
              )}
            </div>

            <div className="pointer-events-auto flex flex-col items-end gap-1.5 text-right text-[11px] font-mono tracking-widest text-white/60">
              <button
                type="button"
                onClick={() => {
                  const q = XMAS_QUOTES[Math.floor(Math.random() * XMAS_QUOTES.length)];
                  playChime(Math.floor(Math.random() * 7), 0.11);
                  setToast(q);
                }}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full px-2.5 py-0.5 transition hover:bg-white/10 hover:text-white"
              >
                <TreePine size={11} style={{ color: theme.accent }} />
                <span>{daysToXmas === 0 ? 'MERRY XMAS' : `${daysToXmas}D TO XMAS`}</span>
              </button>
              <button
                type="button"
                onClick={() => setWishDrawerOpen((o) => !o)}
                className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-white/15 bg-white/10 px-3 py-1 text-[10px] text-white/85 backdrop-blur-xl transition hover:border-white/30 hover:bg-white/20"
              >
                <Sparkles size={11} style={{ color: theme.accent }} />
                <span>{wishes.length} WISHES · 星图</span>
              </button>
            </div>
          </div>
        )}

        {/* Liquid Glass Wish Constellation Drawer */}
        {wishDrawerOpen && !focusMode && (
          <aside
            className="fixed right-4 top-24 z-40 w-[calc(100vw-2rem)] max-w-xs overflow-hidden rounded-2xl border border-white/20 p-4 shadow-2xl sm:right-6 sm:top-28 sm:w-72"
            style={{
              background:
                'linear-gradient(135deg, rgba(255,255,255,0.14) 0%, rgba(255,255,255,0.04) 100%)',
              backdropFilter: 'blur(28px) saturate(180%)',
              boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.38), 0 24px 60px rgba(0,0,0,0.55)',
            }}
          >
            <div className="flex items-center justify-between border-b border-white/12 pb-2.5">
              <div>
                <div className="text-[10px] font-mono tracking-widest text-white/55 uppercase">
                  Wish Constellation
                </div>
                <div className="text-sm font-medium text-white">树梢心愿星图</div>
              </div>
              <button
                type="button"
                onClick={() => setWishDrawerOpen(false)}
                className="cursor-pointer rounded-full p-1 text-white/60 transition hover:bg-white/15 hover:text-white"
              >
                <X size={14} />
              </button>
            </div>

            <div className="custom-scroll mt-3 max-h-64 space-y-2 overflow-y-auto pr-1">
              {[...wishes].reverse().map((w, idx) => (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => {
                    setFocusWishId(`${w.id}?t=${Date.now()}`);
                    // Pass clean id for lookup
                    setFocusWishId(w.id);
                    playChime(idx, 0.12);
                    setToast(`聚焦心愿：${w.text}`);
                  }}
                  className="flex w-full cursor-pointer items-center gap-2.5 rounded-xl border border-white/10 bg-white/5 px-3 py-2 text-left text-xs transition hover:border-white/25 hover:bg-white/15"
                >
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: w.color, boxShadow: `0 0 10px ${w.color}` }}
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium text-white/95">{w.text}</div>
                    <div className="text-[10px] text-white/45">— {w.author}</div>
                  </div>
                </button>
              ))}
            </div>
          </aside>
        )}

        {/* Subtle Whisper Toast */}
        {toast && (
          <div className="pointer-events-none fixed left-1/2 top-24 z-40 -translate-x-1/2">
            <div
              className="rounded-full border border-white/20 px-4 py-1.5 text-xs tracking-wide text-white shadow-2xl"
              style={{
                background:
                  'linear-gradient(135deg, rgba(255,255,255,0.16), rgba(255,255,255,0.06))',
                backdropFilter: 'blur(24px) saturate(180%)',
                boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.35)',
              }}
            >
              {toast}
            </div>
          </div>
        )}

        {/* Command-Palette Style Wish Input Modal with Christmas Charm Picker */}
        {isWishOpen && !focusMode && (
          <div className="fixed inset-x-0 bottom-24 z-40 flex justify-center px-4">
            <form
              onSubmit={handleAddWish}
              className="flex w-full max-w-lg items-center gap-2 rounded-2xl border border-white/20 p-2 shadow-2xl"
              style={{
                background:
                  'linear-gradient(135deg, rgba(255,255,255,0.15), rgba(255,255,255,0.05))',
                backdropFilter: 'blur(28px) saturate(180%)',
                boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.38), 0 20px 50px rgba(0,0,0,0.55)',
              }}
            >
              <div className="flex items-center gap-1.5 pl-2">
                {theme.ornamentColors.map((col, idx) => (
                  <button
                    key={col}
                    type="button"
                    onClick={() => setWishColorIdx(idx)}
                    aria-label={`选择心愿色 ${idx + 1}`}
                    className="h-4 w-4 cursor-pointer rounded-full border transition-transform hover:scale-110"
                    style={{
                      backgroundColor: col,
                      borderColor: wishColorIdx === idx ? '#ffffff' : 'transparent',
                      boxShadow: wishColorIdx === idx ? `0 0 8px ${col}` : 'none',
                    }}
                  />
                ))}
              </div>
              <input
                type="text"
                autoFocus
                maxLength={48}
                value={wishInput}
                onChange={(e) => setWishInput(e.target.value)}
                placeholder="写下一句心愿，化作树梢星辰..."
                className="flex-1 bg-transparent px-2 py-1.5 text-base text-white placeholder-white/45 outline-none sm:text-xs"
              />
              <StarBorder type="submit" color={theme.accent} speed="3.5s">
                <span>挂上树梢</span>
              </StarBorder>
              <button
                type="button"
                onClick={() => setIsWishOpen(false)}
                className="cursor-pointer rounded-full p-1.5 text-white/60 transition hover:bg-white/15 hover:text-white"
              >
                <X size={14} />
              </button>
            </form>
          </div>
        )}

        {/* Magic Hand Energy Orb projected on screen when camera tracks hand */}
        {gestureEnabled && handOrb && (
          <div
            className="pointer-events-none fixed z-30 -translate-x-1/2 -translate-y-1/2 rounded-full transition-transform duration-75"
            style={{
              left: `${((handOrb.x + 1) * 0.5) * 100}%`,
              top: `${((handOrb.y + 1) * 0.5) * 100}%`,
              width: handOrb.type === 'open' ? '56px' : handOrb.type === 'fist' ? '22px' : '34px',
              height: handOrb.type === 'open' ? '56px' : handOrb.type === 'fist' ? '22px' : '34px',
              background: `radial-gradient(circle, #ffffff 0%, ${theme.accent}88 35%, transparent 72%)`,
              boxShadow: `0 0 28px ${theme.accent}`,
            }}
          />
        )}

        {/* Webcam Hand Gesture Controller (lazy-loaded on demand) */}
        {gestureEnabled && !focusMode && (
          <Suspense fallback={null}>
            <HandGestureController
              enabled
              accentColor={theme.accent}
              onClose={() => {
                setGestureEnabled(false);
                setHandOrb(null);
              }}
              onGestureState={(state) => {
                gestureRef.current = state;
                if (state.active) {
                  setHandOrb({ x: state.x, y: state.y, type: state.type });
                } else {
                  setHandOrb(null);
                }
              }}
              onDiscreteGesture={(type) => {
                if (type === 'open') {
                  setMode('galaxy');
                  setToast('星云散开 · 自由游动');
                } else if (type === 'fist') {
                  setMode('tree');
                  setToast('聚拢成树');
                } else if (type === 'point') {
                  triggerIgnite();
                } else if (type === 'victory') {
                  cycleTheme();
                } else if (type === 'thumb') {
                  playStarBurst();
                  setBurstSignal((s) => s + 1);
                  setToast('点赞盛典 · 金色礼赞点亮');
                } else if (type === 'wave') {
                  playChime(6, 0.12);
                  setSnowTrigger((s) => s + 1);
                  setToast('隔空挥手 · 暴雪漫天已触发');
                } else if (type === 'name') {
                  setMode('name');
                  playStarBurst();
                  setToast(`三指凝字 · ${herName || 'Merry Xmas'}`);
                }
              }}
            />
          </Suspense>
        )}

        {/* Bottom Floating Dock (safe-area aware on iPhone / Android) */}
        {!focusMode && (
          <div
            className="pointer-events-auto fixed bottom-[max(1rem,env(safe-area-inset-bottom))] left-1/2 z-30 -translate-x-1/2 transition-all duration-1000 sm:bottom-6"
            style={{
              opacity: hudVisible ? 1 : 0,
              transform: hudVisible ? 'translateY(0px)' : 'translateY(24px)',
            }}
          >
            <Dock items={dockItems} />
          </div>
        )}
      </div>
    </ClickSpark>
  );
}

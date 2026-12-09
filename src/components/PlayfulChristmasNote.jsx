import { useEffect, useState } from 'react';
import { Heart, X } from 'lucide-react';
import FrostedIceOverlay from './FrostedIceOverlay';
import StarBorder from './StarBorder';
import { playChime } from '../utils/soundEngine';

const DODGE_LABELS = [
  '再想想',
  '抓不到我',
  '点左边那个嘛',
  '真的不想吗',
  '再跑就下暴雪啦',
];

/**
 * Act 3 Playful Christmas Note (Smoked Frosted Glass Card with Dimmed Cinema Backdrop):
 * Smoothly dims the bright 3D Christmas tree behind it so every word stays crisp and legible.
 */
export default function PlayfulChristmasNote({
  open,
  herName = '你',
  accentColor = '#f5c451',
  onAccept,
  onClose,
}) {
  const [dodgeCount, setDodgeCount] = useState(0);
  const [dodgePos, setDodgePos] = useState({ x: 0, y: 0 });
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (!open) {
      setVisible(false);
      return;
    }
    const raf = requestAnimationFrame(() => {
      requestAnimationFrame(() => setVisible(true));
    });
    return () => cancelAnimationFrame(raf);
  }, [open]);

  if (!open) return null;

  const handleDodge = () => {
    playChime(dodgeCount + 1, 0.08);
    setDodgeCount((c) => c + 1);
    const isNarrow = typeof window !== 'undefined' && window.innerWidth < 500;
    const rx = (Math.random() - 0.5) * (isNarrow ? 115 : 210);
    const ry = (Math.random() - 0.5) * (isNarrow ? 75 : 110);
    setDodgePos({ x: rx, y: ry });
  };

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center px-4 transition-all duration-500 ease-out"
      style={{
        backgroundColor: visible ? 'rgba(3, 6, 12, 0.68)' : 'rgba(3, 6, 12, 0)',
        backdropFilter: visible ? 'blur(5px)' : 'blur(0px)',
      }}
    >
      <div
        className="pointer-events-auto relative w-full max-w-sm rounded-3xl border border-white/22 p-6 text-center shadow-2xl transition-all duration-500 ease-out"
        style={{
          opacity: visible ? 1 : 0,
          transform: visible ? 'translateY(0) scale(1)' : 'translateY(10px) scale(0.96)',
          background:
            'linear-gradient(145deg, rgba(12, 16, 28, 0.86) 0%, rgba(16, 22, 38, 0.78) 100%)',
          backdropFilter: 'blur(28px) saturate(175%)',
          boxShadow:
            'inset 0 1px 1px rgba(255,255,255,0.34), inset 0 0 24px rgba(186,230,253,0.06), 0 32px 80px rgba(0,0,0,0.78)',
        }}
      >
        <FrostedIceOverlay
          roundedClass="rounded-3xl"
          snowInsetClass="left-5 right-5 w-[calc(100%-2.5rem)]"
          seed={122503}
          intensity={1.0}
        />

        <button
          type="button"
          onClick={onClose}
          aria-label="关闭小纸条"
          className="absolute right-4 top-4 z-10 cursor-pointer rounded-full p-1 text-white/65 transition hover:bg-white/15 hover:text-white"
        >
          <X size={14} />
        </button>

        <div
          className="relative z-10 mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10"
          style={{ boxShadow: `0 0 22px ${accentColor}44` }}
        >
          <Heart size={20} style={{ color: accentColor }} fill={accentColor} />
        </div>

        <div className="relative z-10 mt-3 text-[10px] font-mono tracking-[0.32em] text-white/65 uppercase">
          A LITTLE CHRISTMAS NOTE
        </div>

        <h3 className="relative z-10 mt-2.5 text-base font-medium leading-relaxed text-white drop-shadow-[0_1px_6px_rgba(0,0,0,0.65)]">
          {herName}，今年圣诞节
          <br />
          想不想和我一起看雪？
        </h3>

        <div className="relative z-10 mt-6 flex min-h-[46px] items-center justify-center gap-3">
          <StarBorder onClick={onAccept} color={accentColor} speed="3.2s">
            <span className="px-1.5">当然想</span>
          </StarBorder>

          <button
            type="button"
            onMouseEnter={handleDodge}
            onPointerDown={(e) => {
              e.preventDefault();
              handleDodge();
            }}
            className="cursor-pointer rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs text-white/90 backdrop-blur-md transition-transform duration-200 ease-out hover:border-white/40"
            style={{
              transform: `translate3d(${dodgePos.x}px, ${dodgePos.y}px, 0)`,
            }}
          >
            {DODGE_LABELS[dodgeCount % DODGE_LABELS.length]}
          </button>
        </div>
      </div>
    </div>
  );
}

import { useState } from 'react';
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
 * Act 3 Playful Christmas Note (Liquid Glass Card):
 * Features an affectionate holiday question with a runaway "再想想" button
 * and a celebratory "当然想" button that triggers the 3D Heart + Fireworks!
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
    <div className="fixed inset-0 z-40 flex items-center justify-center px-4 pointer-events-none">
      <div
        className="pointer-events-auto relative w-full max-w-sm rounded-3xl border border-white/20 p-6 text-center shadow-2xl"
        style={{
          background:
            'linear-gradient(135deg, rgba(255,255,255,0.16) 0%, rgba(255,255,255,0.05) 100%)',
          backdropFilter: 'blur(28px) saturate(185%)',
          boxShadow: 'inset 0 1px 1px rgba(255,255,255,0.42), 0 28px 65px rgba(0,0,0,0.6)',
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
          className="absolute right-4 top-4 cursor-pointer rounded-full p-1 text-white/55 transition hover:bg-white/15 hover:text-white"
        >
          <X size={14} />
        </button>

        <div
          className="mx-auto flex h-11 w-11 items-center justify-center rounded-full border border-white/20 bg-white/10"
          style={{ boxShadow: `0 0 22px ${accentColor}44` }}
        >
          <Heart size={20} style={{ color: accentColor }} fill={accentColor} />
        </div>

        <div className="mt-3 text-[10px] font-mono tracking-[0.32em] text-white/55 uppercase">
          A LITTLE CHRISTMAS NOTE
        </div>

        <h3 className="mt-2.5 text-base font-medium leading-relaxed text-white/95">
          {herName}，今年圣诞节
          <br />
          想不想和我一起看雪？
        </h3>

        <div className="relative mt-6 flex items-center justify-center gap-3 min-h-[46px]">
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
            className="cursor-pointer rounded-full border border-white/20 bg-white/8 px-4 py-1.5 text-xs text-white/80 backdrop-blur-md transition-transform duration-200 ease-out hover:border-white/35"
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

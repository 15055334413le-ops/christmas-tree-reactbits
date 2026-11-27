import { useEffect, useState } from 'react';
import { DecryptedText, ShinyText, SplitText } from './KineticText';

/**
 * Part 1 Prologue (before the 3D Genesis Star drops):
 * Supports personalized gift recipient & message from shareable URL (?to=...&msg=...).
 */
export default function PrologueOverlay({
  triggerKey = 0,
  accentColor = '#f5c451',
  giftTo = '',
  giftMsg = '',
  onFinish,
}) {
  const [stage, setStage] = useState('enter'); // 'enter' | 'line' | 'part' | 'done'
  const hasGift = Boolean(giftTo || giftMsg);

  useEffect(() => {
    setStage('enter');
    const holdDuration = hasGift ? 2600 : 1750;
    const t1 = setTimeout(() => setStage('line'), 750);
    const t2 = setTimeout(() => {
      setStage('part');
      onFinish?.();
    }, holdDuration);
    const t3 = setTimeout(() => setStage('done'), holdDuration + 750);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [triggerKey, hasGift]);

  if (stage === 'done') return null;

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-[#040507] transition-all duration-700 ease-out"
      style={{
        opacity: stage === 'part' ? 0 : 1,
        transform: stage === 'part' ? 'scale(1.04)' : 'scale(1)',
        pointerEvents: stage === 'part' ? 'none' : 'auto',
      }}
    >
      {/* Subtle radial ambient glow */}
      <div
        aria-hidden
        className="pointer-events-none absolute h-72 w-72 rounded-full blur-3xl transition-opacity duration-700"
        style={{
          background: `radial-gradient(circle, ${accentColor}28, transparent 70%)`,
          opacity: stage === 'enter' ? 0.6 : 1,
        }}
      />

      <div className="relative z-10 flex max-w-xl flex-col items-center px-6 text-center">
        <div className="mb-3 text-lg opacity-80" style={{ textShadow: `0 0 18px ${accentColor}` }}>
          ❄️
        </div>
        <div className="text-[10px] font-mono tracking-[0.45em] text-white/55 uppercase">
          <DecryptedText
            text={giftTo ? `A WINTER GIFT FOR ${giftTo.toUpperCase()}` : 'SOLSTICE EDITION // 2026'}
          />
        </div>

        <h2
          className="mt-3 text-4xl italic tracking-wide text-white/95 sm:text-5xl"
          style={{
            fontFamily: 'var(--font-serif)',
            textShadow: `0 0 36px ${accentColor}55`,
          }}
        >
          <SplitText
            key={`${triggerKey}-${giftMsg}`}
            text={giftMsg || 'Silent Night, Holy Light'}
            delay={30}
          />
        </h2>

        {/* Expanding luminous horizon line */}
        <div className="mt-6 h-px w-64 overflow-hidden bg-white/10 sm:w-80">
          <div
            className="h-full w-full origin-center transition-transform duration-700 ease-out"
            style={{
              background: `linear-gradient(90deg, transparent, ${accentColor}, #ffffff, ${accentColor}, transparent)`,
              transform: stage === 'enter' ? 'scaleX(0.08)' : 'scaleX(1)',
            }}
          />
        </div>

        <div className="mt-4 text-[10px] tracking-[0.32em] uppercase">
          <ShinyText text="AWAIT THE NORTH STAR" speed={2.6} />
        </div>
      </div>

      <button
        type="button"
        onClick={() => {
          setStage('part');
          onFinish?.();
          setTimeout(() => setStage('done'), 400);
        }}
        className="fixed bottom-8 right-8 z-20 cursor-pointer rounded-full border border-white/15 bg-white/5 px-4 py-1.5 text-[11px] font-mono tracking-widest text-white/65 backdrop-blur-md transition hover:border-white/30 hover:text-white"
      >
        SKIP →
      </button>
    </div>
  );
}

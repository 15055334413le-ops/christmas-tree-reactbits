import { useEffect, useState } from 'react';

/**
 * React Bits SplitText: staggered character reveal with blur & spring settle.
 */
export function SplitText({ text, delay = 38, className = '', style = {} }) {
  return (
    <span className={className} style={style} aria-label={text}>
      {text.split('').map((char, idx) => (
        <span
          key={`${char}-${idx}`}
          className="split-char"
          style={{
            animationDelay: `${idx * delay}ms`,
            whiteSpace: char === ' ' ? 'pre' : 'normal',
          }}
        >
          {char === ' ' ? '\u00A0' : char}
        </span>
      ))}
    </span>
  );
}

/**
 * React Bits ShinyText: metallic light sweep across text.
 */
export function ShinyText({
  text,
  speed = 4.2,
  className = '',
  colors = 'linear-gradient(120deg, rgba(255,255,255,0.45) 35%, rgba(255,255,255,0.98) 50%, rgba(255,255,255,0.45) 65%)',
}) {
  return (
    <span
      className={`shiny-text ${className}`}
      style={{
        backgroundImage: colors,
        '--shine-speed': `${speed}s`,
      }}
    >
      {text}
    </span>
  );
}

/**
 * React Bits DecryptedText: scrambles characters on mount or hover before resolving.
 */
const GLYPHS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789*+#%@';

export function DecryptedText({ text, className = '', triggerOnHover = true }) {
  const [display, setDisplay] = useState(text);
  const [tick, setTick] = useState(0);

  useEffect(() => {
    let frame = 0;
    const totalFrames = Math.max(12, text.length * 2);
    const id = setInterval(() => {
      frame += 1;
      const resolvedCount = Math.floor((frame / totalFrames) * text.length);
      const next = text
        .split('')
        .map((ch, idx) => {
          if (ch === ' ') return ' ';
          if (idx < resolvedCount) return ch;
          return GLYPHS[Math.floor(Math.random() * GLYPHS.length)];
        })
        .join('');
      setDisplay(next);
      if (frame >= totalFrames) {
        setDisplay(text);
        clearInterval(id);
      }
    }, 28);
    return () => clearInterval(id);
  }, [text, tick]);

  return (
    <span
      className={className}
      onMouseEnter={() => triggerOnHover && setTick((t) => t + 1)}
    >
      {display}
    </span>
  );
}

/**
 * React Bits GradientText: smoothly flowing multi-stop gradient text.
 */
export function GradientText({
  children,
  colors = ['#6ee7b7', '#fde047', '#38bdf8', '#c084fc'],
  className = '',
}) {
  return (
    <span
      className={`gradient-text-animated ${className}`}
      style={{
        backgroundImage: `linear-gradient(110deg, ${colors.join(', ')})`,
      }}
    >
      {children}
    </span>
  );
}

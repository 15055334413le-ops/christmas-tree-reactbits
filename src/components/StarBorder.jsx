/**
 * Liquid Glass StarBorder: translucent refractive glass pill with orbiting comet border.
 */
export default function StarBorder({
  children,
  onClick,
  color = '#f5c451',
  speed = '3.6s',
  className = '',
  type = 'button',
  disabled = false,
}) {
  return (
    <button
      type={type}
      onClick={onClick}
      disabled={disabled}
      className={`star-border-btn group cursor-pointer border-0 outline-none active:scale-95 ${className}`}
      style={{ '--star-speed': speed }}
    >
      <span
        className="star-border-glow-bottom"
        style={{
          background: `radial-gradient(circle, ${color}, transparent 24%)`,
        }}
      />
      <span
        className="star-border-glow-top"
        style={{
          background: `radial-gradient(circle, ${color}, transparent 24%)`,
        }}
      />
      <span
        className="relative z-10 flex items-center justify-center gap-2 rounded-full px-4 py-1.5 text-xs font-medium tracking-wide text-white transition-all duration-200 group-hover:brightness-110"
        style={{
          background:
            'linear-gradient(135deg, rgba(255, 255, 255, 0.18) 0%, rgba(255, 255, 255, 0.06) 100%)',
          backdropFilter: 'blur(24px) saturate(175%)',
          WebkitBackdropFilter: 'blur(24px) saturate(175%)',
          boxShadow: 'inset 0 1px 1px rgba(255, 255, 255, 0.42)',
        }}
      >
        {children}
      </span>
    </button>
  );
}

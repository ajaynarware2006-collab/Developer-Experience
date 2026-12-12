import { useRef, type CSSProperties, type ReactNode } from 'react';

/** Card that tilts toward the cursor in 3D (disabled for reduced-motion users). */
export function Tilt({ children, className = '', max = 7, style, onClick }: { children: ReactNode; className?: string; max?: number; style?: CSSProperties; onClick?: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  const reduce = typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

  const move = (e: React.MouseEvent) => {
    const el = ref.current;
    if (!el || reduce) return;
    const r = el.getBoundingClientRect();
    const px = (e.clientX - r.left) / r.width;
    const py = (e.clientY - r.top) / r.height;
    el.classList.add('active');
    el.style.transform = `perspective(900px) rotateX(${(0.5 - py) * max}deg) rotateY(${(px - 0.5) * max * 1.4}deg) translateZ(0)`;
    el.style.setProperty('--mx', `${px * 100}%`);
    el.style.setProperty('--my', `${py * 100}%`);
  };
  const leave = () => {
    const el = ref.current;
    if (!el) return;
    el.classList.remove('active');
    el.style.transform = '';
  };
  return (
    <div ref={ref} className={`tilt ${className}`} style={style} onMouseMove={move} onMouseLeave={leave} onClick={onClick}>
      {children}
    </div>
  );
}

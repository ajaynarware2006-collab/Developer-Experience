import { useEffect, useRef } from 'react';

const QUESTIONS = [
  'Wanna build something real?',
  "Let's be different.",
  'Ready to make yourself better?',
  'Tired of tutorial hell?',
  'What if your roadmap knew you?',
  'Did you commit today?',
  'Finish rate over learning rate.',
];
const PERIOD = 5.6; // seconds per full oscillation, so one question per half swing (2.8 s)

const esc = (s: string) => s.replace(/[&<>]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' })[c]!);

/**
 * Pendulum on a straight, rigid rope hanging from the centre of the nav bar. The bob (DEV/XP logo) swings across the
 * screen. Behind it, one big question per half swing is revealed gradually: the text wipes in following the bob/rope
 * (from the side the swing starts on), then fades out before the next turning point and the next question takes over.
 */
export function Pendulum({ pivotY = 64 }: { pivotY?: number }) {
  const stage = useRef<HTMLDivElement>(null);
  const rope = useRef<SVGLineElement>(null);
  const bob = useRef<HTMLDivElement>(null);
  const q = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = stage.current, qt = q.current;
    if (!el || !qt) return;
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const omega = (2 * Math.PI) / PERIOD;
    let W = 0, L = 0, A = 0, t = 0, last = performance.now(), raf = 0, lastHalf = Number.NaN;

    const measure = () => {
      W = el.clientWidth;
      const avail = el.clientHeight - pivotY - 96 - 52; // keep the bob above the bottom bar
      L = Math.max(260, Math.min(avail, Math.max(W * 0.95, 340)));
      A = Math.max(0.32, Math.min(1.2, Math.asin(Math.min(0.97, (0.46 * W) / L))));
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);

    const setText = (half: number) => {
      const s = QUESTIONS[((half % QUESTIONS.length) + QUESTIONS.length) % QUESTIONS.length];
      qt.innerHTML = `${esc(s.slice(0, -1))}<em>${esc(s.slice(-1))}</em>`;
    };

    const draw = (theta: number, dir: number, progress: number, half: number) => {
      const px = W / 2, x = px + L * Math.sin(theta), y = pivotY + L * Math.cos(theta);
      rope.current?.setAttribute('x1', String(px)); rope.current?.setAttribute('y1', String(pivotY));
      rope.current?.setAttribute('x2', String(x)); rope.current?.setAttribute('y2', String(y));
      if (bob.current) bob.current.style.transform = `translate(${x}px, ${y}px) rotate(${theta * 14}deg)`;
      if (half !== lastHalf) { setText(half); lastHalf = half; }
      // reveal edge follows the bob across the text; the text fades out near the end of each half swing
      const r = qt.getBoundingClientRect(), s = el.getBoundingClientRect();
      const frac = Math.max(0, Math.min(1, (x - (r.left - s.left)) / Math.max(1, r.width)));
      const edge = frac * 100;
      qt.style.maskImage = qt.style.webkitMaskImage = dir > 0
        ? `linear-gradient(to right, #000 ${Math.max(0, edge - 9)}%, transparent ${Math.min(120, edge + 9)}%)`
        : `linear-gradient(to left, #000 ${Math.max(0, 100 - edge - 9)}%, transparent ${Math.min(120, 100 - edge + 9)}%)`;
      qt.style.opacity = String(Math.max(0, Math.min(1, (1 - progress) / 0.16)));
    };

    const frame = (now: number) => {
      t += Math.min(0.05, (now - last) / 1000);
      last = now;
      const theta = A * Math.sin(omega * t), thetaDot = A * omega * Math.cos(omega * t);
      const phase = omega * t - Math.PI / 2; // turning points at phase = kπ
      const half = Math.floor(phase / Math.PI);
      draw(theta, thetaDot >= 0 ? 1 : -1, phase / Math.PI - half, half);
      raf = requestAnimationFrame(frame);
    };

    if (reduce) { // no swinging: static bob, fully visible questions rotate slowly
      let i = 0;
      const show = () => { draw(0, 1, 0, i++); qt.style.maskImage = qt.style.webkitMaskImage = 'none'; qt.style.opacity = '1'; };
      show();
      const id = window.setInterval(show, 3200);
      return () => { clearInterval(id); ro.disconnect(); };
    }
    raf = requestAnimationFrame(frame);
    return () => { cancelAnimationFrame(raf); ro.disconnect(); };
  }, [pivotY]);

  return (
    <div className="lp-stage" ref={stage}>
      <div className="qtext" ref={q} aria-hidden>{QUESTIONS[0]}</div>
      <svg className="lp-svg" aria-hidden><line ref={rope} stroke="var(--rope)" strokeWidth="1.6" strokeLinecap="round" /></svg>
      <div className="bob" ref={bob} role="img" aria-label="DEV/XP logo"><div className="mark">XP</div></div>
    </div>
  );
}

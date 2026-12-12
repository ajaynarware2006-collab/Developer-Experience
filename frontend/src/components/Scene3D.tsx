import { useRef } from 'react';
import { Flame, Code2, Target, Users } from 'lucide-react';

/** Floating 3D stack of glass cards (pure CSS 3D, follows the cursor). */
export function Scene3D({ showMan = true }: { showMan?: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const stack = useRef<HTMLDivElement>(null);
  const move = (e: React.MouseEvent) => {
    const el = ref.current, st = stack.current;
    if (!el || !st) return;
    const r = el.getBoundingClientRect();
    const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
    st.style.transform = `rotateX(${-y * 14}deg) rotateY(${x * 20}deg)`;
  };
  const leave = () => { if (stack.current) stack.current.style.transform = ''; };
  return (
    <div className="scene" ref={ref} onMouseMove={move} onMouseLeave={leave}>
      <div className="stack" ref={stack}>
        <div className="orb" style={{ width: 160, height: 160, left: '8%', top: '6%', background: 'radial-gradient(circle at 30% 30%,#a99fff,#7c6cff 55%,transparent 70%)', transform: 'translateZ(-80px)', opacity: 0.8 }} />
        <div className="orb" style={{ width: 110, height: 110, right: '4%', bottom: '10%', background: 'radial-gradient(circle at 30% 30%,#67e8f9,#22d3ee 55%,transparent 70%)', transform: 'translateZ(-40px)', animationDelay: '-3s', opacity: 0.8 }} />
        <div className="ring3d" style={{ width: 330, height: 330, left: '14%', top: '16%', transform: 'translateZ(-30px) rotateX(70deg)' }} />
        {showMan && <img className="hero-img" src="/devxp-hero-man.png" alt="" />}
        <div className="fcard" style={{ left: '2%', top: '14%', width: 250, transform: 'translateZ(70px) rotate(-3deg)' }}>
          <div className="row tiny muted" style={{ marginBottom: 8 }}><Target size={14} /> WEEK 3 · DAY 2</div>
          <b style={{ fontSize: 15 }}>Build a REST API with FastAPI</b>
          <div className="bar" style={{ marginTop: 12 }}><i style={{ width: '64%' }} /></div>
          <div className="tiny faint" style={{ marginTop: 6 }}>3 of 5 tasks done today</div>
        </div>
        <div className="fcard" style={{ left: '0%', bottom: '14%', width: 200, transform: 'translateZ(120px) rotate(2deg)', animationDelay: '-2s' }}>
          <div className="row"><Flame color="#fbbf24" /><div><b style={{ fontSize: 22 }}>12 days</b><div className="tiny muted">GitHub streak</div></div></div>
        </div>
        <div className="fcard" style={{ right: '0%', top: '8%', width: 190, transform: 'translateZ(100px) rotate(3deg)', animationDelay: '-4s' }}>
          <div className="row"><Code2 color="#22d3ee" /><div><b style={{ fontSize: 22 }}>148</b><div className="tiny muted">LeetCode solved</div></div></div>
        </div>
        <div className="fcard" style={{ right: '6%', bottom: '4%', width: 210, transform: 'translateZ(140px) rotate(-2deg)', animationDelay: '-5s' }}>
          <div className="row"><Users color="#f472b6" /><div><b style={{ fontSize: 22 }}>+9</b><div className="tiny muted">new connections</div></div></div>
        </div>
      </div>
    </div>
  );
}

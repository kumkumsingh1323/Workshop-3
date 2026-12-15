import { useEffect, useRef, useState } from 'react';

interface HeartParticle {
  id: number;
  x: number;
  y: number;
  size: number;
  rotate: number;
  driftX: number;
  color: string;
}

const HEART_COLORS = ['#f43f5e', '#fb7185', '#ea580c', '#f97316', '#e11d48'];

export function LoveCursor() {
  const [particles, setParticles] = useState<HeartParticle[]>([]);
  const nextIdRef = useRef(1);
  const lastSpawnRef = useRef(0);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const coarsePointer = window.matchMedia('(pointer: coarse)').matches;
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (coarsePointer || reducedMotion) return;

    const spawnHeart = (x: number, y: number, offsetAngle = 0, burst = false) => {
      const id = nextIdRef.current++;
      const particle: HeartParticle = {
        id,
        x: x + (burst ? Math.cos(offsetAngle) * 10 : 0),
        y: y + (burst ? Math.sin(offsetAngle) * 10 : 0),
        size: burst ? 14 + Math.random() * 5 : 11 + Math.random() * 5,
        rotate: -22 + Math.random() * 44,
        driftX: burst ? Math.cos(offsetAngle) * 20 : -14 + Math.random() * 28,
        color: HEART_COLORS[id % HEART_COLORS.length],
      };

      setParticles((prev) => [...prev.slice(-15), particle]);

      window.setTimeout(() => {
        setParticles((prev) => prev.filter((item) => item.id !== id));
      }, 650);
    };

    const handleMouseMove = (e: MouseEvent) => {
      const now = performance.now();
      if (now - lastSpawnRef.current < 42) return;
      lastSpawnRef.current = now;
      spawnHeart(e.clientX, e.clientY, 0, false);
    };

    const handleMouseDown = (e: MouseEvent) => {
      // Soft 3-heart click bloom
      spawnHeart(e.clientX, e.clientY, -2.2, true);
      spawnHeart(e.clientX, e.clientY, -1.5, true);
      spawnHeart(e.clientX, e.clientY, -0.8, true);
    };

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mousedown', handleMouseDown, { passive: true });

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mousedown', handleMouseDown);
    };
  }, []);

  if (particles.length === 0) return null;

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[9999] overflow-hidden"
    >
      {particles.map((p) => (
        <svg
          key={p.id}
          viewBox="0 0 24 24"
          width={p.size}
          height={p.size}
          className="love-cursor-trail absolute"
          style={{
            left: p.x - p.size / 2,
            top: p.y - p.size / 2,
            ['--love-drift-x' as string]: `${p.driftX}px`,
            ['--love-rotate' as string]: `${p.rotate}deg`,
          }}
        >
          <path
            d="M12 21.35l-1.45-1.32C5.4 15.36 2 12.28 2 8.5 2 5.42 4.42 3 7.5 3c1.74 0 3.41.81 4.5 2.09C13.09 3.81 14.76 3 16.5 3 19.58 3 22 5.42 22 8.5c0 3.78-3.4 6.86-8.55 11.54L12 21.35z"
            fill={p.color}
            stroke="#ffffff"
            strokeWidth="1.25"
          />
        </svg>
      ))}
    </div>
  );
}

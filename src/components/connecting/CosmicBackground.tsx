import { useEffect, useRef } from "react";
import cosmos from "@/assets/connecting-cosmos-gold.jpg.asset.json";

type Star = { x: number; y: number; r: number; base: number; speed: number; phase: number; warm: boolean; depth: number };

/**
 * The space behind the globe: a still Milky Way plate, three depths of twinkling stars, drifting gold dust and
 * an occasional shooting star. Decorative only (aria-hidden, no pointer events) and far dimmer than any real marker.
 * `effects` off or reduced motion draws one still frame and stops.
 */
export function CosmicBackground({ effects, motion, dimmed }: { effects: boolean; motion: boolean; dimmed?: boolean }) {
  const canvasRef = useRef<HTMLCanvasElement>(null), plateRef = useRef<HTMLImageElement>(null);
  useEffect(() => {
    const canvas = canvasRef.current, ctx = canvas?.getContext("2d");
    if (!canvas || !ctx || !effects) return;
    let w = 0, h = 0, raf = 0, last = performance.now(), nextShot = last + 20000 + Math.random() * 20000;
    let stars: Star[] = [], dust: Star[] = [];
    let shot: { x: number; y: number; vx: number; vy: number; life: number } | null = null;
    const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
    const seed = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      w = canvas.clientWidth; h = canvas.clientHeight;
      canvas.width = Math.round(w * dpr); canvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const small = w < 768, make = (n: number, depth: number, rMax: number): Star[] => Array.from({ length: n }, () => ({ x: Math.random() * w, y: Math.random() * h, r: 0.3 + Math.random() * rMax, base: 0.25 + Math.random() * 0.55, speed: 0.15 + Math.random() * 0.9, phase: Math.random() * 6.28, warm: Math.random() < 0.18, depth }));
      stars = [...make(small ? 70 : 170, 4, 0.7), ...make(small ? 35 : 80, 9, 1.0), ...make(small ? 10 : 24, 16, 1.5)];
      dust = make(small ? 10 : 26, 22, 1.1);
    };
    const draw = (now: number) => {
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      pointer.x += (pointer.tx - pointer.x) * 0.04; pointer.y += (pointer.ty - pointer.y) * 0.04;
      if (plateRef.current) plateRef.current.style.transform = `translate3d(${pointer.x * -6}px, ${pointer.y * -6}px, 0) scale(1.06)`;
      ctx.clearRect(0, 0, w, h);
      for (const s of stars) {
        // Two unrelated rhythms per star keep the twinkle irregular.
        const tw = motion ? 0.7 + 0.3 * Math.sin(now * 0.001 * s.speed + s.phase) * Math.sin(now * 0.00037 * s.speed + s.phase * 2.3) : 1;
        ctx.globalAlpha = s.base * tw;
        ctx.fillStyle = s.warm ? "#FFE6A3" : "#F6F0E2";
        ctx.beginPath(); ctx.arc(s.x - pointer.x * s.depth, s.y - pointer.y * s.depth, s.r, 0, 6.2832); ctx.fill();
      }
      for (const d of dust) {
        if (motion) { d.x += dt * (4 + d.speed * 5); d.y -= dt * (1.5 + d.speed * 2); if (d.x > w + 10) d.x = -10; if (d.y < -10) d.y = h + 10; }
        ctx.globalAlpha = 0.16 + 0.12 * Math.sin(now * 0.0006 * d.speed + d.phase);
        ctx.fillStyle = "#FFB800";
        ctx.beginPath(); ctx.arc(d.x - pointer.x * d.depth, d.y - pointer.y * d.depth, d.r, 0, 6.2832); ctx.fill();
      }
      if (motion && !shot && now > nextShot) {
        const fromLeft = Math.random() < 0.5;
        shot = { x: fromLeft ? Math.random() * w * 0.4 : w * (0.6 + Math.random() * 0.4), y: Math.random() * h * 0.35, vx: (fromLeft ? 1 : -1) * (520 + Math.random() * 260), vy: 170 + Math.random() * 120, life: 1 };
        nextShot = now + 20000 + Math.random() * 20000;
      }
      if (shot) {
        shot.x += shot.vx * dt; shot.y += shot.vy * dt; shot.life -= dt * 1.15;
        const tail = ctx.createLinearGradient(shot.x, shot.y, shot.x - shot.vx * 0.16, shot.y - shot.vy * 0.16);
        tail.addColorStop(0, `rgba(255,230,163,${0.75 * Math.max(0, shot.life)})`); tail.addColorStop(1, "rgba(255,230,163,0)");
        ctx.globalAlpha = 1; ctx.strokeStyle = tail; ctx.lineWidth = 1.2;
        ctx.beginPath(); ctx.moveTo(shot.x, shot.y); ctx.lineTo(shot.x - shot.vx * 0.16, shot.y - shot.vy * 0.16); ctx.stroke();
        if (shot.life <= 0) shot = null;
      }
      ctx.globalAlpha = 1;
      if (motion && !document.hidden) raf = requestAnimationFrame(draw);
    };
    const start = () => { cancelAnimationFrame(raf); last = performance.now(); raf = requestAnimationFrame(draw); };
    const onMove = (e: PointerEvent) => { if (!motion) return; pointer.tx = e.clientX / window.innerWidth - 0.5; pointer.ty = e.clientY / window.innerHeight - 0.5; };
    const onResize = () => { seed(); start(); };
    const observer = new ResizeObserver(onResize);
    observer.observe(canvas);
    window.addEventListener("pointermove", onMove, { passive: true });
    document.addEventListener("visibilitychange", start);
    seed(); start();
    return () => { cancelAnimationFrame(raf); observer.disconnect(); window.removeEventListener("pointermove", onMove); document.removeEventListener("visibilitychange", start); };
  }, [effects, motion]);
  return (
    <div aria-hidden="true" className="connect-cosmos pointer-events-none absolute inset-0 overflow-hidden">
      {effects && <img ref={plateRef} src={cosmos.url} alt="" decoding="async" className="absolute inset-0 h-full w-full object-cover object-[72%_50%] opacity-90 lg:object-right will-change-transform" style={{ transform: "scale(1.06)" }} />}
      {effects && <canvas ref={canvasRef} className="absolute inset-0 h-full w-full" />}
      <div className="connect-cosmos-light absolute inset-0" />
      <div className={`absolute inset-0 bg-black transition-opacity duration-1000 ${dimmed ? "opacity-45" : "opacity-0"}`} />
    </div>
  );
}

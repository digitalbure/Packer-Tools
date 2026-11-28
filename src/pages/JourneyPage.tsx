import React, { useEffect, useRef, useState } from 'react';
import type { UserProfile, AdminSettings } from '../types';
import CaseHero from '../components/landing/CaseHero';
import { SiteHeader, SiteFooter, startFree } from '../components/landing/Chrome';
import { activePlans, planBadge } from '../components/landing/plans';
import { useLandingFonts } from '../components/landing/useLandingFonts';
import { CHAPTERS_COPY, SAMPLE_NOTE } from '../journey/chapters';
import { CHAPTERS } from '../journey/items';
import { poseAt, clamp01 } from '../journey/timeline';
import '../components/landing/landing.css';
import '../journey/journey.css';

interface JourneyPageProps {
  user: UserProfile | null;
  adminSettings: AdminSettings | null;
}

function webglAvailable() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') || c.getContext('webgl'));
  } catch { return false; }
}

export default function JourneyPage({ user, adminSettings }: JourneyPageProps) {
  useLandingFonts();
  const plans = activePlans(adminSettings);
  const kioskPlan = planBadge('kioskMode', plans);
  const contactEmail = adminSettings?.contactEmail || 'support@packer.tools';
  const signedIn = !!user;

  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const hudRef = useRef<HTMLSpanElement>(null);
  const hintRef = useRef<HTMLDivElement>(null);
  const [mode, setMode] = useState<'3d' | 'static'>(() =>
    typeof window !== 'undefined' && (window.matchMedia('(prefers-reduced-motion: reduce)').matches || !webglAvailable()) ? 'static' : '3d');

  useEffect(() => {
    if (mode !== '3d') return;
    const wrap = wrapRef.current, canvas = canvasRef.current;
    if (!wrap || !canvas) return;
    let disposed = false;
    let raf = 0;
    let visible = true;
    let cleanup = () => {};

    import('../journey/scene').then(({ createJourneyScene }) => {
      if (disposed) return;
      let scene;
      try {
        const lowPower = window.matchMedia('(pointer: coarse)').matches || ((navigator as any).deviceMemory ?? 8) <= 4;
        scene = createJourneyScene(canvas, { lowPower });
      } catch (e) {
        console.warn('3D journey unavailable, showing the static version:', e);
        setMode('static');
        return;
      }

      const size = () => { const r = canvas.parentElement!.getBoundingClientRect(); scene.resize(r.width, r.height); };
      size();
      const ro = new ResizeObserver(size);
      ro.observe(canvas.parentElement!);

      const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; if (visible && !raf) raf = requestAnimationFrame(loop); });
      io.observe(wrap);

      const fonts = ['400 34px "Permanent Marker"', '800 34px "Big Shoulders Display"', '600 20px Barlow', '700 18px "Barlow Semi Condensed"'];
      Promise.all(fonts.map(f => document.fonts.load(f))).then(() => { if (!disposed) scene.refreshTextures(); }).catch(() => undefined);

      let smoothP = -1;
      const loop = () => {
        raf = 0;
        if (disposed || !visible) return;
        const r = wrap.getBoundingClientRect();
        // Pinned scroll length is (CHAPTERS - 0.5) screens, so the last card is centred exactly when the scene finishes.
        const target = clamp01(-r.top / ((CHAPTERS - 0.5) * window.innerHeight));
        smoothP = smoothP < 0 ? target : smoothP + (target - smoothP) * 0.12;
        if (Math.abs(target - smoothP) < 0.0002) smoothP = target;
        const pose = poseAt(smoothP);
        scene.update(pose);
        scene.render();
        if (hudRef.current) hudRef.current.textContent = `Sample kit: ${pose.packed} of ${pose.total} packed`;
        if (hintRef.current) hintRef.current.style.opacity = smoothP < 0.02 ? '1' : '0';
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);

      cleanup = () => { ro.disconnect(); io.disconnect(); scene.dispose(); };
    }).catch((e) => { console.warn('Could not load the 3D journey:', e); setMode('static'); });

    return () => { disposed = true; if (raf) cancelAnimationFrame(raf); cleanup(); };
  }, [mode]);

  const cards = CHAPTERS_COPY.map((c, i) => (
    <section key={c.step} className="jr__chapter" aria-labelledby={`jr-h-${i}`}>
      <div className="jr__card">
        <span className="jr__step">{c.step}</span>
        {i === 0 ? <h1 id={`jr-h-${i}`} className="jr__title">{c.title}</h1> : <h2 id={`jr-h-${i}`} className="jr__title">{c.title}</h2>}
        <p className="jr__body">{c.body}</p>
        {c.note === 'kiosk' && <p className="jr__note">{kioskPlan ? `Kiosk check-out comes with ${kioskPlan}.` : 'Kiosk check-out is on paid plans.'}</p>}
        {i === CHAPTERS_COPY.length - 1 && (
          <div className="jr__cta">
            {signedIn
              ? <a className="pl-btn pl-btn--primary" href="#/dashboard">Open your workspace</a>
              : <button type="button" className="pl-btn pl-btn--primary" onClick={startFree}>Start free</button>}
            <a className="pl-btn pl-btn--ghost" href="#/">See everything it does</a>
          </div>
        )}
      </div>
    </section>
  ));

  return (
    <div className="pt-lp">
      <SiteHeader signedIn={signedIn} variant="page" />
      {mode === '3d' ? (
        <div className="jr" ref={wrapRef}>
          <div className="jr__stage">
            <canvas ref={canvasRef} className="jr__canvas" aria-label="An equipment case that opens, packs, tags, signs out an item, travels and comes back" role="img" />
            <div className="jr__hud" aria-hidden="true"><span ref={hudRef}>Sample kit: 10 of 11 packed</span></div>
            <div className="jr__scrollhint" ref={hintRef} aria-hidden="true">Scroll</div>
          </div>
          <div className="jr__chapters">{cards}</div>
        </div>
      ) : (
        <div className="pl-wrap jr-static">
          <CaseHero />
          {cards}
        </div>
      )}
      <p className="jr__fine">{SAMPLE_NOTE}</p>
      <SiteFooter contactEmail={contactEmail} />
    </div>
  );
}

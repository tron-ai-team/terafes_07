import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import { LandingNavbar } from '../components/landing/LandingNavbar';
import { HeroSection } from '../components/landing/HeroSection';
import { LandingSecondaryNav } from '../components/landing/LandingSecondaryNav';

export function LandingPage({ defaultSection }: { defaultSection?: string }) {
  const navigate = useNavigate();
  const { isAuthenticated } = useApp();
  const videoRef = useRef<HTMLVideoElement>(null);

  const handleGetStarted = () => {
    if (isAuthenticated) {
      navigate("/chat");
    } else {
      navigate("/auth?mode=signup&returnTo=%2Fchat");
    }
  };

  useEffect(() => {
    if (defaultSection) document.getElementById(defaultSection)?.scrollIntoView();
  }, [defaultSection]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
    const updatePlayback = () => {
      if (motion.matches) {
        video.pause();
      } else {
        if (!video.src || video.src === window.location.href) video.src = '/videos/tron-ai-hero.mp4';
        void video.play().catch(() => {});
      }
    };
    updatePlayback();
    motion.addEventListener('change', updatePlayback);
    return () => motion.removeEventListener('change', updatePlayback);
  }, []);

  return (
    <div className="landing-page tron-landing relative isolate flex min-h-[100dvh] flex-col overflow-x-clip bg-tron-canvas text-tron-ink">
      <div className="tron-landing-atmosphere pointer-events-none absolute inset-0 -z-10" aria-hidden="true">
        <video ref={videoRef} muted loop playsInline preload="none"
          className="h-full w-full object-cover object-center"
          poster="/images/tron-ai-hero-poster.webp" tabIndex={-1} />
      </div>
      <LandingNavbar onSignIn={() => navigate('/auth?mode=signin')} onGetStarted={handleGetStarted} />
      <main className="relative flex min-w-0 flex-1"><HeroSection onStartForFree={handleGetStarted} /></main>
      <LandingSecondaryNav />
    </div>
  );
}

export default LandingPage;

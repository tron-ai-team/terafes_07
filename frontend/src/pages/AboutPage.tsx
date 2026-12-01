import { AboutHero } from '../components/about/AboutHero';
import { BrandPillarsGrid } from '../components/about/BrandPillarsGrid';
import { TeamSection } from '../components/about/TeamSection';

export function AboutPage() {
  return (
    <div className="mx-auto w-full max-w-6xl space-y-7 pb-4 sm:space-y-9">
      <AboutHero />
      <BrandPillarsGrid />
      <TeamSection />
    </div>
  );
}

export default AboutPage;

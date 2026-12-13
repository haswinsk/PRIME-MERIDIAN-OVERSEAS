import { useEffect, useRef } from 'react';
import GlobeExplorer from '@/globe/GlobeExplorer';
import { useCatalog } from '@/context/CatalogContext';
import { usePage } from '@/lib/page';
import { ContactBand, FAQ, Hero, PopularDestinations, Process, Testimonials, VisaServices, WhyUs } from '@/sections/HomeSections';
import './home.css';

export default function Home() {
  const { catalog: { site } } = useCatalog();
  usePage('Home', false, site.heroDescription);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches || window.matchMedia('(max-width: 670px)').matches) return;
    let disposed = false;
    let revert: (() => void) | undefined;
    Promise.all([import('gsap'), import('gsap/ScrollTrigger')]).then(([{ gsap }, { ScrollTrigger }]) => {
      if (disposed || !root.current) return;
      gsap.registerPlugin(ScrollTrigger);
      const context = gsap.context(() => {
        gsap.to('.hero-media video', { yPercent: 8, ease: 'none', scrollTrigger: { trigger: '.hero', start: 'top top', end: 'bottom top', scrub: true } });
      }, root);
      revert = () => context.revert();
    }).catch(() => undefined);
    return () => { disposed = true; revert?.(); };
  }, []);
  return <div ref={root}><Hero/><GlobeExplorer/><PopularDestinations/><VisaServices/><WhyUs/><Process/><Testimonials/><FAQ/><ContactBand/></div>;
}
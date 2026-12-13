import { useState } from 'react';
import { ArrowDown, ArrowUpRight, Compass, Handshake, MapPin, Plus, Quote, ShieldCheck, Plane, MessageCircle } from 'lucide-react';
import { Link } from 'react-router-dom';
import { Action } from '@/components/UI';
import { useCatalog } from '@/context/CatalogContext';
import { BRAND, type Country } from '@/lib/types';
import { whatsappLink } from '@/lib/api';

export function Hero() {
  const { catalog: { site } } = useCatalog();
  const [videoPlaying, setVideoPlaying] = useState(false);
  return <section className="hero" aria-labelledby="homepage-title">
    <div className={`hero-media${videoPlaying ? ' is-playing' : ''}`} aria-hidden="true">
      <video src="/videos/home-hero.mp4" poster="/images/france.webp" autoPlay={!window.matchMedia('(prefers-reduced-motion: reduce)').matches} loop muted playsInline preload="metadata" tabIndex={-1} onPlaying={() => setVideoPlaying(true)} onPause={() => setVideoPlaying(false)}/>
    </div>
    <div className="hero-shade"/>
    <div className="shell hero-inner">
      <div className="hero-copy">
        <p className="kicker hero-brand">{BRAND}</p>
        <h1 id="homepage-title" className="display hero-title"><span>{site.heroLead}</span><br/><em>{site.heroEmphasis}</em></h1>
        <p className="hero-lead">{site.heroDescription}</p>
        <div className="hero-actions"><a className="button button-gold" href="#explore">Explore Destinations <ArrowUpRight aria-hidden="true"/></a><Action to="/contact" variant="outline">Get Tourist Visa Assistance</Action></div>
      </div>
      <a className="hero-scroll" href="#explore"><span className="scroll-icon"><ArrowDown aria-hidden="true"/></span><span>Scroll to explore</span></a>
    </div>
  </section>;
}

export function Flag({ code, name }: { code: string; name: string }) {
  const local = ['ca','gb','au','us','fr'].includes(code);
  return <img className="country-flag" src={local ? `/geo/flags/${code}.svg` : `https://flagcdn.com/${code}.svg`} alt={`${name} flag`} width="28" height="19" loading="lazy"/>;
}

export function CountryTiles({ countries }: { countries: Country[] }) {
  if (!countries.length) return <p className="notice">No destinations match this selection.</p>;
  return <div className="country-tiles">
    {countries.map(country => <Link key={country.slug} to={`/countries/${country.slug}`} className="country-tile">
      {country.image && <img src={country.image} alt={country.imageAlt} loading="lazy" decoding="async" width="790" height="1000" onError={event => {
        const image = event.currentTarget;
        if (image.dataset.fallbackApplied) {
          image.hidden = true;
          return;
        }
        image.dataset.fallbackApplied = 'true';
        image.alt = 'Earth from space; destination photo unavailable';
        image.src = '/images/meridian-earth.webp';
      }}/>}
      <div className="tile-copy"><p><MapPin size={12} aria-hidden="true"/>{country.region}</p><h3>{country.name}</h3></div>
      <span className="tile-arrow"><ArrowUpRight aria-hidden="true"/></span>
    </Link>)}
  </div>;
}

const popularDestinationOrder = [
  'thailand', 'singapore', 'malaysia', 'vietnam', 'indonesia', 'sri-lanka',
  'united-kingdom', 'france', 'switzerland', 'italy', 'greece', 'norway',
  'united-states', 'canada', 'australia',
];
const destinationRegions = ['All Destinations', 'Asia', 'Europe', 'Other Destinations'];

export function PopularDestinations() {
  const { catalog } = useCatalog();
  const [query, setQuery] = useState('');
  const [activeRegion, setActiveRegion] = useState('All Destinations');
  const featured = catalog.countries
    .filter(country => country.featured && popularDestinationOrder.includes(country.slug))
    .sort((first, second) => popularDestinationOrder.indexOf(first.slug) - popularDestinationOrder.indexOf(second.slug));
  const normalizedQuery = query.trim().toLocaleLowerCase();
  const visibleCountries = featured.filter(country => {
    const regionMatches = activeRegion === 'All Destinations'
      || (activeRegion === 'Other Destinations' ? !['Asia', 'Europe'].includes(country.region) : country.region === activeRegion);
    return regionMatches && (!normalizedQuery || country.name.toLocaleLowerCase().includes(normalizedQuery));
  });
  if (!featured.length) return null;
  return <section className="section destinations-section" aria-labelledby="destinations-title">
    <div className="shell">
      <div className="section-top"><div className="section-title"><p className="kicker">Popular destinations</p><h2 className="heading" id="destinations-title">Set your <em>sights.</em></h2></div><Action to="/countries" variant="outline">View All Destinations</Action></div>
      <div className="destination-controls">
        <label className="destination-search"><span>Search destinations</span><input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="Search countries"/></label>
        <div className="destination-region-filters" role="group" aria-label="Filter destinations by region">
          {destinationRegions.map(region => <button key={region} type="button" aria-pressed={activeRegion === region} onClick={() => setActiveRegion(region)}>{region}</button>)}
        </div>
      </div>
      <CountryTiles countries={visibleCountries}/>
    </div>
  </section>;
}

export const services = [
  { key: 'tourist', title: 'Tourist', icon: Plane },
];

export function VisaServices() {
  const { catalog: { site } } = useCatalog();
  return <section id="services" className="section service-section" aria-labelledby="services-title"><div className="shell">
    <div className="section-title centered"><p className="kicker center">Tourist visa guidance</p><h2 className="heading" id="services-title">A clear route <em>forward.</em></h2><p className="section-lead">Thoughtful support for holidays and family visits, grounded in official sources.</p></div>
    <div className="services-grid tourist-service-grid">
      {services.map(({ title, icon: Icon, key }) => <Link className="service-link" to={`/countries?visa=${key}`} key={key}>
        <Icon className="service-icon" aria-hidden="true"/><h3>{title}<span> visa</span></h3><p>{site.serviceDescription}</p><span className="text-link">Explore tourist visa guidance <ArrowUpRight/></span>
      </Link>)}
    </div>
  </div></section>;
}

const values = [
  { icon: Compass, title: 'Advice for your plans', text: 'We start with your destination, travel purpose and circumstances before discussing tourist visa guidance.' },
  { icon: ShieldCheck, title: 'Official sources first', text: 'We point you to the relevant authority for current tourist visa requirements, fees and application instructions.' },
  { icon: Handshake, title: 'Support at each step', text: 'Know what to prepare, what comes next and where to check on your application.' },
];

export function WhyUs() {
  const { catalog: { site } } = useCatalog();
  return <section className="section why-section" aria-labelledby="why-title"><div className="shell split-editorial">
    <div className="section-title"><p className="kicker">Why choose us</p><h2 className="heading" id="why-title">Clarity before<br/><em>you depart.</em></h2><p className="section-lead">{site.aboutWhyChoose}</p></div>
    <div className="editorial-list">{values.map(({ icon: Icon, title, text }) => <div key={title}><Icon aria-hidden="true"/><div><h3>{title}</h3><p>{text}</p></div></div>)}</div>
  </div></section>;
}

const process = [ ['Consult', 'Tell us where you want to travel and when. We will discuss the tourist visa guidance relevant to your plans.'], ['Prepare', 'Use the official tourist visa checklist to organize the information needed for your application.'], ['Stay informed', 'Follow your consultancy application-preparation updates in the customer portal.'] ];

export function Process() {
  return <section className="section section-tight process-section" aria-labelledby="process-title"><div className="shell">
    <div className="section-title"><p className="kicker">Our process</p><h2 className="heading" id="process-title">One step <em>at a time.</em></h2></div>
    <ol className="process-grid">{process.map(([title, text], index) => <li key={title}><span>0{index + 1}</span><h3>{title}</h3><p>{text}</p></li>)}</ol>
  </div></section>;
}

export function Testimonials() {
  const { catalog: { site } } = useCatalog();
  return <section className="section section-tight stories-section" aria-labelledby="stories-title"><div className="shell centered">
    <Quote className="quote-mark" aria-hidden="true"/>
    <div className="section-title"><p className="kicker center">Testimonials</p><h2 className="heading" id="stories-title">In their <em>own words.</em></h2></div>
    {site.testimonials.length ? <div className="quotes">{site.testimonials.map(({ quote, name, description }, index) => <figure key={`${name}-${index}`}><blockquote>{quote}</blockquote><figcaption>{name}{description && ` / ${description}`}</figcaption></figure>)}</div> : <p className="section-lead">Client testimonials have not been published yet.</p>}
  </div></section>;
}

export function FAQ() {
  const { catalog: { site } } = useCatalog();
  if (!site.faqs.length) return null;
  return <section className="section section-tight faq-section" aria-labelledby="faq-title"><div className="shell split-editorial">
    <div className="section-title"><p className="kicker">Good to know</p><h2 className="heading" id="faq-title">Before <em>you go.</em></h2><p className="section-lead">Answers to common questions about tourist visas and our guidance.</p></div>
    <div className="faq-list">{site.faqs.map(({ question, answer }, index) => <details key={`${question}-${index}`} name="visa-faq"><summary>{question}<Plus size={19} aria-hidden="true"/></summary><p>{answer}</p></details>)}</div>
  </div></section>;
}

export function ContactBand() {
  const { catalog } = useCatalog();
  const wa = whatsappLink(catalog.channels?.whatsapp, `Hello ${BRAND}, I would like to discuss a tourist visa consultation.`);
  return <section className="section contact-band" aria-labelledby="contact-title"><div className="shell centered section-title">
    <p className="kicker center">Start your journey</p><h2 className="heading" id="contact-title">{catalog.site.contactHeading}</h2><p className="section-lead">{catalog.site.contactDescription}</p>
    <div className="cluster"><Action to="/contact">Get Tourist Visa Assistance</Action>{wa && <a className="button button-outline" href={wa} target="_blank" rel="noreferrer"><MessageCircle/> WhatsApp consultation</a>}</div>
  </div></section>;
}
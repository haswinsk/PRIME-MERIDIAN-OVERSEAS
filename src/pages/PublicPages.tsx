import { ArrowLeft, ArrowUpRight } from 'lucide-react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { Action, Disclaimer, Loading, PageHeading } from '@/components/UI';
import { useCatalog } from '@/context/CatalogContext';
import TravelBookExplorer from '@/globe/TravelBookExplorer';
import { formattedDate } from '@/lib/api';
import { usePage } from '@/lib/page';
import { BRAND } from '@/lib/types';
import { ContactBand, Flag, Process, WhyUs } from '@/sections/HomeSections';
import './public.css';

function desktopDestinationPhoto(source: string) {
  const url = new URL(source, window.location.origin);
  if (url.hostname !== 'images.unsplash.com') return undefined;
  const variant = (width: number) => {
    const image = new URL(url);
    image.searchParams.set('w', String(width));
    image.searchParams.set('h', String(Math.round(width * 2 / 3)));
    image.searchParams.set('fit', 'crop');
    image.searchParams.set('q', '80');
    return image.href;
  };
  return `${variant(1200)} 1200w, ${variant(1800)} 1800w`;
}

export function CountriesPage() {
  usePage('Explore Countries', false, 'Discover destinations and find your tourist visa pathway.');
  return <><TravelBookExplorer/><ContactBand/></>;
}

export function CountryPage() {
  const { slug } = useParams();
  const { catalog, source } = useCatalog();
  const [, setParams] = useSearchParams();
  const country = catalog.countries.find(item => item.slug === slug);
  usePage(country ? `${country.name} Tourist Visa Guidance` : 'Destination', false, country?.intro);
  if (!country) return source === 'loading' ? <Loading>Loading destination</Loading> : <NotFound/>;
  const visa = country.visas.find(item => item.key === 'tourist');
  const enquiry = `/contact?country=${encodeURIComponent(country.slug)}&visa=tourist`;
  const desktopPhoto = country.image ? desktopDestinationPhoto(country.image) : undefined;
  return <>
    <section className="country-hero">
      {country.image && <picture className="country-hero-photo">
        {desktopPhoto && <source media="(min-width: 701px)" srcSet={desktopPhoto} sizes="100vw"/>}
        <img src={country.image} alt={country.imageAlt} width="790" height="1000" fetchPriority="high" onError={event => {
        const image = event.currentTarget;
        if (image.dataset.fallbackApplied) {
          image.hidden = true;
          return;
        }
        image.dataset.fallbackApplied = 'true';
        image.closest('picture')?.querySelectorAll('source').forEach(source => source.removeAttribute('srcset'));
        image.alt = 'Earth from space; destination photo unavailable';
        image.src = '/images/meridian-earth.webp';
      }}/></picture>}
      <div className="shell country-hero-inner">
        <Link className="text-link" to="/countries"><ArrowLeft/> All destinations</Link>
        <p className="kicker"><Flag name={country.name} code={country.code}/>{country.region}</p>
        <h1 className="display">{country.name}</h1><p className="section-lead">{country.intro}</p>
        <div className="cluster"><Action to={enquiry}>Get Tourist Visa Assistance</Action><a className="button button-outline" href={country.officialUrl} target="_blank" rel="noreferrer">Official visitor visa guidance <ArrowUpRight/></a></div>
      </div>
    </section>
    <section className="section section-tight"><div className="shell country-content">
      <div className="section-title"><p className="kicker">Tourist visa information</p><h2 className="heading">Know your <em>next steps.</em></h2></div>
      {source === 'preview' && <p className="notice">You are viewing our offline guide. Confirm current information with the official authority.</p>}
      {country.visas.length ? <>
        <nav className="visa-options" aria-label="Tourist visa guidance"><button aria-current={visa ? 'true' : undefined} onClick={() => setParams({ visa: 'tourist' }, { replace: true })} className={visa ? 'active' : ''} type="button">Tourist visa</button></nav>
        {visa && <div className="visa-content" key={visa.key}>
          <div><h3>{visa.label} visa guidance</h3><p>{visa.overview}</p><p className="small">Information last reviewed: {visa.verifiedAt ? formattedDate(visa.verifiedAt) : 'No review date recorded; confirm current requirements with the official authority.'}</p><h4>Eligibility</h4><p>{visa.eligibility}</p><h4>Required documents</h4><p>Your exact checklist depends on the route and your circumstances.</p><ul>{visa.documents.map((item, index) => <li key={index}>{item}</li>)}</ul></div>
          <div><h3>Application steps</h3><ol>{visa.steps.map((item, index) => <li key={index}>{item}</li>)}</ol>
            {visa.processingText && visa.processingSource && visa.verifiedAt ? <><h4>Estimated processing</h4><p>{visa.processingText}</p><p className="small"><a href={visa.processingSource} target="_blank" rel="noreferrer">View the official source</a>.</p></> : <><h4>Processing information</h4><p>Check the relevant authority for its latest estimates. We do not publish unverified timelines.</p></>}
            <a className="text-link" href={visa.officialUrl} target="_blank" rel="noreferrer">Check official requirements <ArrowUpRight/></a>
          </div>
        </div>}
      </> : <p className="notice">Tourist visa information is not currently published for this destination. Please check the official authority guidance.</p>}
      <Disclaimer/>
      <div><Action to={enquiry}>Get Tourist Visa Assistance</Action></div>
    </div></section>
  </>;
}

export function AboutPage() {
  const { catalog: { site } } = useCatalog();
  usePage('About Us', false, site.aboutOverview);
  return <><PageHeading label="About us" title={<>PRIME MERIDIAN <em>OVERSEAS</em></>} description={site.aboutOverview}/>
    <section className="section section-tight"><div className="shell split-editorial">
      <div className="section-title"><p className="kicker">Our mission</p><h2 className="heading">Guidance with <em>purpose.</em></h2><p className="section-lead">{site.aboutMission}</p></div>
      <div className="about-details"><article><h3>Our vision</h3><p>{site.aboutVision}</p></article><article><h3>Our service approach</h3><p>{site.aboutApproach}</p></article></div>
    </div></section><WhyUs/><Process/><ContactBand/></>;
}

export function PrivacyPage() {
  usePage('Privacy and Data');
  return <><PageHeading label="Your information" title={<>Privacy <em>and data.</em></>} description="How PRIME MERIDIAN OVERSEAS handles the information you share when asking for visa guidance."/>
    <div className="shell section section-tight policy-copy">
      <h2>Enquiries and accounts</h2><p>We use your contact details, destination and travel plans to respond to your enquiry and provide the services you request. Your password is stored only as a one-way hash. Do not enter passport numbers, payment card details or identity documents in an enquiry.</p>
      <h2>Application documents</h2><p>Only upload a file if it has been specifically requested for your application. Access is limited to your account and authorized staff. Private attachments are not published; download links expire.</p>
      <h2>Service providers and contact</h2><p>Hosting, database, storage and email providers process information needed to operate the service. If you choose to contact us on WhatsApp, that conversation is subject to WhatsApp's terms and privacy policy.</p>
      <h2>Access, correction and deletion</h2><p>You can update your profile from your account and request access or correction through our contact form. You can request account deletion from the portal when no applications are open. Some records may need to be retained where applicable law requires it.</p>
      <h2>Session storage</h2><p>We use an essential sign-in cookie and a browser-session preference to prevent the cinematic introduction from playing more than once per session.</p>
      <Action to="/contact" variant="outline">Ask a privacy question</Action>
    </div></>;
}

export function NotFound() {
  return <><PageHeading label="Page not found" title={<>A different <em>direction.</em></>} description={`The page you requested could not be found on ${BRAND}.`}/><div className="shell section section-tight"><Action to="/">Return home</Action></div></>;
}
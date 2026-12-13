import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, ArrowRight, BookOpen, ChevronLeft, ChevronRight, Compass, Search } from 'lucide-react';
import { useSearchParams } from 'react-router-dom';
import { Action } from '@/components/UI';
import { useCatalog } from '@/context/CatalogContext';
import { formattedDate } from '@/lib/api';
import type { Country, Visa } from '@/lib/types';
import { Flag } from '@/sections/HomeSections';
import './travel-book.css';

type BookMotion = 'idle' | 'opening' | 'turning' | 'closing';

const FALLBACK_IMAGE = '/images/meridian-earth.webp';
const OPEN_ANIMATION_TIME = 1000;
const PHOTO_REVEAL_TIME = 500;
const PAGE_TURN_TIME = 850;
const REGION_FILTERS = ['Asia', 'Europe', 'Middle East', 'North America', 'Oceania'];

function DestinationPhoto({ country }: { country: Country }) {
  const [unavailable, setUnavailable] = useState(false);
  const source = unavailable || !country.image ? FALLBACK_IMAGE : country.image;
  const alt = unavailable ? 'Destination photograph unavailable' : country.imageAlt || `${country.name} destination`;

  return <img
    src={source}
    alt={alt}
    loading="eager"
    decoding="async"
    onError={() => setUnavailable(true)}
  />;
}

type CountryNavigationProps = {
  countries: Country[];
  total: number;
  query: string;
  region: string;
  selectedSlug: string | null;
  onSearch: (value: string) => void;
  onRegion: (value: string) => void;
  onReset: () => void;
  onSelect: (country: Country) => void;
};

function CountryNavigation({ countries, total, query, region, selectedSlug, onSearch, onRegion, onReset, onSelect }: CountryNavigationProps) {
  return <aside className="travel-book-selector" aria-label="Country navigation">
    <h2 className="travel-navigation-title">Search countries</h2>
    <div className="travel-search"><Search aria-hidden="true" size={17}/><input type="search" aria-label="Search destinations" placeholder="Search by country name" value={query} onChange={event => onSearch(event.target.value)}/></div>
    <div className="travel-region-filters" role="group" aria-label="Filter destinations by region">
      <button type="button" aria-pressed={!region} onClick={() => onRegion('')}>All Destinations</button>
      {REGION_FILTERS.map(item => <button type="button" key={item} aria-pressed={region === item} onClick={() => onRegion(region === item ? '' : item)}>{item}</button>)}
    </div>
    {(query || region) && <button className="travel-reset-filters" type="button" onClick={onReset}>Reset filters</button>}
    <div className="travel-list-meta"><p role="status">{countries.length} {countries.length === 1 ? 'destination' : 'destinations'}</p><span>Tourist visa guidance</span></div>
    <ul className="travel-country-list" aria-label={`Tourist visa guidance destinations, ${countries.length} of ${total}`}>
      {countries.map(country => <li key={country.slug}>
        <button className="travel-country-row" type="button" aria-pressed={selectedSlug === country.slug} onClick={() => onSelect(country)}>
          <Flag code={country.code} name={country.name}/>
          <span className="travel-country-copy"><strong>{country.name}</strong><small>{country.region}</small></span>
          <ArrowRight size={16} aria-hidden="true"/>
        </button>
      </li>)}
      {!countries.length && <li className="travel-no-results">No destinations match your search.</li>}
    </ul>
  </aside>;
}

function DestinationPage({ country, photoCountry, visa, index, photoIndex, total, turning, turnVersion }: { country: Country; photoCountry: Country; visa?: Visa; index: number; photoIndex: number; total: number; turning: boolean; turnVersion: number }) {
  const pageNumber = String(Math.max(index + 1, 1)).padStart(2, '0');
  const photoPageNumber = String(Math.max(photoIndex + 1, 1)).padStart(2, '0');
  return <article className={`travel-book-spread${turning ? ' is-turning' : ''}`} aria-live="polite">
    {turning && <div key={turnVersion} className="travel-page-turn-leaf" aria-hidden="true"><span/><span/></div>}
    <section className="travel-book-page travel-book-information">
      <div className="travel-page-header">
        <p className="travel-page-kicker">A chapter for your journey</p>
        <div className="travel-page-country"><Flag code={country.code} name={country.name}/><span>{country.region}</span></div>
        <h2>{country.name}</h2>
        <p className="travel-page-intro">{country.intro}</p>
      </div>
      <div className="travel-page-rule" aria-hidden="true"/>
      <div className="travel-visa-overview">
        <p className="travel-page-section-label">Tourist visa overview</p>
        <p>{visa?.overview ?? 'Tourist visa information is being reviewed. Please consult the official authority for current guidance.'}</p>
      </div>
      <div className="travel-requirements">
        <p className="travel-page-section-label">Requirements to review</p>
        {visa?.documents.length ? <ul>{visa.documents.slice(0, 3).map((document, documentIndex) => <li key={`${country.slug}-${documentIndex}`}>{document}</li>)}</ul> : <p>Check the destination authority for current requirements.</p>}
      </div>
      <div className="travel-processing">
        <p className="travel-page-section-label">Typical processing time</p>
        {visa?.processingText && visa.processingSource && visa.verifiedAt
          ? <p>{visa.processingText} Estimates are subject to official updates.</p>
          : <p>No verified estimate is published. Check current times with the official authority; processing estimates can change.</p>}
        {visa?.verifiedAt && <small>Information reviewed {formattedDate(visa.verifiedAt)}</small>}
      </div>
      {visa && <a className="travel-official-link" href={visa.officialUrl} target="_blank" rel="noreferrer">Official visitor guidance <ArrowRight size={13} aria-hidden="true"/></a>}
      <Action to={`/countries/${country.slug}?visa=tourist`} className="travel-book-cta">Explore Tourist Visa <ArrowRight size={15}/></Action>
      <p className="travel-page-number">{pageNumber} <span>/</span> {String(total).padStart(2, '0')}</p>
    </section>
    <section className="travel-book-page travel-book-photograph" aria-label={`${photoCountry.name} destination photograph`}>
      <DestinationPhoto key={photoCountry.slug} country={photoCountry}/>
      <div className="travel-photo-caption"><p>Discover {photoCountry.name}</p><span>{photoCountry.region} · Destination {photoPageNumber}</span></div>
      <p className="travel-photo-page-number">{photoPageNumber}</p>
    </section>
  </article>;
}

function BookCover({ open, canOpen, onOpen }: { open: boolean; canOpen: boolean; onOpen: () => void }) {
  return <div className="travel-book-cover" aria-hidden={open}>
    <div className="travel-cover-spine" aria-hidden="true"/>
    <div className="travel-cover-front">
      <div className="travel-cover-emboss">
        <span className="travel-cover-emblem"><Compass size={39} strokeWidth={1}/></span>
        <span className="travel-cover-brand">PRIME MERIDIAN</span>
        <span className="travel-cover-overseas">OVERSEAS</span>
        <span className="travel-cover-rule" aria-hidden="true"/>
        <span className="travel-cover-title">THE TRAVEL JOURNAL</span>
        <span className="travel-cover-prompt">{canOpen ? 'Your destination is ready' : 'Select a destination to begin'}</span>
      </div>
      <button className="travel-cover-open-button" type="button" onClick={onOpen} disabled={!canOpen || open} aria-label="Open travel journal">
        <span>Open journal</span><ArrowRight size={14} aria-hidden="true"/>
      </button>
    </div>
    <div className="travel-cover-inside" aria-hidden="true"><Compass size={25} strokeWidth={1}/><span>Make every journey meaningful.</span></div>
  </div>;
}

export default function TravelBookExplorer() {
  const { catalog } = useCatalog();
  const [params, setParams] = useSearchParams();
  const query = params.get('q') ?? '';
  const region = params.get('region') ?? '';
  const [selectedSlug, setSelectedSlug] = useState<string | null>(null);
  const [bookSlug, setBookSlug] = useState<string | null>(null);
  const [informationSlug, setInformationSlug] = useState<string | null>(null);
  const [bookOpen, setBookOpen] = useState(false);
  const [motion, setMotion] = useState<BookMotion>('idle');
  const [photoVisible, setPhotoVisible] = useState(false);
  const [turnVersion, setTurnVersion] = useState(0);
  const motionTimer = useRef<number | null>(null);
  const photoTimer = useRef<number | null>(null);

  const allCountries = useMemo(() => catalog.countries.filter(country => country.slug !== 'united-arab-emirates'), [catalog.countries]);
  const countries = useMemo(() => {
    const search = query.trim().toLocaleLowerCase();
    return allCountries.filter(country =>
      (!region || country.region === region) &&
      (!search || country.name.toLocaleLowerCase().includes(search))
    );
  }, [allCountries, query, region]);
  const selected = allCountries.find(country => country.slug === selectedSlug) ?? null;
  const bookCountry = allCountries.find(country => country.slug === bookSlug) ?? null;
  const informationCountry = allCountries.find(country => country.slug === informationSlug) ?? null;
  const touristVisa = informationCountry?.visas.find(visa => visa.key === 'tourist' && visa.published);
  const filteredIndex = countries.findIndex(country => country.slug === selectedSlug);
  const navigationCountries = filteredIndex >= 0 ? countries : allCountries;
  const navigationIndex = navigationCountries.findIndex(country => country.slug === selectedSlug);
  const destinationIndex = allCountries.findIndex(country => country.slug === informationSlug);
  const photoIndex = allCountries.findIndex(country => country.slug === bookSlug);

  useEffect(() => {
    if (!selectedSlug && allCountries.length && !bookOpen && motion !== 'closing') {
      setSelectedSlug(allCountries[0].slug);
    }
  }, [allCountries, bookOpen, motion, selectedSlug]);

  useEffect(() => () => {
    if (motionTimer.current !== null) window.clearTimeout(motionTimer.current);
    if (photoTimer.current !== null) window.clearTimeout(photoTimer.current);
  }, []);

  const startMotion = (next: BookMotion, destinationSlug?: string) => {
    if (motionTimer.current !== null) window.clearTimeout(motionTimer.current);
    if (photoTimer.current !== null) window.clearTimeout(photoTimer.current);
    setMotion(next);
    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const duration = reducedMotion ? 0 : next === 'turning' ? PAGE_TURN_TIME : OPEN_ANIMATION_TIME;
    if (next === 'opening') {
      setPhotoVisible(false);
      photoTimer.current = window.setTimeout(() => {
        setPhotoVisible(true);
        photoTimer.current = null;
      }, reducedMotion ? 0 : OPEN_ANIMATION_TIME - PHOTO_REVEAL_TIME);
    } else if (next === 'closing') {
      setPhotoVisible(false);
    }
    motionTimer.current = window.setTimeout(() => {
      motionTimer.current = null;
      if (next === 'closing' && destinationSlug) {
        setSelectedSlug(destinationSlug);
        setBookSlug(destinationSlug);
        setInformationSlug(destinationSlug);
        setBookOpen(true);
        startMotion('opening');
        return;
      }
      setMotion('idle');
      if (next === 'closing') {
        setSelectedSlug(null);
        setBookSlug(null);
        setInformationSlug(null);
      } else if (next === 'turning' && destinationSlug) {
        setInformationSlug(destinationSlug);
      }
      motionTimer.current = null;
    }, duration);
  };

  const updateFilter = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set(key, value);
    else next.delete(key);
    return next;
  }, { replace: true });

  const resetFilters = () => setParams({}, { replace: true });

  const selectCountry = (country: Country) => {
    if (country.slug === selectedSlug && bookOpen) return;
    if (motionTimer.current !== null) {
      window.clearTimeout(motionTimer.current);
      motionTimer.current = null;
    }
    setSelectedSlug(country.slug);
    if (!bookOpen && motion === 'closing') {
      startMotion('closing', country.slug);
    } else if (bookOpen) {
      setBookSlug(country.slug);
      if (motion !== 'opening') {
        setTurnVersion(version => version + 1);
        if (window.matchMedia('(max-width: 730px)').matches) setInformationSlug(country.slug);
        startMotion('turning', country.slug);
      } else {
        setInformationSlug(country.slug);
      }
    } else {
      setBookSlug(country.slug);
      setInformationSlug(country.slug);
      setBookOpen(true);
      startMotion('opening');
    }
  };

  const openBook = () => {
    if (!selectedSlug || bookOpen) return;
    setBookSlug(selectedSlug);
    setInformationSlug(selectedSlug);
    setBookOpen(true);
    startMotion('opening');
  };

  const backToCover = () => {
    if (!bookOpen) return;
    setBookOpen(false);
    startMotion('closing');
  };

  const moveDestination = (direction: -1 | 1) => {
    if (navigationIndex < 0 || navigationCountries.length < 2) return;
    const nextIndex = (navigationIndex + direction + navigationCountries.length) % navigationCountries.length;
    selectCountry(navigationCountries[nextIndex]);
  };

  const handleBookKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!bookOpen) return;
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      moveDestination(-1);
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      moveDestination(1);
    } else if (event.key === 'Home' || event.key === 'Escape') {
      event.preventDefault();
      backToCover();
    }
  };

  return <section className="section travel-book-section" aria-labelledby="travel-book-title">
    <div className="shell">
      <header className="centered section-title travel-book-heading">
        <p className="kicker center">Explore countries</p>
        <h1 className="heading" id="travel-book-title">Where will <em>your journey</em> take you?</h1>
        <span className="travel-book-divider" aria-hidden="true"/>
        <p className="section-lead">Choose a destination and open a new chapter in your travel journal.</p>
      </header>

      <div className="travel-book-layout">
        <CountryNavigation
          countries={countries}
          total={allCountries.length}
          query={query}
          region={region}
          selectedSlug={selectedSlug}
          onSearch={value => updateFilter('q', value)}
          onRegion={value => updateFilter('region', value)}
          onReset={resetFilters}
          onSelect={selectCountry}
        />

        <div className="travel-book-stage">
          <div className="travel-book-stage-heading"><Compass size={15} aria-hidden="true"/><span>Your travel journal</span></div>
          <div className={`travel-book-scene${bookOpen ? ' is-open' : ''}`} onKeyDown={handleBookKeyDown}>
            <div className="travel-book-shadow" aria-hidden="true"/>
            <div className="travel-book-pages-closed" aria-hidden="true"/>
            <div className="travel-book" role="region" aria-label="Interactive destination travel book" tabIndex={0} aria-keyshortcuts="ArrowLeft ArrowRight Home Escape" data-state={bookOpen ? 'open' : 'closed'} data-motion={motion} data-photo-visible={photoVisible}>
              {bookCountry && informationCountry && <DestinationPage
                country={informationCountry}
                photoCountry={bookCountry}
                visa={touristVisa}
                index={destinationIndex}
                photoIndex={photoIndex}
                total={allCountries.length}
                turning={motion === 'turning'}
                turnVersion={turnVersion}
              />}
              <BookCover open={bookOpen} canOpen={Boolean(selected) && motion !== 'closing'} onOpen={openBook}/>
            </div>
          </div>

          {bookOpen && bookCountry && <nav className="travel-book-controls" aria-label="Travel book navigation">
            <button type="button" onClick={() => moveDestination(-1)} disabled={navigationCountries.length < 2} aria-label="Previous destination"><ChevronLeft size={17}/><span>Previous</span></button>
            <span className="travel-book-current"><Flag code={bookCountry.code} name={bookCountry.name}/>{bookCountry.name}</span>
            <button type="button" onClick={() => moveDestination(1)} disabled={navigationCountries.length < 2} aria-label="Next destination"><span>Next</span><ChevronRight size={17}/></button>
            <button className="travel-book-back" type="button" onClick={backToCover}><ArrowLeft size={14}/> Back to cover</button>
          </nav>}

          {!bookOpen && <p className="travel-book-hint"><BookOpen size={14} aria-hidden="true"/>{selected ? 'Your destination is ready. Open the journal to begin.' : 'Select a destination card to open its chapter.'}</p>}
          <p className="travel-book-disclaimer">Visa decisions are made by the relevant authorities. Requirements and timelines can change; confirm current information with official sources.</p>
        </div>
      </div>
    </div>
  </section>;
}

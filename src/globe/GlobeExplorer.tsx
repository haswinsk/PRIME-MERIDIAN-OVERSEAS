import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, ArrowRight, ArrowUpRight, Globe2, MapPin, Minus, Plus, RotateCcw, Search } from 'lucide-react';
import { Link, useSearchParams } from 'react-router-dom';
import { Action, VisualBoundary } from '@/components/UI';
import { useCatalog } from '@/context/CatalogContext';
import type { Country } from '@/lib/types';
import { useVisible, webGLAvailable } from '@/lib/visibility';
import { Flag } from '@/sections/HomeSections';
import type { GlobeCommand } from './GlobeCanvas';
import './globe.css';

const GlobeCanvas = lazy(() => import('./GlobeCanvas'));
const FALLBACK_DESTINATION_IMAGE = '/images/meridian-earth.webp';
type GlobeExplorerProps = { standalone?: boolean };

function DestinationPhoto({ country }: { country: Country }) {
  const [images, setImages] = useState<{ current: string; previous: string | null }>({ current: FALLBACK_DESTINATION_IMAGE, previous: null });

  useEffect(() => {
    const source = country.image?.trim();
    if (!source) {
      setImages(current => ({ current: FALLBACK_DESTINATION_IMAGE, previous: current.current === FALLBACK_DESTINATION_IMAGE ? null : current.current }));
      return;
    }
    let cancelled = false;
    const image = new window.Image();
    image.decoding = 'async';
    image.onload = () => {
      if (!cancelled) setImages(current => ({ previous: current.current, current: source }));
    };
    image.onerror = () => {
      if (!cancelled) setImages(current => ({ previous: current.current, current: FALLBACK_DESTINATION_IMAGE }));
    };
    image.src = source;
    return () => {
      cancelled = true;
      image.onload = null;
      image.onerror = null;
    };
  }, [country.image]);

  const alt = images.current === FALLBACK_DESTINATION_IMAGE
    ? 'Earth from space; destination photo unavailable'
    : country.imageAlt || `${country.name} destination`;

  return <div className="destination-photo">
    {images.previous && <img className="destination-photo-image is-previous" src={images.previous} alt="" aria-hidden="true" decoding="async"/>}
    <img
      key={images.current}
      className="destination-photo-image is-current"
      src={images.current}
      alt={alt}
      decoding="async"
      onAnimationEnd={() => setImages(current => current.current === images.current ? { ...current, previous: null } : current)}
    />
  </div>;
}

export default function GlobeExplorer({ standalone = false }: GlobeExplorerProps) {
  const { catalog } = useCatalog();
  const [params, setParams] = useSearchParams();
  const query = standalone ? params.get('q') ?? '' : '';
  const region = standalone ? params.get('region') ?? '' : '';
  const view = useRef<HTMLDivElement>(null);
  const near = useVisible(view, '85px');
  const visible = useVisible(view, '0px');
  const [tabVisible, setTabVisible] = useState(() => !document.hidden);
  const [loaded, setLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [active, setActive] = useState<string | null>(null);
  const [command, setCommand] = useState<GlobeCommand>({ kind: 'reset', id: 0 });
  const regions = useMemo(() => Array.from(new Set(catalog.countries.map(country => country.region))).sort(), [catalog.countries]);
  const filteredCountries = useMemo(() => {
    const normalizedQuery = query.trim().toLocaleLowerCase();
    return catalog.countries.filter(country => (!region || country.region === region) && (!normalizedQuery || country.name.toLocaleLowerCase().includes(normalizedQuery)));
  }, [catalog.countries, query, region]);
  const selected = catalog.countries.find(country => country.slug === active) ?? null;
  const touristVisa = selected?.visas.find(visa => visa.key === 'tourist');
  const onReady = useCallback(() => setReady(true), []);
  const onError = useCallback(() => { setFailed(true); setReady(false); }, []);
  const send = useCallback((kind: GlobeCommand['kind']) => setCommand(previous => ({ kind, id: previous.id + 1 })), []);
  const select = useCallback((country: Country | null) => { setActive(country?.slug ?? null); send(country ? 'focus' : 'reset'); }, [send]);
  const updateFilter = (key: string, value: string) => setParams(previous => {
    const next = new URLSearchParams(previous);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  const resetAll = () => { setParams({}, { replace: true }); select(null); };
  useEffect(() => {
    if (near && !loaded && !failed) { if (webGLAvailable()) setLoaded(true); else setFailed(true); }
  }, [near, failed, loaded]);
  useEffect(() => {
    if (standalone && active && !filteredCountries.some(country => country.slug === active)) select(null);
  }, [active, filteredCountries, select, standalone]);
  useEffect(() => {
    const update = () => setTabVisible(!document.hidden);
    document.addEventListener('visibilitychange', update);
    return () => document.removeEventListener('visibilitychange', update);
  }, []);

  const filterPanel = standalone ? <div className="explore-filter-panel">
    <label className="explore-search"><span>Search countries</span><div><Search aria-hidden="true" size={17}/><input type="search" aria-label="Search destinations" placeholder="Search by country name" value={query} onChange={event => updateFilter('q', event.target.value)}/></div></label>
    <div className="explore-region-filters" role="group" aria-label="Filter destinations by region">
      <button type="button" aria-pressed={!query && !region} onClick={resetAll}>All Destinations</button>
      {regions.map(item => <button type="button" key={item} aria-pressed={region === item} onClick={() => updateFilter('region', region === item ? '' : item)}>{item}</button>)}
    </div>
    <div className="explore-results-heading"><p role="status">{filteredCountries.length} {filteredCountries.length === 1 ? 'destination' : 'destinations'}</p><span>Tourist visa guidance</span></div>
    {filteredCountries.length ? <ul className="explore-results" aria-label="Matching destinations">
      {filteredCountries.map(country => <li key={country.slug}><button type="button" aria-pressed={active === country.slug} onClick={() => select(country)}>
        <Flag code={country.code} name={country.name}/><span className="explore-result-copy"><strong>{country.name}</strong><small>{country.region}</small></span><ArrowRight size={15} aria-hidden="true"/>
      </button></li>)}
    </ul> : <p className="notice explore-empty-results">No destinations match these filters.</p>}
  </div> : null;

  const selectionPanel = <div className={`globe-panel${selected ? ' has-destination' : ''}`} aria-live="polite">
    {selected ? <>
      <DestinationPhoto country={selected}/>
      <div className="destination-detail" key={selected.slug}>
        <button type="button" className="destination-reset" onClick={standalone ? resetAll : () => select(null)}><ArrowLeft size={14} aria-hidden="true"/> All destinations</button>
        <p className="kicker">{selected.region}</p><h3>{selected.name}</h3><p className="muted">{selected.intro}</p>
        <div className="globe-visa-list">{touristVisa ? <Link to={`/countries/${selected.slug}?visa=tourist`}>{touristVisa.label} visa guidance <ArrowUpRight size={13}/></Link> : <p className="small muted">Tourist visa information is being reviewed.</p>}</div>
        <Action to={`/countries/${selected.slug}?visa=tourist`}>{standalone ? 'View Tourist Visa Details' : 'Explore Tourist Visa'}</Action>
      </div>
    </> : standalone ? <div className="explore-selection-prompt">
      <p className="globe-panel-label"><MapPin size={15}/> Select a destination</p>
      <p>Choose a gold marker or a country above to view its destination and tourist visa guidance.</p>
    </div> : <>
      <p className="globe-panel-label"><MapPin size={15}/> Select a destination</p>
      <div className="destination-list">{catalog.countries.map(country => <button key={country.slug} type="button" onClick={() => select(country)}><Flag code={country.code} name={country.name}/><span>{country.name}</span><ArrowRight size={15}/></button>)}</div>
      {!catalog.countries.length && <p className="notice">No destinations have been published yet.</p>}
    </>}
  </div>;

  return <section className={`section globe-section${standalone ? ' explore-page-section' : ''}`} id="explore" aria-labelledby="globe-title"><div className="shell">
    <div className="centered section-title globe-heading">
      {standalone ? <h1 className="heading" id="globe-title">Explore the world.</h1> : <h2 className="heading" id="globe-title">Where will <em>your journey</em> take you?</h2>}
      <span className="globe-heading-divider" aria-hidden="true"/>
      <p className="section-lead">{standalone ? 'Discover destinations and find your tourist visa pathway.' : 'Explore destinations. Discover your possibilities.'}</p>
    </div>
    <div className={`globe-layout${standalone ? ' explore-page-layout' : ''}`}>
      <div className="globe-view" ref={view} aria-label="Earth explorer">
        <div className={`globe-static${ready ? ' is-ready' : ''}`} aria-hidden="true"/>
        <div className="globe-orbit" aria-hidden="true"/>
        {loaded && !failed && <VisualBoundary fallback={<div className="globe-guide"><Globe2 size={14}/> Use the destination list to explore</div>}><Suspense fallback={null}><div className="globe-canvas"><GlobeCanvas countries={standalone ? filteredCountries : catalog.countries} selected={selected} command={command} onSelect={select} active={visible && tabVisible} onReady={onReady} onError={onError} showAllLabels={standalone}/></div></Suspense></VisualBoundary>}
        {ready && !failed && <div className="globe-tools"><button className="icon-button" type="button" onClick={() => send('in')} aria-label="Zoom in"><Plus/></button><button className="icon-button" type="button" onClick={() => send('out')} aria-label="Zoom out"><Minus/></button><button className="icon-button" type="button" onClick={() => standalone ? resetAll() : select(null)} aria-label="Reset globe view"><RotateCcw/></button></div>}
        <div className="globe-guide"><Globe2 size={14}/> {ready ? 'Drag to explore' : failed ? 'Use the destination list to explore' : 'Select a destination to explore'}</div>
      </div>
      {standalone ? <aside className="explore-sidebar">{filterPanel}{selectionPanel}</aside> : selectionPanel}
    </div>
  </div></section>;
}
import { Suspense, useEffect, useRef, useState } from 'react';
import { ArrowUp, ArrowUpRight, LogIn, Menu, Play, ScanLine, X } from 'lucide-react';
import { Link, NavLink, Outlet, useLocation } from 'react-router-dom';
import Brand from '@/components/Brand';
import { Loading } from '@/components/UI';
import { useCatalog } from '@/context/CatalogContext';
import { whatsappLink } from '@/lib/api';
import { BRAND, DISCLAIMER } from '@/lib/types';
import './layout.css';

const links = [['/', 'Home'], ['/countries', 'Explore Countries'], ['/about', 'About Us'], ['/contact', 'Contact']];

function RouteEffects() {
  const { pathname, hash } = useLocation();
  useEffect(() => {
    if (!/^#[a-z][a-z0-9-]*$/i.test(hash)) { window.scrollTo({ top: 0, behavior: 'instant' }); return; }
    const id = hash.slice(1);
    const scroll = () => {
      const element = document.getElementById(id);
      if (element) element.scrollIntoView({ block: 'start' });
      return !!element;
    };
    if (scroll()) return;
    const observer = new MutationObserver(() => { if (scroll()) observer.disconnect(); });
    observer.observe(document.getElementById('root')!, { subtree: true, childList: true });
    return () => observer.disconnect();
  }, [pathname, hash]);
  return null;
}

export default function SiteLayout({ replayIntro }: { replayIntro: () => void }) {
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  const { pathname } = useLocation();
  const { catalog } = useCatalog();
  const wa = whatsappLink(catalog.channels?.whatsapp, `Hello ${BRAND}, I would like to discuss a tourist visa consultation.`);
  useEffect(() => { setOpen(false); }, [pathname]);
  useEffect(() => {
    if (!open) return;
    const escape = (event: KeyboardEvent) => { if (event.key === 'Escape') { setOpen(false); menuButton.current?.focus(); } };
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [open]);
  return <>
    <RouteEffects/>
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="site-header" id="top">
      <div className="shell header-inner">
        <Brand/>
        <nav className={`primary-nav${open ? ' is-open' : ''}`} id="primary-nav" aria-label="Main navigation">
          {links.map(([to, label]) => <NavLink key={to} to={to} end={to === '/'} onClick={() => setOpen(false)}>{label}</NavLink>)}
          <Link className="mobile-track" to="/track" onClick={() => setOpen(false)}><ScanLine size={16}/> Track Application</Link>
          <Link className="mobile-login" to="/login" onClick={() => setOpen(false)}><LogIn size={16}/> Login</Link>
        </nav>
        <div className="header-actions">
          <Link className="button button-outline track-link" to="/track"><ScanLine aria-hidden="true"/> Track Application</Link>
          <Link className="button button-gold login-link" to="/login"><LogIn aria-hidden="true"/> Login</Link>
        </div>
        <button ref={menuButton} type="button" className="icon-button menu-toggle" onClick={() => setOpen(!open)} aria-expanded={open} aria-controls="primary-nav" aria-label={open ? 'Close menu' : 'Open menu'}>{open ? <X/> : <Menu/>}</button>
      </div>
    </header>
    <main id="main-content" tabIndex={-1}><Suspense fallback={<Loading/>}><Outlet/></Suspense></main>
    <footer className="site-footer">
      <div className="shell">
        <div className="footer-main">
          <div className="footer-brand"><Brand footer/><p>Personal guidance for your tourist visa journey.</p></div>
          <div className="footer-column"><h2>Explore</h2><Link to="/countries">Countries</Link><Link to="/#services">Tourist visa guidance</Link><Link to="/about">About us</Link></div>
          <div className="footer-column"><h2>Get in touch</h2><Link to="/contact">Book a consultation</Link><Link to="/portal">Customer portal</Link>{wa && <a href={wa} target="_blank" rel="noreferrer">WhatsApp <ArrowUpRight/></a>}{catalog.channels?.email && <a href={`mailto:${catalog.channels.email}`}>Email <ArrowUpRight/></a>}</div>
          <div className="footer-column"><h2>Resources</h2><Link to="/track">Track application</Link><Link to="/privacy">Privacy and data</Link><button type="button" onClick={replayIntro}><Play/> Replay intro</button></div>
        </div>
        <p className="footer-disclaimer">{DISCLAIMER}</p>
        <div className="footer-bottom"><span>&copy; {new Date().getFullYear()} {BRAND}</span><button type="button" className="back-top" onClick={() => window.scrollTo({ top: 0 })}>Back to top <ArrowUp size={16}/></button></div>
      </div>
    </footer>
  </>;
}
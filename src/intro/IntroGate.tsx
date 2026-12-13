import { lazy, Suspense, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ArrowUpRight, X } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { MeridianMark } from '@/components/Brand';
import { VisualBoundary } from '@/components/UI';
import { BRAND } from '@/lib/types';
import { webGLAvailable } from '@/lib/visibility';
import { getManifest, preloadSequence, WONDERS, type SequenceAssets } from './sequence';
import './intro.css';

const CinematicScene = lazy(() => import('./CinematicScene'));
const sessionKey = 'meridian-intro-seen-v1';
const seen = () => { try { return sessionStorage.getItem(sessionKey) === 'yes'; } catch { return true; } };
const remember = () => { try { sessionStorage.setItem(sessionKey, 'yes'); } catch { /* Storage may be blocked. */ } };
type View = 'closed' | 'loading' | 'playing' | 'unavailable';

export default function IntroGate({ children }: { children: (replay: () => void) => ReactNode }) {
  const [view, setView] = useState<View>('closed');
  const [assets, setAssets] = useState<SequenceAssets>();
  const [reason, setReason] = useState('The cinematic introduction is not available yet.');
  const [shot, setShot] = useState(0);
  const [final, setFinal] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const request = useRef<AbortController>(null);
  const automatic = useRef<AbortController>(null);
  const { pathname, hash } = useLocation();
  const navigate = useNavigate();

  const close = useCallback(() => {
    request.current?.abort(); setView('closed'); setAssets(undefined); setShot(0); setFinal(false);
  }, []);
  const failed = useCallback(() => { setReason('This device could not render the cinematic introduction.'); setView('unavailable'); setAssets(undefined); }, []);
  const complete = useCallback(() => setFinal(true), []);

  const start = useCallback(async (manual: boolean) => {
    request.current?.abort();
    const controller = new AbortController();
    request.current = controller;
    if (!manual) automatic.current = controller;
    const { signal } = controller;
    const timeout = window.setTimeout(() => controller.abort('Timed out'), 24000);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const unavailable = (message: string) => { setReason(message); setView('unavailable'); };
    try {
      if (reduced) { if (manual) unavailable('The cinematic introduction is paused because reduced motion is enabled.'); return; }
      if (manual) setView('loading');
      const frames = await getManifest(signal);
      if (signal.aborted) { if (signal.reason === 'Timed out' && manual) unavailable('The introduction could not be loaded. Please try again later.'); return; }
      if (!frames) { if (manual) unavailable('The cinematic introduction is not available yet.'); return; }
      if (!webGLAvailable()) { if (manual) failed(); return; }
      remember();
      setView('loading'); setFinal(false); setShot(0);
      const prepared = await preloadSequence(frames, window.matchMedia('(max-width: 730px)').matches, signal);
      if (!signal.aborted) { setAssets(prepared); setView('playing'); }
    } catch {
      if (!signal.aborted || signal.reason === 'Timed out') unavailable('The complete introduction could not be loaded. You can continue to the website.');
    } finally { window.clearTimeout(timeout); }
  }, [failed]);

  useEffect(() => {
    if (pathname !== '/' || hash || seen()) return;
    const timer = window.setTimeout(() => { void start(false); }, 420);
    return () => { window.clearTimeout(timer); automatic.current?.abort(); };
  }, [pathname, hash, start]);
  useEffect(() => () => request.current?.abort(), []);
  useEffect(() => {
    const element = dialog.current;
    if (!element) return;
    if (view === 'closed') { if (element.open) element.close(); return; }
    if (!element.open) element.showModal();
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = previous; };
  }, [view]);

  const wonder = WONDERS[shot - 5];
  const proceed = () => { close(); navigate('/#explore'); };
  const pending = <div className="intro-message"><MeridianMark className="brand-mark"/><p className="kicker center">{BRAND}</p><p role="status">Preparing the introduction...</p></div>;

  return <>{children(() => { void start(true); })}<dialog ref={dialog} className={`intro-dialog${view === 'unavailable' ? ' intro-notice' : ''}`} aria-label="Cinematic introduction" onCancel={event => { event.preventDefault(); close(); }}>
    {view !== 'closed' && <button type="button" className="button button-outline intro-skip" onClick={close} autoFocus>{view === 'unavailable' ? 'Close' : 'Skip Intro'} <X/></button>}
    {view === 'loading' && pending}
    {view === 'playing' && assets && <VisualBoundary fallback={<IntroFailure onError={failed}/> }><Suspense fallback={pending}><CinematicScene assets={assets} onShot={setShot} onComplete={complete} onError={failed}/></Suspense></VisualBoundary>}
    {view === 'playing' && wonder && !final && <div className="intro-caption" key={wonder.name}><p className="kicker">{wonder.country}</p><p>{wonder.name}</p></div>}
    {view === 'playing' && final && <div className="intro-final"><h2>{BRAND}</h2><button type="button" className="button button-gold" onClick={proceed}>Start Your Journey <ArrowUpRight/></button></div>}
    {view === 'unavailable' && <div className="intro-message"><MeridianMark className="brand-mark"/><p className="kicker center">{BRAND}</p><h2 className="heading">The Meridian <em>journey.</em></h2><p className="muted">{reason}</p><button className="button button-gold" type="button" onClick={close}>Continue to website <ArrowUpRight/></button></div>}
  </dialog></>;
}

function IntroFailure({ onError }: { onError: () => void }) {
  useEffect(onError, [onError]);
  return null;
}
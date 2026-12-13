import { Link } from 'react-router-dom';
import { BRAND } from '@/lib/types';

export function MeridianMark({ className }: { className?: string }) {
  return <img className={className} src="/meridian-logo.png" alt="" aria-hidden="true"/>;
}

export default function Brand({ footer = false }: { footer?: boolean }) {
  return <Link to="/" aria-label={`${BRAND} Home`} className={`brand${footer ? ' brand-footer' : ''}`}>
    <MeridianMark className="brand-mark"/>
    <span className="brand-type" aria-hidden="true"><span>PRIME MERIDIAN</span><span>OVERSEAS</span></span>
  </Link>;
}
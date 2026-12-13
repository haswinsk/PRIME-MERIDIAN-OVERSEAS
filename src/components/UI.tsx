import { Component, type ReactNode } from 'react';
import { ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import { DISCLAIMER } from '@/lib/types';

export function Action({ to, children, variant = 'gold', className = '' }: { to: string; children: ReactNode; variant?: 'gold' | 'outline' | 'plain'; className?: string }) {
  return <Link to={to} className={`button button-${variant} ${className}`}>{children}<ArrowUpRight aria-hidden="true"/></Link>;
}

export function PageHeading({ label, title, description }: { label: string; title: ReactNode; description?: string }) {
  return <div className="page-heading"><div className="shell"><p className="kicker">{label}</p><h1 className="display">{title}</h1>{description && <p className="section-lead">{description}</p>}</div></div>;
}

export function Disclaimer() { return <p className="notice">{DISCLAIMER}</p>; }
export function Loading({ children = 'Loading' }: { children?: ReactNode }) { return <div role="status" className="route-loading">{children}</div>; }
export function Feedback({ message, type = 'error' }: { message: string; type?: 'error' | 'success' }) { return message ? <p role={type === 'error' ? 'alert' : 'status'} className={`notice ${type}`}>{message}</p> : null; }

export class VisualBoundary extends Component<{ fallback: ReactNode; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() { return this.state.failed ? this.props.fallback : this.props.children; }
}
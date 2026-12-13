import { useEffect, useState } from 'react';
import { ArrowUpRight, BriefcaseBusiness, ClipboardList, FileText, Globe2, LayoutDashboard, LogOut, Users } from 'lucide-react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import Brand from '@/components/Brand';
import { Action, Feedback, Loading } from '@/components/UI';
import { useSession } from '@/context/SessionContext';
import { apiError, formattedDate } from '@/lib/api';
import { usePage } from '@/lib/page';
import { ApplicationsAdmin, CustomersAdmin, EnquiriesAdmin } from './Casework';
import { ContentAdmin, CountriesAdmin } from './Editorial';
import { DataStatus, EditorHeading, useResource, type Integrations } from './core';
import '@/layout/layout.css';
import '@/pages/public.css';
import '@/pages/workspace.css';
import './admin.css';

const menu = [
  { key: 'overview', label: 'Overview', icon: LayoutDashboard }, { key: 'countries', label: 'Countries & visas', icon: Globe2 },
  { key: 'enquiries', label: 'Enquiries', icon: ClipboardList }, { key: 'applications', label: 'Applications', icon: BriefcaseBusiness },
  { key: 'customers', label: 'Customers', icon: Users }, { key: 'content', label: 'Website content', icon: FileText },
] as const;

type Overview = {
  totalEnquiries: number; newEnquiries: number; activeApplications: number; completedApplications: number; pendingDocuments: number;
  activity: { _id: string; action: string; reference?: string; createdAt: string }[]; integrations: Integrations;
};

function OverviewPanel({ data }: { data: Overview }) {
  return <div className="workspace-block"><EditorHeading title="Overview" description="A summary of current activity and service configuration."/>
    <dl className="admin-stats">{[['Total enquiries', data.totalEnquiries], ['New enquiries', data.newEnquiries], ['Active applications', data.activeApplications], ['Completed applications', data.completedApplications], ['Applications awaiting documents', data.pendingDocuments]].map(([label, amount]) => <div key={label}><dt>{label}</dt><dd>{amount}</dd></div>)}</dl>
    <div className="admin-overview-split">
      <div className="workspace-block"><h3>Recent activity</h3>{data.activity.length ? <ul className="workspace-list">{data.activity.map(item => <li key={item._id} className="workspace-item cluster justify-between"><span>{item.action}{item.reference && <span className="small muted"> / {item.reference}</span>}</span><time className="small muted" dateTime={item.createdAt}>{formattedDate(item.createdAt)}</time></li>)}</ul> : <p className="notice">No activity yet.</p>}</div>
      <div className="workspace-block"><h3>Integrations</h3><ul className="workspace-list">{[['Private document storage', data.integrations.documents], ['Approved image hosting', data.integrations.media], ['Admin enquiry email', data.integrations.email]].map(([name, enabled]) => <li key={String(name)} className="workspace-item cluster justify-between"><span>{name}</span><span className="small gold">{enabled ? 'Configured' : 'Not configured'}</span></li>)}</ul></div>
    </div>
  </div>;
}

function AdminWorkspace() {
  const [params, setParams] = useSearchParams();
  const area = menu.find(item => item.key === params.get('section'))?.key ?? 'overview';
  const overview = useResource<Overview>('/admin/overview');
  useEffect(() => { if (area === 'overview') overview.reload(); }, [area, overview.reload]);
  return <main className="admin-shell" id="main-content">
    <nav className="admin-nav" aria-label="Admin workspace">{menu.map(({ key, label, icon: Icon }) => <button key={key} type="button" aria-current={area === key ? 'page' : undefined} onClick={() => setParams(key === 'overview' ? {} : { section: key })}><Icon/><span>{label}</span></button>)}</nav>
    <div className="admin-main" key={area}>
      {area === 'overview' && <><DataStatus error={overview.error} loading={overview.loading} reload={overview.reload}/>{overview.data && <OverviewPanel data={overview.data}/>}</>}
      {area === 'countries' && <CountriesAdmin media={!!overview.data?.integrations.media}/>}
      {area === 'enquiries' && <EnquiriesAdmin/>}
      {area === 'applications' && <ApplicationsAdmin documents={!!overview.data?.integrations.documents}/>}
      {area === 'customers' && <CustomersAdmin/>}
      {area === 'content' && <ContentAdmin/>}
    </div>
  </main>;
}

export default function AdminPage() {
  usePage('Administration', true);
  const { user, status, error, refresh, signOut } = useSession();
  const navigate = useNavigate();
  const [signOutError, setSignOutError] = useState('');
  const [working, setWorking] = useState(false);
  useEffect(() => { if (status === 'idle') void refresh(); }, [status, refresh]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: 'instant' }); }, []);
  if (status === 'idle' || status === 'loading') return <Loading>Verifying staff access</Loading>;
  if (status === 'ready' && user?.role !== 'admin') return <Navigate to="/admin/login" replace/>;
  if (status === 'error') return <div className="shell section section-tight stack"><Brand/><Feedback message={error}/><div className="cluster"><button type="button" className="button button-outline" onClick={() => void refresh()}>Retry connection</button><Action to="/admin/login">Staff sign in</Action></div></div>;

  return <div className="admin-surface">
    <a className="skip-link" href="#main-content">Skip to content</a>
    <header className="site-header"><div className="shell admin-header"><Brand/><div className="cluster"><Link className="button button-plain public-site-link" to="/">Public site <ArrowUpRight/></Link><button className="button button-outline button-sm" disabled={working} type="button" onClick={async () => { setWorking(true); try { await signOut(); navigate('/admin/login', { replace: true }); } catch (problem) { setSignOutError(apiError(problem)); } finally { setWorking(false); } }}><LogOut/> Sign out</button></div></div></header>
    <div className="shell admin-title"><p className="kicker">Staff workspace</p><h1 className="display">Administration.</h1><p className="muted small">Signed in as {user?.name}.</p><Feedback message={signOutError}/></div>
    <AdminWorkspace/>
  </div>;
}
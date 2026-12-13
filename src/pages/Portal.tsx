import { useCallback, useEffect, useState, type FormEvent } from 'react';
import axios from 'axios';
import { ArrowUpRight, Bell, LockKeyhole, LogOut, ScanLine } from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { Action, Disclaimer, Feedback, Loading, PageHeading } from '@/components/UI';
import { ApplicationCard, EnquiryRow } from '@/components/Applications';
import { useSession } from '@/context/SessionContext';
import { api, apiError, formattedDate } from '@/lib/api';
import { name, phone } from '@/lib/forms';
import { usePage } from '@/lib/page';
import type { Application, Enquiry, Notification, User } from '@/lib/types';
import './public.css';
import './workspace.css';

type PortalData = { user: User; enquiries: Enquiry[]; applications: Application[]; notifications: Notification[] };
type Tracking = { application?: Application; enquiry?: Enquiry };

export function Track() {
  usePage('Track Application', true);
  const { user, status, refresh, error: sessionError } = useSession();
  const [reference, setReference] = useState('');
  const [result, setResult] = useState<Tracking>();
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  useEffect(() => { if (status === 'idle') void refresh(); }, [status, refresh]);
  async function track(event: FormEvent) {
    event.preventDefault(); setResult(undefined); setError('');
    const code = reference.trim().toUpperCase();
    if (!/^PMO-[EA]-[0-9A-F]{16}$/.test(code)) { setError('Enter your full PMO application or enquiry reference.'); return; }
    setWorking(true);
    try {
      const { data } = await api.get<Tracking>(`/portal/track/${encodeURIComponent(code)}`);
      if (!data?.application && !data?.enquiry) throw new Error('Missing result');
      setResult(data);
    } catch (problem) {
      if (axios.isAxiosError(problem) && problem.response?.status === 401) void refresh();
      setError(apiError(problem, 'Tracking is temporarily unavailable. Please try again.'));
    } finally { setWorking(false); }
  }
  return <><PageHeading label="Secure tracking" title={<>Track your <em>Application.</em></>} description="Use the reference we provided to see the latest update associated with your account."/>
    <div className="workspace-page"><div className="shell workspace-grid">
      <div className="workspace-block track-form">
        {(status === 'idle' || status === 'loading') ? <p role="status" className="muted">Checking your session...</p> : status === 'error' ? <><Feedback message={sessionError}/><div><button type="button" className="button button-outline" onClick={() => void refresh()}>Retry connection</button> <Link className="button button-plain" to="/login?continue=track">Go to sign in <ArrowUpRight/></Link></div></> : user?.role !== 'customer' ? <>
          <h2>Sign in to track</h2><p className="muted">To protect your information, a reference alone is not enough. Sign in with the customer account linked to the record.</p><div className="cluster"><Action to="/login?continue=track">Customer sign in</Action><Action to="/register?continue=track" variant="outline">Create an account</Action></div>
        </> : <><h2>Check your reference</h2><form className="form-panel" onSubmit={track}>
          <label className="field"><span>Application or enquiry reference</span><input value={reference} onChange={event => setReference(event.target.value)} placeholder="PMO-A-..." required maxLength={24} spellCheck={false} autoComplete="off"/></label>
          <Feedback message={error}/><div><button type="submit" className="button button-gold" disabled={working}><ScanLine/>{working ? 'Checking...' : 'Track application'}</button></div>
        </form>{result && <div aria-live="polite" className="workspace-list" aria-label="Tracking result">{result.application && <ApplicationCard item={result.application} showDetails/>}{result.enquiry && <EnquiryRow item={result.enquiry}/>}</div>}</>}
      </div>
      <div className="workspace-block"><p className="kicker"><LockKeyhole size={15}/> Your privacy</p><p className="muted small">Tracking shows the consultancy workflow, not a government decision or official processing estimate.</p><Disclaimer/><Link to="/contact" className="workspace-link gold small">Need help finding your reference? <ArrowUpRight/></Link></div>
    </div></div></>;
}

export default function Portal() {
  usePage('Customer Portal', true);
  const { user, status, error: sessionError, refresh, signIn, signOut } = useSession();
  const navigate = useNavigate();
  const [data, setData] = useState<PortalData>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [profileStatus, setProfileStatus] = useState<{ error: string; success: string }>({ error: '', success: '' });
  const [busy, setBusy] = useState(false);
  const customerId = user?.role === 'customer' ? user._id : undefined;

  useEffect(() => { if (status === 'idle') void refresh(); }, [status, refresh]);
  const reload = useCallback(async () => {
    if (!customerId) return;
    setError('');
    try {
      const result = await api.get<PortalData>('/portal/me');
      if (!Array.isArray(result.data?.applications)) throw new Error('Invalid portal response');
      setData(result.data);
    } catch (problem) {
      if (axios.isAxiosError(problem) && problem.response?.status === 401) void refresh();
      setError(apiError(problem, 'Could not load your records.'));
    } finally { setLoading(false); }
  }, [customerId, refresh]);
  useEffect(() => { void reload(); }, [reload]);

  if (status === 'idle' || status === 'loading') return <Loading>Opening your portal</Loading>;
  if (!customerId || !user) return <><PageHeading label="Customer portal" title={<>Your journey, <em>in one place.</em></>} description="Sign in to manage your profile, enquiries and applications securely."/><div className="shell section section-tight stack"><Feedback message={sessionError}/><div className="cluster"><Action to="/login">Sign in</Action><Action to="/register" variant="outline">Create an account</Action>{status === 'error' && <button className="button button-plain" type="button" onClick={() => void refresh()}>Retry connection</button>}</div></div></>;

  const update = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setProfileStatus({ error: '', success: '' });
    const form = new FormData(event.currentTarget);
    const given = name.safeParse(form.get('name'));
    const phoneValue = String(form.get('phone') ?? '').trim();
    if (!given.success || (phoneValue && !phone.safeParse(phoneValue).success)) return setProfileStatus({ error: 'Enter your name and, if supplied, a valid phone number.', success: '' });
    setBusy(true);
    try { const { data: updated } = await api.patch<User>('/portal/profile', { name: given.data, phone: phoneValue }); signIn(updated); setProfileStatus({ error: '', success: 'Profile saved.' }); }
    catch (problem) { setProfileStatus({ error: apiError(problem), success: '' }); }
    finally { setBusy(false); }
  };
  const leave = async () => { setBusy(true); try { await signOut(); navigate('/login', { replace: true }); } catch (problem) { setError(apiError(problem)); } finally { setBusy(false); } };
  const remove = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setProfileStatus({ error: '', success: '' }); setBusy(true);
    try { await api.delete('/portal/me', { data: { password: form.get('password'), confirmation: form.get('confirmation') } }); await refresh(); navigate('/', { replace: true }); }
    catch (problem) { setProfileStatus({ error: apiError(problem), success: '' }); }
    finally { setBusy(false); }
  };

  return <>
    <section className="page-heading"><div className="shell workspace-heading"><div><p className="kicker">Customer portal</p><h1 className="display">Your <em>journey.</em></h1><p className="section-lead">Welcome, {user.name}.</p></div><div className="cluster"><Action to="/track" variant="outline">Track a reference</Action><button type="button" className="button button-outline" disabled={busy} onClick={() => void leave()}><LogOut/> Sign out</button></div></div></section>
    <div className="workspace-page"><div className="shell workspace-grid">
      <div>
        <div className="workspace-block"><h2>Applications</h2><Feedback message={error}/>
          {error && <div><button className="button button-outline" type="button" onClick={() => void reload()}>Retry</button></div>}
          {loading ? <p className="muted" role="status">Loading your records...</p> : data && (data.applications.length ? <div className="workspace-list">{data.applications.map(item => <ApplicationCard key={item._id} item={item} refresh={() => void reload()}/>)}</div> : <p className="notice">No applications are linked to your account yet.</p>)}
        </div>
        {data && <><div className="workspace-block stacked"><h2>Enquiries</h2>{data.enquiries.length ? <div className="workspace-list">{data.enquiries.map(item => <EnquiryRow key={item._id} item={item}/>)}</div> : <p className="notice">No enquiries are linked to your account.</p>}<div><Action to="/contact" variant="outline">Send a new enquiry</Action></div></div>
        <div className="workspace-block stacked"><h2>Notifications</h2>{data.notifications.length ? <div className="workspace-list">{data.notifications.map(item => <div className="workspace-item cluster justify-between" key={item._id}><div><p className={item.read ? 'muted' : ''}>{!item.read && <Bell className="inline mr-2 gold" size={13}/>} {item.message}</p><p className="small muted">{formattedDate(item.createdAt)}</p></div>{!item.read && <button type="button" className="button button-outline" onClick={async () => { try { await api.patch(`/portal/notifications/${item._id}`); await reload(); } catch (problem) { setError(apiError(problem)); } }}>Mark read</button>}</div>)}</div> : <p className="notice">No notifications yet.</p>}</div></>}
      </div>
      <aside className="workspace-block"><h2>Profile</h2><p className="muted small">Account email: {user.email}</p><form className="form-panel" onSubmit={update} key={user._id}><label className="field"><span>Full name</span><input name="name" autoComplete="name" defaultValue={user.name} required maxLength={90}/></label><label className="field"><span>Phone number (optional)</span><input name="phone" type="tel" autoComplete="tel" defaultValue={user.phone}/></label><div><button className="button button-gold button-sm" type="submit" disabled={busy}>Save profile</button></div></form><Feedback message={profileStatus.error}/><Feedback message={profileStatus.success} type="success"/>
        <details className="settings-block"><summary>Delete my account</summary><form onSubmit={remove} className="form-panel"><p className="notice">Permanently deletes your account and linked records. You cannot delete an account with an open application.</p><label className="field"><span>Current password</span><input name="password" type="password" autoComplete="current-password" required/></label><label className="field"><span>Type DELETE to confirm</span><input name="confirmation" autoComplete="off" required pattern="DELETE"/></label><div><button disabled={busy} className="button button-outline button-sm danger-action" type="submit">Delete account permanently</button></div></form></details>
      </aside>
    </div></div>
  </>;
}
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowUpRight, LockKeyhole, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { ZodError } from 'zod';
import { Feedback } from '@/components/UI';
import { useSession } from '@/context/SessionContext';
import { api, apiError } from '@/lib/api';
import { email, name, password } from '@/lib/forms';
import type { User } from '@/lib/types';

export default function EnquiryLoginDialog({ onClose, onAuthenticated }: { onClose: () => void; onAuthenticated: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [working, setWorking] = useState(false);
  const [error, setError] = useState('');
  const { signIn } = useSession();

  useEffect(() => {
    const element = dialog.current;
    if (element && !element.open) element.showModal();
    return () => { if (element?.open) element.close(); };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (working) return;
    const form = event.currentTarget;
    setError('');
    setWorking(true);
    const values = new FormData(form);
    const address = String(values.get('email') ?? '');
    const secret = String(values.get('password') ?? '');
    try {
      const body = mode === 'register'
        ? { name: name.parse(String(values.get('name') ?? '')), email: email.parse(address), password: password.parse(secret) }
        : { email: email.parse(address), password: secret };
      const endpoint = mode === 'register' ? 'register' : 'login';
      const { data } = await api.post<User>(`/auth/${endpoint}`, body);
      if (!data?._id || data.role !== 'customer') throw new Error('Unexpected response');
      signIn(data);
      form.reset();
      onAuthenticated();
    } catch (problem) {
      setError(problem instanceof ZodError ? problem.issues[0]?.message ?? 'Check the supplied details.' : apiError(problem, 'We could not verify your account. Please try again.'));
    } finally {
      setWorking(false);
    }
  }

  return <dialog
    ref={dialog}
    className="enquiry-auth-dialog"
    aria-labelledby="enquiry-auth-title"
    aria-describedby="enquiry-auth-description"
    onCancel={event => { event.preventDefault(); onClose(); }}
    onClick={event => { if (event.target === dialog.current) onClose(); }}
  >
    <div className="enquiry-auth-content">
      <button type="button" className="icon-button enquiry-auth-close" aria-label="Close sign-in dialog" onClick={onClose}><X/></button>
      <p className="kicker"><LockKeyhole size={14}/> Secure customer access</p>
      <h2 className="heading" id="enquiry-auth-title">{mode === 'login' ? <>Welcome <em>back.</em></> : <>Create your <em>account.</em></>}</h2>
      <p className="section-lead" id="enquiry-auth-description">Please log in to continue submitting your enquiry.</p>
      <Feedback message={error}/>
      <form className="stack enquiry-auth-form" onSubmit={submit} key={mode}>
        {mode === 'register' && <label className="field"><span>Full name</span><input name="name" autoComplete="name" minLength={2} maxLength={90} required/></label>}
        <label className="field"><span>Email address</span><input name="email" type="email" autoComplete="email" maxLength={254} required/></label>
        <label className="field"><span>Password</span><input name="password" type="password" autoComplete={mode === 'register' ? 'new-password' : 'current-password'} minLength={mode === 'register' ? 12 : undefined} required/></label>
        <button type="submit" className="button button-gold" disabled={working}>{working ? 'Please wait...' : mode === 'login' ? 'Sign in' : 'Create account'} <ArrowUpRight aria-hidden="true"/></button>
      </form>
      <div className="enquiry-auth-links">
        {mode === 'login' && <Link to="/forgot-password" onClick={onClose}>Forgot password?</Link>}
        <button type="button" className="button-plain" onClick={() => { setError(''); setMode(mode === 'login' ? 'register' : 'login'); }}>
          {mode === 'login' ? 'New here? Create an account' : 'Already registered? Sign in'}
        </button>
      </div>
    </div>
  </dialog>;
}

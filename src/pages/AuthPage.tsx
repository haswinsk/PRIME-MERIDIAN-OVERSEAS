import { useMemo, useState } from 'react';
import { ArrowUpRight, LockKeyhole } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { z } from 'zod';
import { Feedback } from '@/components/UI';
import { useSession } from '@/context/SessionContext';
import { api, apiError } from '@/lib/api';
import { email, name, password } from '@/lib/forms';
import { usePage } from '@/lib/page';
import type { User } from '@/lib/types';
import './workspace.css';
import './public.css';

export type AuthMode = 'login' | 'register' | 'forgot' | 'reset' | 'admin';
const words = {
  login: ['Customer portal', 'Welcome', 'back.', 'Sign in to view your enquiries, appointments and application updates.', 'Sign in'],
  register: ['Customer portal', 'Create an', 'account.', 'Keep your enquiries and application updates in one secure place.', 'Create account'],
  forgot: ['Account recovery', 'Reset your', 'password.', 'Enter your account email to request a secure reset link.', 'Send reset link'],
  reset: ['Account recovery', 'Choose a new', 'password.', 'Use a unique password with at least 12 characters.', 'Save new password'],
  admin: ['Staff access', 'Admin', 'sign-in.', 'Authorized staff only. Staff accounts are provisioned privately.', 'Sign in as staff'],
};
type Values = { email: string; name: string; password: string; confirm: string };

export default function AuthPage({ mode }: { mode: AuthMode }) {
  const [label, main, emphasis, description, action] = words[mode];
  usePage(`${main} ${emphasis}`.replace(/\.$/, ''), true);
  const [params] = useSearchParams();
  const { hash } = useLocation();
  const token = new URLSearchParams(hash.slice(1)).get('token') || '';
  const navigate = useNavigate();
  const { signIn } = useSession();
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const track = params.get('continue') === 'track';
  const pathSuffix = track ? '?continue=track' : '';
  const hasEmail = mode !== 'reset';
  const hasPassword = mode !== 'forgot';
  const isNewPassword = mode === 'register' || mode === 'reset';
  const schema = useMemo(() => z.object({
    name: mode === 'register' ? name : z.string(), email: hasEmail ? email : z.string(),
    password: isNewPassword ? password : hasPassword ? z.string().min(1, 'Enter your password.').max(72) : z.string(),
    confirm: z.string(),
  }).refine(input => !isNewPassword || input.password === input.confirm, { path: ['confirm'], message: 'Passwords must match.' }), [mode, hasEmail, hasPassword, isNewPassword]);
  const { register, handleSubmit, formState: { isSubmitting, errors } } = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { name: '', email: '', password: '', confirm: '' } });
  const invalidToken = mode === 'reset' && !/^[a-zA-Z0-9_-]{43}$/.test(token);

  async function submit(values: Values) {
    setError(''); setMessage('');
    try {
      if (mode === 'forgot' || mode === 'reset') {
        const { data } = await api.post<{ message: string }>(`/auth/${mode}-password`, mode === 'forgot' ? { email: values.email } : { token, password: values.password });
        if (typeof data?.message !== 'string') throw new Error('Unexpected response');
        setMessage(data.message);
        return;
      }
      const endpoint = mode === 'admin' ? 'admin-login' : mode;
      const body = { email: values.email, password: values.password, ...(mode === 'register' ? { name: values.name } : {}) };
      const { data } = await api.post<User>(`/auth/${endpoint}`, body);
      if (!data?._id || data.role !== (mode === 'admin' ? 'admin' : 'customer')) throw new Error('Unexpected response');
      signIn(data);
      navigate(mode === 'admin' ? '/admin' : track ? '/track' : '/portal', { replace: true });
    } catch (problem) { setError(apiError(problem)); }
  }

  const errorText = (key: keyof Values) => errors[key]?.message ? <span className="field-error" id={`auth-${key}`}>{errors[key]?.message}</span> : null;
  const invalid = (key: keyof Values) => ({ 'aria-invalid': !!errors[key], 'aria-describedby': errors[key] ? `auth-${key}` : undefined });
  return <section className="access-page"><div className="shell access-shell">
    <div className="access-heading"><p className="kicker"><LockKeyhole size={14}/>{label}</p><h1 className="display">{main} <em>{emphasis}</em></h1><p className="section-lead">{description}</p></div>
    <div className="access-form">
      <Feedback message={error}/><Feedback message={message} type="success"/>
      {invalidToken ? <><p className="notice error">This reset link is missing or invalid.</p><Link to="/forgot-password" className="text-link">Request a new link <ArrowUpRight/></Link></> : !(message && mode === 'reset') &&
        <form className="stack" onSubmit={handleSubmit(submit)} noValidate>
          {mode === 'register' && <label className="field"><span>Full name</span><input {...register('name')} {...invalid('name')} autoComplete="name"/>{errorText('name')}</label>}
          {hasEmail && <label className="field"><span>Email address</span><input {...register('email')} {...invalid('email')} type="email" autoComplete={mode === 'register' ? 'email' : 'username'}/>{errorText('email')}</label>}
          {hasPassword && <label className="field"><span>{isNewPassword ? 'New password' : 'Password'}</span><input {...register('password')} {...invalid('password')} type="password" autoComplete={isNewPassword ? 'new-password' : 'current-password'}/>{errorText('password')}</label>}
          {isNewPassword && <label className="field"><span>Confirm password</span><input {...register('confirm')} {...invalid('confirm')} type="password" autoComplete="new-password"/>{errorText('confirm')}</label>}
          <button type="submit" className="button button-gold" disabled={isSubmitting}>{isSubmitting ? 'Please wait...' : action}<ArrowUpRight/></button>
        </form>}
      <div className="access-links">
        {mode === 'login' && <><Link to={`/forgot-password${pathSuffix}`}>Forgot password?</Link><Link to={`/register${pathSuffix}`}>Create an account <ArrowUpRight/></Link></>}
        {mode !== 'login' && mode !== 'admin' && <Link to={`/login${pathSuffix}`}>Back to sign in <ArrowUpRight/></Link>}
        {mode === 'admin' && <Link to="/">Return to the public site <ArrowUpRight/></Link>}
      </div>
    </div>
  </div></section>;
}
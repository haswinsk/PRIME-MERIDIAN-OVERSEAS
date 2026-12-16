import { useEffect, useRef, useState } from 'react';
import { ArrowUpRight, Check, MessageCircle } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useSearchParams } from 'react-router-dom';
import type { z } from 'zod';
import { Disclaimer, Feedback, PageHeading } from '@/components/UI';
import { useCatalog } from '@/context/CatalogContext';
import { useSession } from '@/context/SessionContext';
import { api, apiError, whatsappLink } from '@/lib/api';
import { enquirySchema, today, travelPurposes } from '@/lib/forms';
import { usePage } from '@/lib/page';
import { BRAND } from '@/lib/types';
import EnquiryLoginDialog from './EnquiryLoginDialog';
import './public.css';

type FormInput = z.input<typeof enquirySchema>;
type Form = z.output<typeof enquirySchema>;
const draftKey = 'pmo-enquiry-draft';
const loginPendingKey = 'pmo-enquiry-login-pending';

function readDraft(): Partial<FormInput> {
  try {
    const parsed: unknown = JSON.parse(sessionStorage.getItem(draftKey) || 'null');
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    const values = parsed as Record<string, unknown>;
    const text = (key: string) => typeof values[key] === 'string' ? values[key] as string : undefined;
    return {
      fullName: text('fullName'), email: text('email'), phone: text('phone'), nationality: text('nationality'),
      currentCountry: text('currentCountry'), destinationCountry: text('destinationCountry'), visaCategory: 'tourist',
      travellerCount: typeof values.travellerCount === 'number' && Number.isFinite(values.travellerCount) ? values.travellerCount : undefined,
      travelPurpose: text('travelPurpose'), travelDate: text('travelDate'), message: text('message'),
      consent: typeof values.consent === 'boolean' ? values.consent : undefined, website: '',
    };
  } catch { return {}; }
}

function clearDraft() {
  try {
    sessionStorage.removeItem(draftKey);
    sessionStorage.removeItem(loginPendingKey);
    return true;
  } catch { return false; }
}

export default function Contact() {
  const { catalog } = useCatalog();
  const { user, status: sessionStatus, refresh } = useSession();
  usePage('Tourist Visa Assistance', false, catalog.site.contactDescription);
  const [params] = useSearchParams();
  const initialCountry = catalog.countries.find(country => country.slug === params.get('country'));
  const [initialDraft] = useState(readDraft);
  const [error, setError] = useState('');
  const [formMessage, setFormMessage] = useState('');
  const [reference, setReference] = useState('');
  const [copied, setCopied] = useState(false);
  const [loginOpen, setLoginOpen] = useState(() => {
    try { return sessionStorage.getItem(loginPendingKey) === 'true'; } catch { return false; }
  });
  const submissionLock = useRef(false);
  const draftEnabled = useRef(true);
  const submitButton = useRef<HTMLButtonElement>(null);
  const hadDraft = useRef(Object.keys(initialDraft).length > 0);
  const { register, handleSubmit, control, getFieldState, setValue, reset, formState: { errors, isSubmitting } } = useForm<FormInput, unknown, Form>({
    resolver: zodResolver(enquirySchema), defaultValues: { fullName: '', email: '', phone: '', nationality: '', currentCountry: '', destinationCountry: initialCountry?.slug ?? '', visaCategory: 'tourist', travellerCount: 1, travelPurpose: '', travelDate: '', message: '', consent: false, website: '', ...initialDraft },
  });
  const watchedForm = useWatch({ control });
  const selected = useWatch({ control, name: 'destinationCountry' });
  const presetCountry = initialCountry?.slug;
  useEffect(() => {
    if (!hadDraft.current && presetCountry && !getFieldState('destinationCountry').isDirty) {
      setValue('destinationCountry', presetCountry);
      if (!getFieldState('visaCategory').isDirty) setValue('visaCategory', 'tourist');
    }
  }, [presetCountry, getFieldState, setValue]);
  useEffect(() => { if (sessionStatus === 'idle') void refresh(); }, [sessionStatus, refresh]);
  useEffect(() => {
    if (sessionStatus !== 'ready' || !user || !loginOpen) return;
    setLoginOpen(false);
    try { sessionStorage.removeItem(loginPendingKey); } catch { setFormMessage('Your enquiry remains on this page, but could not be saved for a page refresh.'); }
    setFormMessage("You're logged in. Your enquiry details are ready for submission.");
  }, [sessionStatus, user, loginOpen]);
  useEffect(() => {
    if (reference || !draftEnabled.current) return;
    try {
      const { website: _website, ...draft } = watchedForm;
      sessionStorage.setItem(draftKey, JSON.stringify(draft));
    } catch { setFormMessage('Your enquiry remains on this page, but could not be saved for a page refresh.'); }
  }, [watchedForm, reference]);
  const destination = catalog.countries.find(country => country.slug === selected);
  const selectedVisa = destination?.visas.find(item => item.key === 'tourist');
  const whatsapp = whatsappLink(catalog.channels?.whatsapp, `Hello ${BRAND}, I would like a tourist visa consultation${destination ? ` about travelling to ${destination.name}` : ''}.`);
  const countryField = register('destinationCountry');

  async function submit(form: Form) {
    if (submissionLock.current || isSubmitting) return;
    if (sessionStatus !== 'ready') {
      setError('We could not verify your secure session. Please retry the connection before sending your enquiry.');
      return;
    }
    if (!user) {
      setError('');
      setFormMessage('');
      try { sessionStorage.setItem(loginPendingKey, 'true'); } catch { /* The in-memory form remains available. */ }
      setLoginOpen(true);
      return;
    }
    submissionLock.current = true;
    setError('');
    setFormMessage('');
    try {
      const { data } = await api.post<{ reference: string }>('/public/enquiries', form);
      if (!data?.reference || !/^PMO-E-[A-Z0-9]+$/.test(data.reference)) throw new Error('Unexpected response');
      const cleared = clearDraft();
      draftEnabled.current = false;
      setReference(data.reference);
      if (!cleared) setFormMessage('Your enquiry was received, but this browser could not clear its saved draft.');
    } catch (problem) { setError(apiError(problem, 'We could not send your enquiry. Your details have not been confirmed as received. Please try again.')); }
    finally { submissionLock.current = false; }
  }

  function closeLogin() {
    setLoginOpen(false);
    try { sessionStorage.removeItem(loginPendingKey); } catch { setFormMessage('Your enquiry is still here, but this browser could not update its saved sign-in state.'); }
    submitButton.current?.focus();
  }

  function authenticated() {
    setLoginOpen(false);
    try { sessionStorage.removeItem(loginPendingKey); } catch { setFormMessage('Your enquiry is ready, but this browser could not update its saved sign-in state.'); }
    setError('');
    setFormMessage("You're logged in. Your enquiry details are ready for submission.");
    submitButton.current?.focus();
  }

  function discardEnquiry() {
    if (!window.confirm('Discard this enquiry and clear the saved details?')) return;
    clearDraft();
    draftEnabled.current = false;
    reset({ fullName: '', email: '', phone: '', nationality: '', currentCountry: '', destinationCountry: initialCountry?.slug ?? '', visaCategory: 'tourist', travellerCount: 1, travelPurpose: '', travelDate: '', message: '', consent: false, website: '' });
    setError('');
    setFormMessage('');
  }

  const issue = (field: keyof Form) => errors[field]?.message ? <span className="field-error" id={`error-${field}`}>{errors[field]?.message}</span> : null;
  const inputProps = (field: keyof Form) => ({ 'aria-invalid': !!errors[field], 'aria-describedby': errors[field] ? `error-${field}` : undefined });

  return <><PageHeading label="Start your journey" title={<>Get Tourist Visa <em>Assistance.</em></>} description="Tell us about your travel plans. We will use these details to discuss tourist visa guidance for your journey."/>
    <section className="section section-tight"><div className="shell contact-layout">
      <div className="contact-side section-title"><p className="kicker">Contact us</p><h2 className="heading">Let's talk <em>next steps.</em></h2><p className="section-lead">A first consultation begins with your destination and tourist travel plans. You do not need to provide identity documents.</p><Disclaimer/>
        {whatsapp && <a href={whatsapp} target="_blank" rel="noreferrer" className="button button-outline"><MessageCircle/> Contact on WhatsApp</a>}
        <div className="stack small muted mt-4">
          {catalog.channels?.email && <p>Email: <a className="gold" href={`mailto:${catalog.channels.email}`}>{catalog.channels.email}</a></p>}
          {catalog.channels?.phone && <p>Phone: <a className="gold" href={`tel:${catalog.channels.phone.replace(/[^\d+]/g, '')}`}>{catalog.channels.phone}</a></p>}
          {catalog.channels?.address && <p>Office: {catalog.channels.address}</p>}
          {catalog.channels?.businessHours && <p>Business hours: {catalog.channels.businessHours}</p>}
          {catalog.channels?.socialLinks?.map(link => <p key={link.url}><a className="gold" href={link.url} target="_blank" rel="noreferrer">{link.label} <ArrowUpRight size={13}/></a></p>)}
        </div>
      </div>
      {reference ? <div className="form-panel" role="status"><p className="kicker"><Check size={17}/> Enquiry received</p><h2 className="heading">Thank you.</h2><p>Keep this enquiry reference for any follow-up:</p><p className="results-reference">{reference}</p><div className="cluster"><button className="button button-outline" type="button" onClick={async () => { try { await navigator.clipboard.writeText(reference); setCopied(true); } catch { setCopied(false); } }}>{copied ? 'Copied' : 'Copy reference'}</button><button className="button button-plain" type="button" onClick={() => { reset({ fullName: '', email: '', phone: '', nationality: '', currentCountry: '', destinationCountry: initialCountry?.slug ?? '', visaCategory: 'tourist', travellerCount: 1, travelPurpose: '', travelDate: '', message: '', consent: false, website: '' }); draftEnabled.current = true; setReference(''); setCopied(false); }}>Send another enquiry <ArrowUpRight/></button></div></div> :
        <form className="form-panel" onSubmit={handleSubmit(submit)} onChange={() => { draftEnabled.current = true; }} noValidate aria-label="Visa consultation enquiry">
          <div className="enquiry-form-heading"><p className="kicker">Your consultation</p><h2 className="heading">A few details <em>to begin.</em></h2><p className="small muted">Fields marked required help us prepare for your consultation.</p></div>
          <Feedback message={error}/>
          <div className="form-grid">
            <h3 className="enquiry-form-section">About you</h3>
            <label className="field"><span>Full name</span><input {...register('fullName')} {...inputProps('fullName')} autoComplete="name" placeholder="Your full name"/>{issue('fullName')}</label>
            <label className="field"><span>Email address</span><input {...register('email')} {...inputProps('email')} type="email" autoComplete="email" placeholder="you@example.com"/>{issue('email')}</label>
            <label className="field"><span>Mobile number (with country code)</span><input {...register('phone')} {...inputProps('phone')} type="tel" inputMode="tel" autoComplete="tel" placeholder="+1 416 555 0123"/>{issue('phone')}</label>
            <label className="field"><span>Nationality</span><input {...register('nationality')} {...inputProps('nationality')} autoComplete="country-name" placeholder="Your nationality"/>{issue('nationality')}</label>
            <h3 className="enquiry-form-section">Your travel plans</h3>
            <label className="field"><span>Current country</span><input {...register('currentCountry')} {...inputProps('currentCountry')} autoComplete="country-name" placeholder="Country of residence"/>{issue('currentCountry')}</label>
            <label className="field"><span>Destination country</span><select aria-label="Destination country" {...countryField} {...inputProps('destinationCountry')} onChange={event => { void countryField.onChange(event); setValue('visaCategory', 'tourist'); }}><option value="">Select a destination</option>{catalog.countries.map(country => <option key={country.slug} value={country.slug}>{country.name}</option>)}<option value="not-sure">Other / not sure</option></select>{issue('destinationCountry')}</label>
            <label className="field"><span>Visa category</span><select aria-label="Visa category" {...register('visaCategory')} {...inputProps('visaCategory')}><option value="tourist">{selectedVisa?.label ?? 'Tourist'} visa</option></select>{issue('visaCategory')}</label>
            <label className="field"><span>Travel purpose</span><select aria-label="Travel purpose" {...register('travelPurpose')} {...inputProps('travelPurpose')}><option value="">Select a purpose</option>{travelPurposes.map(purpose => <option key={purpose}>{purpose}</option>)}</select>{issue('travelPurpose')}</label>
            <label className="field"><span>Expected travel date <span className="muted">(optional)</span></span><input {...register('travelDate')} {...inputProps('travelDate')} type="date" min={today()}/>{issue('travelDate')}</label>
            <label className="field"><span>Number of travellers</span><input {...register('travellerCount', { valueAsNumber: true })} {...inputProps('travellerCount')} type="number" inputMode="numeric" min="1" max="20"/>{issue('travellerCount')}</label>
            <label className="field full"><span>Message <span className="muted">(optional)</span></span><textarea {...register('message')} {...inputProps('message')} maxLength={1500} placeholder="What would you like help with? Please leave out passport and identity details."/>{issue('message')}</label>
          </div>
          <div className="form-trap" aria-hidden="true"><label>Website<input {...register('website')} tabIndex={-1} autoComplete="off"/></label></div>
          <label className="check-line"><input type="checkbox" {...register('consent')} {...inputProps('consent')}/><span>I agree to be contacted about this enquiry. Read the <Link to="/privacy">privacy information</Link>.</span></label>{issue('consent')}
          <Feedback message={formMessage} type="success"/>
          <div className="enquiry-form-actions"><button ref={submitButton} className="button button-gold" type="submit" disabled={isSubmitting || sessionStatus === 'idle' || sessionStatus === 'loading'}>{isSubmitting ? 'Sending...' : sessionStatus === 'loading' || sessionStatus === 'idle' ? 'Checking secure session...' : 'Send Enquiry'} <ArrowUpRight/></button>{sessionStatus === 'error' && <button className="button button-outline" type="button" onClick={() => void refresh()}>Retry secure session</button>}<button className="button button-plain enquiry-discard" type="button" onClick={discardEnquiry}>Discard enquiry</button></div>
        </form>}
    </div></section>{loginOpen && <EnquiryLoginDialog onClose={closeLogin} onAuthenticated={authenticated}/>}</>;
}
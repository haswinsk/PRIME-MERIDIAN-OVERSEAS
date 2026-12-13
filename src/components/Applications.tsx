import { useState } from 'react';
import { ArrowDownToLine, ChevronRight, Upload } from 'lucide-react';
import { Feedback } from '@/components/UI';
import { useCatalog } from '@/context/CatalogContext';
import { api, apiError, formattedDate } from '@/lib/api';
import type { Application, DocumentRequest, Enquiry } from '@/lib/types';

export function useDestinationName() {
  const { catalog } = useCatalog();
  return (slug: string) => catalog.countries.find(country => country.slug === slug)?.name ?? (slug === 'not-sure' ? 'Other / not sure' : slug.replace(/-/g, ' ').replace(/\b\w/g, char => char.toUpperCase()));
}

export function DocumentControls({ item, path, editable, onChange }: { item: DocumentRequest; path: string; editable: boolean; onChange?: () => void }) {
  const [error, setError] = useState('');
  const [working, setWorking] = useState(false);
  const [url, setUrl] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const execute = async (task: () => Promise<void>) => {
    setWorking(true); setError(''); setUrl('');
    try { await task(); } catch (problem) { setError(apiError(problem, 'We could not complete this document request.')); }
    finally { setWorking(false); }
  };
  function upload() {
    if (!file) return setError('Choose a PDF, JPG or PNG document.');
    if (file.size > 8 * 1024 * 1024) return setError('Choose a file smaller than 8 MB.');
    void execute(async () => { const data = new FormData(); data.append('file', file); await api.post(path, data); setFile(null); onChange?.(); });
  }
  function download() {
    void execute(async () => {
      const { data } = await api.get<{ url: string }>(`${path}/link`);
      const link = new URL(data.url);
      if (link.protocol !== 'https:' && !(import.meta.env.DEV && link.protocol === 'http:' && ['localhost','127.0.0.1'].includes(link.hostname))) throw new Error('Unexpected download URL');
      setUrl(link.href);
    });
  }
  return <div className="document-row"><h3>{item.title}</h3>{item.description && <p>{item.description}</p>}
    {item.document ? <><p>Uploaded {formattedDate(item.document.uploadedAt)}</p><div className="cluster"><button className="button button-outline" type="button" onClick={download} disabled={working}><ArrowDownToLine/>{working ? 'Please wait...' : 'Create download link'}</button>{editable && <button type="button" className="button button-outline danger-action" disabled={working} onClick={() => { if (window.confirm('Remove this private attachment?')) void execute(async () => { await api.delete(path); onChange?.(); }); }}>Remove upload</button>}</div></> : editable ? <div className="cluster"><input key={item._id} aria-label={`Choose ${item.title}`} type="file" accept="application/pdf,image/jpeg,image/png" onChange={event => setFile(event.target.files?.[0] ?? null)}/><button className="button button-outline" type="button" onClick={upload} disabled={working || !file}><Upload/>{working ? 'Uploading...' : 'Upload privately'}</button></div> : <p>Awaiting document.</p>}
    {url && <p><a href={url} target="_blank" rel="noreferrer" className="text-link">Download the private file <ArrowDownToLine/></a> <span className="muted">Expires after 60 seconds.</span></p>}
    <Feedback message={error}/>
  </div>;
}

export function ApplicationCard({ item, showDetails = false, refresh }: { item: Application; showDetails?: boolean; refresh?: () => void }) {
  const destination = useDestinationName();
  const service = item.visaCategory === 'tourist' ? 'Tourist visa' : 'Visa application';
  return <details className="workspace-item" open={showDetails || undefined}>
    <summary><span><strong>{item.reference}</strong><br/><span className="small muted">{destination(item.destinationCountry)} / {service}</span></span><span className="cluster"><span className="status-label">{item.status}</span><ChevronRight size={17} className="chevron"/></span></summary>
    <div className="details-body">
      <p className="small muted">Last updated {formattedDate(item.updatedAt)}</p>
      {item.appointment && <div className="notice"><strong>Appointment</strong><p>{new Date(item.appointment.at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })} / {item.appointment.location}</p>{item.appointment.note && <p>{item.appointment.note}</p>}</div>}
      <div><h3>Status history</h3><ol className="status-history">{[...item.history].reverse().map((entry, index) => <li key={index}><span>{entry.status}</span><time className="muted" dateTime={entry.createdAt}>{formattedDate(entry.createdAt)}</time></li>)}</ol></div>
      {item.customerUpdates?.length ? <div><h3>Updates from your consultant</h3><ol className="status-history">{[...item.customerUpdates].reverse().map((update, index) => <li key={`${update.createdAt}-${index}`}><span>{update.message}</span><time className="muted" dateTime={update.createdAt}>{formattedDate(update.createdAt)}</time></li>)}</ol></div> : null}
      {item.documentRequests.length > 0 && <div className="stack"><h3>Requested documents</h3><p className="small muted">Only provide the documents requested below. Accepted files: PDF, JPG or PNG up to 8 MB.</p>
        {item.documentRequests.map(doc => <DocumentControls key={`${doc._id}:${doc.document?.uploadedAt ?? 'pending'}`} item={doc} path={`/portal/applications/${item._id}/documents/${doc._id}`} editable={!!refresh && item.status !== 'Completed'} onChange={refresh}/>)}</div>}
    </div>
  </details>;
}

export function EnquiryRow({ item }: { item: Enquiry }) {
  const destination = useDestinationName();
  return <div className="workspace-item cluster justify-between"><span><strong>{item.reference}</strong><br/><span className="small muted">{destination(item.destinationCountry)} / {formattedDate(item.createdAt)}</span></span><span className="status-label">{item.status}</span></div>;
}
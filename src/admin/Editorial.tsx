import { useState, type FormEvent } from 'react';
import { ArrowUpRight, FilePlus2, Plus, Trash2, Upload } from 'lucide-react';
import { Feedback } from '@/components/UI';
import { useCatalog } from '@/context/CatalogContext';
import { api } from '@/lib/api';
import { today } from '@/lib/forms';
import type { Country, Site, Visa } from '@/lib/types';
import { DataStatus, EditorHeading, useResource, useSave } from './core';

const blankCountry: Country = { name: '', slug: '', code: '', geoId: '', region: '', latitude: 0, longitude: 0, image: '', imageAlt: '', intro: '', officialUrl: '', featured: false, published: false, visas: [] };
const blankVisa: Visa = { key: '', label: '', overview: '', eligibility: '', officialUrl: '', documents: [], steps: [], processingText: '', processingSource: '', verifiedAt: '', published: false };
const cleanLines = (lines: string[]) => lines.map(line => line.trim()).filter(Boolean);

function VisaEditor({ visa, index, change, remove }: { visa: Visa; index: number; change: (visa: Visa) => void; remove: () => void }) {
  const [open, setOpen] = useState(!visa.label);
  const text = (key: keyof Visa, value: string) => change({ ...visa, [key]: value });
  return <details className="editor-detail" open={open} onToggle={event => setOpen(event.currentTarget.open)}><summary>{visa.label || `New visa category ${index + 1}`} <span className="small muted">{visa.published ? 'Published' : 'Draft'}</span></summary>
    <div className="form-grid editor-inner">
      <label className="field"><span>Category name</span><input value={visa.label} maxLength={60} onChange={event => text('label', event.target.value)} required/></label>
      <label className="field"><span>Category key</span><input value={visa.key} placeholder="tourist" maxLength={74} pattern="[a-z0-9]+(-[a-z0-9]+)*" onChange={event => text('key', event.target.value)} required/></label>
      <label className="field full"><span>Overview</span><textarea value={visa.overview} maxLength={2200} onChange={event => text('overview', event.target.value)} required/></label>
      <label className="field full"><span>Eligibility</span><textarea value={visa.eligibility} maxLength={2600} onChange={event => text('eligibility', event.target.value)} required/></label>
      <label className="field"><span>Documents (one item per line)</span><textarea value={visa.documents.join('\n')} onChange={event => change({ ...visa, documents: event.target.value.split('\n') })} required/></label>
      <label className="field"><span>Application steps (one step per line)</span><textarea value={visa.steps.join('\n')} onChange={event => change({ ...visa, steps: event.target.value.split('\n') })} required/></label>
      <label className="field full"><span>Official requirements URL</span><input type="url" value={visa.officialUrl} onChange={event => text('officialUrl', event.target.value)} required/></label>
      <label className="field full"><span>Verified processing information (optional)</span><textarea value={visa.processingText} maxLength={900} onChange={event => text('processingText', event.target.value)}/></label>
      <label className="field"><span>Official processing source</span><input type="url" value={visa.processingSource} onChange={event => text('processingSource', event.target.value)} required={!!visa.processingText}/></label>
      <label className="field"><span>Information review date</span><input type="date" max={today()} value={visa.verifiedAt} onChange={event => text('verifiedAt', event.target.value)} required={!!visa.processingText}/></label>
      <div className="full cluster justify-between"><label className="check-line"><input type="checkbox" checked={visa.published} onChange={event => change({ ...visa, published: event.target.checked })}/> Publish visa category</label><button type="button" className="button button-outline button-sm danger-action" onClick={remove}><Trash2/> Remove category</button></div>
    </div>
  </details>;
}

function CountryEditor({ country, mediaAvailable, onSaved, onDeleted }: { country?: Country; mediaAvailable: boolean; onSaved: (country: Country) => void; onDeleted: () => void }) {
  const [draft, setDraft] = useState(country ?? blankCountry);
  const [file, setFile] = useState<File | null>(null);
  const { busy, error, success, save } = useSave();
  const media = useSave();
  const field = <K extends keyof Country,>(key: K, value: Country[K]) => setDraft(previous => ({ ...previous, [key]: value }));
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    void save(async () => {
      const { name, slug, code, geoId, region, latitude, longitude, image, imageAlt, intro, officialUrl, featured, published, visas } = draft;
      const payload = { name, slug, code, geoId, region, latitude, longitude, image, imageAlt, intro, officialUrl, featured, published, visas: visas.map(visa => ({ ...visa, documents: cleanLines(visa.documents), steps: cleanLines(visa.steps) })) };
      const { data } = country?._id ? await api.put<Country>(`/admin/countries/${country._id}`, payload) : await api.post<Country>('/admin/countries', payload);
      setDraft(data); onSaved(data);
    }, 'Destination saved.');
  };
  const upload = () => {
    if (!file) return;
    void media.save(async () => { const body = new FormData(); body.append('file', file); const { data } = await api.post<{ url: string }>('/admin/media', body, { timeout: 35000 }); field('image', data.url); setFile(null); }, 'Image uploaded. Save the destination to publish the change.');
  };
  return <form className="form-panel" onSubmit={submit}>
    <EditorHeading title={country ? `Edit ${country.name}` : 'Add a country'} description="Use official government links and only publish information that has been reviewed."/>
    <Feedback message={error}/><Feedback message={success} type="success"/>
    <div className="form-grid">
      <label className="field"><span>Country name</span><input value={draft.name} onChange={event => field('name', event.target.value)} maxLength={80} required/></label>
      <label className="field"><span>URL slug</span><input value={draft.slug} onChange={event => field('slug', event.target.value)} maxLength={74} pattern="[a-z0-9]+(-[a-z0-9]+)*" required/></label>
      <label className="field"><span>Flag code (two lowercase letters)</span><input value={draft.code} onChange={event => field('code', event.target.value)} placeholder="ca" pattern="[a-z]{2}" maxLength={2} required/></label>
      <label className="field"><span>ISO numeric boundary ID</span><input value={draft.geoId} onChange={event => field('geoId', event.target.value)} placeholder="124" pattern="[0-9]{3}" maxLength={3} required/></label>
      <label className="field"><span>Latitude</span><input type="number" step="any" min="-89.9" max="89.9" value={draft.latitude} onChange={event => field('latitude', Number(event.target.value))} required/></label>
      <label className="field"><span>Longitude</span><input type="number" step="any" min="-180" max="180" value={draft.longitude} onChange={event => field('longitude', Number(event.target.value))} required/></label>
      <label className="field"><span>Region</span><input value={draft.region} onChange={event => field('region', event.target.value)} maxLength={60} required/></label>
      <label className="field"><span>Official authority URL</span><input type="url" value={draft.officialUrl} onChange={event => field('officialUrl', event.target.value)} required/></label>
      <label className="field full"><span>Introduction</span><textarea value={draft.intro} onChange={event => field('intro', event.target.value)} maxLength={1600} required/></label>
      <label className="field"><span>Image URL or /images/ path</span><input value={draft.image} onChange={event => field('image', event.target.value)}/></label>
      <label className="field"><span>Image description</span><input value={draft.imageAlt} onChange={event => field('imageAlt', event.target.value)} maxLength={180}/></label>
      <div className="full document-row"><p>{mediaAvailable ? 'Public destination photography only. JPG, PNG or WebP up to 8 MB.' : 'Cloudinary is not configured. You can still enter an approved image URL.'}</p>{mediaAvailable && <div className="cluster"><input aria-label="Choose approved public image" type="file" accept="image/jpeg,image/png,image/webp" onChange={event => setFile(event.target.files?.[0] ?? null)}/><button type="button" className="button button-outline button-sm" onClick={upload} disabled={!file || media.busy}><Upload/>{media.busy ? 'Uploading...' : 'Upload image'}</button></div>}<Feedback message={media.error}/><Feedback message={media.success} type="success"/></div>
      <label className="check-line"><input type="checkbox" checked={draft.featured} onChange={event => field('featured', event.target.checked)}/> Feature on homepage</label>
      <label className="check-line"><input type="checkbox" checked={draft.published} onChange={event => field('published', event.target.checked)}/> Publish destination</label>
    </div>
    <div className="stack"><div className="editor-heading"><h3>Visa categories</h3><button type="button" className="button button-outline button-sm" disabled={draft.visas.length >= 16} onClick={() => field('visas', [...draft.visas, { ...blankVisa }])}><Plus/> Add visa category</button></div>
      {draft.visas.map((visa, index) => <VisaEditor key={index} visa={visa} index={index} change={value => field('visas', draft.visas.map((item, i) => i === index ? value : item))} remove={() => field('visas', draft.visas.filter((_, i) => i !== index))}/>)}
    </div>
    <div className="cluster"><button type="submit" className="button button-gold" disabled={busy}>{busy ? 'Saving...' : 'Save destination'} <ArrowUpRight/></button>{country?._id && <button type="button" className="button button-outline danger-action" disabled={busy} onClick={() => { if (window.confirm(`Remove ${country.name} from the destination directory?`)) void save(async () => { await api.delete(`/admin/countries/${country._id}`); onDeleted(); }); }}><Trash2/> Delete country</button>}</div>
  </form>;
}

export function CountriesAdmin({ media }: { media: boolean }) {
  const { refresh } = useCatalog();
  const { data, error, loading, reload } = useResource<Country[]>('/admin/countries');
  const [selected, setSelected] = useState<Country | 'new' | null>(null);
  return <div className="workspace-block"><EditorHeading title="Countries and visas" description="Manage destination pages, map coordinates and published visa routes." action={<button className="button button-gold button-sm" type="button" onClick={() => setSelected('new')}><Plus/> Add country</button>}/>
    <DataStatus error={error} loading={loading} reload={reload}/>
    <div className="admin-edit-grid">
      <div className="admin-record-list">{data?.map(country => <button type="button" key={country._id} className={selected && selected !== 'new' && selected._id === country._id ? 'active' : ''} onClick={() => setSelected(country)}><span>{country.name}</span><span className="small muted">{country.published ? 'Published' : 'Draft'}</span></button>)}{data?.length === 0 && <p className="notice">No countries yet.</p>}</div>
      {selected ? <CountryEditor key={selected === 'new' ? 'new' : selected._id} country={selected === 'new' ? undefined : selected} mediaAvailable={media} onSaved={country => { setSelected(country); reload(); void refresh(); }} onDeleted={() => { setSelected(null); reload(); void refresh(); }}/> : <p className="notice">Select a country to edit it, or add a destination.</p>}
    </div>
  </div>;
}

function ContentEditor({ site }: { site: Site }) {
  const { refresh } = useCatalog();
  const [draft, setDraft] = useState(site);
  const { busy, error, success, save } = useSave(() => { void refresh(); });
  const set = <K extends keyof Site,>(key: K, value: Site[K]) => setDraft(previous => ({ ...previous, [key]: value }));
  return <form className="form-panel content-editor" onSubmit={event => { event.preventDefault(); void save(async () => { await api.put('/admin/site', draft); }, 'Website content published.'); }}>
    <div className="form-grid">
      <label className="field"><span>Homepage heading</span><input value={draft.heroLead} maxLength={40} onChange={event => set('heroLead', event.target.value)} required/></label>
      <label className="field"><span>Gold heading line</span><input value={draft.heroEmphasis} maxLength={40} onChange={event => set('heroEmphasis', event.target.value)} required/></label>
      <label className="field full"><span>Homepage summary</span><textarea value={draft.heroDescription} maxLength={180} onChange={event => set('heroDescription', event.target.value)} required/></label>
      <label className="field full"><span>Tourist visa service description</span><textarea value={draft.serviceDescription} maxLength={240} onChange={event => set('serviceDescription', event.target.value)} required/></label>
      <label className="field full"><span>Contact heading</span><input value={draft.contactHeading} maxLength={85} onChange={event => set('contactHeading', event.target.value)} required/></label>
      <label className="field full"><span>Contact summary</span><textarea value={draft.contactDescription} maxLength={240} onChange={event => set('contactDescription', event.target.value)} required/></label>
      <label className="field full"><span>About us overview</span><textarea value={draft.aboutOverview} maxLength={500} onChange={event => set('aboutOverview', event.target.value)} required/></label>
      <label className="field"><span>Mission</span><textarea value={draft.aboutMission} maxLength={700} onChange={event => set('aboutMission', event.target.value)} required/></label>
      <label className="field"><span>Vision</span><textarea value={draft.aboutVision} maxLength={700} onChange={event => set('aboutVision', event.target.value)} required/></label>
      <label className="field"><span>Service approach</span><textarea value={draft.aboutApproach} maxLength={1000} onChange={event => set('aboutApproach', event.target.value)} required/></label>
      <label className="field"><span>Why choose us</span><textarea value={draft.aboutWhyChoose} maxLength={700} onChange={event => set('aboutWhyChoose', event.target.value)} required/></label>
      <div className="full stack"><h3>Public contact details</h3><p className="small muted">Leave unconfirmed details empty. Only saved details are shown publicly.</p>
        <div className="form-grid">
          <label className="field"><span>Business email</span><input type="email" value={draft.contactEmail} onChange={event => set('contactEmail', event.target.value)} maxLength={254}/></label>
          <label className="field"><span>Business phone (international format)</span><input type="tel" value={draft.contactPhone} onChange={event => set('contactPhone', event.target.value)} placeholder="+1 416 555 0123" maxLength={25}/></label>
          <label className="field"><span>WhatsApp number (international format)</span><input type="tel" value={draft.whatsappNumber} onChange={event => set('whatsappNumber', event.target.value)} placeholder="+1 416 555 0123" maxLength={25}/></label>
          <label className="field"><span>Business hours (confirmed only)</span><input value={draft.businessHours} onChange={event => set('businessHours', event.target.value)} maxLength={240}/></label>
          <label className="field full"><span>Office address (confirmed only)</span><textarea value={draft.officeAddress} onChange={event => set('officeAddress', event.target.value)} maxLength={300}/></label>
        </div>
        <div className="stack"><div className="editor-heading"><h3>Social media links</h3><button type="button" className="button button-outline button-sm" disabled={draft.socialLinks.length >= 8} onClick={() => set('socialLinks', [...draft.socialLinks, { label: '', url: '' }])}><FilePlus2/> Add social link</button></div>
          {draft.socialLinks.map((link, index) => <div className="form-grid editor-group" key={index}><label className="field"><span>Platform name</span><input value={link.label} onChange={event => set('socialLinks', draft.socialLinks.map((item, i) => i === index ? { ...item, label: event.target.value } : item))} maxLength={40} required/></label><label className="field"><span>Public HTTPS URL</span><input type="url" value={link.url} onChange={event => set('socialLinks', draft.socialLinks.map((item, i) => i === index ? { ...item, url: event.target.value } : item))} required/></label><div className="full"><button type="button" className="button button-outline button-sm danger-action" onClick={() => set('socialLinks', draft.socialLinks.filter((_, i) => i !== index))}>Remove link</button></div></div>)}
        </div>
      </div>
    </div>
    <div className="stack"><div className="editor-heading"><h3>Frequently asked questions</h3><button type="button" className="button button-outline button-sm" disabled={draft.faqs.length >= 24} onClick={() => set('faqs', [...draft.faqs, { question: '', answer: '' }])}><FilePlus2/> Add question</button></div>
      {draft.faqs.map((item, index) => <div className="editor-group stack" key={index}><label className="field"><span>Question {index + 1}</span><input value={item.question} maxLength={165} onChange={event => set('faqs', draft.faqs.map((entry, i) => i === index ? { ...entry, question: event.target.value } : entry))} required/></label><label className="field"><span>Answer</span><textarea value={item.answer} maxLength={1500} onChange={event => set('faqs', draft.faqs.map((entry, i) => i === index ? { ...entry, answer: event.target.value } : entry))} required/></label><div><button type="button" className="button button-outline button-sm danger-action" onClick={() => set('faqs', draft.faqs.filter((_, i) => i !== index))}>Remove question</button></div></div>)}
    </div>
    <div className="stack"><div className="editor-heading"><h3>Testimonials</h3><button type="button" className="button button-outline button-sm" disabled={draft.testimonials.length >= 12} onClick={() => set('testimonials', [...draft.testimonials, { name: '', quote: '', description: '' }])}><FilePlus2/> Add testimonial</button></div><p className="notice">Only publish a client's words and identifying information with their explicit permission.</p>
      {draft.testimonials.map((item, index) => <div className="editor-group form-grid" key={index}>{(['name', 'description'] as const).map(key => <label className="field" key={key}><span>{key === 'name' ? 'Display name' : 'Optional attribution'}</span><input value={item[key]} maxLength={key === 'name' ? 80 : 120} required={key === 'name'} onChange={event => set('testimonials', draft.testimonials.map((entry, i) => i === index ? { ...entry, [key]: event.target.value } : entry))}/></label>)}<label className="field full"><span>Quote</span><textarea value={item.quote} maxLength={1000} required onChange={event => set('testimonials', draft.testimonials.map((entry, i) => i === index ? { ...entry, quote: event.target.value } : entry))}/></label><div className="full"><button type="button" className="button button-outline button-sm danger-action" onClick={() => set('testimonials', draft.testimonials.filter((_, i) => i !== index))}>Remove testimonial</button></div></div>)}
    </div>
    <Feedback message={error}/><Feedback message={success} type="success"/><div><button type="submit" className="button button-gold" disabled={busy}>{busy ? 'Saving...' : 'Publish changes'} <ArrowUpRight/></button></div>
  </form>;
}

export function ContentAdmin() {
  const { data, loading, error, reload } = useResource<Site>('/admin/site');
  return <div className="workspace-block"><EditorHeading title="Website content" description="Manage homepage copy, testimonials and frequently asked questions."/><DataStatus error={error} loading={loading} reload={reload}/>{data && <ContentEditor site={data}/>}</div>;
}
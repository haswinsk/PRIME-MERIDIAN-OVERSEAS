import { useState, type FormEvent } from 'react';
import { ChevronRight, FilePlus2, Plus, Trash2 } from 'lucide-react';
import { Feedback } from '@/components/UI';
import { DocumentControls, useDestinationName } from '@/components/Applications';
import { useCatalog } from '@/context/CatalogContext';
import { api, formattedDate } from '@/lib/api';
import { APPLICATION_STATUSES, ENQUIRY_STATUSES, type Application, type Enquiry, type Note, type User } from '@/lib/types';
import { DataStatus, EditorHeading, ListFilters, Pager, useAdminList, useResource, useSave } from './core';

const value = (form: FormData, key: string) => String(form.get(key) ?? '').trim();

function Notes({ notes }: { notes?: Note[] }) {
  return notes?.length ? <details className="editor-detail"><summary>Internal notes ({notes.length})</summary><div className="editor-inner stack">{[...notes].reverse().map((note, index) => <div className="note-line" key={index}><p>{note.text}</p><small className="muted">{formattedDate(note.createdAt)}</small></div>)}</div></details> : null;
}

function EnquiryEditor({ item, reload }: { item: Enquiry; reload: () => void }) {
  const destination = useDestinationName();
  const action = useSave(reload);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const element = event.currentTarget;
    const note = value(form, 'note'); const customerEmail = value(form, 'customerEmail');
    void action.save(async () => {
      await api.patch(`/admin/enquiries/${item._id}`, { status: value(form, 'status'), ...(note ? { note } : {}), ...(customerEmail ? { customerEmail } : {}) });
      element.reset();
    }, 'Enquiry updated.');
  };
  return <details className="workspace-item">
    <summary><span><strong>{item.fullName}</strong><br/><span className="small muted">{item.reference} / {destination(item.destinationCountry)}</span></span><span className="cluster"><span className="status-label">{item.status}</span><ChevronRight size={16} className="chevron"/></span></summary>
    <div className="details-body">
      <dl className="admin-data-grid">{[
        ['Email', item.email], ['Phone', item.phone], ['Nationality', item.nationality || 'Not specified'], ['Country of residence', item.currentCountry], ['Destination', destination(item.destinationCountry)],
        ['Visa category', item.visaCategory], ['Number of travellers', item.travellerCount ?? 'Not specified'], ['Travel purpose', item.travelPurpose], ['Expected travel', formattedDate(item.travelDate) || 'Not specified'],
        ['Received', formattedDate(item.createdAt)], ['Admin alert', item.notification || 'Not sent'], ['Customer account', item.customer ? 'Linked' : 'Not linked'],
      ].map(([label, val]) => <div key={label}><dt>{label}</dt><dd>{val}</dd></div>)}</dl>
      {item.message && <div className="notice"><strong>Customer message</strong><p className="break-words">{item.message}</p></div>}
      <Notes notes={item.notes}/>
      <Feedback message={action.error}/><Feedback message={action.success} type="success"/>
      <form className="form-grid" onSubmit={submit}>
        <label className="field"><span>Enquiry status</span><select name="status" key={item.status} defaultValue={item.status}>{ENQUIRY_STATUSES.map(status => <option key={status}>{status}</option>)}</select></label>
        {!item.customer && <label className="field"><span>Confirmed customer's account email (optional)</span><input name="customerEmail" type="email" placeholder="Verify identity before linking" autoComplete="off"/></label>}
        <label className="field full"><span>Add internal note (optional)</span><textarea name="note" maxLength={1600}/></label>
        <div className="cluster full"><button type="submit" className="button button-gold button-sm" disabled={action.busy}>{action.busy ? 'Saving...' : 'Save enquiry'}</button>
          {item.status === 'Closed' && <button type="button" className="button button-outline button-sm danger-action" disabled={action.busy} onClick={() => { if (window.confirm(`Permanently delete ${item.reference}?`)) void action.save(async () => { await api.delete(`/admin/enquiries/${item._id}`); }); }}><Trash2/> Delete closed enquiry</button>}
        </div>
      </form>
    </div>
  </details>;
}

export function EnquiriesAdmin() {
  const { catalog } = useCatalog();
  const results = useAdminList<Enquiry>('enquiries');
  return <div className="workspace-block"><EditorHeading title="Enquiries" description="Review incoming consultations, assign confirmed accounts, and keep private staff notes."/>
    <ListFilters onSearch={results.search} placeholder="Name, email or reference" statuses={ENQUIRY_STATUSES} countries={catalog.countries}/>
    <DataStatus error={results.error} loading={results.loading} reload={results.reload}/>
    {results.data && <><div className="workspace-list">{results.data.items.map(item => <EnquiryEditor key={item._id} item={item} reload={results.reload}/>)}{!results.data.items.length && <p className="notice">No enquiries match these filters.</p>}</div><Pager {...results.data} change={results.setPage}/></>}
  </div>;
}

function CreateApplication({ reload }: { reload: () => void }) {
  const { catalog } = useCatalog();
  const [destination, setDestination] = useState('');
  const [visa, setVisa] = useState('');
  const action = useSave(reload);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget); const element = event.currentTarget;
    void action.save(async () => {
      const ref = value(form, 'enquiryReference');
      const { data } = await api.post<Application>('/admin/applications', { customerEmail: value(form, 'customerEmail'), destinationCountry: destination, visaCategory: visa, confirmCustomer: form.get('confirmCustomer') === 'on', ...(ref ? { enquiryReference: ref } : {}) });
      element.reset(); setDestination(''); setVisa(''); return `Application created: ${data.reference}`;
    });
  };
  return <details className="editor-detail"><summary><span className="cluster"><Plus size={16}/> Create an application</span></summary><div className="editor-inner stack">
    <p className="notice">Confirm the account owner's identity before linking an application or requesting documents. An optional enquiry reference must already be linked to that customer.</p>
    <form className="form-grid" onSubmit={submit}>
      <label className="field"><span>Customer account email</span><input type="email" name="customerEmail" required autoComplete="off"/></label>
      <label className="field"><span>Linked enquiry reference (optional)</span><input name="enquiryReference" placeholder="PMO-E-..." maxLength={24} autoComplete="off"/></label>
      <label className="field"><span>Destination</span><select aria-label="Destination for new application" required value={destination} onChange={event => { setDestination(event.target.value); setVisa(''); }}><option value="">Select a destination</option>{catalog.countries.map(country => <option value={country.slug} key={country.slug}>{country.name}</option>)}</select></label>
      <label className="field"><span>Visa category</span><select aria-label="Visa category for new application" required value={visa} onChange={event => setVisa(event.target.value)}><option value="">Select a visa category</option>{catalog.countries.find(country => country.slug === destination)?.visas.map(item => <option key={item.key} value={item.key}>{item.label}</option>)}</select></label>
      <label className="check-line full"><input type="checkbox" name="confirmCustomer" required/> I have independently verified the customer's account.</label>
      <div className="full"><button type="submit" className="button button-gold" disabled={action.busy}>{action.busy ? 'Creating...' : 'Create application'} <FilePlus2/></button></div>
    </form><Feedback message={action.error}/><Feedback message={action.success} type="success"/>
  </div></details>;
}

function localDate(value?: string) {
  if (!value) return '';
  const date = new Date(value);
  return new Date(date.valueOf() - date.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

function ApplicationEditor({ item, reload, documents }: { item: Application; reload: () => void; documents: boolean }) {
  const destination = useDestinationName();
  const action = useSave(reload);
  const [status, setStatus] = useState(item.status);
  const patch = (input: unknown) => api.patch<{ emailStatus?: string }>(`/admin/applications/${item._id}`, input);
  const update = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    void action.save(async () => {
      const note = value(form, 'note'); const customerMessage = value(form, 'customerMessage');
      const { data } = await patch({ status, ...(status === 'Submitted to Relevant Authority' ? { confirmSubmission: form.get('confirmSubmission') === 'on' } : {}), ...(note ? { note } : {}), ...(customerMessage ? { customerMessage } : {}), notifyEmail: form.get('notifyEmail') === 'on' });
      element.reset();
      return data.emailStatus === 'sent' ? 'Application saved. The email notification was sent.' : data.emailStatus ? `Application saved. Email was not sent (${data.emailStatus.replace(/-/g, ' ')}).` : 'Application saved.';
    });
  };
  const schedule = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const form = new FormData(event.currentTarget);
    void action.save(async () => { await patch({ appointment: { at: new Date(value(form, 'at')).toISOString(), location: value(form, 'location'), note: value(form, 'appointmentNote') } }); }, 'Appointment saved.');
  };
  const requestDocument = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); const element = event.currentTarget; const form = new FormData(element);
    void action.save(async () => { await patch({ documentRequest: { title: value(form, 'title'), description: value(form, 'description') } }); element.reset(); }, 'Document requested.');
  };
  return <details className="workspace-item">
    <summary><span><strong>{item.reference}</strong><br/><span className="small muted">{destination(item.destinationCountry)} / {item.visaCategory}</span></span><span className="cluster"><span className="status-label">{item.status}</span><ChevronRight size={16} className="chevron"/></span></summary>
    <div className="details-body">
      <Feedback message={action.error}/><Feedback message={action.success} type="success"/>
      <form className="form-grid" onSubmit={update}>
        <label className="field"><span>Application status</span><select aria-label="Application status" name="status" value={status} onChange={event => setStatus(event.target.value)}>{APPLICATION_STATUSES.map(statusOption => <option key={statusOption}>{statusOption}</option>)}</select></label>
        <label className="check-line self-end pb-3"><input type="checkbox" name="notifyEmail"/> Also send an email alert</label>
        {status === 'Submitted to Relevant Authority' && item.status !== status && <label className="check-line full"><input type="checkbox" name="confirmSubmission" required/> I confirm this application has actually been submitted to the relevant authority.</label>}
        <label className="field"><span>Internal note (optional)</span><textarea name="note" maxLength={1600}/></label>
        <label className="field"><span>Customer notification (optional)</span><textarea name="customerMessage" maxLength={750} placeholder="No identity details"/></label>
        <div className="full"><button className="button button-gold button-sm" type="submit" disabled={action.busy}>{action.busy ? 'Saving...' : 'Save application'}</button></div>
      </form>
      <Notes notes={item.notes}/>
      <details className="editor-detail"><summary>Appointment {item.appointment ? ` / ${formattedDate(item.appointment.at)}` : ''}</summary><div className="editor-inner"><form className="form-grid" onSubmit={schedule} key={item.appointment?.at ?? 'new'}>
        <label className="field"><span>Local date and time</span><input name="at" type="datetime-local" defaultValue={localDate(item.appointment?.at)} required/></label>
        <label className="field"><span>Location or meeting instructions</span><input name="location" defaultValue={item.appointment?.location} maxLength={240} required/></label>
        <label className="field full"><span>Appointment note (visible to customer)</span><textarea name="appointmentNote" defaultValue={item.appointment?.note} maxLength={600}/></label>
        <div className="cluster full"><button type="submit" className="button button-outline button-sm" disabled={action.busy}>Save appointment</button>{item.appointment && <button type="button" className="button button-outline button-sm danger-action" disabled={action.busy} onClick={() => { if (window.confirm('Remove this appointment?')) void action.save(async () => { await patch({ appointment: null }); }, 'Appointment removed.'); }}>Remove appointment</button>}</div>
      </form></div></details>
      <details className="editor-detail"><summary>Requested documents ({item.documentRequests.length})</summary><div className="editor-inner stack">
        {!documents && <p className="notice">Private storage is not configured. Enable it before asking customers to upload documents.</p>}
        {item.documentRequests.map(doc => <div key={doc._id} className="stack"><DocumentControls item={doc} path={`/admin/applications/${item._id}/documents/${doc._id}`} editable={false}/><div><button type="button" className="button button-outline button-sm danger-action" disabled={action.busy} onClick={() => { if (window.confirm('Remove this request and its uploaded file, if present?')) void action.save(async () => { await api.delete(`/admin/applications/${item._id}/documents/${doc._id}`); }, 'Document request removed.'); }}><Trash2/> Remove request</button></div></div>)}
        {documents && item.status !== 'Completed' && <form className="form-grid" onSubmit={requestDocument}>
          <label className="field"><span>Required document title</span><input name="title" required maxLength={100}/></label>
          <label className="field"><span>Why this document is required</span><input name="description" required maxLength={500}/></label>
          <div className="full"><button type="submit" className="button button-outline button-sm" disabled={action.busy || item.documentRequests.length >= 12}>Request document</button></div>
        </form>}
      </div></details>
      {item.status === 'Completed' && <div><button type="button" className="button button-outline button-sm danger-action" disabled={action.busy} onClick={() => { if (window.confirm(`Permanently delete ${item.reference} and all its uploaded files?`)) void action.save(async () => { await api.delete(`/admin/applications/${item._id}`); }); }}><Trash2/> Delete completed application</button></div>}
    </div>
  </details>;
}

export function ApplicationsAdmin({ documents }: { documents: boolean }) {
  const { catalog } = useCatalog();
  const results = useAdminList<Application>('applications');
  return <div className="workspace-block"><EditorHeading title="Applications" description="Create secure references, schedule consultations, update status and manage private requests."/>
    <CreateApplication reload={results.reload}/><ListFilters onSearch={results.search} placeholder="Reference, country or category" statuses={APPLICATION_STATUSES} countries={catalog.countries}/>
    <DataStatus error={results.error} loading={results.loading} reload={results.reload}/>
    {results.data && <><div className="workspace-list">{results.data.items.map(item => <ApplicationEditor key={item._id} item={item} reload={results.reload} documents={documents}/>)}{!results.data.items.length && <p className="notice">No applications match these filters.</p>}</div><Pager {...results.data} change={results.setPage}/></>}
  </div>;
}

type CustomerHistory = { user: User; enquiries: Enquiry[]; applications: Application[] };
function CustomerEditor({ customer, reload }: { customer: User; reload: () => void }) {
  const history = useResource<CustomerHistory>(`/admin/customers/${customer._id}/history`);
  const action = useSave(() => { reload(); history.reload(); });
  const destination = useDestinationName();
  const toggle = () => { if (window.confirm(`${customer.active ? 'Suspend' : 'Restore'} this customer's access?`)) void action.save(async () => { await api.patch(`/admin/customers/${customer._id}`, { active: !customer.active }); }, 'Account access updated.'); };
  return <div className="workspace-block"><EditorHeading title={customer.name}/><p className="muted small">{customer.email}{customer.phone ? ` / ${customer.phone}` : ''}</p>
    <p className="small muted">Account created {formattedDate(customer.createdAt)}. Access is {customer.active ? 'active' : 'suspended'}.</p><div><button type="button" disabled={action.busy} className={`button button-outline button-sm${customer.active ? ' danger-action' : ''}`} onClick={toggle}>{customer.active ? 'Suspend access' : 'Restore access'}</button></div>
    <Feedback message={action.error}/><Feedback message={action.success} type="success"/><DataStatus error={history.error} loading={history.loading} reload={history.reload}/>
    {history.data && <><h3>Enquiry history</h3>{history.data.enquiries.length ? <div className="workspace-list">{history.data.enquiries.map(item => <div className="workspace-item" key={item._id}>{item.reference} / {destination(item.destinationCountry)} <span className="small muted">({item.status})</span></div>)}</div> : <p className="small muted">No enquiries are linked.</p>}
      <h3>Applications</h3>{history.data.applications.length ? <div className="workspace-list">{history.data.applications.map(item => <div className="workspace-item" key={item._id}>{item.reference} / {destination(item.destinationCountry)} <span className="small muted">({item.status})</span></div>)}</div> : <p className="small muted">No applications are linked.</p>}</>}
  </div>;
}

export function CustomersAdmin() {
  const results = useAdminList<User>('customers');
  const [selected, setSelected] = useState<string>();
  const customer = results.data?.items.find(item => item._id === selected);
  return <div className="workspace-block"><EditorHeading title="Customers" description="Find customer profiles, review their history, and manage account access."/><ListFilters onSearch={results.search} placeholder="Customer name or email"/>
    <DataStatus error={results.error} loading={results.loading} reload={results.reload}/>
    <div className="admin-edit-grid"><div><div className="admin-record-list">{results.data?.items.map(item => <button key={item._id} type="button" onClick={() => setSelected(item._id)} className={selected === item._id ? 'active' : ''}><span>{item.name}</span><span className="small muted">{item.active ? 'Active' : 'Suspended'}</span></button>)}{results.data && !results.data.items.length && <p className="notice">No customers match this search.</p>}</div>{results.data && <Pager {...results.data} change={results.setPage}/>}</div>
      {customer ? <CustomerEditor key={customer._id} customer={customer} reload={results.reload}/> : <p className="notice">Select a customer to see their history.</p>}
    </div>
  </div>;
}
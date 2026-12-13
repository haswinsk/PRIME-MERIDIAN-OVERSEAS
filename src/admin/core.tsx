import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw, Search } from 'lucide-react';
import { Feedback } from '@/components/UI';
import { api, apiError } from '@/lib/api';
import type { Country } from '@/lib/types';

export type Results<T> = { items: T[]; total: number; page: number; pages: number };
export type Integrations = { documents: boolean; media: boolean; email: boolean };

export function useResource<T>(url: string | null) {
  const [data, setData] = useState<T>();
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(!!url);
  const [attempt, setAttempt] = useState(0);
  const reload = useCallback(() => setAttempt(value => value + 1), []);
  useEffect(() => {
    if (!url) return;
    const controller = new AbortController();
    setLoading(true); setError('');
    api.get<T>(url, { signal: controller.signal }).then(result => {
      if (result.data === undefined || typeof result.data === 'string') throw new Error('Invalid response');
      if (!controller.signal.aborted) setData(result.data);
    }).catch(problem => { if (!controller.signal.aborted) setError(apiError(problem, 'Could not load these records.')); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [url, attempt]);
  return { data, error, loading, reload, setData };
}

export function useAdminList<T>(type: string) {
  const [filters, setFilters] = useState({ q: '', status: '', country: '' });
  const [page, setPage] = useState(1);
  const query = new URLSearchParams({ q: filters.q, status: filters.status, country: filters.country, page: String(page) });
  const resource = useResource<Results<T>>(`/admin/${type}?${query}`);
  const search = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const values = new FormData(event.currentTarget);
    setFilters({ q: String(values.get('q') ?? '').trim(), status: String(values.get('status') ?? ''), country: String(values.get('country') ?? '') });
    setPage(1);
  };
  return { ...resource, filters, page, search, setPage };
}

export function ListFilters({ onSearch, placeholder, statuses, countries }: { onSearch: (event: FormEvent<HTMLFormElement>) => void; placeholder: string; statuses?: string[]; countries?: Country[] }) {
  return <form className="admin-filters" onSubmit={onSearch}>
    <label className="field search-field"><span>Search</span><div><Search size={16}/><input type="search" name="q" maxLength={90} placeholder={placeholder}/></div></label>
    {statuses && <label className="field"><span>Status</span><select name="status"><option value="">All statuses</option>{statuses.map(status => <option key={status}>{status}</option>)}</select></label>}
    {countries && <label className="field"><span>Destination</span><select name="country"><option value="">All destinations</option>{countries.map(country => <option key={country.slug} value={country.slug}>{country.name}</option>)}<option value="not-sure">Other / not sure</option></select></label>}
    <button type="submit" className="button button-outline button-sm">Apply filters</button>
  </form>;
}

export function Pager({ page, pages, total, change }: { page: number; pages: number; total: number; change: (page: number) => void }) {
  return <div className="admin-pager"><p className="small muted">{total} total / Page {page} of {pages}</p><div className="cluster"><button type="button" className="icon-button" disabled={page <= 1} onClick={() => change(page - 1)} aria-label="Previous page"><ChevronLeft/></button><button type="button" className="icon-button" disabled={page >= pages} onClick={() => change(page + 1)} aria-label="Next page"><ChevronRight/></button></div></div>;
}

export function DataStatus({ error, loading, reload }: { error: string; loading: boolean; reload: () => void }) {
  return <>{error && <div className="stack"><Feedback message={error}/><div><button type="button" className="button button-outline button-sm" onClick={reload}><RotateCcw/> Retry</button></div></div>}{loading && <p className="small muted" role="status">Loading records...</p>}</>;
}

export function EditorHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return <div className="editor-heading"><div><h2>{title}</h2>{description && <p className="muted small">{description}</p>}</div>{action}</div>;
}

export function useSave(onSave?: () => void) {
  const [status, setStatus] = useState({ error: '', success: '', busy: false });
  const save = async (callback: () => Promise<string | void>, defaultMessage = 'Saved.') => {
    setStatus({ error: '', success: '', busy: true });
    try { const message = await callback(); setStatus({ error: '', success: message || defaultMessage, busy: false }); onSave?.(); return true; }
    catch (problem) { setStatus({ error: apiError(problem, 'The change could not be saved.'), success: '', busy: false }); return false; }
  };
  return { ...status, save };
}
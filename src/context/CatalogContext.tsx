import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import preview from '../../server/fixtures/catalog.json';
import { api } from '@/lib/api';
import type { Catalog } from '@/lib/types';

type CatalogState = { catalog: Catalog; source: 'loading' | 'live' | 'preview'; error: string | null; refresh: () => Promise<void> };
const CatalogContext = createContext<CatalogState | null>(null);

function touristCatalog(catalog: Catalog): Catalog {
  return {
    ...catalog,
    countries: catalog.countries.map(country => ({
      ...country,
      visas: country.visas.filter(visa => visa.key === 'tourist'),
    })),
  };
}

export function CatalogProvider({ children }: { children: ReactNode }) {
  const [catalog, setCatalog] = useState<Catalog>(() => touristCatalog(preview));
  const [source, setSource] = useState<CatalogState['source']>('loading');
  const [error, setError] = useState<string | null>(null);
  const hasLiveCatalog = useRef(false);
  const request = useRef<Promise<void> | null>(null);
  const refresh = useCallback(() => {
    if (request.current) return request.current;
    request.current = (async () => {
      try {
        const { data } = await api.get<Catalog>('/public/catalog', { timeout: 6500 });
        if (!Array.isArray(data?.countries) || !data.site) throw new Error('Invalid catalog');
        setCatalog(touristCatalog(data));
        hasLiveCatalog.current = true;
        setSource('live');
        setError(null);
      } catch {
        setSource(hasLiveCatalog.current ? 'live' : 'preview');
        setError(hasLiveCatalog.current
          ? 'The live catalogue could not be refreshed. Your last loaded content remains visible.'
          : 'The API is unavailable. Showing read-only preview content; enquiries, accounts, tracking and staff tools need an available API.');
      } finally {
        request.current = null;
      }
    })();
    return request.current;
  }, []);
  useEffect(() => { void refresh(); }, [refresh]);
  return <CatalogContext.Provider value={{ catalog, source, error, refresh }}>{children}</CatalogContext.Provider>;
}

export function useCatalog() {
  const state = useContext(CatalogContext);
  if (!state) throw new Error('Catalog provider is missing');
  return state;
}
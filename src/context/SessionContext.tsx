import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';
import axios from 'axios';
import { api, apiError } from '@/lib/api';
import type { User } from '@/lib/types';

type Session = { user: User | null; status: 'idle' | 'loading' | 'ready' | 'error'; error: string };
type Context = Session & { refresh: () => Promise<void>; signIn: (user: User) => void; signOut: () => Promise<void> };
const SessionContext = createContext<Context | null>(null);

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session>({ user: null, status: 'idle', error: '' });
  const request = useRef<Promise<void> | null>(null);
  const epoch = useRef(0);
  const refresh = useCallback(() => {
    if (request.current) return request.current;
    const version = ++epoch.current;
    setSession(previous => ({ ...previous, status: 'loading', error: '' }));
    request.current = api.get<User>('/auth/session').then(({ data }) => {
      if (!data?._id) throw new Error('Unexpected session response');
      if (version === epoch.current) setSession({ user: data, status: 'ready', error: '' });
    }).catch(error => {
      if (version !== epoch.current) return;
      if (axios.isAxiosError(error) && error.response?.status === 401) setSession({ user: null, status: 'ready', error: '' });
      else setSession({ user: null, status: 'error', error: apiError(error, 'We could not connect to the secure portal. Please try again later.') });
    }).finally(() => { request.current = null; });
    return request.current;
  }, []);
  const signIn = useCallback((user: User) => { epoch.current++; setSession({ user, status: 'ready', error: '' }); }, []);
  const signOut = useCallback(async () => {
    await api.post('/auth/logout');
    epoch.current++;
    setSession({ user: null, status: 'ready', error: '' });
  }, []);
  return <SessionContext.Provider value={{ ...session, refresh, signIn, signOut }}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const context = useContext(SessionContext);
  if (!context) throw new Error('Session provider is missing');
  return context;
}
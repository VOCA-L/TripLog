import { createContext, useContext } from 'react';
import type { Repo } from './repo';
import type { AppConfig, Me } from './types';

export interface Session {
  repo: Repo;
  me: Me;
  demo: boolean;
  config: AppConfig;
  /** Owner of this Firebase project: approves who may use the app. */
  isOwner: boolean;
  signOut: () => Promise<void>;
}

export const SessionContext = createContext<Session | null>(null);

export function useSession(): Session {
  const s = useContext(SessionContext);
  if (!s) throw new Error('useSession must be used inside <SessionContext.Provider>');
  return s;
}

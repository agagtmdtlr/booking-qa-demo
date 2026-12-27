import { useSyncExternalStore } from 'react';
import { STORAGE } from '../shared/release.ts';
import type { User } from '../shared/types.ts';

export interface Session {
  token: string;
  user: User;
}

const KEY = `${STORAGE}:session`;
const listeners = new Set<() => void>();
let current: Session | null = JSON.parse(sessionStorage.getItem(KEY) ?? 'null');

function update(session: Session | null): void {
  current = session;
  if (session) sessionStorage.setItem(KEY, JSON.stringify(session));
  else sessionStorage.removeItem(KEY);
  listeners.forEach((listener) => listener());
}

export const getSession = (): Session | null => current;
export const setSession = (session: Session): void => update(session);
export const clearSession = (): void => update(null);

export function useSession(): Session | null {
  return useSyncExternalStore((listener) => {
    listeners.add(listener);
    return () => listeners.delete(listener);
  }, getSession);
}

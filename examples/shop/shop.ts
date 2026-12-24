import { signal } from '@brishstack/js';

export interface Tea {
  id: string;
  name: string;
  kind: 'green' | 'black' | 'herbal';
  price: number;
  about: string;
}
export interface Found {
  teas: Tea[];
  pages: number;
  count: number;
}

/** Asks the shop: over the network in the browser, and on the server without that way round. */
async function get(address: string, signal: AbortSignal): Promise<unknown> {
  if (import.meta.env.SSR) return (await import('./api.js')).ask(address, signal);
  const answer = await fetch(`/api${address}`, { signal });
  if (answer.status === 404) return undefined;
  if (!answer.ok) throw new Error(`The shop answered ${answer.status}`);
  return answer.json();
}
export const findTeas = (kind: string, page: number, signal: AbortSignal) =>
  get(`/teas?${new URLSearchParams({ kind, page: String(page) })}`, signal) as Promise<Found>;
export const getTea = (id: string, signal: AbortSignal) =>
  get(`/teas/${encodeURIComponent(id)}`, signal) as Promise<Tea | undefined>;
export const getOffer = (signal: AbortSignal) => get('/offer', signal) as Promise<Tea>;

export const price = (amount: number) =>
  new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' }).format(amount);

/**
 * Who is signed in. Only the browser sets it. On a server a value out here would be that of everybody: there it
 * belongs into the router of the one request, and comes from a cookie that the server checks.
 */
export const [person, setPerson] = signal('');
export const [address, setAddress] = signal('12 Station Road');

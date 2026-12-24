import { fail } from './path.js';

/** Where addresses are kept. An address starts with `/` and may have a query and a hash. */
export interface History {
  get(): string;
  set(address: string, replace: boolean): void;
  move(steps: number): void;
  /** Runs when the address changed in another way than `set()`, such as the Back button. Returns a stop function. */
  listen(changed: () => void): () => void;
  /** What a link needs in `href` to get to an address. */
  href(address: string): string;
}

function inBrowser(get: () => string, href: (address: string) => string): History {
  return {
    get,
    href,
    set(address, replace) {
      window.history[replace ? 'replaceState' : 'pushState'](null, '', href(address));
    },
    move: (steps) => window.history.go(steps),
    listen(changed) {
      window.addEventListener('popstate', changed);
      return () => window.removeEventListener('popstate', changed);
    },
  };
}

/** Normal addresses: `/orders/42`. The server must answer each with the same page. */
export const browser = (): History =>
  inBrowser(
    () => location.pathname + location.search + location.hash,
    (address) => address,
  );

/** Addresses after a `#`, for a server that only has files: `/index.html#/orders/42`. */
export const hash = (): History =>
  inBrowser(
    () => {
      const address = location.hash.slice(1);
      return address.startsWith('/') ? address : `/${address}`;
    },
    (address) => `#${address}`,
  );

/** Addresses in memory, for tests and servers. */
export function memory(start = '/'): History {
  if (!start.startsWith('/')) fail(`memory() needs an address that starts with "/", and got "${start}".`);
  const entries = [start];
  let at = 0;
  const listeners = new Set<() => void>();
  return {
    get: () => entries[at] as string,
    href: (address) => address,
    set(address, replace) {
      if (!replace) at++;
      entries.splice(at, entries.length, address);
    },
    move(steps) {
      if (!entries[at + steps]) return;
      at += steps;
      for (const changed of listeners) changed();
    },
    listen(changed) {
      listeners.add(changed);
      return () => listeners.delete(changed);
    },
  };
}

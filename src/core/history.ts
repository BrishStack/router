import { fail } from './path.js';

/** Where addresses are kept. An address starts with `/` and may have a query and a hash. */
export interface History {
  get(): string;
  set(address: string, replace: boolean): void;
  move(steps: number): void;
  /** The place of this address among those of this visit. It tells Back from Forward. */
  position(): number;
  /**
   * Runs when the address changed in another way than `set()`, such as the Back button. `added` is true when
   * it is a new address, such as one typed after the `#`. Returns a stop function.
   */
  listen(changed: (added?: boolean) => void): () => void;
  /** What a link needs in `href` to get to an address. */
  href(address: string): string;
  /** Has the browser ask before the tab closes, while `when()` is true. Returns a stop function. */
  guard?(when: () => boolean): () => void;
}

const KEY = 'bs-router';

/** Listens on the window. Returns a stop function. */
export function on(name: string, run: (event: Event) => void): () => void {
  window.addEventListener(name, run);
  return () => window.removeEventListener(name, run);
}

function inBrowser(get: () => string, href: (address: string) => string): History {
  let last = 0;
  let lastAddress: string | undefined;
  /** How much longer the history is than the number of its last entry, once one was added. */
  let ahead: number | undefined;
  const known = (): number | undefined => window.history.state?.[KEY];
  const write = (replace: boolean, position: number, state: object | null, address?: string) => {
    window.history[replace ? 'replaceState' : 'pushState']({ ...state, [KEY]: position }, '', address);
    last = position;
    if (!replace) ahead = window.history.length - last;
  };
  const position = () => {
    const place = known();
    // An entry of someone else, such as an address typed after the `#`, comes after the last one.
    // Firefox clears the state when a link to the same `#section` is used again: that is no new entry. And one that
    // did not make the history longer took the place of the last, as `location.replace()` does.
    if (place === undefined) {
      const same = get() === lastAddress || (window.history.length < 50 && window.history.length - last === ahead);
      write(true, last + (same ? 0 : 1), window.history.state);
    } else last = place;
    lastAddress = get();
    return last;
  };
  return {
    get,
    href,
    position,
    set(address, replace) {
      write(replace, position() + (replace ? 0 : 1), null, href(address));
      lastAddress = get();
    },
    move: (steps) => window.history.go(steps),
    listen: (changed) => on('popstate', () => changed(known() === undefined)),
    guard: (when) => on('beforeunload', (event) => when() && event.preventDefault()),
  };
}

/** The address in a URL or in `window.location`, without its site. */
export const addressOf = ({ pathname, search, hash }: Pick<URL, 'pathname' | 'search' | 'hash'>): string =>
  pathname + search + hash;

/** Normal addresses: `/orders/42`. The server must answer each with the same page. */
export const browser = (): History =>
  inBrowser(
    () => addressOf(location),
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
    position: () => at,
    set(address, replace) {
      if (replace) entries[at] = address;
      else entries.splice(++at, entries.length, address);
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

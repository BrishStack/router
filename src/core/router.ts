import { browser, type History } from './history.js';
import { compile, fail, fill, match, type Params } from './path.js';
import type { AnyRoute, RouteOptions, RouteTable, To } from './types.js';

export interface Location {
  /** Without `base`. */
  readonly pathname: string;
  /** `?page=2`, or empty. */
  readonly search: string;
  /** `#top`, or empty. */
  readonly hash: string;
  /** The whole address, with `base`. */
  readonly href: string;
}
export interface Match {
  readonly route: AnyRoute;
  /** The whole path as it is written in the routes: `/orders/:id`. */
  readonly path: string;
  readonly view: unknown;
  readonly params: Params;
  /** The query values of this route and its parents. */
  readonly search: Readonly<Record<string, unknown>>;
}
export interface RouterState {
  readonly location: Location;
  /** What to show, outermost first. With `notFound`, that one alone. */
  readonly matches: readonly Match[];
  readonly found: boolean;
  readonly params: Params;
  readonly search: Readonly<Record<string, unknown>>;
}

export interface RouterOptions<Routes extends readonly AnyRoute[]> {
  routes: Routes;
  /** Where the app is on its site, such as `/app`. */
  base?: string | undefined;
  /** What to show for an address that no route has. */
  notFound?: { view?: unknown } | undefined;
  /** `browser()` (the default), `hash()` or `memory()`. */
  history?: History | undefined;
}

type Go = { /** Take the place of this page in the history. */ replace?: boolean | undefined };
export interface Router<Table> {
  /** What is open now. A new object after each move. */
  readonly state: RouterState;
  /** Runs after each move. Returns a stop function. */
  subscribe(listener: (state: RouterState) => void): () => void;
  /** Opens a path of the routes: `go('/orders/:id', { params: { id } })`. */
  go<Path extends keyof Table & string>(path: Path, ...to: To<Path, Table[Path], Go>): void;
  /** The address of a path, for a link. */
  href<Path extends keyof Table & string>(path: Path, ...to: To<Path, Table[Path]>): string;
  /** Opens a whole address, such as one from `?next=`. It throws for one that is not in this app. */
  visit(address: string, options?: Go): void;
  back(): void;
  /** Stops following the Back button. For tests, and for apps that are taken off a page. */
  stop(): void;
}

/** The parts of an address that starts with `/`. After a host, `//other.site` is only an odd path. */
const parse = (address: string) => new URL(`http://x${address}`);

function query(values: Readonly<Record<string, unknown>> = {}): string {
  const result = new URLSearchParams();
  for (const [name, value] of Object.entries(values))
    for (const one of Array.isArray(value) ? value : [value]) {
      if (one === undefined || one === null) continue;
      if (typeof one === 'object')
        fail(`the search value "${name}" must be a text, a number, true or false, or a list.`);
      result.append(name, String(one));
    }
  const text = result.toString();
  return text && `?${text}`;
}

export function createRouter<const Routes extends readonly AnyRoute[]>(
  options: RouterOptions<Routes>,
): Router<RouteTable<Routes>> {
  const { patterns, paths } = compile(options.routes);
  const history = options.history ?? browser();
  const base = (options.base ?? '').replace(/\/$/, '');
  if (base && !/^\/[^/]/.test(base)) fail(`the base "${base}" must start with one "/".`);
  const listeners = new Set<(state: RouterState) => void>();

  /** The path inside the app; `undefined` outside `base`. */
  const inside = (pathname: string) => {
    if (pathname === base) return '/';
    return pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : undefined;
  };

  function read(): RouterState {
    const url = parse(history.get());
    const path = inside(url.pathname);
    const found = path === undefined ? undefined : match(patterns, path);
    const location = {
      pathname: path ?? url.pathname,
      search: url.search,
      hash: url.hash,
      href: url.pathname + url.search + url.hash,
    };
    if (!found) {
      const missing = { route: { path: '', options: {} }, path: '', params: {}, search: {} };
      const matches = options.notFound ? [{ ...missing, view: options.notFound.view }] : [];
      return { location, matches, found: false, params: {}, search: {} };
    }
    const { params } = found;
    let search: Record<string, unknown> = {};
    const matches = found.chain.map(({ route, path }) => {
      const { view, search: values } = route.options as RouteOptions<object, readonly AnyRoute[]>;
      // Each its own copy, so that one route cannot take values from another.
      search = { ...search, ...values?.(new URLSearchParams(url.search)) };
      return { route, path, view, params, search };
    });
    return { location, matches, found: true, params, search };
  }

  let state = read();
  const update = () => {
    const now = read();
    state = now;
    for (const listener of [...listeners]) {
      // One before it moved on: the rest have heard of the newer page already.
      if (state !== now) return;
      if (listeners.has(listener)) listener(now);
    }
  };
  const open = (address: string, replace = false) => {
    // Going to where it is would leave a Back that does nothing.
    history.set(address, replace || address === state.location.href);
    update();
  };
  const href = (path: string, to: { params?: object; search?: object; hash?: string } = {}) => {
    const parts = paths.get(path) ?? fail(`there is no route "${path}".`);
    const own = fill(parts, to.params as Record<string, unknown>);
    const address = (own === '/' && base ? base : base + own) + query(to.search as Record<string, unknown>);
    return address + (to.hash ? parse(`/#${to.hash}`).hash : '');
  };
  const stop = history.listen(update);

  const router = {
    get state() {
      return state;
    },
    subscribe(listener: (state: RouterState) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    go: (path: string, to?: Go) => open(href(path, to as object), to?.replace),
    href: (path: string, to?: object) => history.href(href(path, to)),
    visit(address: string, to?: Go) {
      const url = address.startsWith('/') ? parse(address) : undefined;
      // `/\t/other.site` and `/\other.site` have become `//other.site` here, as they would in a browser.
      if (!url || url.pathname.startsWith('//') || inside(url.pathname) === undefined)
        return fail(`"${address}" is not an address in this app.`);
      open(url.pathname + url.search + url.hash, to?.replace);
    },
    back: () => history.move(-1),
    stop,
  };
  return router as Router<RouteTable<Routes>>;
}

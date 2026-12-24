import { browser, type History } from './history.js';
import { NotFound, Redirect } from './outcome.js';
import { compile, fail, fill, match, type Options, optionsOf, type Params, parsePath } from './path.js';
import type { AnyRoute, LazyOptions, Location, RouteTable, To } from './types.js';

type Values = Readonly<Record<string, unknown>>;

export interface Match {
  readonly route: AnyRoute;
  /** The whole path as it is written in the routes: `/orders/:id`. */
  readonly path: string;
  /** What to show: the route's view, or the one for `pending` or `error`. */
  readonly view: unknown;
  readonly status: 'ready' | 'pending' | 'error';
  /** What `load` gave. */
  readonly data: unknown;
  /** What was thrown, when `status` is `error`. */
  readonly error: unknown;
  /** The params of this route and its parents. */
  readonly params: Params;
  /** The query values of this route and its parents. */
  readonly search: Values;
}
export interface RouterState {
  /** `loading` while a move is under way: what shows is still the old page, or a `pending` view. */
  readonly status: 'idle' | 'loading';
  readonly location: Location;
  /** What to show, outermost first. */
  readonly matches: readonly Match[];
  readonly found: boolean;
  readonly params: Params;
  readonly search: Values;
  readonly title: string | undefined;
}

export interface RouterOptions<Routes extends readonly AnyRoute[]> {
  routes: Routes;
  /** Where the app is on its site, such as `/app`. */
  base?: string | undefined;
  /** What to show for an address that no route has, and after `throw notFound()`. */
  notFound?: { view?: unknown } | undefined;
  /** The `pending` view of routes that have none, and whose parents have none. */
  pending?: unknown;
  /** The `error` view of routes that have none, and whose parents have none. */
  error?: unknown;
  /** How long the old page stays before a `pending` view shows, in milliseconds. Default: 500. */
  pendingAfter?: number | undefined;
  /** `browser()` (the default), `hash()` or `memory()`. */
  history?: History | undefined;
}

type Go = { /** Take the place of this page in the history. */ replace?: boolean | undefined };
export interface Router<Table> {
  /** What is open now. A new object after each change. */
  readonly state: RouterState;
  /** Runs after each change of `state`. Returns a stop function. */
  subscribe(listener: (state: RouterState) => void): () => void;
  /** Opens a path of the routes: `go('/orders/:id', { params: { id } })`. */
  go<Path extends keyof Table & string>(path: Path, ...to: To<Path, Table[Path], Go>): void;
  /** The address of a path, for a link. */
  href<Path extends keyof Table & string>(path: Path, ...to: To<Path, Table[Path]>): string;
  /** Gets a page ready, for a link that someone points at. Never fails: opening the page tries again. */
  preload<Path extends keyof Table & string>(path: Path, ...to: To<Path, Table[Path]>): Promise<void>;
  /** Opens a whole address, such as one from `?next=`. It throws for one that is not in this app. */
  visit(address: string, options?: Go): void;
  back(): void;
  /** Loads everything on this page again. The page stays until it is there. */
  reload(): void;
  /** The state, once nothing is loading. */
  ready(): Promise<RouterState>;
  /**
   * Keeps people on this page while `when()` is true, such as for a form that is not saved. `ask` decides,
   * with a dialog of yours: true to leave. Without it they stay. For closing the tab, the browser asks.
   */
  block(when: () => boolean, ask?: (to: Location) => boolean | Promise<boolean>): () => void;
  /** Stops following the Back button, and cancels what is loading. */
  stop(): void;
}

/** A route on the way to being shown. */
interface Entry {
  route: AnyRoute;
  path: string;
  options: Options;
  params: Params;
  search: Values;
  /** Equal for two that load the same. */
  key: string;
  pending: unknown;
  error: unknown;
}
interface Target {
  location: Location;
  entries: Entry[];
  found: boolean;
  params: Params;
  /** A search function that threw, at this place. */
  bad?: { at: number; error: unknown };
}

const MAX_REDIRECTS = 10;
const PRELOAD_LASTS = 30_000;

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

  // ---- Addresses

  /** The path inside the app; `undefined` outside `base`. */
  const inside = (pathname: string) => {
    if (pathname === base) return '/';
    return pathname.startsWith(`${base}/`) ? pathname.slice(base.length) : undefined;
  };
  const href = (path: string, to: { params?: object; search?: object; hash?: string } = {}) => {
    const parts = paths.get(path) ?? fail(`there is no route "${path}".`);
    const own = fill(parts, to.params as Record<string, unknown>);
    const address = (own === '/' && base ? base : base + own) + query(to.search as Record<string, unknown>);
    return address + (to.hash ? parse(`/#${to.hash}`).hash : '');
  };

  function find(address: string): Target {
    const url = parse(address);
    const path = inside(url.pathname);
    const found = path === undefined ? undefined : match(patterns, path);
    const location = {
      pathname: path ?? url.pathname,
      search: url.search,
      hash: url.hash,
      href: url.pathname + url.search + url.hash,
    };
    const target: Target = { location, entries: [], found: found !== undefined, params: found?.params ?? {} };
    let search: Values = {};
    let { pending, error } = options;
    for (const [at, { route, path }] of (found?.chain ?? []).entries()) {
      const own = optionsOf(route);
      try {
        // Each its own copy, so that one route cannot take values from another.
        search = { ...search, ...own.search?.(new URLSearchParams(url.search)) };
      } catch (error) {
        target.bad ??= { at, error };
      }
      const names = parsePath(path).map((part) => part.text);
      const params = Object.fromEntries(Object.entries(target.params).filter(([name]) => names.includes(name)));
      pending = own.pending ?? pending;
      error = own.error ?? error;
      const key = JSON.stringify([path, params, search]);
      target.entries.push({ route, path, options: own, params, search, key, pending, error });
    }
    return target;
  }

  // ---- What to show

  const ready = (entry: Entry, data: unknown): Match => {
    const { view } = whole(entry.route);
    return { ...shared(entry), view, status: 'ready', data, error: undefined };
  };
  const shared = ({ route, path, params, search }: Entry) => ({ route, path, params, search });
  const missing = (): Match[] =>
    options.notFound
      ? [
          {
            ...{ route: { path: '', options: {} }, path: '', params: {}, search: {} },
            ...{ view: options.notFound.view, status: 'ready', data: undefined, error: undefined },
          },
        ]
      : [];
  function failed(target: Target, at: number, error: unknown): Match[] {
    if (error instanceof NotFound) {
      target.found = false;
      return missing();
    }
    const entry = target.entries[at] as Entry;
    const view = lazyParts.get(entry.route)?.error ?? entry.error;
    if (view === undefined) report(error);
    return [{ ...shared(entry), view, status: 'error', data: undefined, error }];
  }
  /** Somewhere to be seen, for an error that no view shows. */
  const report = (error: unknown) => (typeof reportError === 'function' ? reportError(error) : console.error(error));

  function titleOf(matches: readonly Match[]): string | undefined {
    for (const { route, status, data } of [...matches].reverse()) {
      const { title } = whole(route);
      if (title === undefined || (status !== 'ready' && typeof title === 'function')) continue;
      return typeof title === 'function' ? title(data) : title;
    }
    return undefined;
  }

  let state: RouterState;
  const emit = (next: RouterState) => {
    state = next;
    for (const listener of [...listeners]) {
      // One before it moved on: the rest have heard of the newer state already.
      if (state !== next) return;
      if (listeners.has(listener)) listener(next);
    }
  };
  const show = (target: Target, matches: readonly Match[], status: RouterState['status'] = 'idle') => {
    const { location, params, found } = target;
    const search = target.entries.at(-1)?.search ?? {};
    emit({ status, location, matches, found, params, search, title: titleOf(matches) });
  };

  // ---- Loading

  /** What `lazy` brought, and the promises of what is under way. */
  const lazyParts = new Map<AnyRoute, LazyOptions>();
  const lazyLoads = new Map<AnyRoute, Promise<unknown>>();
  const whole = (route: AnyRoute): Options => ({ ...lazyParts.get(route), ...optionsOf(route) }) as Options;
  const unlock = (route: AnyRoute): Promise<unknown> | undefined => {
    const { lazy } = optionsOf(route);
    if (!lazy || lazyParts.has(route)) return undefined;
    let loading = lazyLoads.get(route);
    if (!loading) {
      loading = lazy()
        .then((parts) => lazyParts.set(route, parts))
        .finally(() => lazyLoads.delete(route));
      lazyLoads.set(route, loading);
    }
    return loading;
  };
  const get = async (entry: Entry, location: Location, signal: AbortSignal, parent: Promise<unknown>) => {
    await unlock(entry.route);
    const { params, search } = entry;
    return whole(entry.route).load?.({ params, search, location, signal, parent });
  };
  const preloaded = new Map<string, { data: Promise<unknown>; until: number }>();
  const take = (key: string) => {
    const ready = preloaded.get(key);
    preloaded.delete(key);
    return ready && ready.until > Date.now() ? ready.data : undefined;
  };

  const works = ({ route }: Entry) => {
    const { before, load, lazy } = whole(route);
    return Boolean(before || load || (lazy && !lazyParts.has(route)));
  };
  /** Runs each `before`, parents first. The place of the first that threw, and what. */
  async function check({ entries, location, bad }: Target, signal: AbortSignal): Promise<Target['bad']> {
    for (const [at, { options, params, search }] of entries.entries()) {
      if (bad?.at === at) return bad;
      try {
        await options.before?.({ params, search, location, signal });
      } catch (error) {
        return { at, error };
      }
      if (signal.aborted) return undefined;
    }
    return undefined;
  }
  /** Fills `done` one by one. Gives a redirect when one was thrown. */
  async function load(target: Target, done: Match[], old: readonly Match[], signal: AbortSignal) {
    const { entries, location } = target;
    const stopped = await check(target, signal);
    if (signal.aborted || stopped?.error instanceof Redirect) return stopped?.error;
    const oldKeys = old.map((match) => JSON.stringify([match.path, match.params, match.search]));
    const loads: Promise<unknown>[] = [];
    for (const [at, entry] of entries.slice(0, stopped?.at).entries()) {
      const kept = old[at];
      const data =
        kept?.status === 'ready' && kept.route === entry.route && oldKeys[at] === entry.key
          ? Promise.resolve(kept.data)
          : (take(entry.key) ?? get(entry, location, signal, loads[at - 1] ?? Promise.resolve(undefined)));
      // Nobody waits for it when a parent fails first.
      data.catch(() => {});
      loads.push(data);
    }
    for (const [at, entry] of entries.entries()) {
      try {
        if (stopped?.at === at) throw stopped.error;
        const match = ready(entry, await loads[at]);
        titleOf([match]);
        done.push(match);
      } catch (error) {
        if (signal.aborted || error instanceof Redirect) return error;
        done.push(...failed(target, at, error));
        return undefined;
      }
    }
    return undefined;
  }

  type Mode = 'push' | 'replace' | 'stay';
  let current = new AbortController();
  /** The place in the history of what shows. */
  let at = history.position();

  function open(target: Target, mode: Mode, again = false): void {
    current.abort();
    current = new AbortController();
    const { signal } = current;
    const first = state === undefined;
    const old = again || first ? [] : state.matches;
    const arrive = () => {
      // Going to where it is would leave a Back that does nothing.
      const { href } = target.location;
      if (mode !== 'stay') history.set(href, mode === 'replace' || href === history.get());
      mode = 'stay';
      at = history.position();
    };

    const { entries, bad } = target;
    if (!entries.slice(0, bad?.at).some(works)) {
      arrive();
      const good = entries.slice(0, bad?.at).map((entry) => ready(entry, undefined));
      const last = bad ? failed(target, bad.at, bad.error) : target.found ? [] : missing();
      show(target, [...good, ...last]);
      return;
    }

    let done: Match[] = [];
    const wait = () => {
      const entry = target.entries[done.length];
      if (signal.aborted || entry?.pending === undefined) return false;
      arrive();
      const match: Match = {
        ...shared(entry),
        view: entry.pending,
        status: 'pending',
        data: undefined,
        error: undefined,
      };
      show(target, [...done, match], 'loading');
      return true;
    };
    // With no old page there is nothing to wait for.
    if (!(first && wait())) emit({ ...(state ?? empty(target)), status: 'loading' });
    // A listener may have moved on by now.
    if (signal.aborted) return;
    const timer = again || first ? undefined : setTimeout(wait, options.pendingAfter ?? 500);

    const run = async () => {
      for (let hops = 0; ; hops++) {
        done = [];
        let sent = await load(target, done, old, signal);
        if (signal.aborted) return;
        if (sent instanceof Redirect) {
          const { path, to } = sent;
          const from = target;
          try {
            if (hops === MAX_REDIRECTS) fail(`more than ${MAX_REDIRECTS} redirects, the last to "${path}".`);
            target = find(href(path, to));
            // The page that sends on is not one to come back to.
            if (mode === 'stay') mode = 'replace';
            if (target.found && target.entries.length) continue;
          } catch (error) {
            target = from;
            sent = error;
            done = failed(target, 0, error);
          }
        }
        clearTimeout(timer);
        arrive();
        return show(target, target.entries.length ? done : missing());
      }
    };
    void run().finally(() => clearTimeout(timer));
  }
  const empty = ({ location, found, params }: Target): RouterState => ({
    ...{ status: 'loading', location, matches: [], found, params, search: {}, title: undefined },
  });

  // ---- Leaving

  type Block = { when: () => boolean; ask: ((to: Location) => boolean | Promise<boolean>) | undefined };
  const blocks = new Set<Block>();
  let question = 0;
  /** Runs `leave` when nobody minds. */
  function move(target: Target, leave: () => void): void {
    const mine = ++question;
    const page = (path: string | undefined, params: Params) => JSON.stringify([path, params]);
    const here = page(state.matches.at(-1)?.path, state.params);
    const asked = here === page(target.entries.at(-1)?.path, target.params) ? [] : [...blocks].filter((b) => b.when());
    if (!asked.length) {
      leave();
      return;
    }
    void (async () => {
      for (const { ask } of asked) if (!(await ask?.(target.location)) || mine !== question) return;
      leave();
    })();
  }
  const travel = (address: string, replace = false) => {
    const target = find(address);
    move(target, () => open(target, replace ? 'replace' : 'push'));
  };

  /** Moves of our own, to take back a Back that has to wait. */
  const expected: (() => void)[] = [];
  const unlisten = history.listen(() => {
    const own = expected.shift();
    if (own) return own();
    const target = find(history.get());
    const steps = history.position() - at;
    const leave = () => open(target, 'stay');
    if (!steps || ![...blocks].some((b) => b.when())) return move(target, leave);
    // The browser has moved already: back to where we were, then ask.
    expected.push(() =>
      move(target, () => {
        expected.push(leave);
        history.move(steps);
      }),
    );
    history.move(-steps);
  });

  open(find(history.get()), 'stay');

  const router = {
    get state() {
      return state;
    },
    subscribe(listener: (state: RouterState) => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    go: (path: string, to?: Go) => travel(href(path, to as object), to?.replace),
    href: (path: string, to?: object) => history.href(href(path, to)),
    visit(address: string, to?: Go) {
      const url = address.startsWith('/') ? parse(address) : undefined;
      // `/\t/other.site` and `/\other.site` have become `//other.site` here, as they would in a browser.
      if (!url || url.pathname.startsWith('//') || inside(url.pathname) === undefined)
        return fail(`"${address}" is not an address in this app.`);
      travel(url.pathname + url.search + url.hash, to?.replace);
    },
    async preload(path: string, to?: object) {
      const target = find(href(path, to));
      const { signal } = new AbortController();
      if (await check(target, signal)) return;
      for (const [key, { until }] of preloaded) if (until <= Date.now()) preloaded.delete(key);
      const shown = new Map(state.matches.map((m) => [JSON.stringify([m.path, m.params, m.search]), m]));
      let parent: Promise<unknown> = Promise.resolve(undefined);
      for (const entry of target.entries) {
        const { key } = entry;
        const known = shown.get(key);
        if (known?.status === 'ready') {
          parent = Promise.resolve(known.data);
          continue;
        }
        const data = preloaded.get(key)?.data ?? get(entry, target.location, signal, parent);
        if (!preloaded.has(key)) preloaded.set(key, { data, until: Date.now() + PRELOAD_LASTS });
        data.catch(() => preloaded.delete(key));
        parent = data;
      }
      await Promise.allSettled(target.entries.map(({ key }) => preloaded.get(key)?.data));
    },
    back: () => history.move(-1),
    reload() {
      preloaded.clear();
      open(find(history.get()), 'stay', true);
    },
    ready: () =>
      new Promise<RouterState>((done) => {
        if (state.status === 'idle') return done(state);
        const stop = router.subscribe((next: RouterState) => {
          if (next.status !== 'idle') return;
          stop();
          done(next);
        });
      }),
    block(when: Block['when'], ask?: Block['ask']) {
      const block = { when, ask };
      blocks.add(block);
      const unguard = history.guard?.(when);
      return () => {
        blocks.delete(block);
        unguard?.();
      };
    },
    stop() {
      unlisten();
      current.abort();
    },
  };
  return router as Router<RouteTable<Routes>>;
}

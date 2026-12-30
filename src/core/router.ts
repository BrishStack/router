import { addressOf, browser, type History, on } from './history.js';
import { ordinary } from './links.js';
import { NotFound, Redirect } from './outcome.js';
import { compile, fail, fill, match, type Options, optionsOf, type Params } from './path.js';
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
  /** What to show when drawing `view` fails. `undefined` when no route around it has an `error` view. */
  readonly errorView: unknown;
  /** The params of this route and its parents. */
  readonly params: Params;
  /** The query values of this route and its parents. */
  readonly search: Values;
}
export interface RouterState {
  /** `loading` while a move is under way: what shows is still the old page, or a `pending` view. */
  readonly status: 'idle' | 'loading';
  readonly location: Location;
  /** The address that is on its way, while the old page still shows. */
  readonly next?: Location | undefined;
  /** What to show, outermost first. */
  readonly matches: readonly Match[];
  /** 404 when the page is not there, 500 when a part of it failed. A server answers with it. */
  readonly code: 200 | 404 | 500;
  /** Where `redirect()` sent the first page, with `base`. A server answers with it instead of the page. */
  readonly redirected: string | undefined;
  readonly params: Params;
  readonly search: Values;
  readonly title: string | undefined;
  /** The place of this page in the history of this visit. Back and Forward come to the same places again. */
  readonly position: number;
  /** A new place in the history. False after Back, Forward and `reload()`. */
  readonly fresh: boolean;
}

export interface RouterOptions<Routes extends readonly AnyRoute[]> {
  routes: Routes;
  /** Where the app is on its site, such as `/app`. */
  base?: string | undefined;
  /** What to show for an address that no route has, and after `throw notFound()`. */
  notFound?: { view?: unknown; title?: string | (() => string) | undefined } | undefined;
  /** The `pending` view of routes that have none, and whose parents have none. */
  pending?: unknown;
  /** The `error` view of routes that have none, and whose parents have none. */
  error?: unknown;
  /** How long the old page stays before a `pending` view shows, in milliseconds. Default: 500. */
  pendingAfter?: number | undefined;
  /** `browser()` (the default), `hash()` or `memory()`. */
  history?: History | undefined;
  /** What `pageData()` gave on the server: the first page starts from it. Ignored when it is for another page. */
  data?: unknown;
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
  /**
   * Has ordinary links inside an element open their pages here, without a page load. It leaves to the browser
   * what is not a plain click, has no route, or only goes to a `#section` of this page. Returns a stop function.
   */
  listen(element: EventTarget): () => void;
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
  parent: Entry | undefined;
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
/** For the way back to a page that someone does not leave. */
const TRY_AGAIN = 1000;
const MAX_TRIES = 5;

/** The parts of an address that starts with `/`. After a host, `//other.site` is only an odd path. */
const parse = (address: string) => new URL(`http://x${address}`);

/** The keys of what is there in full. Here for `pageData()`; it holds nothing once a match is gone. */
export const keys = new WeakMap<Match, string>();

function query(values: Readonly<Record<string, unknown>> = {}): string {
  const result = new URLSearchParams();
  for (const [name, value] of Object.entries(values))
    for (const one of Array.isArray(value) ? value : [value]) {
      if (one === undefined || one === null) continue;
      if (typeof one === 'object') fail(`the search value "${name}" cannot be an object.`);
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
    const found = path ? match(patterns, path) : undefined;
    const location = {
      pathname: path ?? url.pathname,
      search: url.search,
      hash: url.hash,
      href: addressOf(url),
    };
    const target: Target = { location, entries: [], found: !!found, params: found?.params ?? {} };
    let search: Values = {};
    for (const [at, { route, path, parts, id }] of (found?.chain ?? []).entries()) {
      const own = optionsOf(route);
      const names = parts.map(({ kind, text }) => kind !== 'fixed' && text);
      const params = Object.fromEntries(Object.entries(target.params).filter(([name]) => names.includes(name)));
      let key = '';
      try {
        // Each its own copy, so that one route cannot take values from another.
        const all = { ...search, ...own.search?.(new URLSearchParams(url.search)) };
        key = JSON.stringify([id, path, params, all], (name, value: unknown) =>
          typeof value === 'bigint' || value instanceof Set || value instanceof Map
            ? fail(`the search value "${name}" of "${path}" must be plain JSON.`)
            : value,
        );
        search = all;
      } catch (error) {
        target.bad ??= { at, error };
      }
      target.entries.push({ route, path, options: own, params, search, key, parent: target.entries.at(-1) });
    }
    return target;
  }

  // ---- What to show

  /** What `lazy` brought. The route's own options go before it. */
  const lazyParts = new Map<AnyRoute, LazyOptions>();
  const whole = (route: AnyRoute): Options => ({ ...lazyParts.get(route), ...optionsOf(route) }) as Options;
  /** Its own, or that of the nearest parent. A parent may have brought it later. */
  const nearest = (name: 'pending' | 'error', { route, parent }: Entry): unknown =>
    whole(route)[name] ?? (parent ? nearest(name, parent) : options[name]);
  const matchOf = (entry: Entry, more?: Partial<Match>): Match => {
    const { route, path, params, search } = entry;
    const { view } = whole(route);
    const errorView = nearest('error', entry);
    return {
      route,
      path,
      params,
      search,
      view,
      status: 'ready',
      data: undefined,
      error: undefined,
      errorView,
      ...more,
    };
  };
  const ready = (entry: Entry, data?: unknown): Match => {
    const match = matchOf(entry, { data });
    keys.set(match, entry.key);
    // Its title may throw: then it is not there.
    titleOf([match]);
    return match;
  };
  const nowhere = { route: { path: '', options: options.notFound ?? {} }, path: '', params: {}, search: {} };
  const missing = options.notFound ? [matchOf(nowhere as unknown as Entry, { errorView: undefined })] : [];
  /** Puts what to show for an error behind what is there. */
  function failed(target: Target, done: Match[], error: unknown): void {
    if (error instanceof NotFound) {
      target.found = false;
      done.push(...missing);
    } else {
      const entry = target.entries[done.length] as Entry;
      const view = nearest('error', entry);
      if (view === undefined) report(error);
      done.push(matchOf(entry, { view, status: 'error', error, errorView: undefined }));
    }
  }
  /** Somewhere to be seen, for an error that no view shows. Outside a page `reportError` can end the process. */
  const report = (error: unknown) =>
    'document' in globalThis && 'reportError' in globalThis ? reportError(error) : console.error(error);

  function titleOf(matches: readonly Match[]): string | undefined {
    let last: string | undefined;
    for (const { route, status, data } of matches) {
      const { title } = whole(route);
      if (typeof title !== 'function') last = title ?? last;
      else if (status === 'ready') last = title(data);
    }
    return last;
  }

  let state: RouterState;
  /** Where that came from. */
  let showing: Target;
  /** It is there, and no `pending` view in its place. */
  let full = false;
  /** More than 0 while listeners hear of a change. */
  let telling = 0;
  /** What they heard of last. */
  let told: RouterState;
  const emit = (next: RouterState, quiet?: unknown) => {
    state = next;
    if (quiet) return;
    telling++;
    told = next;
    for (const listener of [...listeners]) {
      // One before it moved on: the rest have heard of the newer state already.
      if (told !== next) break;
      try {
        if (listeners.has(listener)) listener(state);
      } catch (error) {
        // A page that cannot be drawn must not keep the others, such as `ready()`, waiting.
        report(error);
      }
    }
    telling--;
  };
  const show = (target: Target, matches: readonly Match[], status: RouterState['status'] = 'idle') => {
    const { location, params, found } = (showing = target);
    full = status === 'idle';
    agreed = false;
    const search = target.entries.at(-1)?.search ?? {};
    const code = matches.at(-1)?.status === 'error' ? 500 : found ? 200 : 404;
    const title = titleOf(matches);
    emit({ status, location, matches, code, redirected, params, search, title, position: at, fresh });
  };

  // ---- Loading

  /** Its code is not here yet. */
  const absent = (route: AnyRoute) => optionsOf(route).lazy && !lazyParts.has(route);
  const lazyLoads = new Map<AnyRoute, Promise<unknown>>();
  const unlock = (route: AnyRoute): Promise<unknown> | undefined => {
    if (!absent(route)) return undefined;
    let loading = lazyLoads.get(route);
    if (!loading) {
      loading = optionsOf(route).lazy!()
        .then((parts) => lazyParts.set(route, parts))
        .finally(() => lazyLoads.delete(route));
      lazyLoads.set(route, loading);
    }
    return loading;
  };
  /** What is there already, by key. */
  type Loaded = ReadonlyMap<string | undefined, Match>;
  const shown = (): Loaded => new Map(state.matches.map((match) => [keys.get(match), match]));
  /** What the server loaded, when it was for this page. */
  function received({ entries, location }: Target): Loaded {
    const there = new Map<string, Match>();
    try {
      const { data } = options;
      const [page, loaded] = typeof data === 'string' ? JSON.parse(data) : data;
      const all = new Map<string, unknown>(loaded);
      if (page === location.href.split('#')[0])
        for (const entry of entries) {
          const { key } = entry;
          if (all.has(key)) there.set(key, ready(entry, all.get(key)));
        }
    } catch {
      // None, or damaged: what is not there loads as always.
    }
    return there;
  }
  /** Starts every load, side by side. `obtain` may know a shorter way to what is not in `old`. */
  function start(
    entries: Entry[],
    location: Location,
    signal: AbortSignal,
    old: Loaded,
    obtain: (key: string, load: () => Promise<unknown>) => Promise<unknown>,
  ) {
    const loads: Promise<unknown>[] = [];
    for (const { route, key, params, search } of entries) {
      const kept = old.get(key);
      const parent = Promise.resolve(loads.at(-1));
      const load = async () => {
        await unlock(route);
        return kept ? kept.data : whole(route).load?.({ params, search, location, signal, parent });
      };
      const data = kept ? load() : obtain(key, load);
      // Nobody waits for it when a parent fails first.
      data.catch(() => {});
      loads.push(data);
    }
    return loads;
  }
  const preloaded = new Map<string, { data: Promise<unknown>; until: number }>();
  const take = (key: string) => {
    const ready = preloaded.get(key);
    preloaded.delete(key);
    return ready && ready.until > Date.now() ? ready.data : undefined;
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
  async function load(target: Target, done: Match[], old: Loaded, signal: AbortSignal) {
    const { entries, location } = target;
    const stopped = await check(target, signal);
    if (signal.aborted || stopped?.error instanceof Redirect) return stopped?.error;
    const loads = start(entries.slice(0, stopped?.at), location, signal, old, (key, load) => {
      // A preload that fails is no reason to show an error: it was only a try.
      const again = (error: unknown) => {
        if (signal.aborted) throw error;
        return load();
      };
      return take(key)?.catch(again) ?? load();
    });
    for (const [at, entry] of entries.entries()) {
      try {
        if (stopped?.at === at) throw stopped.error;
        done.push(ready(entry, await loads[at]));
      } catch (error) {
        if (signal.aborted || error instanceof Redirect) return error;
        failed(target, done, error);
        return undefined;
      }
    }
    return undefined;
  }

  type Mode = 'push' | 'replace' | 'stay';
  let current = new AbortController();
  /** The place in the history of what shows. */
  let at = history.position();
  let fresh = false;
  let redirected: string | undefined;

  function open(target: Target, mode: Mode, again = false, added = mode !== 'stay'): void {
    clearTimeout(timer);
    wanted = leaving = undefined;
    current.abort();
    current = new AbortController();
    const { signal } = current;
    const first = state === undefined;
    const old = again ? new Map() : first ? received(target) : shown();
    redirected = undefined;
    const arrive = () => {
      // Going to where it is would leave a Back that does nothing.
      const { href } = target.location;
      if (mode !== 'stay') history.set(href, mode === 'replace' || href === history.get());
      mode = 'stay';
      at = history.position();
      fresh = added;
    };

    const { entries, bad } = target;
    let done: Match[] = [];
    /** Asks after all, when this page has got something to lose since the move began. It then starts again. */
    const late = () => {
      if (!full || agreed || !minding(target).length) return false;
      cancel();
      // A yes does not load it twice.
      for (const match of done)
        if (match.status === 'ready')
          preloaded.set(keys.get(match)!, { data: Promise.resolve(match.data), until: Date.now() + PRELOAD_LASTS });
      const position = history.position();
      stay({ target, position, added, go: position === at ? () => open(target, mode) : undefined });
      return true;
    };
    const wait = () => {
      const there = [...done];
      // Parents that stay are there, whatever is still being asked or loaded.
      for (const entry of target.entries.slice(there.length)) {
        const kept = old.get(entry.key);
        if (!kept) break;
        // From the server, with the code still on its way: the page does not make way for a `pending` view.
        if (absent(entry.route)) return false;
        there.push(kept);
      }
      const entry = target.entries[there.length];
      const view = entry && nearest('pending', entry);
      if (view === undefined) return false;
      if (late()) return true;
      arrive();
      show(target, [...there, matchOf(entry!, { view, status: 'pending' })], 'loading');
      return true;
    };
    const sync = !entries.slice(0, bad?.at).some(({ route, key }) => {
      const { before, load } = whole(route);
      return before || absent(route) || (load && !old.has(key));
    });
    // A new move begins. A page that is there at once says so only when it cancels another. A listener that moves
    // on has heard it already. On the first page there is no old one to wait on.
    if (first) sync || wait() || show(target, [], 'loading');
    else emit({ ...state, status: 'loading', next: target.location }, state.status === 'loading' ? telling : sync);
    // A listener may have moved on by now.
    if (signal.aborted) return;
    const finish = () => {
      arrive();
      show(target, target.entries.length ? done : missing);
    };
    if (sync) {
      try {
        for (const [at, entry] of entries.entries()) {
          if (bad?.at === at) throw bad.error;
          done.push(ready(entry, old.get(entry.key)?.data));
        }
      } catch (error) {
        failed(target, done, error);
      }
      finish();
      return;
    }
    // On the first page once more, for the parents that had nothing to load.
    const soon = again ? undefined : setTimeout(wait, first ? 0 : (options.pendingAfter ?? 500));

    const run = async () => {
      for (let hops = 0; ; hops++) {
        done = [];
        const thrown = await load(target, done, old, signal);
        if (signal.aborted) return;
        if (thrown instanceof Redirect) {
          const { path, to } = thrown;
          const from = target;
          try {
            if (hops === MAX_REDIRECTS) fail(`too many redirects, the last to "${path}".`);
            target = find(href(path, to));
            // The page that sends on is not one to come back to.
            if (mode === 'stay') mode = 'replace';
            added = true;
            if (first) redirected = target.location.href;
            continue;
          } catch (error) {
            target = from;
            redirected = undefined;
            failed(target, done, error);
          }
        }
        clearTimeout(soon);
        return late() || finish();
      }
    };
    // Not `onabort`: a `load` may set that.
    signal.addEventListener('abort', () => clearTimeout(soon));
    void run();
  }

  // ---- Leaving

  type Block = { when: () => boolean; ask: ((to: Location) => boolean | Promise<boolean>) | undefined };
  const blocks = new Set<Block>();
  let question = 0;
  /** They said yes to the move that is loading now. */
  let agreed = false;
  /** Ends what is loading, and any open question. */
  const cancel = () => {
    clearTimeout(timer);
    question++;
    current.abort();
  };
  /** Who minds that this page makes way for another. */
  const minding = (target: Target) => {
    const page = ({ entries, params }: Target) => JSON.stringify([entries.at(-1)?.path, params]);
    return page(showing) === page(target) ? [] : [...blocks].filter((b) => b.when());
  };
  /** Runs `leave` when nobody minds. */
  function move(target: Target, leave: () => void): void {
    const mine = ++question;
    const asked = minding(target);
    const all = async () => {
      for (const { ask } of asked) if (!(await ask?.(target.location)) || mine !== question) return;
      agreed = true;
      leave();
    };
    agreed = false;
    if (asked.length) void all();
    else leave();
  }
  const travel = (address: string, replace = false) => {
    const target = find(address);
    const go = () => open(target, replace ? 'replace' : 'push');
    // On the way back to the page that shows: from there, or the browser would go on to that page after this.
    if (wanted) wanted = { ...wanted, target, go };
    else move(target, go);
  };

  /** Where Back wanted to go, while we return to the page that shows, to ask there. */
  let wanted: { target: Target; position: number; added: boolean; go?: (() => void) | undefined } | undefined;
  /** Someone agreed to leave: the next arrival is not asked about. */
  let leaving: { added: boolean } | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let tries: number;
  /** A link can put another page in the place of the one that shows. */
  const isHome = ({ location }: Target) => history.position() === at && location.href === state.location.href;
  /** Returns to the page that shows. Browsers forget a move when another one was on its way, so it tries again. */
  const home = () => {
    const steps = at - history.position();
    // `history.go(0)` would load the page again.
    if (steps && tries++ < MAX_TRIES) {
      timer = setTimeout(home, TRY_AGAIN);
      history.move(steps);
    } else ask(!isHome(find(history.get())));
  };
  const stay = (to: NonNullable<typeof wanted>) => {
    wanted = to;
    tries = 0;
    home();
  };
  /** Asks about `wanted`, on the page that shows. A `lost` one has no way back, and gets a new place. */
  const ask = (lost: boolean) => {
    const { target, position, added, go } = wanted as NonNullable<typeof wanted>;
    wanted = undefined;
    if (lost) {
      history.set(state.location.href, false);
      at = history.position();
      emit({ ...state, position: at, fresh: false });
    }
    // What was loading has been cancelled.
    if (state.status === 'loading') {
      if (full) emit({ ...state, status: 'idle', next: undefined });
      else open(find(history.get()), 'stay');
    }
    const anew = () => open(target, 'push');
    const leave = () => {
      leaving = { added };
      // They said yes: when the browser forgets the move, or the place is gone, the page opens as a new one.
      timer = setTimeout(anew, TRY_AGAIN);
      history.move(position - history.position());
    };
    move(target, go ?? (lost ? anew : leave));
  };
  // The place it arrives at tells what a move was. Two of them can come in any order.
  const unlisten = history.listen((added = false) => {
    clearTimeout(timer);
    const position = history.position();
    const target = find(history.get());
    if (wanted && isHome(target)) return ask(false);
    const left = leaving;
    leaving = undefined;
    const leave = () => open(target, 'stay', false, added || left?.added);
    // Coming back to the page that shows is not leaving it.
    if (left || isHome(target)) return leave();
    if (!minding(target).length) return move(target, leave);
    cancel();
    // The first one: a later one may be our own return, on its way. That gets a moment, but may be forgotten.
    if (wanted) timer = setTimeout(home, TRY_AGAIN / 5);
    else stay({ target, position, added });
  });

  open(find(history.get()), 'stay');

  /** An address from outside, when it is one of this app. */
  const inApp = (address: string) => {
    if (!address.startsWith('/')) return undefined;
    const url = parse(address);
    // `/\t/other.site` and `/\other.site` have become `//other.site` here, as they would in a browser.
    return url.pathname.startsWith('//') || inside(url.pathname) === undefined ? undefined : addressOf(url);
  };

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
      travel(inApp(address) ?? fail(`"${address}" is not an address in this app.`), to?.replace);
    },
    listen(element: EventTarget) {
      const click = (event: Event) => {
        const path = event.composedPath();
        const link = path.find((node) => node instanceof HTMLAnchorElement && node.href) as
          | HTMLAnchorElement
          | undefined;
        if (!link || path.indexOf(link) >= path.indexOf(element) || !ordinary(event as MouseEvent, link)) return;
        const { href } = link;
        const start = new URL(history.href('/'), document.baseURI).href;
        const address = href.startsWith(start) ? inApp(`/${href.slice(start.length)}`) : undefined;
        if (!address || !find(address).found) return;
        const [page, section] = href.split('#');
        // The browser goes to a section by itself, and its focus with it.
        if (section !== undefined && !start.includes('#') && page === location.href.split('#')[0]) return;
        event.preventDefault();
        travel(address);
      };
      // The last to hear of it, after every handler that may stop it.
      return on('click', click);
    },
    async preload(path: string, to?: object) {
      const target = find(href(path, to));
      const { signal } = new AbortController();
      if (await check(target, signal)) return;
      for (const [key, { until }] of preloaded) if (until <= Date.now()) preloaded.delete(key);
      const loads = start(target.entries, target.location, signal, shown(), (key, load) => {
        const data = preloaded.get(key)?.data ?? load();
        if (!preloaded.has(key)) preloaded.set(key, { data, until: Date.now() + PRELOAD_LASTS });
        data.catch(() => preloaded.delete(key));
        return data;
      });
      await Promise.allSettled(loads);
    },
    back: () => history.move(-1),
    reload() {
      // On the way back to a page that asks: the address is not that of the page now.
      if (wanted) return;
      preloaded.clear();
      open(find(history.get()), 'stay', true);
    },
    ready: () =>
      new Promise<RouterState>((done) => {
        const hear = (next: RouterState) => {
          if (next.status !== 'idle') return;
          stop();
          done(next);
        };
        const stop = router.subscribe(hear);
        hear(state);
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
      cancel();
    },
  };
  return router as Router<RouteTable<Routes>>;
}

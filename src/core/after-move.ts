import type { Router, RouterState } from './router.js';

/** What happens on arriving at another page. Everything is on unless it is turned off here. */
export interface AfterMoveOptions {
  /** Moves the focus to the page's `<h1>`, or its `<main>`. */
  focus?: boolean | undefined;
  /** Sets `document.title` to that of the route. Without one it is the title the document had at the start. */
  title?: boolean | undefined;
  /** Tells screen readers about the page: its title, or else its `<h1>`. A function gives another text. */
  announce?: boolean | ((state: RouterState) => string) | undefined;
  /** Scrolls to the top, to the `#section`, or with Back and Forward to where the page was. */
  scroll?: boolean | undefined;
}

type Place = readonly [left: number, top: number];
const STORE = 'bs-scroll';
/** An entry of the history. The address too: a new visit in this tab counts from the start again. */
const entryOf = ({ position, location }: RouterState) => `${position} ${location.href}`;

/** Where the pages were, after a reload or when someone comes back from another site. */
function remembered(): Map<string, Place> {
  try {
    const [visit] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    if (visit?.type !== 'navigate') return new Map(JSON.parse(sessionStorage.getItem(STORE) ?? '[]'));
  } catch {
    // Storage that is turned off: pages then open at their top.
  }
  return new Map();
}

/** Focus without a jump, also for what cannot have it by itself. */
function focusOn(element: HTMLElement): void {
  element.focus({ preventScroll: true });
  if (document.activeElement === element) return;
  element.tabIndex = -1;
  element.focus({ preventScroll: true });
}

function sectionOf(hash: string): HTMLElement | null {
  const id = hash.slice(1);
  try {
    return document.getElementById(decodeURIComponent(id));
  } catch {
    return document.getElementById(id);
  }
}

/**
 * Focus, title, scroll and a word to screen readers when another page shows. Call it before you subscribe the
 * function that draws. A change of only query values moves nothing. Returns a stop function.
 *
 * `drawn` runs its function once the page has been drawn, for a framework that needs more than a moment for it.
 */
export function afterMove(
  router: Pick<Router<unknown>, 'state' | 'subscribe'>,
  options: AfterMoveOptions = {},
  drawn: (settle: () => void) => void = queueMicrotask,
): () => void {
  // On a server nothing moves.
  if (typeof document === 'undefined') return () => {};
  const { focus = true, title = true, announce = true, scroll = true } = options;
  const firstTitle = document.title;
  const startedAs = history.scrollRestoration;

  const voice = document.createElement('div');
  voice.setAttribute('role', 'status');
  voice.style.cssText =
    'position:fixed;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
  if (announce) document.body.append(voice);

  const places = remembered();
  const here = (): Place => [window.scrollX, window.scrollY];
  const scrollTo = ([left, top]: Place) => window.scrollTo({ left, top, behavior: 'instant' });
  // Not asked here: `hydrate` has just emptied the page, and measuring it now would scroll it to its top.
  let place: Place = [0, 0];
  let entry = entryOf(router.state);

  /** What the last news was, what was drawn last, and the last page that was there in full. */
  let seen = router.state;
  let last = router.state;
  let done: RouterState | undefined;
  /** On the way to another page. A `pending` view may show already. */
  let arriving = false;
  let atTop = false;
  let stopped = false;
  /** What had the focus when the move began. */
  let from: HTMLElement | null = null;
  /** That too, or what was clicked in it when it is no control: in Safari a click does not focus a button. */
  let used: Node | null = null;

  /** Someone types or moves about in the new page already, or it took the focus itself. */
  const busy = () => {
    const active = document.activeElement;
    return active && active !== document.body && active !== from;
  };

  function arrive(state: RouterState): void {
    const heading = document.querySelector<HTMLElement>('main h1') ?? document.querySelector('h1');
    if (announce) {
      const text = typeof announce === 'function' ? announce(state) : (state.title ?? heading?.textContent ?? '');
      // The same text again would not be a change, and is not read out.
      voice.textContent = text === voice.textContent ? `${text}\u00a0` : text;
    }
    const target = heading ?? document.querySelector('main');
    if (focus && target && !busy()) focusOn(target);
  }

  function scrollFor(state: RouterState, old: RouterState | undefined): void {
    const { hash, search } = state.location;
    // The same `#section` again is a wish to go there again, but not after `reload()`.
    const again = state.fresh && hash && search === old?.location.search;
    if (!arriving && hash === old?.location.hash && !again) return;
    const known = state.fresh ? undefined : places.get(entryOf(state));
    const section = hash ? sectionOf(hash) : null;
    if (known) scrollTo(known);
    else if (section) {
      section.scrollIntoView(arriving ? { behavior: 'instant' } : undefined);
      // As the browser does it: Tab goes on from there.
      if (focus && !arriving) focusOn(section);
    } else if (arriving ? !atTop : !hash || hash === '#top') scrollTo([0, 0]);
  }

  function settle(): void {
    const { state } = router;
    if (stopped || (state === last && done)) return;
    const { position, location, status, fresh } = state;
    // At the start a redirect only takes the place of the first page.
    if (location.pathname !== last.location.pathname && (done || position !== last.position)) {
      arriving = true;
      atTop = false;
    }
    last = state;
    if (status === 'loading') {
      if (scroll && arriving && fresh && !atTop) {
        scrollTo([0, 0]);
        atTop = true;
      }
    } else {
      const old = done;
      done = state;
      if (title) document.title = state.title ?? firstTitle;
      if (arriving || old) {
        const [now, before] = [state.matches.at(-1), old?.matches.at(-1)];
        // Also when an error or `notFound` took the place of the page, or made way for it, and when what had the
        // focus is gone.
        const other = now?.status !== before?.status || now?.route !== before?.route;
        if (arriving || other || used?.isConnected === false) arrive(state);
        if (scroll) scrollFor(state, old);
      } else if (scroll && !window.scrollY) {
        // A page from a server may have been scrolled already, by the browser or by someone who reads it.
        const known = places.get(entryOf(state));
        if (known) scrollTo(known);
        else if (location.hash) sectionOf(location.hash)?.scrollIntoView();
      }
      arriving = false;
    }
    place = here();
  }

  const unsubscribe = router.subscribe((next) => {
    // The first news of a move: what shows is still the old page.
    if (next.status === 'idle' ? seen.status === 'idle' : next.matches === seen.matches) {
      from = document.activeElement as HTMLElement | null;
      // The click that is being handled right now, if it is one. Not one outside a text that keeps the focus.
      used = from;
      if (from && from.tabIndex < 0 && window.event?.composedPath().includes(from)) used = window.event.target as Node;
    }
    seen = next;
    if (entryOf(next) !== entry) {
      places.set(entry, place);
      entry = entryOf(next);
    }
    // By then everyone has drawn.
    drawn(settle);
  });
  drawn(settle);

  const scrolled = () => {
    place = here();
  };
  // The browser forgets it, because it could not wait for what loads late.
  const leave = () => {
    places.set(entry, place);
    try {
      sessionStorage.setItem(STORE, JSON.stringify([...places]));
    } catch {
      // As in `remembered()`.
    }
  };
  if (scroll) {
    history.scrollRestoration = 'manual';
    window.addEventListener('scroll', scrolled, { passive: true });
    window.addEventListener('pagehide', leave);
  }

  return () => {
    unsubscribe();
    stopped = true;
    voice.remove();
    window.removeEventListener('scroll', scrolled);
    window.removeEventListener('pagehide', leave);
    if (scroll) history.scrollRestoration = startedAs;
  };
}

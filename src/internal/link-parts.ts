import type { Router, To } from '../core/index.js';
import { ordinary } from '../core/links.js';
import type { AppTable } from './register.js';

// What a `Link` does, for every framework. Each adapter only draws it.

export interface LinkOwn {
  /** Gets the page ready when someone points at the link or moves the focus to it. */
  preload?: boolean | undefined;
  /** Takes the place of this page in the history. */
  replace?: boolean | undefined;
}
export type LinkTo<Path extends keyof AppTable & string> = {
  /** A path as it is written in the routes: `/orders/:id`. */
  to: Path;
} & NonNullable<To<Path, AppTable[Path], LinkOwn>[0]>;

/** The same without the paths of the app, for the code inside. */
export type AnyLink = LinkOwn & { to: string; params?: object; search?: object; hash?: string };
export const LINK_NAMES = ['to', 'params', 'search', 'hash', 'replace', 'preload'] as const;

type AnyRouter = Router<Record<string, unknown>>;
const placeOf = ({ params, search, hash, replace }: AnyLink) => ({ params, search, hash, replace }) as never;

export const hrefOf = (router: AnyRouter, link: AnyLink): string => router.href(link.to, placeOf(link));
export const getReady = (router: AnyRouter, link: AnyLink): void =>
  void (link.preload && router.preload(link.to, placeOf(link)));

/** Opens the page of a click, unless the click is one for the browser. */
export function follow(router: AnyRouter, link: AnyLink, event: MouseEvent, element: EventTarget | null): void {
  if (!ordinary(event, element as HTMLAnchorElement)) return;
  event.preventDefault();
  router.go(link.to, placeOf(link));
}

/** Paths that are written differently and lead to the same page are equal. */
const plain = (path: string) =>
  path
    .replace(/\/$/, '')
    .split('/')
    .map((part) => {
      try {
        return encodeURIComponent(decodeURIComponent(part));
      } catch {
        return part;
      }
    })
    .join('/');

/** Whether the page that shows is that of a link, or one below it. */
export function standing(to: string, href: string, now: string): 'here' | 'below' | '' {
  const [link, here] = [href.replace(/^#/, ''), now].map((at) => new URL(`http://x${at}`)) as [URL, URL];
  const [path, open] = [plain(link.pathname), plain(here.pathname)];
  // Every page is below the first one: that says nothing.
  if (path !== open) return to !== '/' && open.startsWith(`${path}/`) ? 'below' : '';
  const asked = [...link.searchParams].every(([name, value]) => here.searchParams.getAll(name).includes(value));
  return asked && (!link.hash || link.hash === here.hash) ? 'here' : 'below';
}

/** What a link says about that, as attributes. */
export function marks(router: AnyRouter, link: AnyLink) {
  const href = hrefOf(router, link);
  const at = standing(link.to, href, router.state.location.href);
  return { href, 'aria-current': at === 'here' ? ('page' as const) : undefined, 'data-active': at ? '' : undefined };
}

import { Anchor } from '#anchor';
import { memo, splitProps } from '@brishstack/js';
import type { JSX } from '@brishstack/js/jsx-runtime';
// From `web`, whose types say which elements JSX knows: `LinkProps` needs them in every app.
import type { Renderable } from '@brishstack/web';
import { type AppTable, useAnyRouter } from './context.js';
import type { To } from './core/index.js';
import { ordinary } from './core/links.js';

type Own = {
  /** Gets the page ready when someone points at the link or moves the focus to it. */
  preload?: boolean | undefined;
  /** Takes the place of this page in the history. */
  replace?: boolean | undefined;
};
export type LinkProps<Path extends keyof AppTable & string = keyof AppTable & string> = Omit<
  JSX.IntrinsicElements['a'],
  'href' | keyof Own
> & {
  /** A path as it is written in the routes: `/orders/:id`. */
  to: Path;
} & NonNullable<To<Path, AppTable[Path], Own>[0]>;

type AnyProps = Omit<JSX.IntrinsicElements['a'], keyof Own> &
  Own & { to: string; params?: object; search?: object; hash?: string };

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

/**
 * A link to a page of the app: a real `<a href>`. On the current page it has `aria-current="page"`; on that and
 * the pages below it, `data-active`.
 */
export function Link<const Path extends keyof AppTable & string>(props: LinkProps<Path>): Renderable {
  const router = useAnyRouter();
  const [own, on, rest] = splitProps(
    props as unknown as AnyProps,
    ['to', 'params', 'search', 'hash', 'replace', 'preload'],
    ['onClick', 'onPointerEnter', 'onFocus'],
  );
  const place = () => ({ params: own.params, search: own.search, hash: own.hash }) as never;
  const href = memo(() => router.href(own.to, place()));
  const active = memo(() => {
    const [link, here] = [href().replace(/^#/, ''), router.state.location.href].map((at) => new URL(`http://x${at}`));
    const [path, now] = [plain(link!.pathname), plain(here!.pathname)];
    if (path !== now) {
      // Every page is below the first one: that says nothing.
      return own.to !== '/' && now.startsWith(`${path}/`) ? 'below' : '';
    }
    const asked = [...link!.searchParams].every(([name, value]) => here!.searchParams.getAll(name).includes(value));
    return asked && (!link!.hash || link!.hash === here!.hash) ? 'here' : 'below';
  });
  /** The user's handler first; it can stop ours with `preventDefault()`. */
  const after = (name: keyof typeof on, ours: (event: MouseEvent) => void) => (event: Event) => {
    const user = on[name] as ((event: Event) => void) | { handleEvent(event: Event): void } | false | undefined;
    if (typeof user === 'function') user(event);
    else if (user) user.handleEvent(event);
    ours(event as MouseEvent);
  };
  const prepare = () => void (own.preload && router.preload(own.to, place()));

  return (
    <Anchor
      href={href()}
      aria-current={active() === 'here' ? 'page' : undefined}
      data-active={active() ? '' : undefined}
      {...rest}
      onClick={after('onClick', (event) => {
        if (!ordinary(event, event.currentTarget as HTMLAnchorElement)) return;
        event.preventDefault();
        router.go(own.to, { params: own.params, search: own.search, hash: own.hash, replace: own.replace } as never);
      })}
      onPointerEnter={after('onPointerEnter', prepare)}
      onFocus={after('onFocus', prepare)}
    />
  );
}

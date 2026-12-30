import { Anchor } from '#anchor';
import { memo, splitProps } from '@brishstack/js';
import type { JSX } from '@brishstack/js/jsx-runtime';
// From `web`, whose types say which elements JSX knows: `LinkProps` needs them in every app.
import type { Renderable } from '@brishstack/web';
import { useAnyRouter } from './context.js';
import {
  type AnyLink,
  follow,
  getReady,
  hrefOf,
  LINK_NAMES,
  type LinkOwn,
  type LinkTo,
  standing,
} from '../../internal/link-parts.js';
import type { AppTable } from '../../internal/register.js';

export type LinkProps<Path extends keyof AppTable & string = keyof AppTable & string> = Omit<
  JSX.IntrinsicElements['a'],
  'href' | keyof LinkOwn
> &
  LinkTo<Path>;

type AnyProps = Omit<JSX.IntrinsicElements['a'], keyof LinkOwn> & AnyLink;

/**
 * A link to a page of the app: a real `<a href>`. On the current page it has `aria-current="page"`; on that and
 * the pages below it, `data-active`.
 */
export function Link<const Path extends keyof AppTable & string>(props: LinkProps<Path>): Renderable {
  const router = useAnyRouter();
  const [own, on, rest] = splitProps(props as unknown as AnyProps, LINK_NAMES, [
    'onClick',
    'onPointerEnter',
    'onFocus',
  ]);
  const href = memo(() => hrefOf(router, own));
  const active = memo(() => standing(own.to, href(), router.state.location.href));
  /** The user's handler first; it can stop ours with `preventDefault()`. */
  const after = (name: keyof typeof on, ours: (event: MouseEvent) => void) => (event: Event) => {
    const user = on[name] as ((event: Event) => void) | { handleEvent(event: Event): void } | false | undefined;
    if (typeof user === 'function') user(event);
    else if (user) user.handleEvent(event);
    ours(event as MouseEvent);
  };
  const prepare = () => getReady(router, own);

  return (
    <Anchor
      href={href()}
      aria-current={active() === 'here' ? 'page' : undefined}
      data-active={active() ? '' : undefined}
      {...rest}
      onClick={after('onClick', (event) => follow(router, own, event, event.currentTarget))}
      onPointerEnter={after('onPointerEnter', prepare)}
      onFocus={after('onFocus', prepare)}
    />
  );
}

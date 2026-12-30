import { dynamic, type JSX } from '@solidjs/web';
import {
  type Component,
  createComponent,
  createContext,
  createEffect,
  createMemo,
  createSignal,
  Errored,
  type Element,
  merge,
  omit,
  onCleanup,
  onSettled,
  untrack,
  useContext,
} from 'solid-js';
import {
  type AfterMoveOptions,
  type AnyRoute,
  type Router as AnyRouter,
  afterMove,
  createRouter,
  type Match,
  type Route as RouteObject,
  type RouterOptions,
} from '../../core/index.js';
import { fail } from '../../core/path.js';
import {
  type AnyLink,
  follow,
  getReady,
  LINK_NAMES,
  type LinkOwn,
  type LinkTo,
  marks,
} from '../../internal/link-parts.js';
import type { AppRouter, AppTable } from '../../internal/register.js';
import { type ErrorProps, type RouteParts, routeOf, routesIn, type ViewProps } from '../../internal/tree.js';

export * from '../../core/index.js';
export type { Register } from '../../internal/register.js';
export type { ErrorProps, ViewProps } from '../../internal/tree.js';

type Live = AnyRouter<Record<string, unknown>>;
// With a default, or Solid would throw a message that does not name `<RouterView>`.
const Place = createContext<{ router: Live; at: number } | null>(null);
const usePlace = () => useContext(Place) ?? fail('this must be used inside <RouterView>.');

/** The router of the `<RouterView>` around this. Its `state` is live: what reads it updates with it. */
export const useRouter = (): AppRouter => usePlace().router as unknown as AppRouter;

export interface RouterViewProps {
  router: Pick<AnyRouter<never>, keyof AnyRouter<never>>;
  /** Focus, title, scroll and a word to screen readers after a move. `false` turns all of it off. */
  afterMove?: AfterMoveOptions | false | undefined;
}
/** Draws the page that is open. Once, at the root of the app. */
export function RouterView(props: RouterViewProps): Element {
  const { router, options } = untrack(() => ({ router: props.router, options: props.afterMove }), false);
  // Someone may call `go()` while a component is made.
  const [state, setState] = createSignal(router.state, { ownedWrite: true });
  onCleanup(router.subscribe((next) => void setState(next)));
  // After the line above: Solid draws a moment after it hears the news, and this must come after that.
  if (options !== false) onSettled(() => afterMove(router, options));
  const live = {
    ...router,
    get state() {
      return state();
    },
  } as unknown as Live;
  return createComponent(Place, {
    value: { router: live, at: 0 },
    get children() {
      return createComponent(Outlet, {});
    },
  });
}

const sameValues = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);
const sameView = (a: Match | undefined, b: Match | undefined) =>
  a?.route === b?.route && a?.status === b?.status && a?.view === b?.view;

/** Draws the route inside this one, in the view of its parent. */
export function Outlet(): Element {
  const { router, at } = usePlace();
  const match = createMemo(() => router.state.matches[at]);
  // A view stays for as long as the route, the status and the view are the same.
  const shown = createMemo(match, { equals: sameView });
  return createMemo(() => {
    const first = shown();
    return first && untrack(() => level(router, at, first, match), false);
  }) as unknown as Element;
}

function level(router: Live, at: number, first: Match, match: () => Match | undefined): Element {
  // A view on its way out never sees the values of the next one.
  let last = first;
  const own = () => {
    const now = match();
    return now && sameView(now, first) ? (last = now) : last;
  };
  const params = createMemo(() => own().params, { equals: sameValues });
  const search = createMemo(() => own().search, { equals: sameValues });
  const draw = (view: unknown, error: () => unknown): Element =>
    typeof view === 'function'
      ? createComponent(view as Component<ViewProps & ErrorProps>, {
          get data() {
            return own().data;
          },
          get params() {
            return params();
          },
          get search() {
            return search();
          },
          get error() {
            return error();
          },
          retry: () => router.reload(),
        })
      : (view as Element);
  const view = () => (first.view === undefined ? createComponent(Outlet, {}) : draw(first.view, () => own().error));
  const { errorView } = first;
  return createComponent(Place, {
    value: { router, at: at + 1 },
    get children() {
      if (errorView === undefined) return view();
      return createComponent(Errored, {
        fallback: (error, reset) => {
          // New data, or another page of this route: it may work now.
          createEffect(match, () => reset(), { defer: true });
          return draw(errorView, error);
        },
        get children() {
          return view();
        },
      });
    },
  });
}

export type LinkProps<Path extends keyof AppTable & string = keyof AppTable & string> = Omit<
  JSX.IntrinsicElements['a'],
  'href' | keyof LinkOwn
> &
  LinkTo<Path>;
type Handler = ((event: Event) => void) | readonly [(data: unknown, event: Event) => void, unknown] | undefined;
/**
 * A link to a page of the app: a real `<a href>`. On the current page it has `aria-current="page"`; on that and
 * the pages below it, `data-active`.
 */
export function Link<const Path extends keyof AppTable & string>(props: LinkProps<Path>): Element {
  const { router } = usePlace();
  const link = props as unknown as AnyLink;
  const rest = omit(props as unknown as Record<string, unknown>, ...LINK_NAMES);
  const own = createMemo(() => marks(router, link));
  /** The user's handler first; it can stop ours with `preventDefault()`. */
  const after = (name: 'onClick' | 'onPointerEnter' | 'onFocus', ours: (event: Event) => void) => (event: Event) => {
    const user = rest[name] as Handler;
    if (typeof user === 'function') user(event);
    else user?.[0](user[1], event);
    ours(event);
  };
  const prepare = () => getReady(router, link);
  return createComponent(
    Anchor,
    merge(
      {
        get href() {
          return own().href;
        },
        get 'aria-current'() {
          return own()['aria-current'];
        },
        get 'data-active'() {
          return own()['data-active'];
        },
      },
      rest,
      {
        onClick: after('onClick', (event) => follow(router, link, event as MouseEvent, event.currentTarget)),
        onPointerEnter: after('onPointerEnter', prepare),
        onFocus: after('onFocus', prepare),
      },
    ),
  );
}
const Anchor = /* @__PURE__ */ dynamic(() => 'a' as const, { static: true }) as Component<Record<string, unknown>>;

export type RouteProps<Path extends string = string, Search = unknown, Data = unknown> = RouteParts<
  Path,
  Search,
  Data
> & {
  /** What to show: a component, or anything that can be drawn. Without one, the routes inside show by themselves. */
  view?: Component<ViewProps<Path, Data, Search>> | Element;
  /** In place of the view while it takes long. By default the parent's. */
  pending?: Component | Element;
  /** In place of the view when something failed. By default the parent's. */
  error?: Component<ErrorProps> | Element;
  /** Routes inside this one. Their paths go on from this path. */
  children?: Element;
};
const open = (node: unknown) => (typeof node === 'function' ? (node() ?? null) : undefined);
const within = (props: { children?: Element }) => untrack(() => routesIn(props.children, open), false);

/** The object that `route()` gives has the same name. */
export type Route<
  Path extends string = string,
  Search = unknown,
  Children extends readonly AnyRoute[] = readonly AnyRoute[],
> = RouteObject<Path, Search, Children>;
/** One route, inside `<Router>` or another `<Route>`. It is read once, when the app starts. */
export function Route<const Path extends `/${string}`, Search = unknown, Data = unknown>(
  props: RouteProps<Path, Search, Data>,
): Element {
  return untrack(() => routeOf(props, within(props)), false) as unknown as Element;
}

export type RouterProps = Omit<RouterOptions<readonly AnyRoute[]>, 'routes'> &
  Pick<RouterViewProps, 'afterMove'> & { children?: Element };
/** What `createRouter()` gives has the same name. */
export type Router<Table> = AnyRouter<Table>;
/** The routes of an app, written as `<Route>`s, and the page that is open. `useRouter()` gives its router. */
export function Router(props: RouterProps): Element {
  const router = untrack(
    () => createRouter({ ...omit(props, 'children', 'afterMove'), routes: within(props) }),
    false,
  ) as unknown as Live;
  onCleanup(router.stop);
  return createComponent(RouterView, {
    router,
    get afterMove() {
      return props.afterMove;
    },
  });
}

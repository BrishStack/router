// Written by `npm run preact` from `src/libraries/react/index.ts`. Change that one.
import {
  type ComponentProps,
  type ComponentType,
  Component,
  createContext,
  createElement,
  Fragment,
  isValidElement,
  type ReactNode,
  type SyntheticEvent,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useSyncExternalStore,
} from 'preact/compat';
import {
  type AfterMoveOptions,
  type AnyRoute,
  type Router as AnyRouter,
  afterMove as afterMoves,
  createRouter,
  type Match,
  type Route as RouteObject,
  type RouterOptions,
} from '../../core/index.js';
import { fail } from '../../core/path.js';
import { type AnyLink, follow, getReady, type LinkOwn, type LinkTo, marks } from '../../internal/link-parts.js';
import type { AppRouter, AppTable } from '../../internal/register.js';
import { type ErrorProps, type RouteParts, routeOf, routesIn, type ViewProps } from '../../internal/tree.js';

export * from '../../core/index.js';
export type { Register } from '../../internal/register.js';
export type { ErrorProps, ViewProps } from '../../internal/tree.js';

type Live = AnyRouter<Record<string, unknown>>;
const Place = createContext<{ router: Live; at: number } | undefined>(undefined);
const usePlace = () => useContext(Place) ?? fail('this must be used inside <RouterView>.');

/** The router of the `<RouterView>` around this. A component that uses it is drawn again with each new `state`. */
export const useRouter = (): AppRouter => usePlace().router as unknown as AppRouter;

export interface RouterViewProps {
  router: Pick<AnyRouter<never>, keyof AnyRouter<never>>;
  /** Focus, title, scroll and a word to screen readers after a move. `false` turns all of it off. */
  afterMove?: AfterMoveOptions | false | undefined;
}
/** Draws the page that is open. Once, at the root of the app. */
export function RouterView({ router, afterMove }: RouterViewProps): ReactNode {
  const now = () => router.state;
  const state = useSyncExternalStore(router.subscribe, now, now);
  // After the line above: Preact draws a moment after it hears the news, and this must come after that.
  useEffect(() => (afterMove === false ? undefined : afterMoves(router, afterMove)), [router]);
  // One object for each state, so that everything drawn together reads the same one.
  const place = useMemo(() => ({ router: { ...router, state } as unknown as Live, at: 0 }), [router, state]);
  return createElement(Place.Provider, { value: place }, createElement(Outlet, null));
}

/** Draws the route inside this one, in the view of its parent. */
export function Outlet(): ReactNode {
  const { router, at } = usePlace();
  const match = router.state.matches[at];
  const inside = useMemo(() => ({ router, at: at + 1 }), [router, at]);
  if (!match) return null;
  const { data, params, search, errorView } = match;
  const draw = (view: unknown, error: unknown) =>
    !view || typeof view === 'string' || typeof view === 'number' || isValidElement(view)
      ? (view as ReactNode)
      : createElement(view as ComponentType<object>, { data, params, search, error, retry: router.reload } as object);
  const view = match.view === undefined ? createElement(Outlet, null) : draw(match.view, match.error);
  return createElement(
    Place.Provider,
    // A view stays while its route does. Only what it gets changes.
    { key: `${match.path} ${match.status}`, value: inside },
    errorView === undefined ? view : createElement(Catch, { match, instead: (error) => draw(errorView, error) }, view),
  );
}

/** Shows something else when drawing fails, until there is a new page or new data to try. */
class Catch extends Component<{ match: Match; instead: (error: unknown) => ReactNode; children?: ReactNode }> {
  override state = { failed: false, error: undefined };
  static override getDerivedStateFromError = (error: unknown) => ({ failed: true, error });
  override componentDidUpdate(before: { match: Match }) {
    if (this.state.failed && before.match !== this.props.match) this.setState({ failed: false });
  }
  override render() {
    return this.state.failed ? this.props.instead(this.state.error) : this.props.children;
  }
}

export type LinkProps<Path extends keyof AppTable & string = keyof AppTable & string> = Omit<
  ComponentProps<'a'>,
  'href' | keyof LinkOwn
> &
  LinkTo<Path>;
/**
 * A link to a page of the app: a real `<a href>`. On the current page it has `aria-current="page"`; on that and
 * the pages below it, `data-active`.
 */
export function Link<const Path extends keyof AppTable & string>(props: LinkProps<Path>): ReactNode {
  const { router } = usePlace();
  const { to, params, search, hash, replace, preload, onClick, onPointerEnter, onFocus, ...rest } =
    props as ComponentProps<'a'> & AnyLink;
  const link = { to, params, search, hash, replace, preload } as AnyLink;
  /** The user's handler first; it can stop ours with `preventDefault()`. */
  const after =
    <E extends SyntheticEvent>(user: ((event: E) => void) | undefined, ours: (event: E) => void) =>
    (event: E) => {
      user?.(event);
      ours(event);
    };
  const prepare = () => getReady(router, link);
  return createElement('a', {
    ...marks(router, link),
    ...rest,
    onClick: after(onClick, (event) => {
      if (!event.defaultPrevented) follow(router, link, event, event.currentTarget);
    }),
    onPointerEnter: after(onPointerEnter, prepare),
    onFocus: after(onFocus, prepare),
  });
}

export type RouteProps<Path extends string = string, Search = unknown, Data = unknown> = RouteParts<
  Path,
  Search,
  Data
> & {
  /** What to show: a component, or anything that can be drawn. Without one, the routes inside show by themselves. */
  view?: ComponentType<ViewProps<Path, Data, Search>> | ReactNode;
  /** In place of the view while it takes long. By default the parent's. */
  pending?: ComponentType | ReactNode;
  /** In place of the view when something failed. By default the parent's. */
  error?: ComponentType<ErrorProps> | ReactNode;
  /** Routes inside this one. Their paths go on from this path. */
  children?: ReactNode;
};
/** The object that `route()` gives has the same name. */
export type Route<
  Path extends string = string,
  Search = unknown,
  Children extends readonly AnyRoute[] = readonly AnyRoute[],
> = RouteObject<Path, Search, Children>;
/** One route, inside `<Router>` or another `<Route>`. It is read once, when the app starts. */
export function Route<const Path extends `/${string}`, Search = unknown, Data = unknown>(
  _: RouteProps<Path, Search, Data>,
): ReactNode {
  return fail('a <Route> can stand only inside <Router> or another <Route>.');
}
/** `Route` is never drawn: what was written on it is read from its element. */
function open(node: unknown): unknown {
  if (!isValidElement<{ children?: ReactNode }>(node)) return undefined;
  if (node.type === Fragment) return node.props.children ?? null;
  return node.type === Route ? routeOf(node.props, routesIn(node.props.children, open)) : undefined;
}

export type RouterProps = Omit<RouterOptions<readonly AnyRoute[]>, 'routes'> &
  Pick<RouterViewProps, 'afterMove'> & { children?: ReactNode };
/** What `createRouter()` gives has the same name. */
export type Router<Table> = AnyRouter<Table>;
/** The routes of an app, written as `<Route>`s, and the page that is open. `useRouter()` gives its router. */
export function Router({ children, afterMove, ...options }: RouterProps): ReactNode {
  const kept = useRef<Live>(null);
  kept.current ??= createRouter({ ...options, routes: routesIn(children, open) }) as unknown as Live;
  const router = kept.current;
  const going = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => {
    // Strict mode takes every component away once and puts it back at once.
    clearTimeout(going.current);
    return () => {
      going.current = setTimeout(router.stop);
    };
  }, [router]);
  return createElement(RouterView, { router, afterMove });
}

import { type Component, onCleanup, type Renderable, splitProps } from '@brishstack/js';
import {
  type AnyRoute,
  type Router as AnyRouter,
  createRouter,
  type Route as RouteObject,
  type RouterOptions,
} from '../../core/index.js';
import { type ErrorProps, type RouteParts, routeOf, routesIn, type ViewProps } from '../../internal/tree.js';
import { RouterView, type RouterViewProps } from './view.js';

export type RouteProps<Path extends string = string, Search = unknown, Data = unknown> = RouteParts<
  Path,
  Search,
  Data
> & {
  /** What to show: a component, or anything that can be drawn. Without one, the routes inside show by themselves. */
  view?: Component<ViewProps<Path, Data, Search>> | Drawable;
  /** In place of the view while it takes long. By default the parent's. */
  pending?: Component | Drawable;
  /** In place of the view when something failed. By default the parent's. */
  error?: Component<ErrorProps> | Drawable;
  /** Routes inside this one. Their paths go on from this path. */
  children?: Renderable;
};
/** Without functions, so that TypeScript knows what the props of a view are. */
type Drawable = Node | string | number | null | undefined;

const open = (node: unknown) => (typeof node === 'function' ? (node() ?? null) : undefined);
const within = (props: { children?: Renderable }) => routesIn(props.children, open);

/** The object that `route()` gives has the same name. */
export type Route<
  Path extends string = string,
  Search = unknown,
  Children extends readonly AnyRoute[] = readonly AnyRoute[],
> = RouteObject<Path, Search, Children>;
/** One route, inside `<Router>` or another `<Route>`. It is read once, when the app starts. */
export function Route<const Path extends `/${string}`, Search = unknown, Data = unknown>(
  props: RouteProps<Path, Search, Data>,
): Renderable {
  return routeOf(props, within(props)) as unknown as Renderable;
}

export type RouterProps = Omit<RouterOptions<readonly AnyRoute[]>, 'routes'> &
  Pick<RouterViewProps, 'afterMove'> & { children?: Renderable };

/** What `createRouter()` gives has the same name. */
export type Router<Table> = AnyRouter<Table>;
/** The routes of an app, written as `<Route>`s, and the page that is open. `useRouter()` gives its router. */
export function Router(props: RouterProps): Renderable {
  const [, options] = splitProps(props, ['children', 'afterMove']);
  const router = createRouter({ ...options, routes: within(props) });
  onCleanup(router.stop);
  return <RouterView router={router} afterMove={props.afterMove} />;
}

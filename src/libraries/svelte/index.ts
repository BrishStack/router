import type { Component, ComponentConstructorOptions, Snippet, SvelteComponent } from 'svelte';
import type { HTMLAnchorAttributes } from 'svelte/elements';
import type {
  AfterMoveOptions,
  AnyRoute,
  Router as AnyRouter,
  Route as RouteObject,
  RouterOptions,
} from '../../core/index.js';
import type { LinkOwn, LinkTo } from '../../internal/link-parts.js';
import type { AppRouter, AppTable } from '../../internal/register.js';
import type { ErrorProps, RouteParts, ViewProps } from '../../internal/tree.js';
import LinkFile from './Link.svelte';
import OutletFile from './Outlet.svelte';
import { getPlace } from './place.js';
import RouteFile from './Route.svelte';
import RouterFile from './Router.svelte';
import RouterViewFile from './RouterView.svelte';

export * from '../../core/index.js';
export type { Register } from '../../internal/register.js';
export type { ErrorProps, ViewProps } from '../../internal/tree.js';

/** The router of the `<RouterView>` around this. Its `state` is live: what reads it updates with it. */
export const useRouter = (): AppRouter => getPlace().router as unknown as AppRouter;

export interface RouterViewProps {
  router: Pick<AnyRouter<never>, keyof AnyRouter<never>>;
  /** Focus, title, scroll and a word to screen readers after a move. `false` turns all of it off. */
  afterMove?: AfterMoveOptions | false | undefined;
}
/** Draws the page that is open. Once, at the root of the app. */
export const RouterView = RouterViewFile as unknown as Component<RouterViewProps>;
/** Draws the route inside this one, in the view of its parent. */
export const Outlet = OutletFile as unknown as Component;

export type LinkProps<Path extends keyof AppTable & string = keyof AppTable & string> = LinkTo<Path> &
  Omit<HTMLAnchorAttributes, 'href' | 'children' | keyof LinkOwn> & { children?: Snippet };
/**
 * A link to a page of the app: a real `<a href>`. On the current page it has `aria-current="page"`; on that and
 * the pages below it, `data-active`.
 */
export const Link = LinkFile as unknown as {
  // How Svelte's own tools write a component whose props belong together.
  new <Path extends keyof AppTable & string>(
    options: ComponentConstructorOptions<LinkProps<Path>>,
  ): SvelteComponent<LinkProps<Path>>;
  <Path extends keyof AppTable & string>(internal: unknown, props: LinkProps<Path>): object;
};

/** Any component that takes some of these props, or a text. */
type View<Props extends object> = Component<Props> | Component<NoProps> | Component<{ $$slots?: object }> | Text;
/** How Svelte writes one that takes no props, with and without a `<script>`. */
type NoProps = Record<string, never>;
type Text = string | number | null;
export type RouteProps<Path extends string = string, Search = unknown, Data = unknown> = RouteParts<
  Path,
  Search,
  Data
> & {
  /** What to show. Without one, the routes inside show by themselves. */
  view?: View<ViewProps<Path, Data, Search>>;
  /** In place of the view while it takes long. By default the parent's. */
  pending?: View<Record<string, unknown>>;
  /** In place of the view when something failed. By default the parent's. */
  error?: View<ErrorProps>;
  /** Routes inside this one. Their paths go on from this path. */
  children?: Snippet;
};
/** The object that `route()` gives has the same name. */
export type Route<
  Path extends string = string,
  Search = unknown,
  Children extends readonly AnyRoute[] = readonly AnyRoute[],
> = RouteObject<Path, Search, Children>;
/** One route, inside `<Router>` or another `<Route>`. It is read once, when the app starts. */
export const Route = RouteFile as unknown as {
  new <Path extends `/${string}`, Search = unknown, Data = unknown>(
    options: ComponentConstructorOptions<RouteProps<Path, Search, Data>>,
  ): SvelteComponent<RouteProps<Path, Search, Data>>;
  <const Path extends `/${string}`, Search = unknown, Data = unknown>(
    internal: unknown,
    props: RouteProps<Path, Search, Data>,
  ): object;
};

export type RouterProps = Omit<RouterOptions<readonly AnyRoute[]>, 'routes'> &
  Pick<RouterViewProps, 'afterMove'> & { children?: Snippet };
/** What `createRouter()` gives has the same name. */
export type Router<Table> = AnyRouter<Table>;
/** The routes of an app, written as `<Route>`s, and the page that is open. `useRouter()` gives its router. */
export const Router = RouterFile as unknown as Component<RouterProps>;

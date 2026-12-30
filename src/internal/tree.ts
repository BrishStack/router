import { fail } from '../core/path.js';
import { route } from '../core/route.js';
import type { Params } from '../core/path.js';
import type { AnyRoute, ParamsOf, RouteOptions } from '../core/types.js';

/** What a view gets. All of it is live: read it where you use it. */
export interface ViewProps<Path extends string = string, Data = unknown, Search = unknown> {
  /** What `load` gave. */
  readonly data: Data;
  /** The params of this route and its parents. */
  readonly params: ParamsOf<Path> & Partial<Params>;
  /** The query values of this route and its parents. */
  readonly search: Search;
}
/** What an `error` view gets. */
export interface ErrorProps {
  readonly error: unknown;
  /** Loads the page again. */
  readonly retry: () => void;
}

// `<Route>` in every framework: a way to write `route()`, and nothing more.

/** What `<Route>` takes in every framework. Its views have the types of the framework. */
export type RouteParts<Path extends string, Search, Data> = { path: Path } & Pick<
  RouteOptions<Path, Search, Data, []>,
  'search' | 'before' | 'load' | 'title' | 'lazy'
>;

const NAMES = ['search', 'before', 'load', 'title', 'lazy', 'view', 'pending', 'error'];

export function routeOf(props: object, children: readonly AnyRoute[]): AnyRoute {
  const given = props as Record<string, unknown>;
  if (typeof given.path !== 'string') fail('a <Route> needs a `path`.');
  const options = Object.fromEntries(
    NAMES.map((name) => [name, given[name]]).filter(([, value]) => value !== undefined),
  );
  return route(given.path as '/', children.length ? { ...options, children } : options);
}

const isRoute = (node: object): node is AnyRoute => 'path' in node && 'options' in node;

/**
 * The routes in what was written between the tags. `open` gives what is inside a node of the framework, and
 * `undefined` for one that cannot be here.
 */
export function routesIn(node: unknown, open: (node: unknown) => unknown): AnyRoute[] {
  if (node === undefined || node === null || typeof node === 'boolean') return [];
  if (Array.isArray(node)) return node.flatMap((one) => routesIn(one, open));
  if (typeof node === 'object' && isRoute(node)) return [node];
  const inside = open(node);
  return inside === undefined ? fail('only <Route> can stand inside <Router> and <Route>.') : routesIn(inside, open);
}

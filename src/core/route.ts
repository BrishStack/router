import type { AnyRoute, Route, RouteOptions } from './types.js';

/**
 * One route. A path is made of parts: fixed text, `:id`, `:id?` that may be left out, and a last `*rest`
 * that takes everything after it. Write `search` before `load`, and `load` before `title`: TypeScript
 * reads them in that order.
 */
export function route<
  const Path extends `/${string}`,
  Search = unknown,
  Data = unknown,
  const Children extends readonly AnyRoute[] = [],
>(path: Path, options: RouteOptions<Path, Search, Data, Children> = {}): Route<Path, Search, Children> {
  return { path, options, children: options.children ?? ([] as unknown as Children) };
}

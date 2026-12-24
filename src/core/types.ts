type Flat<T> = { [K in keyof T]: T[K] } & {};

type Param<Part extends string> = Part extends `:${infer Name}?`
  ? { [K in Name]?: string | undefined }
  : Part extends `:${infer Name}` | `*${infer Name}`
    ? { [K in Name]: string }
    : unknown;
type AllParams<Path extends string> = Path extends `${infer Part}/${infer Rest}`
  ? Param<Part> & AllParams<Rest>
  : Param<Path>;
/** The params in a path: `/orders/:id` has `{ id: string }`. */
export type ParamsOf<Path extends string> = Flat<AllParams<Path>>;

/** What `before` and `load` get to work with. */
export interface Context<Path extends string, Search> {
  /** The params of this route, and those of its parents, which TypeScript cannot know here. */
  params: ParamsOf<Path> & { readonly [name: string]: string | undefined };
  search: Search;
  location: Location;
  /** Ends when someone moves on before this is done: give it to `fetch`. */
  signal: AbortSignal;
}
export interface LoadContext<Path extends string = string, Search = unknown> extends Context<Path, Search> {
  /** What the parent route loads. Waiting for it makes this route start later. */
  parent: Promise<unknown>;
}

/** What a route can bring later, in a file of its own. */
export interface LazyOptions<Path extends string = string, Search = unknown, Data = unknown> {
  /** What to show. The core never looks inside: an adapter, or your own code, draws it. */
  view?: unknown;
  /** Gets what the view needs, before it shows. */
  load?: ((context: LoadContext<Path, Search>) => Data | Promise<Data>) | undefined;
  /** The title of the page. That of the innermost route counts. */
  title?: string | ((data: Data) => string) | undefined;
  /** In place of the view when something failed. By default the parent's. */
  error?: unknown;
}

export interface RouteOptions<Path extends string, Search, Data, Children extends readonly AnyRoute[]>
  extends LazyOptions<Path, Search, Data> {
  /** Turns the query text into values: `(q) => ({ page: Number(q.get('page') ?? 1) })`. */
  search?: ((query: URLSearchParams) => Search) | undefined;
  /** Runs on every move to this route or into it, before anything loads: `throw redirect('/sign-in')`. */
  before?: ((context: Context<Path, Search>) => unknown) | undefined;
  /** The options that are not needed to find the route: `() => import('./orders.js')`. */
  lazy?: (() => Promise<LazyOptions>) | undefined;
  /** In place of the view while it takes long. By default the parent's. */
  pending?: unknown;
  /** Routes inside this one. Their paths go on from this path. */
  children?: Children | undefined;
}

export interface Location {
  /** Without `base`. */
  readonly pathname: string;
  /** `?page=2`, or empty. */
  readonly search: string;
  /** `#top`, or empty. */
  readonly hash: string;
  /** The whole address, with `base`. */
  readonly href: string;
}

export interface Route<
  Path extends string = string,
  Search = unknown,
  Children extends readonly AnyRoute[] = readonly AnyRoute[],
> {
  readonly path: Path;
  readonly options: object;
  /** Always there, also when `options` has none: it tells a `Route` from an `AnyRoute`. */
  readonly children: Children;
  /** For TypeScript only: the query values. */
  readonly values?: Search;
}

/**
 * Any route. It says no more than this on purpose: `route()` is called where a list of these is expected,
 * and TypeScript would take the search values and children from here instead of from the call.
 */
export interface AnyRoute {
  readonly path: string;
  readonly options: object;
}

type Join<Before extends string, Path extends string> = Path extends '/' ? Before : `${Before}${Path}`;
type Whole<Path extends string> = Path extends '' ? '/' : Path;

/** Each path that can be opened, with its search values. A `/` with children only holds them together. */
type Entries<R, Before extends string, Outer> =
  R extends Route<infer Path, infer Search, infer Children>
    ?
        | (Path extends '/'
            ? Children extends readonly []
              ? [Whole<Before>, Outer & Found<Search>]
              : never
            : [Join<Before, Path>, Outer & Found<Search>])
        | Entries<Children[number], Join<Before, Path>, Outer & Found<Search>>
    : never;
type Found<Search> = unknown extends Search ? unknown : Search;

/** The search values of a list of routes, by whole path. */
export type RouteTable<Routes extends readonly AnyRoute[]> = {
  [E in Entries<Routes[number], '', unknown> as E[0]]: E[1];
};

type Values<T> = { [K in keyof T]: string | number };
type SearchInput<Search> = unknown extends Search
  ? Record<string, SearchValue>
  : { [K in keyof Search]?: Search[K] | undefined };
export type SearchValue = string | number | boolean | null | undefined | readonly (string | number | boolean)[];

interface Place<Search> {
  /** Values for the query. `undefined` and `null` are left out; a list gives one entry for each. */
  search?: SearchInput<Search> | undefined;
  /** The part after `#`, without it. */
  hash?: string | undefined;
}
/** The params of a path. Of one of several paths, those of all: any of them may be the one. */
type Needed<Path extends string> = (Path extends string ? (params: ParamsOf<Path>) => void : never) extends (
  params: infer All,
) => void
  ? All
  : never;
/** Params are asked for only by paths that need them. */
export type To<Path extends string, Search, More = unknown> =
  // biome-ignore lint/complexity/noBannedTypes: the question is whether every param may be left out.
  {} extends Needed<Path>
    ? [options?: Place<Search> & More & { params?: Values<Needed<Path>> }]
    : [options: Place<Search> & More & { params: Values<Needed<Path>> }];

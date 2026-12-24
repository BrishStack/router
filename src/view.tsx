import { type Component, memo, onCleanup, type Renderable, signal, useContext, watch } from '@brishstack/js';
import { ErrorBoundary } from '@brishstack/js/async';
import { createComponent } from '@brishstack/web';
import { OutletContext, RouterContext, useAnyRouter } from './context.js';
import { type AfterMoveOptions, afterMove, type Match, type Params, type ParamsOf, type Router } from './core/index.js';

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

const sameValues = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/** Draws one match. Its view stays for as long as the route, the status and the view are the same. */
function Level(props: { at: number }): Renderable {
  const router = useAnyRouter();
  const { state } = useContext(OutletContext)!;
  const match = memo(() => state().matches[props.at]);
  const same = (a: Match | undefined, b: Match | undefined) =>
    a?.route === b?.route && a?.status === b?.status && a?.view === b?.view;
  const shown = memo(match, { equals: same });

  return memo(() => {
    const first = shown();
    if (!first) return undefined;
    // A view on its way out never sees the values of the next one.
    let last = first;
    const own = () => {
      const now = match();
      return now && same(now, first) ? (last = now) : last;
    };
    const data = memo(() => own().data);
    const params = memo<Params>(() => own().params, { equals: sameValues });
    const search = memo(() => own().search, { equals: sameValues });
    const draw = (view: unknown, error: () => unknown): Renderable =>
      typeof view === 'function'
        ? createComponent(view as Component<ViewProps & ErrorProps>, {
            get data() {
              return data();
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
        : (view as Renderable);
    // A route without a view only holds together what is inside it.
    const view = () => draw(first.view === undefined ? Outlet : first.view, () => own().error);
    const { errorView } = first;
    return (
      <OutletContext.Provider value={{ at: props.at + 1, state }}>
        {errorView === undefined ? (
          view()
        ) : (
          <ErrorBoundary
            fallback={(error: unknown, reset: () => void) => {
              // New data, or another page of this route: it may work now.
              watch(match, reset);
              return draw(errorView, () => error);
            }}
          >
            {view()}
          </ErrorBoundary>
        )}
      </OutletContext.Provider>
    );
  });
}

export interface RouterViewProps {
  router: Pick<Router<never>, keyof Router<never>>;
  /** Focus, title, scroll and a word to screen readers after a move. `false` turns all of it off. */
  afterMove?: AfterMoveOptions | false | undefined;
}

/** Draws the page that is open. Once, at the root of the app. */
export function RouterView(props: RouterViewProps): Renderable {
  const router = props.router as unknown as Router<Record<string, unknown>>;
  // Before the views draw: it has to know what had the focus.
  if (props.afterMove !== false) onCleanup(afterMove(router, props.afterMove));
  const [state, setState] = signal(router.state);
  onCleanup(router.subscribe((next) => void setState(next)));
  const live = {
    ...router,
    get state() {
      return state();
    },
  };
  return (
    <RouterContext.Provider value={live}>
      <OutletContext.Provider value={{ at: 0, state }}>
        <Level at={0} />
      </OutletContext.Provider>
    </RouterContext.Provider>
  );
}

/** Draws the route inside this one, in the view of its parent. */
export function Outlet(): Renderable {
  const outlet = useContext(OutletContext);
  if (!outlet) throw new Error('@brishstack/router: <Outlet> must be used inside <RouterView>.');
  return <Level at={outlet.at} />;
}

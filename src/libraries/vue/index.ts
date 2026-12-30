import {
  type AllowedComponentProps,
  type AnchorHTMLAttributes,
  Comment,
  type Component,
  computed,
  type DefineSetupFnComponent,
  defineComponent,
  Fragment,
  h,
  type InjectionKey,
  inject,
  isVNode,
  mergeProps,
  onErrorCaptured,
  onMounted,
  onScopeDispose,
  type PropType,
  provide,
  type ShallowRef,
  shallowRef,
  type VNode,
  type VNodeChild,
  type VNodeProps,
  watch,
} from 'vue';
import {
  type AfterMoveOptions,
  type AnyRoute,
  type Router as AnyRouter,
  afterMove,
  createRouter,
  type History,
  type Route as RouteObject,
  type RouterOptions,
  type RouterState,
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
import { type RouteParts, routeOf, routesIn } from '../../internal/tree.js';

export * from '../../core/index.js';
export type { Register } from '../../internal/register.js';
export type { ErrorProps, ViewProps } from '../../internal/tree.js';

type Live = AnyRouter<Record<string, unknown>>;
interface Place {
  router: Live;
  state: ShallowRef<RouterState>;
  at: number;
}
const PLACE: InjectionKey<Place> = Symbol('router');
const usePlace = () => inject(PLACE, undefined) ?? fail('this must be used inside <RouterView>.');

/** The router of the `<RouterView>` around this. Its `state` is live: what reads it updates with it. */
export const useRouter = (): AppRouter => usePlace().router as unknown as AppRouter;

export interface RouterViewProps {
  router: Pick<AnyRouter<never>, keyof AnyRouter<never>>;
  /** Focus, title, scroll and a word to screen readers after a move. `false` turns all of it off. */
  afterMove?: AfterMoveOptions | false | undefined;
}
// `Boolean` would make a left out one `false`: Vue does that for every prop that can be a boolean.
const AFTER_MOVE = { type: null as unknown as PropType<AfterMoveOptions | false | undefined>, default: undefined };

/** Draws the page that is open. Once, at the root of the app. */
export const RouterView = defineComponent({
  name: 'RouterView',
  props: { router: { type: Object as PropType<RouterViewProps['router']>, required: true }, afterMove: AFTER_MOVE },
  setup(props) {
    const { router } = props;
    const state = shallowRef(router.state);
    onScopeDispose(router.subscribe((next) => (state.value = next)));
    // After the line above: Vue draws a moment after it hears the news, and this must come after that.
    let stop = () => {};
    onMounted(() => {
      if (props.afterMove !== false) stop = afterMove(router, props.afterMove);
    });
    onScopeDispose(() => stop());
    const live = {
      ...router,
      get state() {
        return state.value;
      },
    } as unknown as Live;
    provide(PLACE, { router: live, state, at: 0 });
    return () => h(Outlet);
  },
});

/** The names a component has asked for. Vue would write the others on its element, as attributes. */
function asked(view: object, all: Record<string, unknown>): Record<string, unknown> {
  const { props } = view as { props?: readonly string[] | object };
  if (typeof view === 'function' && !props) return all;
  const names = Array.isArray(props) ? props : Object.keys(props ?? {});
  return Object.fromEntries(Object.entries(all).filter(([name]) => names.includes(name)));
}

/** Draws the route inside this one, in the view of its parent. */
export const Outlet: DefineSetupFnComponent<Record<never, never>> = defineComponent({
  name: 'RouterOutlet',
  setup() {
    const place = usePlace();
    return (): VNodeChild => {
      const match = place.state.value.matches[place.at];
      // A view stays while its route does. Only what it gets changes.
      return match && h(Level, { key: `${match.path} ${match.status}`, place });
    };
  },
});

/** Draws one match, and its `error` view when drawing fails, until there is a new page or new data to try. */
const Level = defineComponent({
  name: 'RouterLevel',
  props: { place: { type: Object as PropType<Place>, required: true } },
  setup({ place }) {
    const { router, state, at } = place;
    provide(PLACE, { router, state, at: at + 1 });
    let last = state.value.matches[at]!;
    const first = last;
    /** Its own match. A view on its way out never sees the values of the next one. */
    const match = computed(() => {
      const now = state.value.matches[at];
      return now?.path === first.path && now.status === first.status ? (last = now) : last;
    });
    const failed = shallowRef<{ error: unknown }>();
    watch(match, () => (failed.value = undefined), { flush: 'sync' });
    onErrorCaptured((error) => {
      // What fails later, such as a click, is not about drawing it, and an `error` view that fails is for the parent.
      if (match.value.errorView === undefined || failed.value) return undefined;
      failed.value = { error };
      return false;
    });
    const draw = (view: unknown, error: unknown): VNodeChild => {
      if (isVNode(view)) return h(view);
      if (!view || (typeof view !== 'object' && typeof view !== 'function')) return view as string | null | undefined;
      const { data, params, search } = match.value;
      return h(view as Component, asked(view, { data, params, search, error, retry: router.reload }));
    };
    return (): VNodeChild => {
      const { view, error, errorView } = match.value;
      if (failed.value) return draw(errorView, failed.value.error);
      return view === undefined ? h(Outlet) : draw(view, error);
    };
  },
});

export type LinkProps<Path extends keyof AppTable & string = keyof AppTable & string> = LinkTo<Path> &
  Omit<AnchorHTMLAttributes, 'href' | keyof LinkOwn>;
/**
 * A link to a page of the app: a real `<a href>`. On the current page it has `aria-current="page"`; on that and
 * the pages below it, `data-active`.
 */
export const Link = defineComponent({
  name: 'RouterLink',
  inheritAttrs: false,
  props: Object.fromEntries(
    LINK_NAMES.map((name) => [name, { type: name === 'preload' || name === 'replace' ? Boolean : null }]),
  ),
  setup(props, { attrs, slots }) {
    const { router } = usePlace();
    const link = props as unknown as AnyLink;
    const prepare = () => getReady(router, link);
    // The user's handlers first; they can stop ours with `preventDefault()`.
    return () =>
      h(
        'a',
        mergeProps(marks(router, link), attrs, {
          onClick: (event: MouseEvent) => follow(router, link, event, event.currentTarget),
          onPointerenter: prepare,
          onFocus: prepare,
        }),
        slots.default?.(),
      );
  },
}) as unknown as new <Path extends keyof AppTable & string>(
  _: LinkProps<Path> & VNodeProps & AllowedComponentProps,
) => { $props: LinkProps<Path>; $slots: { default?: () => unknown } };

/** A component, whatever props it has, or anything that can be drawn. */
type Drawable = Component | VNode | string | number | null;
export type RouteProps<Path extends string = string, Search = unknown, Data = unknown> = RouteParts<
  Path,
  Search,
  Data
> & {
  /** What to show. It gets `data`, `params` and `search` when it has props of these names. */
  view?: Drawable;
  /** In place of the view while it takes long. By default the parent's. */
  pending?: Drawable;
  /** In place of the view when something failed; it can also have the props `error` and `retry`. */
  error?: Drawable;
};
/** The object that `route()` gives has the same name. */
export type Route<
  Path extends string = string,
  Search = unknown,
  Children extends readonly AnyRoute[] = readonly AnyRoute[],
> = RouteObject<Path, Search, Children>;
/** One route, inside `<Router>` or another `<Route>`. It is read once, when the app starts. */
export const Route = (() => fail('a <Route> can stand only inside <Router> or another <Route>.')) as unknown as new <
  Path extends `/${string}`,
  Search = unknown,
  Data = unknown,
>(
  _: RouteProps<Path, Search, Data> & VNodeProps,
) => { $props: RouteProps<Path, Search, Data>; $slots: { default?: () => unknown } };

/** `Route` is never drawn: what was written on it is read from its node. */
function open(node: unknown): unknown {
  if (!isVNode(node)) return undefined;
  const { type, props, children } = node;
  if (type === Comment) return null;
  if (type === Fragment) return children;
  if ((type as unknown) !== Route) return undefined;
  const inside = Array.isArray(children) ? children : (children as { default?: () => unknown } | null)?.default?.();
  return routeOf(props ?? {}, routesIn(inside, open));
}

export type RouterProps = Omit<RouterOptions<readonly AnyRoute[]>, 'routes'> & Pick<RouterViewProps, 'afterMove'>;
/** What `createRouter()` gives has the same name. */
export type Router<Table> = AnyRouter<Table>;
/** The routes of an app, written as `<Route>`s, and the page that is open. `useRouter()` gives its router. */
export const Router = defineComponent({
  name: 'RouterRoot',
  props: {
    base: String,
    notFound: Object as PropType<RouterProps['notFound']>,
    pending: null as unknown as PropType<unknown>,
    error: null as unknown as PropType<unknown>,
    pendingAfter: Number,
    history: Object as PropType<History>,
    data: null as unknown as PropType<unknown>,
    afterMove: AFTER_MOVE,
  },
  setup(props, { slots }) {
    let router: Live | undefined;
    onScopeDispose(() => router?.stop());
    return () => {
      // Here and not above: Vue lets nobody read a slot before it draws.
      router ??= createRouter({ ...props, routes: routesIn(slots.default?.(), open) }) as unknown as Live;
      return h(RouterView, { router, afterMove: props.afterMove });
    };
  },
});

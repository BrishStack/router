import { isPlatformBrowser } from '@angular/common';
import {
  type AfterContentInit,
  afterNextRender,
  booleanAttribute,
  Component,
  type ComponentRef,
  ContentChildren,
  computed,
  DestroyRef,
  Directive,
  ElementRef,
  effect,
  forwardRef,
  InjectionToken,
  Injector,
  inject,
  input,
  type OnInit,
  PLATFORM_ID,
  type QueryList,
  reflectComponentType,
  signal,
  type Type,
  untracked,
  ViewChild,
  ViewContainerRef,
} from '@angular/core';
import {
  type AfterMoveOptions,
  type AnyRoute,
  type Router as AnyRouter,
  afterMove,
  createRouter,
  type History,
  type Match,
  type Route as RouteObject,
  type RouterOptions,
} from '../../core/index.js';
import { fail } from '../../core/path.js';
import { type AnyLink, follow, getReady, type LinkTo, marks } from '../../internal/link-parts.js';
import type { AppRouter, AppTable } from '../../internal/register.js';
import { type RouteParts, routeOf } from '../../internal/tree.js';

export * from '../../core/index.js';
export type { Register } from '../../internal/register.js';

type Live = AnyRouter<Record<string, unknown>>;
interface Place {
  router: Live;
  at: number;
}
const PLACE: InjectionToken<Place> = /* @__PURE__ */ new InjectionToken('@brishstack/router');
const injectPlace = () => inject(PLACE, { optional: true }) ?? fail('this must be used inside <bs-router-view>.');

/** The router of the `<bs-router-view>` around this. Its `state` is live: what reads it updates with it. */
export const injectRouter = (): AppRouter => injectPlace().router as unknown as AppRouter;

/** What a route can show: a component, or a text. */
export type View = Type<unknown> | string | number | null;

/** A view that is only words. */
@Component({ selector: 'bs-text', template: '{{ text }}', host: { style: 'display: contents' } })
export class TextView {
  text: unknown;
}

const sameValues = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
const sameView = (a: Match | undefined, b: Match | undefined) =>
  a?.route === b?.route && a?.status === b?.status && a?.view === b?.view;

/** Draws the route inside this one, in the view of its parent. */
@Component({ selector: 'bs-outlet', template: '<ng-container #place />', host: { style: 'display: contents' } })
export class Outlet implements OnInit {
  @ViewChild('place', { read: ViewContainerRef, static: true }) protected readonly views!: ViewContainerRef;
  readonly #injector = inject(Injector);
  readonly #place = injectPlace();
  #shown: { match: Match | undefined; view?: ComponentRef<unknown>; failed: boolean } | undefined;
  /** What the view has now. Values that say the same stay the same object. */
  #given: Record<string, unknown> = {};

  ngOnInit(): void {
    // On a server, and over its page, the view must be there at once.
    this.#draw();
    effect(
      () => {
        void this.#place.router.state;
        untracked(() => this.#draw());
      },
      { injector: this.#injector },
    );
  }

  #draw(): void {
    const { router, at } = this.#place;
    const match = router.state.matches[at];
    const shown = this.#shown;
    if (shown && shown.match === match) return;
    // One that could not be drawn gets another try.
    if (shown && !shown.failed && sameView(shown.match, match)) {
      this.#shown = { ...shown, match };
      if (match && shown.view) this.#give(shown.view, match, match.error);
      return;
    }
    this.views.clear();
    this.#shown = { match, failed: false };
    if (!match) return;
    try {
      this.#open(match, match.view, match.error);
    } catch (error) {
      if (match.errorView === undefined) throw error;
      this.views.clear();
      this.#open(match, match.errorView, error);
      this.#shown.failed = true;
    }
  }

  #open(match: Match, what: unknown, error: unknown): void {
    const { router, at } = this.#place;
    const place = { provide: PLACE, useValue: { router, at: at + 1 } };
    const kind = what === undefined ? Outlet : typeof what === 'function' ? (what as Type<unknown>) : TextView;
    const view = this.views.createComponent(kind, {
      injector: Injector.create({ providers: [place], parent: this.#injector }),
    });
    this.#shown!.view = view;
    this.#given = {};
    if (kind === TextView) (view.instance as TextView).text = what;
    else this.#give(view, match, error);
    // Now, to hear of it when it fails.
    view.changeDetectorRef.detectChanges();
  }

  /** Gives a page the inputs that it asks for. */
  #give(view: ComponentRef<unknown>, { data, params, search }: Match, error: unknown): void {
    const all = { data, params, search, error, retry: this.#place.router.reload };
    for (const { propName, templateName } of reflectComponentType(view.componentType)?.inputs ?? []) {
      if (!(propName in all)) continue;
      const next = all[propName as keyof typeof all];
      const isValues = propName === 'params' || propName === 'search';
      if (propName in this.#given) {
        const now = this.#given[propName];
        if (isValues ? sameValues(now, next) : Object.is(now, next)) continue;
      }
      this.#given[propName] = next;
      view.setInput(templateName, next);
    }
  }
}

/** Draws the page that is open. Once, at the root of the app. */
@Component({
  selector: 'bs-router-view',
  template: '<bs-outlet />',
  imports: [Outlet],
  host: { style: 'display: contents' },
  providers: [{ provide: PLACE, useFactory: () => inject(RouterView).place }],
})
export class RouterView implements OnInit {
  readonly router = input.required<Pick<AnyRouter<never>, keyof AnyRouter<never>>>();
  /** Focus, title, scroll and a word to screen readers after a move. `false` turns all of it off. */
  readonly afterMove = input<AfterMoveOptions | false>();
  /** For what is inside. */
  readonly place = {} as Place;
  readonly #injector = inject(Injector);
  readonly #ends = inject(DestroyRef);
  readonly #inBrowser = isPlatformBrowser(inject(PLATFORM_ID));

  ngOnInit(): void {
    // Read once: another router is another app.
    const router = this.router();
    const now = signal(router.state);
    this.#ends.onDestroy(router.subscribe((next) => now.set(next)));
    this.place.at = 0;
    this.place.router = {
      ...router,
      get state() {
        return now();
      },
    } as unknown as Live;
    const options = this.afterMove();
    if (options === false || !this.#inBrowser) return;
    this.#ends.onDestroy(
      afterMove(router, options, (settle) => void afterNextRender(settle, { injector: this.#injector })),
    );
  }
}

type Of<T, Key extends string> = Key extends keyof T ? T[Key] : undefined;
/**
 * A link to a page of the app: `<a bsLink="/orders/:id" [params]="{ id }">`. On the current page it has
 * `aria-current="page"`; on that and the pages below it, `data-active`.
 */
@Directive({
  selector: 'a[bsLink]',
  host: {
    '[attr.href]': 'marks().href',
    '[attr.aria-current]': "marks()['aria-current']",
    '[attr.data-active]': "marks()['data-active']",
  },
})
export class Link<const Path extends keyof AppTable & string> implements OnInit {
  /** A path as it is written in the routes: `/orders/:id`. */
  readonly to = input.required<Path>({ alias: 'bsLink' });
  readonly params = input<Of<LinkTo<Path>, 'params'>>();
  readonly search = input<Of<LinkTo<Path>, 'search'>>();
  readonly hash = input<string>();
  /** Takes the place of this page in the history. */
  readonly replace = input(false, { transform: booleanAttribute });
  /** Gets the page ready when someone points at the link or moves the focus to it. */
  readonly preload = input(false, { transform: booleanAttribute });
  readonly #router = injectPlace().router;
  readonly #element = inject<ElementRef<HTMLAnchorElement>>(ElementRef).nativeElement;
  readonly #inBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  readonly #link = computed(
    () =>
      ({
        to: this.to(),
        params: this.params(),
        search: this.search(),
        hash: this.hash(),
        replace: this.replace(),
        preload: this.preload(),
      }) as AnyLink,
  );
  protected readonly marks = computed(() => marks(this.#router, this.#link()));

  ngOnInit(): void {
    if (!this.#inBrowser) return;
    // Here, and not in `host`: the user's handlers are there already, and can stop ours with `preventDefault()`.
    const element = this.#element;
    element.addEventListener('click', (event) => follow(this.#router, this.#link(), event, element));
    for (const name of ['pointerenter', 'focus'])
      element.addEventListener(name, () => getReady(this.#router, this.#link()));
  }
}

/** One route, inside `<bs-router>` or another `<bs-route>`. It is read once, when the app starts. */
@Component({ selector: 'bs-route', template: '' })
export class RouteTag<const Path extends string, Search = unknown, Data = unknown> {
  readonly path = input.required<Path & `/${string}`>();
  /** What to show. Without one, the routes inside show by themselves. */
  readonly view = input<View>();
  /** In place of the view while it takes long. By default the parent's. */
  readonly pending = input<View>();
  /** In place of the view when something failed. By default the parent's. */
  readonly error = input<View>();
  /** Turns the query text into values. */
  readonly search = input<RouteParts<Path, Search, Data>['search']>();
  /** Runs on every move to this route or into it, before anything loads. */
  readonly before = input<RouteParts<Path, Search, Data>['before']>();
  readonly load = input<RouteParts<Path, Search, Data>['load']>();
  readonly title = input<RouteParts<Path, Search, Data>['title']>();
  /** The options that are not needed to find the route. */
  readonly lazy = input<RouteParts<Path, Search, Data>['lazy']>();
  // biome-ignore lint/suspicious/noExplicitAny: any routes.
  @ContentChildren(forwardRef(() => RouteTag)) protected readonly tags!: QueryList<RouteTag<any, any, any>>;

  /** The same as an object. */
  made(): AnyRoute {
    const { path, view, pending, error, search, before, load, title, lazy } = this;
    const all = { path, view, pending, error, search, before, load, title, lazy };
    const given = Object.fromEntries(Object.entries(all).map(([name, read]) => [name, read()]));
    // Angular counts a tag as inside itself.
    const inside = this.tags.filter((tag) => tag !== this);
    return routeOf(
      given,
      inside.map((tag) => tag.made()),
    );
  }
}

type Options = RouterOptions<readonly AnyRoute[]>;
/** The routes of an app, written as `<bs-route>`s, and the page that is open. `injectRouter()` gives its router. */
@Component({
  selector: 'bs-router',
  template: '<bs-router-view [router]="made" [afterMove]="afterMove()" />',
  imports: [RouterView],
  host: { style: 'display: contents' },
})
export class RouterTag implements AfterContentInit {
  /** Where the app is on its site, such as `/app`. */
  readonly base = input<string>();
  /** What to show for an address that no route has. */
  readonly notFound = input<{ view?: View; title?: string | (() => string) | undefined }>();
  readonly pending = input<View>();
  readonly error = input<View>();
  /** How long the old page stays before a `pending` view shows, in milliseconds. Default: 500. */
  readonly pendingAfter = input<number>();
  readonly history = input<History>();
  /** What `pageData()` gave on the server. */
  readonly data = input<unknown>();
  readonly afterMove = input<AfterMoveOptions | false>();
  @ContentChildren(RouteTag) protected readonly tags!: QueryList<RouteTag<string>>;
  protected made!: AnyRouter<never>;
  readonly #ends = inject(DestroyRef);

  ngAfterContentInit(): void {
    const { base, notFound, pending, error, pendingAfter, history, data } = this;
    const all = { base, notFound, pending, error, pendingAfter, history, data };
    const given = Object.entries(all).map(([name, read]) => [name, read()] as const);
    this.made = createRouter({
      ...(Object.fromEntries(given.filter(([, value]) => value !== undefined)) as Omit<Options, 'routes'>),
      routes: this.tags.map((tag) => tag.made()),
    }) as unknown as AnyRouter<never>;
    this.#ends.onDestroy(this.made.stop);
  }
}

/** The object that `route()` gives has the same name. */
export type Route<
  Path extends string = string,
  Search = unknown,
  Children extends readonly AnyRoute[] = readonly AnyRoute[],
> = RouteObject<Path, Search, Children>;
export const Route = RouteTag;
/** What `createRouter()` gives has the same name. */
export type Router<Table> = AnyRouter<Table>;
export const Router = RouterTag;

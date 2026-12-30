// The same small shop for every framework. Each one brings its views; the routes are here.
import { createRouter, type History, notFound, type Router, redirect, route } from '@brishstack/router/core';

/** What a test changes in the shop, and what happened in it. */
export const makeControl = () => ({
  fails: true,
  cannotDraw: true,
  leave: false,
  asked: [] as string[],
  opened: 0,
});
export type Control = ReturnType<typeof makeControl>;
export type Views = Record<
  'Shell' | 'Pending' | 'Failed' | 'Home' | 'Tea' | 'Slow' | 'Good' | 'Drawing' | 'Form' | 'Missing',
  unknown
>;
export type ShopRouter = Router<Record<string, unknown>>;
export interface Framework {
  views(control: Control): Views;
  /** Draws a router with `<RouterView>`, and gives a stop function. */
  mount(host: HTMLElement, router: ShopRouter): () => void;
  /** The same, over the page that `server.ts` has drawn. */
  hydrate(host: HTMLElement, router: ShopRouter): () => void;
  /**
   * `<Router>` in `memory('/teas/mint')`: a route `/` with the Shell, and inside it Home on `/`, Tea on `/teas/:id`
   * with this `load`, a route that a false condition leaves out, and two from a list, `/form` and `/slow`, that show their name.
   */
  tree(host: HTMLElement, views: Views, load: (context: { params: { id: string } }) => unknown): () => void;
  /** `<Router>` with something in it that is no route. Svelte would only draw it. */
  wrong?(host: HTMLElement): void | Promise<void>;
}

export const later = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, fail) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      fail(signal.reason);
    });
  });

export function makeShop(
  views: Views,
  control: Control,
  server: { history?: History; data?: unknown } = {},
): ShopRouter {
  return createRouter({
    ...server,
    pendingAfter: 50,
    routes: [
      route('/', {
        view: views.Shell,
        error: views.Failed,
        pending: views.Pending,
        children: [
          route('/', { view: views.Home }),
          route('/teas/:id', {
            view: views.Tea,
            search: (q) => ({ page: Number(q.get('page') ?? 1) }),
            load: async ({ params, signal }) => {
              await later(10, signal);
              if (params.id === 'coffee') throw notFound();
              return { name: params.id };
            },
            title: (tea) => `Tea: ${tea.name}`,
          }),
          route('/slow', { view: views.Slow, load: ({ signal }) => later(300, signal) }),
          route('/bad', {
            view: views.Good,
            load: () => {
              if (control.fails) throw new Error('no answer');
            },
          }),
          route('/drawing', { view: views.Drawing, load: () => Promise.resolve() }),
          route('/old', {
            before: () => {
              throw redirect('/');
            },
          }),
          route('/form', { view: views.Form }),
          route('/nothing', { view: null }),
          route('/words', { view: 'only words' }),
          route('/holds', { children: [route('/', { view: views.Slow })] }),
        ],
      }),
    ],
    notFound: { view: views.Missing },
  }) as unknown as ShopRouter;
}

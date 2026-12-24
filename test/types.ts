// Checked by `npm run typecheck`, never run.
import { createRouter, memory, notFound, type ParamsOf, type Router, redirect, route } from '../src/index.js';

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const yes = <T extends true>(): T | undefined => undefined;

yes<Same<ParamsOf<'/orders/:id/files/*path'>, { id: string; path: string }>>();
yes<Same<ParamsOf<'/:lang?/about'>, { lang?: string | undefined }>>();

// A page that uses the router it is a part of: this must not go round in circles.
function Orders() {
  const open = () => router.go('/orders/:id', { params: { id: 1 } });
  return { open, title: 'Orders' };
}
const router = createRouter({
  history: memory(),
  routes: [
    route('/', { view: 'home' }),
    route('/orders', {
      view: Orders,
      search: (q) => ({ page: Number(q.get('page') ?? 1), tag: q.getAll('tag') }),
      children: [route('/:id', { children: [route('/edit', { search: () => ({ tab: 'a' }) })] })],
    }),
    route('/shell', { children: [route('/', { view: 'index' })] }),
    route('/', { children: [route('/in-shell')] }),
    route('/:lang?/about'),
  ],
});

router.go('/');
router.go('/orders');
router.go('/orders', { search: { page: 2, tag: undefined }, hash: 'top', replace: true });
router.go('/orders/:id/edit', { params: { id: 'x' }, search: { page: 1, tab: 'b' } });
router.go('/shell');
router.go('/in-shell', { search: { anything: 1 } });
router.go('/:lang?/about');
router.go('/:lang?/about', { params: { lang: 'bn' } });
yes<Same<ReturnType<typeof router.href>, string>>();

// @ts-expect-error no such path
router.go('/nope');
// @ts-expect-error the path as it is written, not an address
router.go('/orders/42');
// @ts-expect-error the param is missing
router.go('/orders/:id');
// @ts-expect-error the param is missing
router.href('/orders/:id', { search: { page: 1 } });
// @ts-expect-error another param
router.go('/orders/:id', { params: { ip: '1' } });
// @ts-expect-error a number is wanted
router.go('/orders', { search: { page: 'two' } });
// @ts-expect-error a value of another route
router.go('/orders', { search: { tab: 'a' } });
// @ts-expect-error links have no replace
router.href('/orders', { replace: true });
// @ts-expect-error a path starts with a slash
route('orders');

/** An adapter takes any router. */
const draw = (any: Pick<Router<unknown>, 'state' | 'subscribe'>) => any.subscribe((state) => state.matches);
draw(router);

// What `load` and `before` get, and what `title` is given.
route('/shops/:shop/*rest', {
  search: (q) => ({ page: Number(q.get('page') ?? 1) }),
  before({ params, search }) {
    yes<Same<typeof params.shop, string>>();
    if (search.page < 1) throw redirect('/shops/:shop', { params: { shop: params.shop } });
  },
  async load({ params, search, signal, parent }) {
    yes<Same<typeof params.rest, string>>();
    yes<Same<typeof search.page, number>>();
    yes<Same<typeof signal, AbortSignal>>();
    yes<Same<typeof parent, Promise<unknown>>>();
    // A param of a parent: only the routes as a whole know it.
    yes<Same<typeof params.lang, string | undefined>>();
    if (params.shop === 'gone') throw notFound();
    return { name: 'Tea' };
  },
  title: (shop) => shop.name,
});
route('/lazy', { lazy: async () => ({ view: 1, load: () => 2, title: 'Lazy' }) });
// @ts-expect-error the data has no such field
route('/a', { load: () => ({ name: 'Tea' }), title: (data) => data.nam });
// @ts-expect-error the param is missing
redirect('/shops/:shop');
// @ts-expect-error the param is missing
router.preload('/orders/:id');
void router.preload('/orders/:id', { params: { id: 1 } });

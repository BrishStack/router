import { createRouter, type History, notFound, redirect, route } from '@brishstack/router';
import { Account, Address, Orders } from './pages/account.js';
import { Failed, Home, Loading, Missing, Shell, SignIn } from './pages/basics.js';
import { Offer, Tea, Teas } from './pages/teas.js';
import { findTeas, getOffer, getTea, person } from './shop.js';

const KINDS = ['green', 'black', 'herbal'];

/** A new router: one in the browser, and one for each request on the server. */
export const makeRouter = (options: { history?: History; data?: unknown }) =>
  createRouter({
    ...options,
    routes: [
      // The frame of every page. It stays while the pages inside it change.
      route('/', {
        view: Shell,
        title: 'Leaf & Pot',
        error: Failed,
        pending: Loading,
        children: [
          route('/', { view: Home }),
          route('/teas', {
            view: Teas,
            // Anyone can change an address, so what comes from it is checked here.
            search: (q) => ({
              kind: KINDS.find((kind) => kind === q.get('kind')) ?? '',
              page: Math.max(1, Math.trunc(Number(q.get('page'))) || 1),
            }),
            load: ({ search, signal }) => findTeas(search.kind, search.page, signal),
            title: 'Teas · Leaf & Pot',
          }),
          route('/teas/:id', {
            view: Tea,
            load: async ({ params, signal }) => (await getTea(params.id, signal)) ?? Promise.reject(notFound()),
            title: (tea) => `${tea.name} · Leaf & Pot`,
          }),
          route('/offer', {
            view: Offer,
            load: ({ signal }) => getOffer(signal),
            title: 'Offer of the day · Leaf & Pot',
          }),
          route('/about', { lazy: () => import('./pages/about.js') }),
          route('/sign-in', {
            view: SignIn,
            search: (q) => ({ next: q.get('next') ?? '/account' }),
            title: 'Sign in · Leaf & Pot',
          }),
          route('/account', {
            view: Account,
            before: ({ location }) => {
              if (!person()) throw redirect('/sign-in', { search: { next: location.href } });
            },
            title: 'Your orders · Leaf & Pot',
            children: [
              route('/', { view: Orders }),
              route('/address', { view: Address, title: 'Your address · Leaf & Pot' }),
            ],
          }),
          // So that an address no route has shows `Missing` inside the frame. Only one that is no address at all,
          // such as `//teas` or one that is wrongly encoded, still shows it alone.
          route('/*rest', {
            before: () => {
              throw notFound();
            },
          }),
        ],
      }),
    ],
    notFound: { view: Missing, title: 'Not found · Leaf & Pot' },
  });

declare module '@brishstack/router' {
  interface Register {
    router: ReturnType<typeof makeRouter>;
  }
}

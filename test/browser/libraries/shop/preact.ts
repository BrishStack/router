// Written by `npm run preact` from `test/browser/libraries/shop/react.ts`. Change that one.
// @ts-nocheck: `route-types.preact.tsx` looks at the types.
// The shop in Preact. Without JSX: the test setup compiles that for BrishStack.
import { createElement as h, type ReactNode, StrictMode, useEffect, useState } from 'preact/compat';
import { createRoot, hydrateRoot } from 'preact/compat/client';
import {
  type ErrorProps,
  Link,
  memory,
  Outlet,
  Route,
  Router,
  RouterView,
  useRouter,
  type ViewProps,
} from '../../../../src/libraries/preact/index.js';
import type { Framework } from './shop.js';

const Tall = ({ title, children }: { title: string; children?: ReactNode }) =>
  h('div', null, h('h1', null, title), children, h('div', { style: { height: 3000 } }));

export function show(host: HTMLElement, app: ReactNode) {
  const root = createRoot(host);
  root.render(h(StrictMode, null, app));
  return () => root.unmount();
}

export const preact: Framework = {
  views: (control) => ({
    Shell() {
      const { status } = useRouter().state;
      const [note, setNote] = useState('');
      return h(
        'div',
        null,
        h(
          'nav',
          { 'aria-label': 'Pages' },
          h(Link, { to: '/' }, 'Home'),
          ' ',
          h(Link, { to: '/teas/:id', params: { id: 'mint' } }, 'Mint'),
          ' ',
          h(Link, { to: '/teas/:id', params: { id: 'assam' }, search: { page: 2 }, className: 'assam' }, 'Assam'),
          ' ',
          h(Link, { to: '/form' }, 'Form'),
          ' ',
          h(Link, { to: '/slow', onClick: (event) => event.preventDefault() }, 'Stopped'),
        ),
        h(
          'header',
          null,
          h(
            'label',
            null,
            'Note ',
            h('input', { value: note, onChange: (event) => setNote(event.currentTarget.value) }),
          ),
          h('p', { id: 'status' }, status),
        ),
        h('main', null, h(Outlet)),
      );
    },
    Pending: () => h('h1', null, 'One moment…'),
    Failed: ({ error, retry }: ErrorProps) =>
      h(
        'div',
        null,
        h('h1', null, 'That did not work'),
        h('p', { id: 'why' }, String(error)),
        h('button', { type: 'button', onClick: retry }, 'Try again'),
      ),
    Home: () => h(Tall, { title: 'Home' }),
    Tea({ data, params, search }: ViewProps<'/teas/:id', { name: string }, { page: number }>) {
      const [cups, setCups] = useState(0);
      useEffect(() => void control.opened++, []);
      return h(
        Tall,
        { title: data.name },
        h('p', { id: 'tea' }, `${params.id}, page ${search.page}`),
        h('button', { type: 'button', onClick: () => setCups(cups + 1) }, `${cups} cups`),
      );
    },
    Slow: h('h1', null, 'Slow'),
    Good: h('h1', null, 'Good again'),
    Drawing() {
      if (control.cannotDraw) throw new Error('cannot draw');
      return h('h1', null, 'Drawn');
    },
    Form() {
      const [text, setText] = useState('');
      const { block } = useRouter();
      useEffect(
        () =>
          block(
            () => text !== '',
            (to) => {
              control.asked.push(to.pathname);
              return control.leave;
            },
          ),
        [text, block],
      );
      return h(
        'div',
        null,
        h('h1', null, 'Form'),
        h(
          'label',
          null,
          'Address ',
          h('input', { id: 'address', value: text, onChange: (event) => setText(event.currentTarget.value) }),
        ),
      );
    },
    Missing: () => h('h1', null, 'Not found'),
  }),
  mount: (host, router) => show(host, h(RouterView, { router })),
  hydrate(host, router) {
    const root = hydrateRoot(host, h(RouterView, { router }), {
      onRecoverableError: (error) => console.warn('drawn again:', error),
    });
    return () => root.unmount();
  },
  tree: (host, views, load) =>
    show(
      host,
      h(
        Router,
        { history: memory('/teas/mint') },
        h(
          Route,
          { path: '/', view: views.Shell as () => ReactNode },
          h(Route, { path: '/', view: views.Home as () => ReactNode }),
          h(Route<'/teas/:id', { page: number }, unknown>, {
            path: '/teas/:id',
            search: () => ({ page: 1 }),
            load,
            view: views.Tea as () => ReactNode,
          }),
          false,
          ['form', 'slow'].map((name) => h(Route, { key: name, path: `/${name}`, view: h('h1', null, name) })),
        ),
      ),
    ),
  wrong(host) {
    // Preact tells about errors here, and does not throw them.
    let problem: unknown;
    const root = createRoot(host, { onUncaughtError: (error) => (problem = error) });
    return new Promise<void>((done, fail) => {
      root.render(h(Router, { history: memory('/') }, h('p', null, 'Hello')));
      setTimeout(() => (problem ? fail(problem) : done()), 50);
    });
  },
};

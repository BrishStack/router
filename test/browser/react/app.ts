// A small shop in React, with the adapter of `docs/any-framework.md`. Without JSX: the test setup compiles that for
// BrishStack.
import { createElement as h, memo, type ReactNode, useEffect, useState } from 'react';
import { createRouter, notFound, redirect, route } from '@brishstack/router/core';
import { Outlet, useRouterState } from './adapter.js';

export interface Props<Data = unknown> {
  data: Data;
  params: Record<string, string>;
  search: { page: number };
  error: unknown;
  retry: () => void;
}
const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, fail) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      fail(signal.reason);
    });
  });

/** One app with its router, and what a test changes in it. */
export function makeApp() {
  const control = { fails: true, cannotDraw: true, leave: false, asked: [] as string[], opened: 0 };

  const NavLink = ({ href, children }: { href: string; children?: ReactNode }) =>
    h('a', { href, 'aria-current': useRouterState().location.href === href ? 'page' : undefined }, children);
  function Shell() {
    const { status } = useRouterState();
    const [note, setNote] = useState('');
    return h(
      'div',
      null,
      h(
        'nav',
        { 'aria-label': 'Pages' },
        h(NavLink, { href: router.href('/') }, 'Home'),
        ' ',
        h(NavLink, { href: router.href('/teas/:id', { params: { id: 'mint' } }) }, 'Mint'),
        ' ',
        h(NavLink, { href: router.href('/teas/:id', { params: { id: 'assam' }, search: { page: 2 } }) }, 'Assam'),
        ' ',
        h(NavLink, { href: router.href('/form') }, 'Form'),
      ),
      h(
        'header',
        null,
        h('label', null, 'Note ', h('input', { value: note, onChange: (event) => setNote(event.currentTarget.value) })),
        h('p', { id: 'status' }, status),
      ),
      h('main', null, h(Outlet)),
    );
  }
  const Tall = ({ title, children }: { title: string; children?: ReactNode }) =>
    h('div', null, h('h1', null, title), children, h('div', { style: { height: 3000 } }));
  function Tea({ data, params, search }: Props<{ name: string }>) {
    const [cups, setCups] = useState(0);
    useEffect(() => void control.opened++, []);
    return h(
      Tall,
      { title: data.name },
      h('p', { id: 'tea' }, `${params.id}, page ${search.page}`),
      h('button', { type: 'button', onClick: () => setCups(cups + 1) }, `${cups} cups`),
    );
  }
  function Drawing() {
    if (control.cannotDraw) throw new Error('cannot draw');
    return h('h1', null, 'Drawn');
  }
  function Form() {
    const [text, setText] = useState('');
    useEffect(
      () =>
        router.block(
          () => text !== '',
          (to) => {
            control.asked.push(to.pathname);
            return control.leave;
          },
        ),
      [text],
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
  }
  const Failed = ({ error, retry }: Props) =>
    h(
      'div',
      null,
      h('h1', null, 'That did not work'),
      h('p', { id: 'why' }, String(error)),
      h('button', { type: 'button', onClick: retry }, 'Try again'),
    );

  const router = createRouter({
    pendingAfter: 50,
    routes: [
      route('/', {
        view: Shell,
        error: Failed,
        pending: () => h('h1', null, 'One moment…'),
        children: [
          route('/', { view: () => h(Tall, { title: 'Home' }) }),
          route('/teas/:id', {
            view: Tea,
            search: (q) => ({ page: Number(q.get('page') ?? 1) }),
            load: async ({ params, signal }) => {
              await wait(10, signal);
              if (params.id === 'coffee') throw notFound();
              return { name: params.id };
            },
            title: (tea) => `Tea: ${tea.name}`,
          }),
          route('/slow', { view: h('h1', null, 'Slow'), load: ({ signal }) => wait(300, signal) }),
          route('/bad', {
            view: h('h1', null, 'Good again'),
            load: () => {
              if (control.fails) throw new Error('no answer');
            },
          }),
          route('/drawing', { view: Drawing, load: () => Promise.resolve() }),
          route('/old', {
            before: () => {
              throw redirect('/');
            },
          }),
          route('/form', { view: Form }),
          route('/kept', { view: memo(() => h('h1', null, 'Kept')) }),
          route('/nothing', { view: null }),
        ],
      }),
    ],
    notFound: { view: () => h('h1', null, 'Not found') },
  });
  return { router, control };
}

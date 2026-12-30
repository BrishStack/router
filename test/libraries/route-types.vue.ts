// Checked by `npm run typecheck`, never run: what TypeScript knows inside `<Route>` in Vue.
import { h } from 'vue';
import { Link, Route, Router, RouterView } from '../../src/libraries/vue/index.js';

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const yes = <T extends true>(): T | undefined => undefined;

/** What Vue's own tools do with a tag of a template. */
const tag = <Props>(_: new (props: Props) => unknown, __: Props) => null;
export const good = () => [
  tag(Route<'/teas/:id', { page: number }, { name: string }>, {
    path: '/teas/:id',
    load: ({ params, search }) => {
      yes<Same<typeof params.id, string>>();
      yes<Same<typeof search, { page: number }>>();
      return { name: params.id };
    },
    title: (tea) => tea.name,
    view: () => h('h1'),
  }),
  tag(Link, { to: '/anything', target: '_blank', class: 'big' }),
  h(Router, { afterMove: false }),
];
export const wrong = () => [
  // @ts-expect-error a path starts with "/"
  tag(Route, { path: 'teas' }),
  // @ts-expect-error a link needs a path
  tag(Link, { target: '_blank' }),
  // @ts-expect-error it draws a router
  h(RouterView, {}),
];

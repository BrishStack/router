// The shop in Vue.
import { createApp, createSSRApp, defineComponent, h, onMounted, onScopeDispose, ref, type VNodeChild } from 'vue';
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
} from '../../../../src/libraries/vue/index.js';
import type { Framework } from './shop.js';

const Tall = (title: string, ...inside: VNodeChild[]) =>
  h('div', [h('h1', title), ...inside, h('div', { style: { height: '3000px' } })]);

export function show(host: HTMLElement, app: () => VNodeChild) {
  const made = createApp({ render: app });
  made.mount(host);
  return () => made.unmount();
}

export const vue: Framework = {
  views: (control) => ({
    Shell: defineComponent(() => {
      const router = useRouter();
      const note = ref('');
      return () =>
        h('div', [
          h('nav', { 'aria-label': 'Pages' }, [
            h(Link, { to: '/' }, () => 'Home'),
            ' ',
            h(Link, { to: '/teas/:id', params: { id: 'mint' } }, () => 'Mint'),
            ' ',
            h(Link, { to: '/teas/:id', params: { id: 'assam' }, search: { page: 2 }, class: 'assam' }, () => 'Assam'),
            ' ',
            h(Link, { to: '/form' }, () => 'Form'),
            ' ',
            h(Link, { to: '/slow', onClick: (event: Event) => event.preventDefault() }, () => 'Stopped'),
          ]),
          h('header', [
            h('label', [
              'Note ',
              h('input', {
                value: note.value,
                onInput: (event: Event) => (note.value = (event.target as HTMLInputElement).value),
              }),
            ]),
            h('p', { id: 'status' }, router.state.status),
          ]),
          h('main', [h(Outlet)]),
        ]);
    }),
    Pending: () => h('h1', 'One moment…'),
    Failed: ({ error, retry }: ErrorProps) =>
      h('div', [
        h('h1', 'That did not work'),
        h('p', { id: 'why' }, String(error)),
        h('button', { type: 'button', onClick: retry }, 'Try again'),
      ]),
    Home: defineComponent(() => () => Tall('Home')),
    Tea: defineComponent(
      (props: ViewProps<'/teas/:id', { name: string }, { page: number }>) => {
        const cups = ref(0);
        onMounted(() => void control.opened++);
        return () =>
          Tall(
            props.data.name,
            h('p', { id: 'tea' }, `${props.params.id}, page ${props.search.page}`),
            h('button', { type: 'button', onClick: () => cups.value++ }, `${cups.value} cups`),
          );
      },
      { props: ['data', 'params', 'search'] },
    ),
    Slow: h('h1', 'Slow'),
    Good: h('h1', 'Good again'),
    Drawing() {
      if (control.cannotDraw) throw new Error('cannot draw');
      return h('h1', 'Drawn');
    },
    Form: defineComponent(() => {
      const text = ref('');
      onScopeDispose(
        useRouter().block(
          () => text.value !== '',
          (to) => {
            control.asked.push(to.pathname);
            return control.leave;
          },
        ),
      );
      return () =>
        h('div', [
          h('h1', 'Form'),
          h('label', [
            'Address ',
            h('input', {
              id: 'address',
              value: text.value,
              onInput: (event: Event) => (text.value = (event.target as HTMLInputElement).value),
            }),
          ]),
        ]);
    }),
    Missing: () => h('h1', 'Not found'),
  }),
  mount: (host, router) => show(host, () => h(RouterView, { router })),
  hydrate(host, router) {
    const app = createSSRApp({ render: () => h(RouterView, { router }) });
    app.mount(host);
    return () => app.unmount();
  },
  tree: (host, views, load) =>
    show(host, () =>
      h(Router, { history: memory('/teas/mint') }, () => [
        h(Route, { path: '/', view: views.Shell as () => null }, () => [
          h(Route, { path: '/', view: views.Home as () => null }),
          h(Route, {
            path: '/teas/:id',
            search: () => ({ page: 1 }),
            load: load as () => unknown,
            view: views.Tea as () => null,
          }),
          // What a `v-if` that is false leaves.
          null,
          ['form', 'slow'].map((name) => h(Route, { key: name, path: `/${name}`, view: h('h1', name) })),
        ]),
      ]),
    ),
  wrong: (host) => void show(host, () => h(Router, { history: memory('/') }, () => h('p', 'Hello'))),
};

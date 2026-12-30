import { afterEach, expect, test, vi } from 'vitest';
import { defineComponent, h } from 'vue';
// @ts-expect-error Vue gives no types for this file: those of `vue` are the same.
import * as withCompiler from 'vue/dist/vue.esm-bundler.js';
import * as ours from '../../../src/libraries/vue/index.js';
import { testShop } from './shop/tests.js';
import { show, vue } from './shop/vue.js';

testShop('vue', vue);

const { memory, Route, Router, RouterView, createRouter, route } = ours;
let stop = () => {};
afterEach(() => {
  stop();
  document.body.textContent = '';
});
const place = () => document.body.appendChild(document.createElement('div'));

test('a view gets only the props it has asked for, and nothing lands on its element', async () => {
  const router = createRouter({
    history: memory('/'),
    routes: [route('/', { load: () => 'some data', view: defineComponent(() => () => h('p', 'Hello')) })],
  });
  const host = place();
  const end = show(host, () => h(RouterView, { router, afterMove: false }));
  stop = () => {
    end();
    router.stop();
  };
  await expect.poll(() => host.querySelector('p')?.outerHTML).toBe('<p>Hello</p>');
});

test('routes in a template, with `v-if` and `v-for`', async () => {
  const warned = vi.spyOn(console, 'warn');
  const app = withCompiler.createApp({
    components: { Route, Router },
    data: () => ({
      history: memory('/b'),
      names: ['a', 'b'],
      Name: { props: ['params'], template: '<p>{{ params }}</p>' },
    }),
    template: `<Router :history="history" :after-move="false" :not-found="{ view: 'nothing' }">
      <!-- Only for some -->
      <Route v-if="false" path="/admin" view="admin" />
      <Route v-for="name in names" :key="name" :path="'/' + name" :view="'the ' + name" />
      <Route path="/in">
        <Route path="/:id" :view="Name" />
      </Route>
    </Router>`,
  });
  const host = place();
  app.mount(host);
  stop = () => app.unmount();
  await expect.poll(() => host.textContent).toBe('the b');
  expect(warned.mock.calls.flat().filter((text) => String(text).includes('[Vue warn]'))).toEqual([]);
  warned.mockRestore();
});

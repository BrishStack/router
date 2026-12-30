// Draws a page of the shop in Node, for the tests that take it over.
import { memory, pageData } from '@brishstack/router/core';
import { type Framework, makeControl, makeShop, type ShopRouter } from './shop.js';

const frameworks: Record<
  string,
  () => Promise<{ framework: Framework; draw(router: ShopRouter): unknown; head?: string }>
> = {
  async react() {
    const { react } = await import('./react.js');
    const { RouterView } = await import('../../../../src/libraries/react/index.js');
    const { createElement } = await import('react');
    const { renderToString } = await import('react-dom/server');
    return { framework: react, draw: (router) => renderToString(createElement(RouterView, { router })) };
  },
  async preact() {
    const { preact } = await import('./preact.js');
    const { RouterView } = await import('../../../../src/libraries/preact/index.js');
    const { createElement } = await import('preact/compat');
    const { renderToString } = await import('preact-render-to-string');
    return { framework: preact, draw: (router) => renderToString(createElement(RouterView, { router })) };
  },
  async vue() {
    const { vue } = await import('./vue.js');
    const { RouterView } = await import('../../../../src/libraries/vue/index.js');
    const { createSSRApp, h } = await import('vue');
    const { renderToString } = await import('@vue/server-renderer');
    return {
      framework: vue,
      draw: (router) => renderToString(createSSRApp({ render: () => h(RouterView, { router }) })),
    };
  },
  async solid() {
    const { solid, drawSolid } = await import('./solid.js');
    const { generateHydrationScript } = await import('@solidjs/web');
    const [, head = ''] = /<script[^>]*>([\s\S]*?)<\/script>/.exec(generateHydrationScript() as string) ?? [];
    return { framework: solid, draw: drawSolid, head };
  },
  async svelte() {
    const { svelte } = await import('./svelte.js');
    const { RouterView } = await import('../../../../src/libraries/svelte/index.js');
    const { render } = await import('svelte/server');
    return { framework: svelte, draw: async (router) => (await render(RouterView, { props: { router } })).body };
  },
  async angular() {
    const { angular, appOf } = await import('./angular.js');
    const { bootstrapApplication, provideClientHydration } = await import('@angular/platform-browser');
    const { provideServerRendering, renderApplication } = await import('@angular/platform-server');
    const providers = [provideServerRendering(), provideClientHydration()];
    return {
      framework: angular,
      async draw(router) {
        const App = appOf(router);
        const page = await renderApplication((context) => bootstrapApplication(App, { providers }, context), {
          document: '<html><head></head><body><test-shop></test-shop></body></html>',
          url: '/',
        });
        return /<body[^>]*>([\s\S]*)<\/body>/.exec(page)![1];
      },
    };
  },
};

export async function draw(name: string, address: string) {
  const { framework, draw, head = '' } = await frameworks[name]!();
  const control = makeControl();
  const router = makeShop(framework.views(control), control, { history: memory(address) });
  const { code } = await router.ready();
  const html = (await draw(router)) as string;
  const data = pageData(router);
  router.stop();
  return { html, data, code, head };
}

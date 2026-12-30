// The shop in Angular. Its templates are compiled as they run, so `inputs` stands in place of `input()`.
import '@angular/compiler';
import { type ApplicationRef, Component, DestroyRef, inject, type Provider, signal, type Type } from '@angular/core';
import { bootstrapApplication, provideClientHydration } from '@angular/platform-browser';
import {
  injectRouter,
  Link,
  memory,
  Outlet,
  Route,
  Router,
  RouterView,
} from '../../../../src/libraries/angular/index.js';
import type { Control, Framework, ShopRouter, Views } from './shop.js';

let count = 0;
/** A component from a template. Angular wants no two with one name. */
const page = (template: string, view: Type<unknown> = class {}, inputs: string[] = [], selector = `test-${++count}`) =>
  Component({ selector, template, inputs, imports: [Link, Outlet, Route, Router, RouterView] })(view) as Type<unknown>;
// Each component is made once: Angular knows it again, on the page of a server, by what it is.
let control: Control;
let shop: ShopRouter;
let tree: { views: Views; load: unknown };
const tall = (inside: string) => `<div>${inside}<div style="height: 3000px"></div></div>`;

const App = page(
  '<bs-router-view [router]="router" />',
  class {
    router = shop;
  },
  [],
  'test-shop',
);
/** The whole app, in `<test-shop>`. */
export const appOf = (router: ShopRouter): Type<unknown> => {
  shop = router;
  return App;
};

function start(host: HTMLElement, App: Type<unknown>, providers: Provider[] = []): () => void {
  if (!host.querySelector('test-shop')) host.append(document.createElement('test-shop'));
  let app: ApplicationRef | undefined;
  bootstrapApplication(App, { providers }).then(
    (made) => {
      app = made;
    },
    (error) => console.error(error),
  );
  return () => app?.destroy();
}

const views: Views = {
  Shell: page(
    `<div>
        <nav aria-label="Pages">
          <a bsLink="/">Home</a>
          <a bsLink="/teas/:id" [params]="{ id: 'mint' }">Mint</a>
          <a bsLink="/teas/:id" [params]="{ id: 'assam' }" [search]="{ page: 2 }" class="assam">Assam</a>
          <a bsLink="/form">Form</a>
          <a bsLink="/slow" (click)="$event.preventDefault()">Stopped</a>
        </nav>
        <header>
          <label>Note <input /></label>
          <p id="status">{{ router.state.status }}</p>
        </header>
        <main><bs-outlet /></main>
      </div>`,
    class {
      router = injectRouter();
    },
  ),
  Pending: page('<h1>One moment…</h1>'),
  Failed: page(
    `<div><h1>That did not work</h1><p id="why">{{ error }}</p><button type="button" (click)="retry()">Try again</button></div>`,
    class {},
    ['error', 'retry'],
  ),
  Home: page(tall('<h1>Home</h1>')),
  Tea: page(
    tall(
      `<h1>{{ data.name }}</h1><p id="tea">{{ params.id }}, page {{ search.page }}</p>
         <button type="button" (click)="cups.set(cups() + 1)">{{ cups() }} cups</button>`,
    ),
    class {
      cups = signal(0);
      constructor() {
        control.opened++;
      }
    },
    ['data', 'params', 'search'],
  ),
  Slow: page('<h1>Slow</h1>'),
  Good: page('<h1>Good again</h1>'),
  Drawing: page(
    '<h1>Drawn</h1>',
    class {
      constructor() {
        if (control.cannotDraw) throw new Error('cannot draw');
      }
    },
  ),
  Form: page(
    `<div><h1>Form</h1><label>Address <input id="address" (input)="text = $any($event.target).value" /></label></div>`,
    class {
      text = '';
      constructor() {
        const stop = injectRouter().block(
          () => this.text !== '',
          (to) => {
            control.asked.push(to.pathname);
            return control.leave;
          },
        );
        inject(DestroyRef).onDestroy(stop);
      }
    },
  ),
  Missing: page('<h1>Not found</h1>'),
};

const Tree = page(
  `<bs-router [history]="history">
          <bs-route path="/" [view]="views.Shell">
            <bs-route path="/" [view]="views.Home" />
            <bs-route path="/teas/:id" [search]="search" [load]="load" [view]="views.Tea" />
            @if (isAdmin()) {<bs-route path="/admin" view="admin" />}
            @for (one of more; track one.path) {<bs-route [path]="one.path" [view]="one.view" />}
          </bs-route>
        </bs-router>`,
  class {
    history = memory('/teas/mint');
    views = tree.views;
    load = tree.load;
    search = () => ({ page: 1 });
    isAdmin = signal(false);
    more = ['form', 'slow'].map((name) => ({ path: `/${name}`, view: page(`<h1>${name}</h1>`) }));
  },
  [],
  'test-shop, test-tree',
);

export const angular: Framework = {
  views(given) {
    control = given;
    return views;
  },
  mount: (host, router) => start(host, appOf(router)),
  hydrate(host, router) {
    // Angular looks for its mark at the start of the page.
    document.body.prepend(host.firstChild!);
    return start(host, appOf(router), [provideClientHydration() as unknown as Provider]);
  },
  tree(host, views, load) {
    tree = { views, load };
    return start(host, Tree);
  },
};

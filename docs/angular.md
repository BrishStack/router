# Angular

Pages, links and data for an Angular app. You write the pages as components, and the routes as tags.

## 1. Install

In your Angular app:

```sh tab=npm
npm install @brishstack/router
```

```sh tab=pnpm
pnpm add @brishstack/router
```

```sh tab=yarn
yarn add @brishstack/router
```

```sh tab=bun
bun add @brishstack/router
```

It needs Angular 22 or later. You need no `@angular/router` beside it. No project yet? `npx @angular/cli new my-app --routing=false` makes one.

## 2. Make two pages

This is a whole app. Copy it, and press the links:

```ts tab=app.ts src/app/app.ts from=frameworks/first/angular.ts check=no
import { Component, input } from '@angular/core';
import { Link, Outlet, Route, Router } from '@brishstack/router/angular';

// Around every page. The page that is open stands where <bs-outlet /> is.
@Component({
  selector: 'app-layout',
  imports: [Link, Outlet],
  template: `
    <nav>
      <a bsLink="/">Home</a>
      <a bsLink="/teas/:id" [params]="{ id: 'assam' }">Assam</a>
    </nav>
    <bs-outlet />
  `,
})
export class Layout {}

@Component({ selector: 'app-home', template: '<h1>Tea, sorted</h1>' })
export class Home {}

@Component({ selector: 'app-tea', template: '<h1>A cup of {{ params().id }}</h1>' })
export class TeaPage {
  params = input.required<{ id: string }>();
}

@Component({
  selector: 'app-root',
  imports: [Route, Router],
  template: `
    <bs-router>
      <bs-route path="/" [view]="layout">
        <bs-route path="/" [view]="home" title="Home" />
        <bs-route path="/teas/:id" [view]="teaPage" title="A tea" />
      </bs-route>
    </bs-router>
  `,
})
export class App {
  layout = Layout;
  home = Home;
  teaPage = TeaPage;
}
```

The address changes, Back works, and the page is not loaded again.

| Write | Does |
| --- | --- |
| `<bs-router>` | holds the routes, and draws the page that is open |
| `<bs-route>` | says which address shows which component. A route inside another one shows inside its page |
| `<bs-outlet>` | the place for the page inside, here in `Layout` |
| `<a bsLink="…">` | goes to a page. `:id` in the path is a part that changes, and `[params]` fills it in |

A page gets what it asks for: `params = input.required<…>()`. It may ask for `params`, `search` and `data`.

## 3. Load data before a page shows

Give the route a `load`. The page opens when the data is there. When loading fails, the `error` page shows:

```ts tab=app.ts src/app/app.ts from=frameworks/angular.ts check=no
import { Component, input } from '@angular/core';
import { injectRouter, Link, Outlet, Route, Router } from '@brishstack/router/angular';
import { getTea, type Tea } from './tea.js';

@Component({
  selector: 'app-layout',
  imports: [Link, Outlet],
  template: `
    <nav>
      <a bsLink="/">Home</a>
      <a bsLink="/teas/:id" [params]="{ id: 'assam' }">Assam</a>
    </nav>
    <bs-outlet />
  `,
})
export class Layout {}

@Component({ selector: 'app-home', template: '<h1>Tea, sorted</h1>' })
export class Home {}

@Component({
  selector: 'app-tea',
  template: `
    <h1>{{ data().name }}</h1>
    <p>From {{ data().origin }}</p>
  `,
})
export class TeaPage {
  data = input.required<Tea>();
}

@Component({
  selector: 'app-failed',
  template: `
    <h1>That did not work</h1>
    <button type="button" (click)="router.reload()">Try again</button>
  `,
})
export class Failed {
  router = injectRouter();
}

@Component({
  selector: 'app-root',
  imports: [Route, Router],
  template: `
    <bs-router [error]="failed" [notFound]="{ view: 'There is no such page' }">
      <bs-route path="/" [view]="layout">
        <bs-route path="/" [view]="home" title="Home" />
        <bs-route path="/teas/:id" [load]="loadTea" [title]="teaTitle" [view]="teaPage" />
      </bs-route>
    </bs-router>
  `,
})
export class App {
  layout = Layout;
  home = Home;
  teaPage = TeaPage;
  failed = Failed;

  loadTea = ({ params, signal }: { params: { id: string }; signal: AbortSignal }) => getTea(params.id, signal);
  teaTitle = (tea: Tea) => tea.name;
}
```

```ts tab=tea.ts src/app/tea.ts from=frameworks/tea.ts check=no
export type Tea = { name: string; origin: string };

export async function getTea(id: string, signal: AbortSignal): Promise<Tea> {
  const answer = await fetch(`/api/teas/${encodeURIComponent(id)}`, { signal });
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  return answer.json();
}
```

`getTea` stands for your own `fetch`. Without a server for it you see the `Failed` page, and that is right.

- What `load` gives is the `data` of the page.
- `router.reload()` loads again.
- `notFound` shows for an address that no route has.

[More about loading](loading.md)

## How do I …

In a component, `router = injectRouter()`. Its `state` is live in a template, in `computed` and in `effect`. Then:

| I want to | Write |
| --- | --- |
| open a page from my code | `router.go('/teas/:id', { params: { id: 'assam' } })` |
| go back | `router.back()` |
| show which link is open | CSS: `nav a[aria-current] { font-weight: bold }` |
| show that a page is loading | `router.state.status === 'loading'` |
| read `?sort=price` | `[search]="readSort"` on the route, with `readSort = (query: URLSearchParams) => ({ sort: query.get('sort') })`. The page then gets `search` as an input |
| load the code of a page later | `[lazy]="reports"`, with `reports = () => import('./reports')`. The file has `export const view = Reports` |
| ask before unsaved work is lost | `inject(DestroyRef).onDestroy(router.block(() => changed()))`. [Unsaved work](moving.md#unsaved-work) |
| open a page only after sign-in | [`before`](sign-in.md) |
| draw pages on a server | [On a server](server.md#with-another-framework) |

Focus, title, scroll and a word to screen readers are [done for you](after-a-move.md). `<bs-router [afterMove]="false">` turns them off.

## Find wrong links while you type

Write the same routes as objects, in a file of their own. TypeScript then knows every path, and code outside the pages can use the router too:

```ts router.ts check=no
import { createRouter, route } from '@brishstack/router/angular';

export const router = createRouter({
  routes: [
    route('/', {
      view: Layout,
      children: [
        route('/', { view: Home, title: 'Home' }),
        route('/teas/:id', { view: TeaPage, title: 'A tea' }),
      ],
    }),
  ],
});

// Tells `bsLink` and `injectRouter` about these routes.
declare module '@brishstack/router/angular' {
  interface Register {
    router: typeof router;
  }
}
```

Import `RouterView` and draw `<bs-router-view [router]="router" />` in place of `<bs-router>`. The pages stay as they are. [Tags or objects?](components.md#tags-or-objects)

A path that is wrong, or a param with another name, then stops the build. A link that forgets its `[params]` is found only when it is drawn.

## Good to know

- The names that other guides use are other ones here:

| In the guide | In Angular |
| --- | --- |
| `<Link to="/">` | `<a bsLink="/">` |
| `<Outlet />` | `<bs-outlet />` |
| `<RouterView router={router} />` | `<bs-router-view [router]="router" />` |
| `useRouter()` | `injectRouter()` |
| `props.data` | `data = input.required<Tea>()` |

- Put only `<bs-route>` inside `<bs-router>`. Anything else there is not shown.
- A `view` is a component or a text. A template cannot be one.
- An `error` page shows for a page that fails while it is first drawn. What fails later goes to Angular's `ErrorHandler`.
- We test with Angular 22 without zone.js, in Chromium, Firefox and WebKit. The Angular CLI is not tested.

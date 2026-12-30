// A small app that `hydrate.test.tsx` opens in the browser, and Node draws for it (`serverPage` in vitest.config.ts).
import {
  type AnyRoute,
  createRouter,
  type ErrorProps,
  type History,
  Link,
  memory,
  Outlet,
  pageData,
  RouterView,
  redirect,
  route,
  type ViewProps,
} from '../../src/libraries/brishstack/index.js';
import { renderToString } from '@brishstack/web/server';

/** What was loaded on this side. */
export const loads: string[] = [];
const onServer = typeof document === 'undefined';
const get = (name: string) => () => {
  loads.push(name);
  return { name };
};
const Page = (props: ViewProps<string, { name: string }>) => (
  <>
    <h1>{props.data.name}</h1>
    <label>
      Note <input name="note" />
    </label>
    <div style="height:3000px" />
    <h2 id="end">End</h2>
  </>
);
const Shell = () => (
  <>
    <nav>
      <Link to="/">Home</Link> <Link to="/tea">Tea</Link>
    </nav>
    <input name="find" aria-label="Find" />
    <main>
      <Outlet />
    </main>
  </>
);
const routes = (): AnyRoute[] => [
  route('/', {
    view: Shell,
    title: 'Shop',
    pending: () => <h1>Wait</h1>,
    error: (props: ErrorProps) => <h1>{(props.error as Error).message}</h1>,
    load: get('shell'),
    children: [
      route('/', { view: Page, load: get('home') }),
      route('/tea', { view: Page, load: get('tea'), title: (tea) => `All about ${tea.name}` }),
      route('/later', { lazy: async () => ({ view: Page, load: get('later') }) }),
      route('/breaks', {
        view: Page,
        load: async () => {
          if (onServer) throw new Error('No kettle');
          return get('better')();
        },
      }),
      route('/members', {
        view: Page,
        load: get('members'),
        before: () => {
          if (!onServer) throw redirect('/tea');
        },
      }),
    ],
  }),
];

export const makeRouter = (options: { history?: History; data?: unknown }) =>
  createRouter({ routes: routes(), ...options });
export const App = (props: { router: ReturnType<typeof makeRouter> }) => <RouterView router={props.router} />;

/** Runs in Node. */
export async function draw(address: string) {
  const router = makeRouter({ history: memory(address) });
  const { title } = await router.ready();
  const html = renderToString(() => <App router={router} />);
  return { html, title: title ?? '', data: pageData(router) };
}

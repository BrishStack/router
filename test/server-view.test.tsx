// @vitest-environment node
// What a server sends: the views as HTML, without a DOM. Taking it over in a browser: test/browser/hydrate.test.tsx.
import { renderToString } from '@brishstack/web/server';
import { afterEach, expect, test, vi } from 'vitest';
import {
  type AnyRoute,
  createRouter,
  type ErrorProps,
  Link,
  memory,
  notFound,
  Outlet,
  RouterView,
  route,
  useRouter,
  type ViewProps,
} from '../src/libraries/brishstack/index.js';

afterEach(() => void vi.restoreAllMocks());

/** The page as a browser would show it, without the marks for `hydrate`. */
async function page(routes: readonly AnyRoute[], address: string, base?: string) {
  const router = createRouter({
    routes,
    base,
    history: memory(address),
    notFound: { view: () => <i>Nothing here</i> },
  });
  await router.ready();
  const html = renderToString(() => <RouterView router={router} />);
  router.stop();
  return html.replace(/ data-h[kt](="\d+")?|<!--.*?-->/g, '');
}
const Shell = () => {
  const router = useRouter();
  return (
    <div>
      <Link to="/">Home</Link>
      <Link to="/teas/:id" params={{ id: 'a b' }} search={{ q: '"&' }} class="tea" preload onClick={() => {}}>
        <b>Tea</b>
      </Link>
      <main>
        <Outlet />
      </main>
      {router.state.title}
    </div>
  );
};
const routes = [
  route('/', {
    view: Shell,
    title: 'Shop',
    error: (props: ErrorProps) => <i>{(props.error as Error).message}</i>,
    children: [
      route('/', { view: 'Home' }),
      route('/teas/:id', {
        view: (props: ViewProps<'/teas/:id', string>) => (
          <p>
            {props.params.id}: {props.data}
          </p>
        ),
        load: async ({ params }) => {
          if (params.id === 'gone') throw notFound();
          if (params.id === 'bad') throw new Error('No <tea>');
          return '<script>';
        },
        title: (tea) => `Tea ${tea}`,
      }),
      route('/draws-badly', {
        view: () => {
          throw new Error('No pot');
        },
      }),
      route('/later', { lazy: async () => ({ view: () => <p>Later</p> }) }),
    ],
  }),
];

test('there is no DOM here', () => {
  expect([typeof window, typeof document]).toEqual(['undefined', 'undefined']);
});

test('draws views, outlets and links, with text escaped', async () => {
  expect(await page(routes, '/teas/a%20b')).toBe(
    '<div><a href="/">Home</a><a href="/teas/a%20b?q=%22%26" data-active="" class="tea"><b>Tea</b></a>' +
      '<main><p>a b: &lt;script&gt;</p></main>Tea &lt;script&gt;</div>',
  );
});

test('marks the page people are on, and keeps base in links', async () => {
  const html = await page(routes, '/app', '/app');
  expect(html).toContain('<a href="/app" aria-current="page" data-active="">Home</a>');
  expect(html).toContain('href="/app/teas/a%20b?');
});

test.each([
  ['/teas/gone', '<main><i>Nothing here</i></main>Shop'],
  ['/teas/bad', '<main><i>No &lt;tea&gt;</i></main>Shop'],
  ['/draws-badly', '<main><i>No pot</i></main>Shop'],
  ['/later', '<main><p>Later</p></main>Shop'],
])('%s shows its view inside the layout', async (address, html) => {
  expect(await page(routes, address)).toContain(html);
});

test('an address that no route has shows notFound alone', async () => {
  expect(await page(routes, '/nope')).toBe('<i>Nothing here</i>');
});

test('drawing one page many times, at once with others, mixes nothing', async () => {
  const ids = Array.from({ length: 50 }, (_, i) => `t${i}`);
  const pages = await Promise.all(ids.map((id) => page(routes, `/teas/${id}`)));
  for (const [i, html] of pages.entries()) expect(html).toContain(`<p>t${i}: `);
});

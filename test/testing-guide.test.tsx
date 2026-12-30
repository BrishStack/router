// The examples of docs/testing.md, word for word.
import { render } from '@brishstack/web';
import { expect, test, vi } from 'vitest';
import {
  createRouter,
  type History,
  Link,
  memory,
  notFound,
  redirect,
  RouterView,
  route,
  type ViewProps,
} from '../src/libraries/brishstack/index.js';

let user: string | undefined;

const Tea = (props: ViewProps<'/teas/:id', string>) => (
  <>
    <h1>{props.data}</h1>
    <Link to="/">Home</Link>
  </>
);
const makeRouter = (history: History) =>
  createRouter({
    history,
    routes: [
      route('/', { view: () => <h1>Welcome</h1>, title: 'Home' }),
      route('/teas/:id', {
        view: Tea,
        load: async ({ params }) => {
          if (params.id !== 'assam') throw notFound();
          return 'Assam';
        },
        title: (name) => name,
      }),
      route('/account', {
        before: () => {
          if (!user) throw redirect('/sign-in');
        },
      }),
      route('/sign-in', { view: () => <h1>Sign in</h1> }),
    ],
    notFound: { view: () => <h1>Not here</h1>, title: 'Not here' },
  });

test('a tea has its name as the title', async () => {
  const router = makeRouter(memory('/teas/assam'));
  const state = await router.ready();

  expect(state.code).toBe(200);
  expect(state.title).toBe('Assam');
  expect(state.params).toEqual({ id: 'assam' });
});

test('a tea that we do not have is a 404', async () => {
  const state = await makeRouter(memory('/teas/coffee')).ready();

  expect(state.code).toBe(404);
});

test('the account asks who you are', async () => {
  user = undefined;
  const guest = await makeRouter(memory('/account')).ready();
  expect(guest.location.pathname).toBe('/sign-in');

  user = 'Nadia';
  const nadia = await makeRouter(memory('/account')).ready();
  expect(nadia.location.pathname).toBe('/account');
});

test('a link leads home, and Back returns', async () => {
  const router = makeRouter(memory('/teas/assam'));
  await router.ready();
  const page = document.body.appendChild(document.createElement('div'));
  const dispose = render(() => <RouterView router={router} />, page);
  expect(page.querySelector('h1')?.textContent).toBe('Assam');

  page.querySelector('a')?.click();
  await router.ready();
  expect(page.querySelector('h1')?.textContent).toBe('Welcome');

  router.back();
  await vi.waitFor(() => expect(page.querySelector('h1')?.textContent).toBe('Assam'));

  dispose();
  router.stop();
  page.remove();
});

test('a note that is not saved keeps you here', async () => {
  const router = makeRouter(memory('/teas/assam'));
  await router.ready();
  router.block(() => true); // nobody is asked: they stay

  router.go('/');
  await Promise.resolve();
  expect(router.state.location.pathname).toBe('/teas/assam');
});

# Testing

A router with its address in memory needs no browser and no page. So most of what a route does can be tested in a few milliseconds.

## Set it up

```sh
npm install --save-dev vitest happy-dom
```

```ts vite.config.ts check=no
import brishstack from '@brishstack/compiler/vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [brishstack()], // for JSX: leave it out when you use only the core
  test: { environment: 'happy-dom' },
});
```

`happy-dom` is a page without a browser. You need it only for tests that draw.

Make the router in a function that takes the history. The app calls it once with `browser()`, and each test with an address of its own:

```tsx test/testing-guide.test.tsx check=no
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
```

These are the examples of a test file of this package, so they run at each change of it.

## What an address gives

`ready()` waits until everything has loaded, and gives the [state](moving.md):

```tsx test/testing-guide.test.tsx check=no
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
```

## Who may see a page

```tsx test/testing-guide.test.tsx check=no
test('the account asks who you are', async () => {
  user = undefined;
  const guest = await makeRouter(memory('/account')).ready();
  expect(guest.location.pathname).toBe('/sign-in');

  user = 'Nadia';
  const nadia = await makeRouter(memory('/account')).ready();
  expect(nadia.location.pathname).toBe('/account');
});
```

## Links, drawn

```tsx test/testing-guide.test.tsx check=no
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
```

- After a click, wait for `ready()`: a page may load something first.
- `back()` has no promise, because in a browser the address changes a moment later. Look until the page is there, as here with `vi.waitFor`.
- Stop the router at the end. It would go on hearing of moves otherwise.

## Unsaved work

```tsx test/testing-guide.test.tsx check=no
test('a note that is not saved keeps you here', async () => {
  const router = makeRouter(memory('/teas/assam'));
  await router.ready();
  router.block(() => true); // nobody is asked: they stay

  router.go('/');
  await Promise.resolve();
  expect(router.state.location.pathname).toBe('/teas/assam');
});
```

## In a real browser

Focus, scroll and the Back button of the browser need a real one, such as [Playwright](https://playwright.dev). Three things are worth a test there: a click on a link does not load the page again, Back shows the page before, and each address can be opened directly. The last one tests your server too.

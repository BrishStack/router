import { afterEach, beforeEach, expect, test } from 'vitest';
import { createRouter, route } from '../../src/core/index.js';

const start = location.href;
let stop = () => {};
beforeEach(() => history.pushState(null, '', '/one'));
afterEach(() => {
  stop();
  history.replaceState(null, '', start);
});
const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
const routes = [route('/one'), route('/two'), route('/three'), route('/four')] as const;

test('Back and Forward wait for the answer, and then go all the way', async () => {
  const router = createRouter({ routes });
  stop = router.stop;
  router.go('/two');
  router.go('/three');
  router.go('/four');
  history.go(-1);
  await expect.poll(() => router.state.location.pathname).toBe('/three');

  const asked: string[] = [];
  let answer = false;
  const unblock = router.block(
    () => true,
    (to) => {
      asked.push(to.pathname);
      return answer;
    },
  );
  history.go(-2);
  await expect.poll(() => asked).toEqual(['/one']);
  await wait(50);
  expect([location.pathname, router.state.location.pathname]).toEqual(['/three', '/three']);
  history.forward();
  await expect.poll(() => asked).toEqual(['/one', '/four']);
  await wait(50);
  expect(location.pathname).toBe('/three');

  answer = true;
  history.go(-2);
  await expect.poll(() => router.state.location.pathname).toBe('/one');
  expect(location.pathname).toBe('/one');
  unblock();
  // Nothing was lost on the way.
  history.go(3);
  await expect.poll(() => router.state.location.pathname).toBe('/four');
});

test('closing the tab asks only while something would be lost', () => {
  const router = createRouter({ routes });
  stop = router.stop;
  let unsaved = false;
  const unblock = router.block(() => unsaved);
  const closes = () => window.dispatchEvent(new Event('beforeunload', { cancelable: true }));
  expect(closes()).toBe(true);
  unsaved = true;
  expect(closes()).toBe(false);
  unblock();
  expect(closes()).toBe(true);
});

test('the address changes together with the page, also for a slow page reached with Back', async () => {
  let open = (_: unknown) => {};
  const slow = route('/slow', { load: () => new Promise((done) => (open = done)), pending: 'wait', view: 'slow' });
  const router = createRouter({ routes: [route('/one', { view: 'one' }), slow], pendingAfter: 30 });
  stop = router.stop;
  router.go('/slow');
  expect(location.pathname).toBe('/one');
  await expect.poll(() => router.state.matches[0]?.view).toBe('wait');
  expect(location.pathname).toBe('/slow');
  open('tea');
  expect((await router.ready()).matches[0]?.data).toBe('tea');
  router.back();
  await expect.poll(() => router.state.matches[0]?.view).toBe('one');
});

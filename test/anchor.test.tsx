// `Link` with the server's `#anchor`, as Node gives it to a test that has a DOM.
import { render } from '@brishstack/web';
import { expect, test, vi } from 'vitest';
import { createRouter, Link, memory, RouterView, route } from '../src/libraries/brishstack/index.js';

vi.mock('#anchor', () => import('../src/libraries/brishstack/anchor.server.js'));

test('is a real link there, which works', () => {
  const view = () => <Link to="/teas">Teas</Link>;
  const router = createRouter({ routes: [route('/', { view }), route('/teas', { view })], history: memory() });
  const host = document.body.appendChild(document.createElement('div'));
  const dispose = render(() => <RouterView router={router} />, host);
  const link = host.querySelector('a')!;
  expect(link.outerHTML).toBe('<a href="/teas">Teas</a>');
  link.click();
  expect(router.state.location.pathname).toBe('/teas');
  dispose();
});

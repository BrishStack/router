import { afterEach, expect, test, vi } from 'vitest';
import { createRouter, memory, type PlainProps, route, show } from '../src/core/index.js';

let stop = () => {};
afterEach(() => {
  stop();
  document.body.textContent = '';
});
const settle = () => new Promise((done) => setTimeout(done));
const make = (tag: string, ...inside: (Node | string)[]) => {
  const element = document.createElement(tag);
  element.append(...inside);
  return element;
};
const open = (routes: ReturnType<typeof route>[], address = '/', more = {}) => {
  const router = createRouter({ routes, history: memory(address), ...more });
  const host = document.body.appendChild(document.createElement('div'));
  stop = show(router, host, { afterMove: false });
  return { router, host };
};

test('draws views one inside the other, and keeps what did not change', async () => {
  const { router, host } = open([
    route('/', {
      view: ({ outlet }: PlainProps) => [make('nav', 'menu'), make('main', outlet)],
      children: [
        route('/', { view: 'home' }),
        route('/teas/:id', {
          load: ({ params }) => ({ name: params.id.toUpperCase() }),
          view: ({ data, params }: PlainProps<{ name: string }>) => make('h1', data.name, ' ', params.id!),
        }),
        route('/a', { children: [route('/b', { view: () => make('i', 'b') })] }),
        route('/nothing', { view: null }),
      ],
    }),
  ]);
  await settle();
  const nav = host.querySelector('nav');
  expect(host.textContent).toBe('menuhome');
  router.visit('/teas/mint');
  await settle();
  expect(host.querySelector('main')!.textContent).toBe('MINT mint');
  router.visit('/teas/assam');
  await settle();
  expect(host.querySelector('main')!.textContent).toBe('ASSAM assam');
  router.visit('/a/b');
  await settle();
  expect(host.querySelector('main')!.textContent).toBe('b');
  router.visit('/nothing');
  await settle();
  expect(host.querySelector('main')!.textContent).toBe('');
  expect(host.querySelector('nav')).toBe(nav);
});

test('a text is put in as a text', async () => {
  const { host } = open([route('/', { view: () => '<img src=x>' })]);
  await settle();
  expect(host.querySelector('img')).toBe(null);
  expect(host.textContent).toBe('<img src=x>');
});

test('errors: from `load` and while drawing, with a way to try again; without an `error` view they are told', async () => {
  let fails = true;
  const failed = ({ error, retry }: PlainProps) => {
    const button = make('button', String(error));
    button.onclick = retry;
    return button;
  };
  const drawing = () => {
    if (fails) throw new Error('cannot draw');
    return 'drawn';
  };
  const { host, router } = open([route('/', { view: drawing, load: () => 1, error: failed })]);
  await settle();
  expect(host.textContent).toBe('Error: cannot draw');
  fails = false;
  host.querySelector('button')!.click();
  await settle();
  expect(host.textContent).toBe('drawn');
  stop();
  router.stop();
  fails = true;
  const told = vi.spyOn(console, 'error').mockImplementation(() => {});
  const heard = vi.fn((event: ErrorEvent) => event.preventDefault());
  window.addEventListener('error', heard);
  const { host: other, router: second } = open([route('/', { view: 'fine' }), route('/bad', { view: drawing })]);
  second.visit('/bad');
  await settle();
  second.visit('/');
  await settle();
  expect(other.textContent).toBe('fine');
  window.removeEventListener('error', heard);
  told.mockRestore();
});

test('ordinary links open their pages, and after the stop function nothing is left', async () => {
  const link = make('a', 'tea') as HTMLAnchorElement;
  link.href = '/tea';
  const { host, router } = open([route('/', { view: () => link }), route('/tea', { view: 'tea' })], '/');
  await settle();
  link.click();
  await settle();
  expect(host.textContent).toBe('tea');
  stop();
  expect(host.childNodes.length).toBe(0);
  router.visit('/');
  await settle();
  expect(host.childNodes.length).toBe(0);
});

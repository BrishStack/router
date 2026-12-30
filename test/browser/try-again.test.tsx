import { For } from '@brishstack/js';
import { render } from '@brishstack/web';
import { expect, test } from 'vitest';
import { createRouter, type ErrorProps, memory, RouterView, route } from '../../src/libraries/brishstack/index.js';

// Not in `after-move.test.tsx`: WebKit allows 100 changes of the history in 10 seconds, and that file is close to it.
test('Try again after an error while drawing, where a click does not focus a button, as in Safari', async () => {
  let bad = true;
  const router = createRouter({
    history: memory('/tea'),
    routes: [
      route('/', { view: () => <h1>Home</h1> }),
      route('/tea', {
        load: async () => 'Tea',
        view: () => {
          if (bad) throw new Error('cannot draw');
          return <h1>Tea</h1>;
        },
        error: (props: ErrorProps) => (
          <>
            <h1>That did not work</h1>
            <button type="button" onClick={props.retry}>
              Try again
            </button>
          </>
        ),
      }),
    ],
  });
  const host = document.body.appendChild(document.createElement('main'));
  const stay = document.body.appendChild(document.createElement('button'));
  const dispose = render(() => <RouterView router={router} />, host);
  const again = async (click: () => void) => {
    click();
    await router.ready();
    await new Promise((done) => setTimeout(done, 60));
    return [document.activeElement?.textContent, document.querySelector('[role=status]')?.textContent];
  };
  await again(() => {});
  // `click()` moves no focus, as the mouse in Safari.
  expect(document.activeElement).toBe(document.body);
  bad = false;
  expect(await again(() => host.querySelector('button')!.click())).toEqual(['Tea', 'Tea']);
  // The page is the same after this, so there is nothing to say.
  stay.focus();
  await again(router.reload);
  expect(document.activeElement).toBe(stay);
  dispose();
  router.stop();
  document.body.textContent = '';
});

test('a toolbar button that is drawn again leaves the focus in the text it works on', async () => {
  const router = createRouter({
    history: memory('/'),
    routes: [
      route('/', {
        search: (q) => ({ bold: q.get('bold') ?? 'no' }),
        load: async ({ search }) => search.bold,
        title: 'Edit',
        view: (props: { data: string }) => (
          <>
            <h1>Edit</h1>
            <For each={[props.data]}>
              {(bold) => (
                <button type="button" onClick={() => router.go('/', { search: { bold: 'yes' } })}>
                  Bold: {bold}
                </button>
              )}
            </For>
            <div id="text" tabindex="-1">
              Some text
            </div>
          </>
        ),
      }),
    ],
  });
  const host = document.body.appendChild(document.createElement('main'));
  const dispose = render(() => <RouterView router={router} />, host);
  await router.ready();
  await new Promise((done) => setTimeout(done, 60));
  const text = document.querySelector<HTMLElement>('#text')!;
  text.focus();
  const button = host.querySelector('button')!;
  button.click();
  await expect.poll(() => host.querySelector('button')?.textContent).toBe('Bold: yes');
  await new Promise((done) => setTimeout(done, 60));
  expect(button.isConnected).toBe(false);
  expect(document.activeElement).toBe(text);
  expect(document.querySelector('[role=status]')?.textContent).toBe('');
  dispose();
  router.stop();
  document.body.textContent = '';
});

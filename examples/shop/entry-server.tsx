import { memory, pageData, RouterView } from '@brishstack/router';
import { escapeHtml, renderToString } from '@brishstack/web/server';
import { makeRouter } from './router.js';

export { ask } from './api.js';

/** One router for each request, so that people never see each other's data. */
export async function draw(address: string, gone: AbortSignal) {
  // They may have left before this began, and then `abort` does not come any more.
  gone.throwIfAborted();
  const router = makeRouter({ history: memory(address) });
  gone.addEventListener('abort', router.stop);
  const { code, redirected, title } = await router.ready();
  if (redirected !== undefined) return { location: redirected };
  const html = renderToString(() => <RouterView router={router} />);
  return { code, html, title: escapeHtml(title ?? 'Leaf & Pot'), data: pageData(router) };
}

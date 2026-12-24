import { RouterView } from '@brishstack/router';
import { hydrate } from '@brishstack/web/hydrate';
import { makeRouter } from './router.js';

// The server has loaded this page already: the router starts from that.
const router = makeRouter({ data: document.querySelector('script#data')?.textContent });
// Until then the page of the server shows. Only what failed there, or comes in a file of its own, takes a moment.
await router.ready();
hydrate(() => <RouterView router={router} />, document.getElementById('app')!);

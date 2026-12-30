import type { Renderable } from '@brishstack/js';
import { ssr, ssrSpread } from '@brishstack/web/server';
import { Anchor as InBrowser } from './anchor.js';

/** What the compiler makes of `anchor.tsx` for a server. In Node with a DOM, such as in tests, it is the browser's. */
export const Anchor = (props: Record<string, unknown>): Renderable =>
  typeof document === 'undefined'
    ? (ssr(['<a', '', '</a>'])(ssrSpread(props, false)) as unknown as Renderable)
    : InBrowser(props);

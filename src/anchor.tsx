import type { Renderable } from '@brishstack/js';

/**
 * The element of a `Link`. A file of its own, because `bsc` compiles JSX for the browser only: on a server the
 * package's `#anchor` is `anchor.server.ts`.
 */
export const Anchor = (props: Record<string, unknown>): Renderable => <a {...props} />;

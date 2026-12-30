import type { Router } from '../core/index.js';

/**
 * Tells `Link` and `useRouter` about your routes. Write it once, next to the router:
 *
 *     declare module '@brishstack/router' {
 *       interface Register { router: typeof router }
 *     }
 */
// biome-ignore lint/suspicious/noEmptyInterface: an app fills it.
export interface Register {}

/** The router of the app, or one that takes any path when the app has not told which. */
export type AppRouter = Register extends { router: infer Own } ? Own : Router<Record<string, unknown>>;
export type AppTable = AppRouter extends Router<infer Table> ? Table : never;

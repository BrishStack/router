/**
 * Tells `Link` and `useRouter` about your routes. Write it once, next to the router:
 *
 *     declare module '@brishstack/router' {
 *       interface Register { router: typeof router }
 *     }
 */
// biome-ignore lint/suspicious/noEmptyInterface: an app fills it.
export interface Register {}

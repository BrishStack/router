// What the examples of these guides leave to the reader, for `bspress check`.
type Component = import('@brishstack/js').Component;
type OneOrder = { id: string; number: number };
type Table = {
  '/': unknown;
  '/orders': { page: number };
  '/orders/:id': { page: number };
};
type AnyMatch = import('@brishstack/router').Match;

declare const Home: Component;
declare const Orders: Component;
declare const AllOrders: Component;
declare const Order: Component;
declare const Files: Component;
declare const Reports: Component;
declare const Loading: Component;
declare const Failed: Component;

declare const router: import('@brishstack/router').Router<Table>;
declare const makeRouter: (options: {
  history?: import('@brishstack/router').History;
  data?: unknown;
}) => typeof router;
declare const routes: [];
declare const getOrder: (context: { params: { id: string }; signal: AbortSignal }) => Promise<OneOrder>;

declare const draw: (state: import('@brishstack/router').RouterState | readonly AnyMatch[]) => string;
declare const escapeHtml: (text: string) => string;
declare const response: import('node:http').ServerResponse;

declare const link: HTMLAnchorElement;
declare const form: { changed: boolean };
declare const user: { name: string } | undefined;
declare const page: () => number;
declare const myDialog: (question: string) => Promise<boolean>;

declare module '*/reports.js' {
  export const view: Component;
  export const load: () => Promise<unknown>;
}
declare module '*/router.js' {
  export const router: import('@brishstack/router/core').Router<Record<string, unknown>>;
}

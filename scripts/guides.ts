// What the examples of the guides leave to the reader, for `check-guides.mjs`: names that an example uses and does
// not declare itself.
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { Component } from '@brishstack/js';
import type { History, Match, Router, RouterState } from '@brishstack/router';

interface OneOrder {
  id: string;
  number: number;
}
type Table = {
  '/': unknown;
  '/orders': { page: number };
  '/orders/:id': { page: number };
};
declare global {
  const Home: Component;
  const Orders: Component;
  const AllOrders: Component;
  const Order: Component;
  const Files: Component;
  const Reports: Component;
  const Missing: Component;
  const Loading: Component;
  const Failed: Component;

  const router: Router<Table>;
  const makeRouter: (options: { history?: History; data?: unknown }) => Router<Table>;
  const routes: [];
  const getOrder: (context: { params: { id: string }; signal: AbortSignal }) => Promise<OneOrder>;

  const draw: (state: RouterState | readonly Match[]) => string;
  const escapeHtml: (text: string) => string;
  const response: ServerResponse<IncomingMessage>;

  const link: HTMLAnchorElement;
  const form: { changed: boolean };
  const user: { name: string } | undefined;
  const page: () => number;
  const myDialog: (question: string) => Promise<boolean>;
}

import { type Accessor, createContext, useContext } from '@brishstack/js';
import type { Router, RouterState } from './core/index.js';
import type { Register } from './register.js';

/** The router of the app, or one that takes any path when the app has not told which. */
export type AppRouter = Register extends { router: infer Own } ? Own : Router<Record<string, unknown>>;
export type AppTable = AppRouter extends Router<infer Table> ? Table : never;

export const RouterContext = createContext<Router<Record<string, unknown>> | undefined>(undefined);
/** The place of the match that an `Outlet` here draws, and the state that all of them read. */
export const OutletContext = createContext<{ at: number; state: Accessor<RouterState> } | undefined>(undefined);

export function useAnyRouter(): Router<Record<string, unknown>> {
  const router = useContext(RouterContext);
  if (!router) throw new Error('@brishstack/router: this must be used inside <RouterView>.');
  return router;
}

/** The router of the `<RouterView>` around this. Its `state` is live: what reads it updates with it. */
export const useRouter = (): AppRouter => useAnyRouter() as unknown as AppRouter;

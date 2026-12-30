import { getContext, setContext } from 'svelte';
import type { AnyRoute, Router } from '../../core/index.js';
import { fail } from '../../core/path.js';
import { routeOf } from '../../internal/tree.js';

export type Live = Router<Record<string, unknown>>;
interface Place {
  router: Live;
  at: number;
}
const PLACE = Symbol('router');
export const getPlace = (): Place => getContext<Place>(PLACE) ?? fail('this must be used inside <RouterView>.');
export const setPlace = (place: Place): Place => setContext(PLACE, place);

/** What a `<Route>` tells the `<Route>` or `<Router>` around it: Svelte has no other way to read what is in a tag. */
export interface Told {
  props: object;
  inside: Told[];
}
const TOLD = Symbol('routes');
export const getTold = (): Told[] =>
  getContext<Told[] | undefined>(TOLD) ?? fail('a <Route> can stand only inside <Router> or another <Route>.');
/** `undefined` where the pages begin: a `<Route>` there belongs to nobody. */
export const setTold = (told: Told[] | undefined): Told[] | undefined => setContext(TOLD, told);
export const routesOf = (told: Told[]): AnyRoute[] => told.map(({ props, inside }) => routeOf(props, routesOf(inside)));

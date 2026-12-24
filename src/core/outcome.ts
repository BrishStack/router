import type { To } from './types.js';

/** Thrown by `before` or `load` to open another page instead. */
export class Redirect {
  constructor(
    readonly path: string,
    readonly to: object | undefined,
  ) {}
}
/** Thrown by `before` or `load` when what the address names is not there. */
export class NotFound {}

/** `throw redirect('/sign-in')`: opens that path instead. */
export const redirect = <const Path extends `/${string}`>(path: Path, ...to: To<Path, unknown>): Redirect =>
  new Redirect(path, to[0]);
/** `throw notFound()`: shows the router's `notFound` view in the place of this route. */
export const notFound = (): NotFound => new NotFound();

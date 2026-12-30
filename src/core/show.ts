import { type AfterMoveOptions, afterMove } from './after-move.js';
import type { Params } from './path.js';
import type { Match, Router } from './router.js';

/** What a view gets on a page without a framework. It gives an element, a text, or a list of these. */
export interface PlainProps<Data = unknown> {
  /** What `load` gave. */
  readonly data: Data;
  /** The params of this route and its parents. */
  readonly params: Params;
  /** The query values of this route and its parents. */
  readonly search: Readonly<Record<string, unknown>>;
  /** The place for the route inside this one: put it where that has to show. */
  readonly outlet: HTMLElement;
  /** For an `error` view: what went wrong. */
  readonly error: unknown;
  /** For an `error` view: loads the page again. */
  readonly retry: () => void;
}
type Drawn = Node | string | null | undefined | readonly (Node | string)[];

const text = ({ params, search }: Match) => JSON.stringify([params, search]);
/** Its view would get the same again. */
const same = (a: Match, b: Match | undefined) =>
  a.route === b?.route && a.view === b.view && a.data === b.data && a.error === b.error && text(a) === text(b);

/**
 * Draws the page that is open into an element, without a framework: focus, title and scroll too, and every
 * ordinary link of the page. A view is a function that gives elements or texts. It runs again when its data, params or
 * query values change. Returns a stop function, which also empties the element.
 */
export function show(
  router: Pick<Router<never>, 'state' | 'subscribe' | 'listen' | 'reload'>,
  element: Element,
  options: { afterMove?: AfterMoveOptions | false | undefined } = {},
): () => void {
  /** What shows, outermost first, and where the next one goes. */
  const shown: { match: Match; outlet: HTMLElement; failed: boolean }[] = [];
  let last: readonly Match[] | undefined;

  const draw = () => {
    const { matches } = router.state;
    // Only `status` changed: the old page stays until the new one is there.
    if (matches === last) return;
    last = matches;
    let at = 0;
    // One that could not be drawn gets another try.
    while (at < shown.length && !shown[at]!.failed && same(shown[at]!.match, matches[at])) at++;
    if (at && at === matches.length && at === shown.length) return;
    shown.length = at;
    let place = shown.at(-1)?.outlet ?? element;
    for (const match of matches.slice(at)) {
      const outlet = document.createElement('div');
      // It holds a place, and changes nothing about the layout.
      outlet.style.display = 'contents';
      const { data, params, search, errorView } = match;
      const nodes = (view: unknown, error: unknown) => {
        const drawn = (
          typeof view === 'function' ? view({ data, params, search, outlet, error, retry: router.reload }) : view
        ) as Drawn;
        return Array.isArray(drawn) ? (drawn as (Node | string)[]) : [(drawn as Node | null) ?? ''];
      };
      let failed = false;
      let inside: (Node | string)[];
      try {
        inside = match.view === undefined ? [outlet] : nodes(match.view, match.error);
      } catch (error) {
        if (errorView === undefined) {
          place.replaceChildren();
          throw error;
        }
        failed = true;
        inside = nodes(errorView, error);
      }
      place.replaceChildren(...inside);
      shown.push({ match, outlet, failed });
      if (failed) return;
      place = outlet;
    }
    // Nothing is inside the last one.
    place.replaceChildren();
  };

  // Before `draw`: it notes what has the focus in the old page.
  const stops = [
    options.afterMove === false ? () => {} : afterMove(router, options.afterMove),
    router.subscribe(draw),
    router.listen(document),
  ];
  draw();
  return () => {
    for (const stop of stops) stop();
    element.replaceChildren();
  };
}

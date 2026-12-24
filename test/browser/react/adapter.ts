import {
  Component,
  type ComponentType,
  createContext,
  createElement,
  isValidElement,
  type ReactNode,
  useContext,
  useEffect,
  useSyncExternalStore,
} from 'react';
import { afterMove, type Match, type Router, type RouterState } from '@brishstack/router/core';

type AnyRouter = Pick<Router<never>, 'state' | 'subscribe' | 'listen' | 'reload'>;
const Place = createContext<{ router: AnyRouter; state: RouterState; at: number } | undefined>(undefined);
function usePlace() {
  const place = useContext(Place);
  if (!place) throw new Error('This must be used inside <RouterView>.');
  return place;
}

/** What is open now, the same for everything that is drawn together. */
export const useRouterState = (): RouterState => usePlace().state;

/** Draws the page that is open. Once, at the root of the app. */
export function RouterView({ router }: { router: AnyRouter }): ReactNode {
  const state = useSyncExternalStore(router.subscribe, () => router.state);
  // After the line above: React draws a moment after it hears the news, and `afterMove` must come after that.
  useEffect(() => afterMove(router), [router]);
  useEffect(() => router.listen(document), [router]);
  return createElement(Place.Provider, { value: { router, state, at: 0 } }, createElement(Outlet));
}

/** Draws the route inside this one, in the view of its parent. */
export function Outlet(): ReactNode {
  const { router, state, at } = usePlace();
  const match = state.matches[at];
  if (!match) return null;
  const draw = (view: unknown, error: unknown) =>
    !view || typeof view === 'string' || isValidElement(view)
      ? (view as ReactNode)
      : createElement(view as ComponentType<Record<string, unknown>>, { ...match, error, retry: router.reload });
  const inside = match.view === undefined ? createElement(Outlet) : draw(match.view, match.error);
  const { errorView } = match;
  return createElement(
    Place.Provider,
    // A view stays while its route does. Only what it gets changes.
    { key: `${match.path} ${match.status}`, value: { router, state, at: at + 1 } },
    errorView === undefined
      ? inside
      : createElement(Catch, { match, instead: (error) => draw(errorView, error) }, inside),
  );
}

/** Shows something else when drawing fails, until there is a new page or new data to try. */
class Catch extends Component<{ match: Match; instead: (error: unknown) => ReactNode; children?: ReactNode }> {
  override state = { failed: false, error: undefined };
  static getDerivedStateFromError = (error: unknown) => ({ failed: true, error });
  override componentDidUpdate(before: { match: Match }) {
    if (this.state.failed && before.match !== this.props.match) this.setState({ failed: false });
  }
  override render() {
    return this.state.failed ? this.props.instead(this.state.error) : this.props.children;
  }
}

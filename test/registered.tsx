// Checked by `npm run typecheck` with tsconfig.registered.json, never run. An app that has told the package its
// routes: the pages use the router that they are a part of, and that must not go round in circles.
import {
  createRouter,
  Link,
  memory,
  RouterView,
  route,
  useRouter,
  type ViewProps,
} from '../src/libraries/brishstack/index.js';

type Same<A, B> = (<T>() => T extends A ? 1 : 2) extends <T>() => T extends B ? 1 : 2 ? true : false;
const yes = <T extends true>(): T | undefined => undefined;

declare module '../src/libraries/brishstack/index.js' {
  interface Register {
    router: typeof router;
  }
}

// Without types of their own for what they give back: the hardest case.
function Home() {
  return (
    <Link to="/orders/:id" params={{ id: 5 }} search={{ page: 2 }} class="big" preload>
      An order
    </Link>
  );
}
const Orders = () => <Link to="/orders" search={{ page: 1 }} replace />;
const Order = (props: ViewProps<'/orders/:id', { name: string }, { page: number }>) => {
  const app = useRouter();
  yes<Same<typeof app, typeof router>>();
  yes<Same<typeof props.params.id, string>>();
  yes<Same<typeof props.params.shop, string | undefined>>();
  const next = () => app.go('/orders/:id', { params: { id: 6 }, search: { page: props.search.page + 1 } });
  return (
    <button type="button" onClick={next}>
      {props.data.name}
    </button>
  );
};

const router = createRouter({
  history: memory(),
  routes: [
    route('/', { view: Home }),
    route('/orders', {
      view: Orders,
      search: (q) => ({ page: Number(q.get('page') ?? 1) }),
      children: [route('/:id', { view: Order, load: () => ({ name: 'Tea' }), title: (order) => order.name })],
    }),
    route('/about', { view: () => <Link to="/" /> }),
    route('/:lang?/help'),
  ],
});

export const App = () => <RouterView router={router} afterMove={{ announce: (state) => state.title ?? '' }} />;

export const wrong = () => (
  <>
    <Link to="/:lang?/help" />
    <Link to={Math.random() > 0.5 ? '/orders/:id' : '/'} params={{ id: 1 }} />
    {/* @ts-expect-error one of the two needs the param */}
    <Link to={Math.random() > 0.5 ? '/orders/:id' : '/'} />
    {/* @ts-expect-error no such path */}
    <Link to="/nope" />
    {/* @ts-expect-error the path as it is written, not an address */}
    <Link to="/orders/42" />
    {/* @ts-expect-error the param is missing */}
    <Link to="/orders/:id" />
    {/* @ts-expect-error another param */}
    <Link to="/orders/:id" params={{ ip: 1 }} />
    {/* @ts-expect-error a number is wanted */}
    <Link to="/orders" search={{ page: 'two' }} />
    {/* @ts-expect-error `to` gives the address */}
    <Link to="/orders" href="/orders" />
  </>
);

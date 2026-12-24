import { type ErrorProps, Link, Outlet, useRouter, type ViewProps } from '@brishstack/router';
import { Show } from '@brishstack/js';
import { person, setPerson } from '../shop.js';

export function Shell() {
  const router = useRouter();
  return (
    <>
      <a class="skip" href="#content">
        Skip to the page
      </a>
      <header>
        <Link to="/" class="brand">
          Leaf &amp; Pot
        </Link>
        <nav aria-label="Main">
          <Link to="/teas">Teas</Link>
          <Link to="/offer">Offer</Link>
          <Link to="/about" preload>
            About
          </Link>
          <Link to="/account">Account</Link>
        </nav>
        <div class="bar" hidden={router.state.status !== 'loading'} />
      </header>
      <main id="content" tabindex="-1">
        <Outlet />
      </main>
      <footer>A sample of @brishstack/router. Nothing here is for sale.</footer>
    </>
  );
}

export function Home() {
  return (
    <>
      <h1>Tea, and little else</h1>
      <p class="lead">Ten teas, from a strong morning Assam to camomile for the night.</p>
      <p>
        <Link to="/teas" class="button">
          See all teas
        </Link>
      </p>
      <h2>Not sure?</h2>
      <ul>
        <li>
          <Link to="/teas" search={{ kind: 'herbal' }}>
            Without caffeine
          </Link>
        </li>
        <li>
          <Link to="/teas/:id" params={{ id: 'sylhet' }} preload>
            The one we drink ourselves
          </Link>
        </li>
        <li>
          <Link to="/teas/:id" params={{ id: 'coffee' }}>
            Coffee (we have none)
          </Link>
        </li>
      </ul>
    </>
  );
}

export const Loading = () => <h1>One moment…</h1>;

export function Failed(props: ErrorProps) {
  return (
    <>
      <h1>That did not work</h1>
      <p>{props.error instanceof Error ? props.error.message : 'Something went wrong.'}</p>
      <button type="button" onClick={props.retry}>
        Try again
      </button>
    </>
  );
}

export function Missing() {
  return (
    <>
      <h1>We do not have that</h1>
      <p>
        The page is gone, or was never here. <Link to="/teas">See all teas</Link>
      </p>
    </>
  );
}

export function SignIn(props: ViewProps<'/sign-in', unknown, { next: string }>) {
  const router = useRouter();
  const signIn = (event: SubmitEvent & { currentTarget: HTMLFormElement }) => {
    event.preventDefault();
    setPerson(String(new FormData(event.currentTarget).get('name')));
    try {
      router.visit(props.search.next, { replace: true });
    } catch {
      // `next` comes from the address, and named another site.
      router.go('/account', { replace: true });
    }
  };
  return (
    <>
      <h1>Sign in</h1>
      <Show when={person()}>
        <p>You are signed in as {person()}.</p>
      </Show>
      <form onSubmit={signIn}>
        <label for="name">Your name</label>
        <input id="name" name="name" autocomplete="name" required />
        <button type="submit">Sign in</button>
      </form>
    </>
  );
}

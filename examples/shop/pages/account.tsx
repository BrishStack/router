import { onCleanup, signal } from '@brishstack/js';
import { Link, Outlet, useRouter } from '@brishstack/router';
import { address, person, setAddress, setPerson } from '../shop.js';

/** A frame inside the frame: it stays while someone goes from one part to another. */
export function Account() {
  const router = useRouter();
  const signOut = () => {
    setPerson('');
    router.go('/');
  };
  return (
    <div class="account">
      <nav aria-label="Account">
        <Link to="/account">Orders</Link>
        <Link to="/account/address">Address</Link>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </nav>
      <section>
        <Outlet />
      </section>
    </div>
  );
}

export const Orders = () => (
  <>
    <h1>Your orders</h1>
    <p>Hello {person()}. You have not ordered anything yet.</p>
  </>
);

export function Address() {
  const router = useRouter();
  const [text, setText] = signal(address());
  const [saved, setSaved] = signal(false);
  onCleanup(
    router.block(
      () => text() !== address(),
      () => window.confirm('Leave without saving the address?'),
    ),
  );
  const save = (event: SubmitEvent) => {
    event.preventDefault();
    setAddress(text());
    setSaved(true);
  };
  return (
    <>
      <h1>Your address</h1>
      <form onSubmit={save}>
        <label for="street">Street and number</label>
        <input
          id="street"
          autocomplete="street-address"
          required
          value={text()}
          onInput={(event) => {
            setText(event.currentTarget.value);
            setSaved(false);
          }}
        />
        <button type="submit">Save</button>
        <span role="status">{saved() ? 'Saved.' : ''}</span>
      </form>
      <p>Change it and go to another page: it asks first, also with the Back button.</p>
    </>
  );
}

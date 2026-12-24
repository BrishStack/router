import { For, Show } from '@brishstack/js';
import { Link, useRouter, type ViewProps } from '@brishstack/router';
import { type Found, price, type Tea as OneTea } from '../shop.js';

export function Teas(props: ViewProps<'/teas', Found, { kind: string; page: number }>) {
  const router = useRouter();
  const pages = () => Array.from({ length: props.data.pages }, (_, i) => i + 1);
  return (
    <>
      <h1>Teas</h1>
      <div class="filter">
        <label for="kind">Kind</label>
        <select
          id="kind"
          value={props.search.kind}
          // It shows the address. After Back a browser would fill in what was chosen last.
          autocomplete="off"
          onChange={(event) => router.go('/teas', { search: { kind: event.currentTarget.value || undefined } })}
        >
          {/* `selected` is for the page from the server, which cannot write the value of a select. */}
          <For each={['', 'Green', 'Black', 'Herbal']}>
            {(name) => (
              <option value={name.toLowerCase()} selected={name.toLowerCase() === props.search.kind}>
                {name || 'All'}
              </option>
            )}
          </For>
        </select>
        <span role="status">{props.data.count} teas</span>
      </div>
      <Show when={props.data.teas.length} fallback={<p>Nothing on this page.</p>}>
        <ul class="cards">
          <For each={props.data.teas}>
            {(tea) => (
              <li>
                <Link to="/teas/:id" params={{ id: tea.id }} preload>
                  {tea.name}
                </Link>
                <span>{tea.kind}</span>
                <b>{price(tea.price)}</b>
              </li>
            )}
          </For>
        </ul>
      </Show>
      <nav aria-label="Pages of teas" class="pages">
        <For each={pages()}>
          {(page) => (
            <Link
              to="/teas"
              search={{ kind: props.search.kind || undefined, page }}
              aria-label={`Page ${page}`}
              // The first page has an address without a number too.
              aria-current={page === props.search.page ? 'page' : undefined}
            >
              {page}
            </Link>
          )}
        </For>
      </nav>
    </>
  );
}

export function Tea(props: ViewProps<'/teas/:id', OneTea>) {
  return (
    <article>
      <h1>{props.data.name}</h1>
      <p class="lead">{props.data.about}</p>
      <p>
        <b>{price(props.data.price)}</b> for 100 g of {props.data.kind} tea
      </p>
      <p>
        <Link to="/teas">All teas</Link>
      </p>
    </article>
  );
}

export function Offer(props: ViewProps<'/offer', OneTea>) {
  return (
    <>
      <h1>Offer of the day</h1>
      <p class="lead">
        {props.data.name}, today for {price(props.data.price / 2)}.
      </p>
      <p>This page fails every other time, to show what happens then.</p>
    </>
  );
}

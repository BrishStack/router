// A whole app on `@brishstack/router/core`, without a framework and without a build.
import { createRouter, notFound, route, show } from '@brishstack/router/core';

/** An element with what is in it. Texts stay texts, so nothing in the data can become markup. */
function make(name, properties, ...inside) {
  const element = Object.assign(document.createElement(name), properties);
  element.append(...inside);
  return element;
}

async function ask(address, signal) {
  const answer = await fetch(`/api${address}`, { signal });
  if (answer.status === 404) throw notFound();
  if (!answer.ok) throw new Error(`The server said ${answer.status}`);
  return answer.json();
}

// ---- Views. The router hands back whatever `view` is: here a function that gives the elements of a page.

const Home = () => [
  make('h1', {}, 'Out of the train, into the hills'),
  make('p', {}, 'Walks that start and end at the station. No car needed.'),
  make('p', {}, make('a', { href: router.href('/walks') }, 'See all walks')),
];

const Walks = ({ data }) => [
  make('h1', {}, 'All walks'),
  make(
    'ul',
    { className: 'cards' },
    ...data.map((walk) => {
      const link = make('a', { href: router.href('/walks/:id', { params: { id: walk.id } }) }, walk.name);
      return make('li', {}, link, make('span', {}, `${walk.km} km`));
    }),
  ),
];

const Walk = ({ data }) => [
  make('h1', {}, data.name),
  make('p', {}, `${data.km} km, about ${Math.round(data.km / 4)} hours.`),
  make('p', {}, data.about),
  make('p', {}, make('a', { href: router.href('/walks') }, 'All walks')),
];

const Weather = ({ data }) => [
  make('h1', {}, 'Weather'),
  make('p', {}, data.text),
  make('p', {}, 'This page fails every other time, to show what happens then.'),
];

const Loading = () => [make('h1', {}, 'One moment…')];

const Failed = ({ retry }) => [
  make('h1', {}, 'That did not work'),
  make('p', {}, 'The server did not answer. Please try again.'),
  make('button', { type: 'button', onclick: retry }, 'Try again'),
];

const Missing = () => [
  make('h1', {}, 'There is no such page'),
  make('p', {}, 'It is gone, or was never here. ', make('a', { href: router.href('/walks') }, 'See all walks')),
];

const router = createRouter({
  routes: [
    route('/', { view: Home }),
    route('/walks', { view: Walks, load: ({ signal }) => ask('/walks', signal), title: 'All walks' }),
    route('/walks/:id', {
      view: Walk,
      load: ({ params, signal }) => ask(`/walks/${encodeURIComponent(params.id)}`, signal),
      title: (walk) => walk.name,
    }),
    route('/weather', { view: Weather, load: ({ signal }) => ask('/weather', signal), title: 'Weather' }),
  ],
  pending: Loading,
  error: Failed,
  notFound: { view: Missing, title: 'There is no such page' },
});

// ---- Drawing

// The page that is open, now and after each change, with focus, title, scroll and every link of the page.
show(router, document.querySelector('main'));

// The menu is outside of what the router draws.
function menu({ location, status }) {
  document.getElementById('bar').hidden = status !== 'loading';
  for (const link of document.querySelectorAll('nav a'))
    if (link.getAttribute('href') === location.pathname) link.setAttribute('aria-current', 'page');
    else link.removeAttribute('aria-current');
}
router.subscribe(menu);
menu(router.state);

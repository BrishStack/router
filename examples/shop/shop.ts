import { signal } from '@brishstack/js';

export interface Tea {
  id: string;
  name: string;
  kind: 'green' | 'black' | 'herbal';
  price: number;
  about: string;
}
const tea = (id: string, name: string, kind: Tea['kind'], price: number, about: string): Tea => ({
  ...{ id, name, kind, price, about },
});
const teas = [
  tea('sencha', 'Sencha', 'green', 9.5, 'Fresh and a little sweet. Steep for one minute, not hotter than 75 °C.'),
  tea('gunpowder', 'Gunpowder', 'green', 7, 'Leaves rolled into small balls that open in the cup. Good with mint.'),
  tea('genmaicha', 'Genmaicha', 'green', 8, 'Green tea with toasted rice. Warm and nutty, also in the evening.'),
  tea('assam', 'Assam', 'black', 6.5, 'Strong and malty. Made for milk, and for early mornings.'),
  tea('darjeeling', 'Darjeeling', 'black', 11, 'Light and flowery, from the first picking of the year.'),
  tea('earl-grey', 'Earl Grey', 'black', 7.5, 'Black tea with the oil of bergamot, a small green orange.'),
  tea('sylhet', 'Sylhet', 'black', 6, 'From the hills in the north-east of Bangladesh. Round and full.'),
  tea('mint', 'Mint', 'herbal', 5, 'Only mint leaves. Good hot, and good over ice.'),
  tea('camomile', 'Camomile', 'herbal', 5.5, 'Whole flowers, with a taste of honey. No caffeine.'),
  tea('ginger', 'Ginger and lemon', 'herbal', 6, 'Sharp and warming. Let it steep as long as you like.'),
];

/** An answer from a server that takes its time. */
const after = (ms: number, signal: AbortSignal) =>
  new Promise<void>((done, fail) => {
    const timer = setTimeout(done, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      fail(signal.reason);
    });
  });

const PER_PAGE = 4;
export async function findTeas(kind: string, page: number, signal: AbortSignal) {
  await after(150, signal);
  const found = teas.filter((one) => !kind || one.kind === kind);
  return {
    teas: found.slice((page - 1) * PER_PAGE, page * PER_PAGE),
    pages: Math.ceil(found.length / PER_PAGE),
    count: found.length,
  };
}
export async function getTea(id: string, signal: AbortSignal): Promise<Tea | undefined> {
  await after(1500, signal);
  return teas.find((one) => one.id === id);
}
let asked = 0;
/** Fails every other time. */
export async function getOffer(signal: AbortSignal): Promise<Tea> {
  await after(300, signal);
  if (++asked % 2) throw new Error('The till did not answer.');
  return teas[2]!;
}

export const price = (amount: number) =>
  new Intl.NumberFormat('en', { style: 'currency', currency: 'EUR' }).format(amount);

/** Who is signed in. */
export const [person, setPerson] = signal('');
export const [address, setAddress] = signal('12 Station Road');

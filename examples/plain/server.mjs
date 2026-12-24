// Sends the files of the plain sample as they are: `npm run build`, then `npm run sample:plain`.
import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';
import { fileURLToPath } from 'node:url';

const PACKAGE = '/node_modules/@brishstack/router/dist/';
const dist = new URL('../../dist/', import.meta.url);
if (!existsSync(new URL('core/index.js', dist))) {
  console.error('There is no build of the router yet. Run `npm run build` first.');
  process.exit(1);
}
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css' };

const walk = (id, name, km, about) => ({ id, name, km, about });
const walks = [
  walk('river', 'Along the river', 8, 'Flat all the way, with a bench at every bend.'),
  walk('mill', 'The old mill', 6, 'Through the wood to a mill that still turns on Sundays.'),
  walk('ridge', 'The ridge', 14, 'Up early, and then two hours with nothing higher than you.'),
  walk('lake', 'Round the lake', 11, 'Take something to swim in. The far side has the shade.'),
  walk('chapel', 'Three chapels', 9, 'Small roads between small villages, and one good bakery.'),
  walk('gorge', 'The gorge', 7, 'Steps, bridges and spray. Closed when there is ice.'),
  walk('orchard', 'Orchards', 5, 'Best in the last week of April, when all of it is white.'),
  walk('border', 'To the border', 18, 'The long one. The last train back leaves at eight.'),
  walk('tower', 'The watchtower', 10, 'On a clear day you can see the sea from the top.'),
];
let asked = 0;
/** `undefined`: there is no such thing. */
function ask(path) {
  if (path === '/walks') return walks;
  if (path === '/weather') {
    if (++asked % 2) throw new Error('the weather does not answer');
    return { text: 'Dry until the evening, with some wind on the ridge.' };
  }
  return walks.find(({ id }) => path === `/walks/${id}`);
}

const server = createServer(async (request, response) => {
  const send = (code, type, body) =>
    response.writeHead(code, { 'content-type': `${type}; charset=utf-8`, 'cache-control': 'no-store' }).end(body);
  // Programs can send anything here, such as `*` or `http://host/path`.
  if (!request.url.startsWith('/')) return send(400, 'text/plain', 'That is no address.');
  // `new URL` takes every `..` out, so no path leads out of the folders below.
  const { pathname } = new URL(`http://x${request.url}`);
  try {
    if (pathname.startsWith('/api/')) {
      // A server that takes its time.
      await new Promise((done) => setTimeout(done, 200));
      const data = ask(pathname.slice('/api'.length));
      return send(data === undefined ? 404 : 200, 'application/json', JSON.stringify(data ?? null));
    }
    // Every address without a file of its own gets the same page: the router finds the way.
    let file = new URL('index.html', import.meta.url);
    if (pathname.startsWith(PACKAGE)) file = new URL(`./${pathname.slice(PACKAGE.length)}`, dist);
    else if (pathname === '/app.js' || pathname === '/style.css') file = new URL(`.${pathname}`, import.meta.url);
    send(200, TYPES[extname(fileURLToPath(file))] ?? 'application/json', await readFile(file));
  } catch (error) {
    // Only what reads the files gives a code.
    if (error.code) return send(404, 'text/plain', 'There is no such file.');
    console.error(error);
    send(500, 'text/plain', 'Something went wrong.');
  }
});

// Only this computer: it is a sample.
server.listen(Number(process.env.PORT ?? 5174), 'localhost', () => {
  console.log(`The walks are open: http://localhost:${server.address().port}/`);
});

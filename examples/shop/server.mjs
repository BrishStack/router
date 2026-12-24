// The shop on a server, without a framework: `npm run sample`. Vite compiles the files as they are asked for, which
// is for development; a real server sends the files of a build.
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { fileURLToPath } from 'node:url';
import { createServer as createVite } from 'vite';

const file = (name) => fileURLToPath(new URL(name, import.meta.url));

const server = createServer((request, response) => {
  // Programs can send anything here, such as `*` or `http://host/path`.
  if (!request.url.startsWith('/')) return void response.writeHead(400).end();
  // Files first: scripts and styles. What is left is a page, or the shop's API.
  vite.middlewares(request, response, () => void answer(request, response));
});
const vite = await createVite({
  configFile: file('./vite.config.ts'),
  appType: 'custom',
  server: { middlewareMode: true, hmr: { server } },
});

async function answer(request, response) {
  const gone = new AbortController();
  // Nobody waits any more: what is still loading may stop.
  response.on('close', () => gone.abort());
  try {
    const { ask, draw } = await vite.ssrLoadModule('/entry-server.tsx');
    if (request.url.startsWith('/api/')) {
      const data = await ask(request.url.slice('/api'.length), gone.signal);
      response.writeHead(data === undefined ? 404 : 200, { 'content-type': 'application/json' });
      response.end(JSON.stringify(data ?? null));
      return;
    }
    const page = await draw(request.url, gone.signal);
    if (page.location !== undefined) {
      response.writeHead(302, { location: page.location }).end();
      return;
    }
    const data = `<script type="application/json" id="data">${page.data}</script>`;
    const parts = { title: page.title, app: page.html, data };
    const template = await vite.transformIndexHtml('/', await readFile(file('./index.html'), 'utf8'));
    response.writeHead(page.code, { 'content-type': 'text/html; charset=utf-8' });
    // In one go, so that nothing in one part is taken for the place of another.
    response.end(template.replace(/<!--(title|app|data)-->/g, (_, name) => parts[name]));
  } catch (error) {
    if (gone.signal.aborted) return;
    // For the people who run the shop, and not for the page: it can hold secrets.
    console.error(error);
    response.writeHead(500, { 'content-type': 'text/plain' }).end('Something went wrong.');
  }
}

// Only this computer: it is a sample.
server.listen(Number(process.env.PORT ?? 5173), 'localhost', () => {
  console.log(`The shop is open: http://localhost:${server.address().port}/`);
});

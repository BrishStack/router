#!/usr/bin/env node
// Both samples in real browsers. The shop: what its server sends with JavaScript off, and that a browser takes the
// page over without asking for the same data again. The plain page: that it works from the build as it is. Each page
// of both with axe, light and dark, and the shop from start to end with only the keyboard.
//
//   npm run build && npm run check:sample   all three browsers, one after another
//   npm run check:sample -- chromium   one of them
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import axe from 'axe-core';
import { chromium, firefox, webkit } from 'playwright';

const servers = [];
/** Starts the server of a sample. Its address. */
async function serve(sample) {
  const server = spawn(
    process.execPath,
    [fileURLToPath(new URL(`../examples/${sample}/server.mjs`, import.meta.url))],
    {
      env: { ...process.env, PORT: '0' },
      stdio: ['ignore', 'pipe', 'inherit'],
    },
  );
  servers.push(server);
  const stopped = once(server, 'exit').then(() => Promise.reject(new Error(`the server of ${sample} stopped`)));
  stopped.catch(() => {});
  let url;
  while (!url) url = /http:\S+\d/.exec((await Promise.race([once(server.stdout, 'data'), stopped]))[0])?.[0];
  return url;
}

/** Runs axe on what shows, once its `<h1>` is the one that is wanted. */
async function accessible(page, heading, where) {
  await page.waitForSelector(`main h1:text-is("${heading}")`);
  await page.evaluate(axe.source);
  const { violations } = await page.evaluate(() => axe.run());
  const found = violations.map(({ id, nodes }) => `${id}: ${nodes.map(({ html }) => html).join(' ')}`);
  assert.deepEqual(found, [], where);
}
/** The page in light and in dark. */
const themes = async (browser, url, check) => {
  for (const colorScheme of ['light', 'dark']) {
    const context = await browser.newContext({ baseURL: url, colorScheme });
    await check(await context.newPage(), colorScheme);
    await context.close();
  }
};
/** The keyboard, and nothing else. */
const keys = (page, browserName) => {
  // Safari on a Mac steps over links without Alt.
  const tab = browserName === 'webkit' && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab';
  const focused = () =>
    page.evaluate(() => {
      const element = document.activeElement;
      return (element.labels?.[0] ?? element).textContent.trim();
    });
  return {
    focused,
    press: (key) => page.keyboard.press(key),
    type: (text) => page.keyboard.type(text),
    /** Goes on, or back, until this has the focus, and sees that the focus shows. */
    async to(name, back = false) {
      const passed = [];
      while ((await focused()) !== name) {
        assert.ok(passed.length < 40, `the keyboard does not get to "${name}", only to ${passed.join(', ')}`);
        await page.keyboard.press(back ? `Shift+${tab}` : tab);
        passed.push(await focused());
      }
      assert.notEqual(await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle), 'none', name);
    },
    /** The page is there, and its heading has the focus. */
    async at(heading) {
      await page.waitForFunction(
        (text) => document.activeElement.matches('h1') && document.activeElement.textContent === text,
        heading,
      );
    },
  };
};

const shop = {
  async 'with JavaScript off the whole page is there'({ browser, url }) {
    const context = await browser.newContext({ javaScriptEnabled: false, baseURL: url });
    const page = await context.newPage();
    const open = async (address) => {
      const answer = await page.goto(address);
      return [answer.status(), await page.title(), await page.locator('main h1').textContent()];
    };
    assert.deepEqual(await open('/teas?kind=green'), [200, 'Teas · Leaf & Pot', 'Teas']);
    assert.equal(await page.locator('.cards li').count(), 3);
    assert.equal(await page.locator('#kind').inputValue(), 'green');
    await page.click('text=Sencha');
    assert.equal(await page.locator('main h1').textContent(), 'Sencha');
    assert.deepEqual(await open('/about'), [200, 'About us · Leaf & Pot', 'About us']);
    assert.deepEqual(await open('/teas/coffee'), [404, 'Not found · Leaf & Pot', 'We do not have that']);
    assert.deepEqual(await open('/no/such/page'), [404, 'Not found · Leaf & Pot', 'We do not have that']);
    assert.deepEqual(await open('/account'), [200, 'Sign in · Leaf & Pot', 'Sign in']);
    assert.equal(page.url(), `${url}/sign-in?next=%2Faccount`);
    // Without the script too, the form keeps where to go next.
    await page.fill('#name', 'Mina');
    await page.click('main button');
    assert.equal(new URL(page.url()).searchParams.get('next'), '/account');
    // No address at all: the frame is not there, and still the page has its one `<main>`.
    assert.deepEqual(await open('/%zz'), [404, 'Not found · Leaf & Pot', 'We do not have that']);
    assert.equal(await page.locator('main').count(), 1);
    await context.close();
  },
  async 'a redirect is a redirect, and the title is escaped'({ url }) {
    const answer = await fetch(`${url}/account/address`, { redirect: 'manual' });
    assert.deepEqual([answer.status, answer.headers.get('location')], [302, '/sign-in?next=%2Faccount%2Faddress']);
    assert.match(await (await fetch(`${url}/teas`)).text(), /<title>Teas · Leaf &amp; Pot<\/title>/);
    assert.equal((await fetch(`${url}/api/teas/coffee`)).status, 404);
    assert.equal((await fetch(`${url}/%zz`)).status, 404);
  },
  async 'what is no address is a 400, and the server stays'({ url }) {
    for (const path of ['*', 'http://host/path']) {
      const [answer] = await once(request({ port: new URL(url).port, path }).end(), 'response');
      answer.resume();
      assert.equal(answer.statusCode, 400);
    }
    assert.equal((await fetch(url)).status, 200);
  },
  async 'the browser takes it over, and asks for nothing again'({ page, asked }) {
    let go;
    const held = new Promise((done) => (go = done));
    await page.route('**/main.tsx', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/teas', { waitUntil: 'commit' });
    await page.waitForSelector('footer');
    // What people see and hear, without the marks for `hydrate`.
    const shown = () =>
      page.evaluate(() => document.querySelector('#app').innerHTML.replace(/ data-h[kt](="\d*")?|<!--.*?-->/g, ''));
    const before = await shown();
    await page.evaluate(() => {
      for (const element of document.querySelectorAll('#app *')) element.server = true;
      document.querySelector('header a').focus();
    });
    go();
    await page.waitForSelector('#app:not(:has([data-hk]))');
    await page.waitForTimeout(500);
    assert.equal(await shown(), before);
    const kept = await page.evaluate(() => [
      [...document.querySelectorAll('#app *')].every((element) => element.server),
      document.activeElement === document.querySelector('header a'),
      document.querySelector('[role=status]:not(#app *)').textContent,
    ]);
    assert.deepEqual([kept, asked], [[true, true, ''], []]);
    await page.evaluate(axe.source);
    const { violations } = await page.evaluate(() => axe.run());
    assert.deepEqual(
      violations.map(({ id }) => id),
      [],
    );
    // From here on it is an app: one request for each page, and none for the document.
    await page.click('.cards a >> text=Gunpowder');
    await page.waitForSelector('h1:text("Gunpowder")');
    assert.deepEqual(asked, ['/api/teas/gunpowder']);
    assert.equal(await page.evaluate(() => document.querySelector('header').server), true);
  },
  async 'a choice made before the script came stays, and the page follows it'({ page, asked }) {
    let go;
    const held = new Promise((done) => (go = done));
    await page.route('**/main.tsx', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/teas', { waitUntil: 'commit' });
    await page.selectOption('#kind', 'green');
    await page.evaluate(() => {
      document.querySelector('#kind').server = true;
    });
    go();
    await page.waitForSelector('[role=status] >> text=3 teas');
    assert.equal(await page.inputValue('#kind'), 'green');
    assert.equal(await page.evaluate(() => document.querySelector('#kind').server), true);
    assert.equal(new URL(page.url()).search, '?kind=green');
    assert.deepEqual(asked, ['/api/teas']);
  },
  async 'Back from another site: the choice, the address and the list agree'({ page }) {
    await page.context().route('https://other.example/', (route) => route.fulfill({ body: 'Another site' }));
    let late = false;
    await page.route('**/main.tsx', async (route) => {
      if (late) await new Promise((done) => setTimeout(done, 500));
      await route.continue().catch(() => {});
    });
    const drawn = () => page.waitForSelector('#app:has(footer):not(:has([data-hk]))');
    const twoBack = async () => {
      await page.goto('https://other.example/');
      await page.evaluate(() => history.go(-2));
      await page.waitForURL(/\/teas/);
      await drawn();
      // A browser may fill in what it remembers after the script has run.
      await page.waitForTimeout(700);
      return page.evaluate(() => [
        location.pathname + location.search,
        document.querySelector('#kind').value,
        document.querySelector('main [role=status]').textContent,
      ]);
    };
    for (late of [false, true]) {
      await page.goto('/teas?kind=green');
      await drawn();
      await page.click('header >> text=Teas');
      await page.waitForSelector('text=10 teas');
      assert.deepEqual(await twoBack(), ['/teas?kind=green', 'green', '3 teas']);
      await page.goto('/teas');
      await drawn();
      await page.selectOption('#kind', 'black');
      await page.waitForSelector('text=4 teas');
      assert.deepEqual(await twoBack(), ['/teas', '', '10 teas']);
    }
  },
  async 'what was typed before the script came stays'({ page }) {
    let go;
    const held = new Promise((done) => (go = done));
    await page.route('**/main.tsx', async (route) => {
      await held;
      await route.continue();
    });
    await page.goto('/sign-in?next=/account', { waitUntil: 'commit' });
    await page.fill('#name', 'Mina');
    go();
    await page.waitForSelector('#app:not(:has([data-hk]))');
    assert.equal(await page.inputValue('#name'), 'Mina');
    await page.click('main button');
    await page.waitForSelector('text=Hello Mina');
  },
  async 'what failed on the server loads again in the browser'({ page, asked, url }) {
    // It fails every other time: the next one is to fail.
    while ((await fetch(`${url}/offer`)).status !== 200);
    const answer = await page.goto('/offer');
    assert.equal(answer.status(), 500);
    assert.doesNotMatch(await answer.text(), /till/);
    await page.waitForSelector('h1:text("Offer of the day")');
    assert.deepEqual(asked, ['/api/offer']);
  },
  async 'every page passes axe, light and dark'({ browser, url }) {
    await themes(browser, url, async (page, theme) => {
      const open = async (address, heading) => {
        await page.goto(address);
        await page.waitForSelector('#app:not(:has([data-hk]))');
        await accessible(page, heading, `${address}, ${theme}`);
      };
      await open('/', 'Tea, and little else');
      await open('/teas', 'Teas');
      await open('/teas?page=9', 'Teas');
      await open('/teas/sencha', 'Sencha');
      await open('/about', 'About us');
      for (const address of ['/teas/coffee', '/no/such/page', '/%zz']) await open(address, 'We do not have that');
      // It fails every other time: once on the server and in the browser, and then not.
      while ((await fetch(`${url}/offer`)).status !== 200);
      await page.route('/api/offer', (route) => route.fulfill({ status: 500 }));
      await open('/offer', 'That did not work');
      await open('/offer', 'Offer of the day');
      let go;
      const held = new Promise((done) => (go = done));
      await page.route('/api/teas?*', async (route) => {
        await held;
        await route.continue();
      });
      await page.click('header >> text=Teas');
      await accessible(page, 'One moment…', `waiting, ${theme}`);
      go();
      await accessible(page, 'Teas', `/teas after waiting, ${theme}`);
      await open('/account', 'Sign in');
      await page.fill('#name', 'Mina');
      await page.click('main button');
      await accessible(page, 'Your orders', `/account, ${theme}`);
      await page.click('text=Address');
      await accessible(page, 'Your address', `/account/address, ${theme}`);
    });
  },
  async 'from start to end with only the keyboard'({ page, browser }) {
    const { to, at, press, type, focused } = keys(page, browser.browserType().name());
    const asks = [];
    page.on('dialog', (dialog) => {
      asks.push(dialog.message());
      void dialog.dismiss();
    });
    await page.goto('/');
    await page.waitForSelector('#app:not(:has([data-hk]))');
    await to('Skip to the page');
    await press('Enter');
    await to('See all teas');
    await press('Enter');
    await at('Teas');
    // The filter: the list changes, and the focus stays.
    await to('Kind');
    await type('Gr');
    await page.waitForSelector('[role=status] >> text=3 teas');
    assert.equal(await focused(), 'Kind');
    await to('Sencha');
    await press('Enter');
    await at('Sencha');
    await to('Account', true);
    await press('Enter');
    await at('Sign in');
    await to('Your name');
    await type('Mina');
    await press('Enter');
    await at('Your orders');
    await to('Address', true);
    await press('Enter');
    await at('Your address');
    await to('Street and number');
    await type('3 ');
    const typed = await page.inputValue('#street');
    // Leaving asks. After "no" the text is there, and the focus is where it was.
    await to('Orders', true);
    await press('Enter');
    await page.waitForFunction(() => document.activeElement.textContent === 'Orders');
    assert.deepEqual([asks, await page.inputValue('#street')], [['Leave without saving the address?'], typed]);
    await to('Save');
    await press('Enter');
    await page.waitForSelector('text=Saved.');
    await to('Sign out', true);
    await press('Space');
    await at('Tea, and little else');
    assert.equal(asks.length, 1);
  },
};

const plain = {
  async 'links, data, title, focus and scroll, without loading the document again'({ page }) {
    const now = () =>
      page.evaluate(() => [
        location.pathname,
        document.title,
        document.activeElement.textContent,
        document.querySelector('nav [aria-current]')?.textContent,
        window.scrollY,
      ]);
    const first = 'Walks from the station';
    // Too low for all of it.
    await page.setViewportSize({ width: 400, height: 400 });
    await page.goto('/');
    await page.evaluate(() => {
      window.same = true;
    });
    await page.click('main a');
    await page.waitForSelector('.cards');
    assert.deepEqual(await now(), ['/walks', 'All walks', 'All walks', 'All walks', 0]);
    await page.locator('text=The watchtower').scrollIntoViewIfNeeded();
    const left = await page.evaluate(() => window.scrollY);
    assert.ok(left > 0);
    await page.click('text=The watchtower');
    await page.waitForSelector('h1:text("The watchtower")');
    assert.deepEqual(await now(), ['/walks/tower', 'The watchtower', 'The watchtower', undefined, 0]);
    await page.goBack();
    await page.waitForSelector('.cards');
    await page.waitForFunction((y) => window.scrollY === y, left);
    await page.goBack();
    await page.waitForSelector('h1:text("Out of the train")');
    assert.deepEqual(await now(), ['/', first, 'Out of the train, into the hills', first, 0]);
    assert.equal(await page.evaluate(() => window.same), true);
  },
  async 'a failed load can be tried again, and says so'({ page }) {
    await page.route('/api/weather', (route) => route.fulfill({ status: 500 }), { times: 1 });
    await page.goto('/');
    await page.click('text=Weather');
    await page.waitForSelector('h1:text("That did not work")');
    // The next one must be one that works.
    while ((await page.request.get('/api/weather')).status() === 200);
    await page.click('main button');
    await page.waitForSelector('h1:text("Weather")');
    const focus = () => page.evaluate(() => document.activeElement.textContent);
    const said = (await page.textContent('[role=status]')).trim();
    assert.deepEqual([await focus(), said], ['Weather', 'Weather']);
  },
  async 'only the last of many clicks counts'({ page, asked }) {
    await page.goto('/');
    await page.evaluate(() => {
      for (const link of document.querySelectorAll('nav a')) link.click();
      document.querySelector('nav a[href="/walks"]').click();
    });
    await page.waitForSelector('.cards');
    await page.waitForTimeout(500);
    assert.deepEqual([new URL(page.url()).pathname, await page.title()], ['/walks', 'All walks']);
    assert.equal(asked.at(-1), '/api/walks');
  },
  async 'every page passes axe, light and dark'({ browser, url }) {
    await themes(browser, url, async (page, theme) => {
      const open = async (address, heading) => {
        await page.goto(address);
        await accessible(page, heading, `${address}, ${theme}`);
      };
      await open('/', 'Out of the train, into the hills');
      await open('/walks', 'All walks');
      await open('/walks/ridge', 'The ridge');
      for (const address of ['/walks/none', '/no/such/page', '/%zz']) await open(address, 'There is no such page');
      await page.route('/api/weather', (route) => route.fulfill({ status: 500 }), { times: 1 });
      await open('/weather', 'That did not work');
      await page.route('/api/weather', (route) => route.fulfill({ json: { text: 'Dry.' } }));
      await open('/weather', 'Weather');
      await page.route('/api/walks', () => {});
      await open('/walks', 'One moment…');
    });
  },
  async 'its server sends no file from outside'({ url }) {
    const { port } = new URL(url);
    const folder = '/node_modules/@brishstack/router/dist';
    for (const path of [
      `${folder}/../package.json`,
      `${folder}/..%2fpackage.json`,
      '/../../package.json',
      '/server.mjs',
    ]) {
      const [answer] = await once(request({ port, path }).end(), 'response');
      let body = '';
      for await (const chunk of answer) body += chunk;
      assert.doesNotMatch(body, /devDependencies|createServer/, path);
    }
  },
};

try {
  const samples = [
    ['shop', await serve('shop'), shop],
    ['plain', await serve('plain'), plain],
  ];
  const wanted = process.argv.slice(2);
  const known = [chromium, firefox, webkit].map((type) => type.name());
  for (const name of wanted) assert(known.includes(name), `there is no browser "${name}", only ${known.join(', ')}`);
  for (const type of [chromium, firefox, webkit]) {
    const name = type.name();
    if (wanted.length && !wanted.includes(name)) continue;
    const browser = await type.launch();
    const all = samples.flatMap(([sample, url, checks]) =>
      Object.entries(checks).map(([label, check]) => [`${sample}: ${label}`, url, check]),
    );
    for (const [label, url, check] of all) {
      const context = await browser.newContext({ baseURL: url });
      const page = await context.newPage();
      const asked = [];
      const errors = [];
      page.on('request', (request) => {
        const { pathname } = new URL(request.url());
        if (pathname.startsWith('/api/')) asked.push(pathname);
      });
      page.on('pageerror', (error) => errors.push(String(error)));
      try {
        await check({ browser, page, asked, url });
        assert.deepEqual(errors, []);
        console.log(`PASS  ${name}: ${label}`);
      } catch (error) {
        process.exitCode = 1;
        console.log(`FAIL  ${name}: ${label}\n${error.message}`);
      }
      await context.close();
    }
    await browser.close();
  }
} finally {
  for (const server of servers) server.kill();
}

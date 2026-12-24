#!/usr/bin/env node
// The sample shop in real browsers: what its server sends with JavaScript off, and that a browser takes the
// page over without asking for the same data again.
//
//   npm run check:sample               all three browsers, one after another
//   npm run check:sample -- chromium   one of them
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { request } from 'node:http';
import { fileURLToPath } from 'node:url';
import axe from 'axe-core';
import { chromium, firefox, webkit } from 'playwright';

const server = spawn(process.execPath, [fileURLToPath(new URL('../examples/shop/server.mjs', import.meta.url))], {
  env: { ...process.env, PORT: '0' },
  stdio: ['ignore', 'pipe', 'inherit'],
});
const stopped = once(server, 'exit').then(() => Promise.reject(new Error('the sample server stopped')));
stopped.catch(() => {});

const checks = {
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
};

try {
  let url;
  while (!url) url = /http:\S+\d/.exec((await Promise.race([once(server.stdout, 'data'), stopped]))[0])?.[0];
  const wanted = process.argv.slice(2);
  for (const type of [chromium, firefox, webkit]) {
    const name = type.name();
    if (wanted.length && !wanted.includes(name)) continue;
    const browser = await type.launch();
    for (const [label, check] of Object.entries(checks)) {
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
  server.kill();
}

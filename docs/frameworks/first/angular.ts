// The first app of the guide, and of the home page of the site. `npm run test:browser` runs it.
import { Component, input } from '@angular/core';
import { Link, Outlet, Route, Router } from '@brishstack/router/angular';

// Around every page. The page that is open stands where <bs-outlet /> is.
@Component({
  selector: 'app-layout',
  imports: [Link, Outlet],
  template: `
    <nav>
      <a bsLink="/">Home</a>
      <a bsLink="/teas/:id" [params]="{ id: 'assam' }">Assam</a>
    </nav>
    <bs-outlet />
  `,
})
export class Layout {}

@Component({ selector: 'app-home', template: '<h1>Tea, sorted</h1>' })
export class Home {}

@Component({ selector: 'app-tea', template: '<h1>A cup of {{ params().id }}</h1>' })
export class TeaPage {
  params = input.required<{ id: string }>();
}

@Component({
  selector: 'app-root',
  imports: [Route, Router],
  template: `
    <bs-router>
      <bs-route path="/" [view]="layout">
        <bs-route path="/" [view]="home" title="Home" />
        <bs-route path="/teas/:id" [view]="teaPage" title="A tea" />
      </bs-route>
    </bs-router>
  `,
})
export class App {
  layout = Layout;
  home = Home;
  teaPage = TeaPage;
}

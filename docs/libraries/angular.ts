// The app of docs/angular.md. `npm run test:browser` runs it.
import { Component, input } from '@angular/core';
import { injectRouter, Link, Outlet, Route, Router } from '@brishstack/router/angular';
import { getTea, type Tea } from './tea.js';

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

@Component({
  selector: 'app-tea',
  template: `
    <h1>{{ data().name }}</h1>
    <p>From {{ data().origin }}</p>
  `,
})
export class TeaPage {
  data = input.required<Tea>();
}

@Component({
  selector: 'app-failed',
  template: `
    <h1>That did not work</h1>
    <button type="button" (click)="router.reload()">Try again</button>
  `,
})
export class Failed {
  router = injectRouter();
}

@Component({
  selector: 'app-root',
  imports: [Route, Router],
  template: `
    <bs-router [error]="failed" [notFound]="{ view: 'There is no such page' }">
      <bs-route path="/" [view]="layout">
        <bs-route path="/" [view]="home" title="Home" />
        <bs-route path="/teas/:id" [load]="loadTea" [title]="teaTitle" [view]="teaPage" />
      </bs-route>
    </bs-router>
  `,
})
export class App {
  layout = Layout;
  home = Home;
  teaPage = TeaPage;
  failed = Failed;

  loadTea = ({ params, signal }: { params: { id: string }; signal: AbortSignal }) => getTea(params.id, signal);
  teaTitle = (tea: Tea) => tea.name;
}

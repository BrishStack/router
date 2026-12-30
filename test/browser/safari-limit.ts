// Safari allows 100 changes of the address in 10 seconds, and counts those of all test files together: they share one
// page. So a test begins only when enough of them are left.
import { beforeEach } from 'vitest';

if (/^((?!chrome).)*safari/i.test(navigator.userAgent)) {
  const page = window.top as Window & { changes?: number[] };
  page.changes ??= [];
  for (const name of ['pushState', 'replaceState'] as const) {
    const change = history[name];
    history[name] = function (this: History, ...rest) {
      page.changes?.push(Date.now());
      return change.apply(this, rest);
    };
  }
  beforeEach(async () => {
    const recent = () => (page.changes = page.changes?.filter((at) => at > Date.now() - 10_500) ?? []).length;
    while (recent() > 50) await new Promise((done) => setTimeout(done, 200));
  }, 15_000);
}

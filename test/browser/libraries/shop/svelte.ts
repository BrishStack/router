// The shop in Svelte. Its views are in the folder `svelte`.
import { type Component, hydrate, mount, unmount } from 'svelte';
import { RouterView } from '../../../../src/libraries/svelte/index.js';
import type { Framework } from './shop.js';
import Drawing from './svelte/Drawing.svelte';
import Failed from './svelte/Failed.svelte';
import Form from './svelte/Form.svelte';
import Good from './svelte/Good.svelte';
import Home from './svelte/Home.svelte';
import Missing from './svelte/Missing.svelte';
import { now } from './svelte/now.js';
import Pending from './svelte/Pending.svelte';
import Shell from './svelte/Shell.svelte';
import Slow from './svelte/Slow.svelte';
import Tea from './svelte/Tea.svelte';
import Tree from './svelte/Tree.svelte';

function show(target: HTMLElement, component: Component<never>, props: object) {
  const made = mount(component as Component<object>, { target, props });
  return () => void unmount(made);
}

export const svelte: Framework = {
  views(control) {
    now.control = control;
    return { Shell, Pending, Failed, Home, Tea, Slow, Good, Drawing, Form, Missing };
  },
  mount: (host, router) => show(host, RouterView as Component<never>, { router }),
  hydrate(host, router) {
    const made = hydrate(RouterView, { target: host, props: { router }, recover: false });
    return () => void unmount(made);
  },
  tree: (host, _, load) => show(host, Tree as Component<never>, { load }),
};

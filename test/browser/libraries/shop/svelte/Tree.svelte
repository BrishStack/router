<script lang="ts">
import type { Component } from 'svelte';
import { memory, Route, Router } from '../../../../../src/libraries/svelte/index.js';
import FormPage from './FormPage.svelte';
import Home from './Home.svelte';
import Shell from './Shell.svelte';
import Tea from './Tea.svelte';

const { load }: { load: (context: { params: { id: string } }) => Promise<{ name: string }> } = $props();
const history = memory('/teas/mint');
const isAdmin = false;
</script>

<Router {history}>
  <Route path="/" view={Shell}>
    <Route path="/" view={Home} />
    <Route path="/teas/:id" search={() => ({ page: 1 })} {load} view={Tea} />
    {#if isAdmin}<Route path="/admin" view="admin" />{/if}
    {#each ['form', 'slow'] as name (name)}
      <Route path={`/${name}`} view={FormPage as Component} />
    {/each}
  </Route>
</Router>

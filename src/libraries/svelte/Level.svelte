<script lang="ts">
import type { Component } from 'svelte';
import type { Match } from '../../core/index.js';
import Again from './Again.svelte';
import Outlet from './Outlet.svelte';
import { getPlace, setPlace } from './place.js';

const props: { match: Match } = $props();
const { router, at } = getPlace();
setPlace({ router, at: at + 1 });
// svelte-ignore state_referenced_locally
const { path, status } = props.match;
// svelte-ignore state_referenced_locally
let last = props.match;
// A view on its way out never sees the values of the next one.
const match = $derived.by(() => {
  const now = props.match;
  return now?.path === path && now.status === status ? (last = now) : last;
});
const isComponent = (view: unknown): view is Component<Record<string, unknown>> => typeof view === 'function';
</script>

{#snippet draw(View: unknown, error: unknown)}
  {#if isComponent(View)}
    <View data={match.data} params={match.params} search={match.search} {error} retry={() => router.reload()} />
  {:else}{View ?? ''}{/if}
{/snippet}

{#snippet page()}
  {#if match.view === undefined}<Outlet />{:else}{@render draw(match.view, match.error)}{/if}
{/snippet}

{#if match.errorView === undefined}
  {@render page()}
{:else}
  <svelte:boundary>
    {@render page()}
    {#snippet failed(error, reset)}
      <Again {match} {reset} />
      {@render draw(match.errorView, error)}
    {/snippet}
  </svelte:boundary>
{/if}

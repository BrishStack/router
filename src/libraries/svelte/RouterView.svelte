<script lang="ts">
import { onDestroy, onMount, tick } from 'svelte';
import { afterMove as afterMoves } from '../../core/index.js';
import type { RouterViewProps } from './index.js';
import Outlet from './Outlet.svelte';
import { type Live, setPlace } from './place.js';

const props: RouterViewProps = $props();
// Read once: another router is another app.
// svelte-ignore state_referenced_locally
const { router, afterMove } = props;
let now = $state.raw(router.state);
onDestroy(router.subscribe((next) => (now = next)));
// After the line above: Svelte draws a moment after it hears the news, and an `error` view one more after that.
onMount(() => (afterMove === false ? undefined : afterMoves(router, afterMove, (settle) => void tick().then(settle))));
const live = {
  ...router,
  get state() {
    return now;
  },
} as unknown as Live;
setPlace({ router: live, at: 0 });
</script>

<Outlet />

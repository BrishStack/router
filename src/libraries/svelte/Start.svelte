<script lang="ts">
import { onDestroy } from 'svelte';
import { createRouter } from '../../core/index.js';
import type { RouterProps } from './index.js';
import { type Live, routesOf, setTold, type Told } from './place.js';
import RouterView from './RouterView.svelte';

const props: { told: Told[]; options: object; afterMove: RouterProps['afterMove'] } = $props();
// svelte-ignore state_referenced_locally
const router = createRouter({ ...props.options, routes: routesOf(props.told) }) as unknown as Live;
onDestroy(router.stop);
setTold(undefined);
</script>

<RouterView {router} afterMove={props.afterMove} />

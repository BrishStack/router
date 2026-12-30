<script lang="ts">
import { onDestroy } from 'svelte';
import { useRouter } from '../../../../../src/libraries/svelte/index.js';
import { now } from './now.js';

const { control } = now;
let text = $state('');
onDestroy(
  useRouter().block(
    () => text !== '',
    (to) => {
      control.asked.push(to.pathname);
      return control.leave;
    },
  ),
);
</script>

<div>
  <h1>Form</h1>
  <label>Address <input id="address" bind:value={text} /></label>
</div>

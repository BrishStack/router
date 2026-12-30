<script lang="ts">
import { now } from './now.js';

if (now.control.cannotDraw) throw new Error('cannot draw');
</script>

<h1>Drawn</h1>

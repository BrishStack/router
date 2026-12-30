<script lang="ts">
import { Link, Outlet, useRouter } from '../../../../../src/libraries/svelte/index.js';

const router = useRouter();
let note = $state('');
</script>

<div>
  <nav aria-label="Pages">
    <Link to="/">Home</Link>
    <Link to="/teas/:id" params={{ id: 'mint' }}>Mint</Link>
    <Link to="/teas/:id" params={{ id: 'assam' }} search={{ page: 2 }} class="assam">Assam</Link>
    <Link to="/form">Form</Link>
    <Link to="/slow" onclick={(event) => event.preventDefault()}>Stopped</Link>
  </nav>
  <header>
    <label>Note <input bind:value={note} /></label>
    <p id="status">{router.state.status}</p>
  </header>
  <main><Outlet /></main>
</div>

<script lang="ts">
import { Link, Outlet } from '@brishstack/router/svelte';
</script>

<nav>
  <Link to="/">Home</Link>
  <Link to="/teas/:id" params={{ id: 'assam' }}>Assam</Link>
</nav>
<Outlet />

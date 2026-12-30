<script lang="ts">
import { Link, Outlet, useRouter } from '@brishstack/router/svelte';

const router = useRouter();
</script>

<nav>
  <Link to="/">Home</Link>
  <Link to="/teas/:id" params={{ id: 'assam' }}>Assam</Link>
</nav>
<main aria-busy={router.state.status === 'loading'}>
  <Outlet />
</main>

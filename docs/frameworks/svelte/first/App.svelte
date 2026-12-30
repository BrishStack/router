<script lang="ts">
import { Route, Router } from '@brishstack/router/svelte';
import Home from './Home.svelte';
import Layout from './Layout.svelte';
import TeaPage from './TeaPage.svelte';
</script>

<Router>
  <Route path="/" view={Layout}>
    <Route path="/" view={Home} title="Home" />
    <Route path="/teas/:id" view={TeaPage} title="A tea" />
  </Route>
</Router>

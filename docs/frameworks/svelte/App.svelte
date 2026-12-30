<script lang="ts">
import { Route, Router } from '@brishstack/router/svelte';
import { getTea } from '../tea.js';
import Failed from './Failed.svelte';
import Home from './Home.svelte';
import Shell from './Shell.svelte';
import TeaPage from './TeaPage.svelte';
</script>

<Router error={Failed} notFound={{ view: 'There is no such page' }}>
  <Route path="/" view={Shell}>
    <Route path="/" view={Home} title="Home" />
    <Route
      path="/teas/:id"
      load={({ params, signal }) => getTea(params.id, signal)}
      title={(tea) => tea.name}
      view={TeaPage}
    />
  </Route>
</Router>

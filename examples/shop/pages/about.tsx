// Comes in a file of its own, the first time someone needs it.
export const title = 'About us · Leaf & Pot';

export const view = () => (
  <>
    <h1>About us</h1>
    <p class="lead">Two people, one kettle, and a small shop by the station.</p>
    <nav aria-label="On this page">
      <a href="#open">When we are open</a> · <a href="#find">Where to find us</a>
    </nav>
    <h2>How it began</h2>
    <p>With a box of Sylhet that a neighbour brought home, and too many people who wanted to try it.</p>
    <p>We buy small amounts, taste each one, and stop selling what we would not drink.</p>
    <div class="photo" role="img" aria-label="A green pot on a table" />
    <h2 id="open">When we are open</h2>
    <p>Tuesday to Saturday, from ten to six.</p>
    <div class="photo" role="img" aria-label="Shelves with tins of tea" />
    <h2 id="find">Where to find us</h2>
    <p>12 Station Road, next to the baker.</p>
  </>
);

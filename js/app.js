// Hash router: Table, Advisor and Stats live on one page, so switching tabs never reloads the game.
(() => {
  const TITLES = { table: 'Shoe 21 — Blackjack Table', advisor: 'Shoe 21 — Best Move Advisor', stats: 'Shoe 21 — Stats' };
  let current = null;

  function route() {
    const [name, query] = location.hash.slice(1).split('?');
    const view = TITLES[name] ? name : 'table';
    document.querySelectorAll('[data-view]').forEach((m) => (m.hidden = m.dataset.view !== view));
    document.querySelectorAll('[data-nav]').forEach((a) => a.classList.toggle('on', a.dataset.nav === view));
    document.title = TITLES[view];
    if (view === 'advisor' && query) Advisor.load(new URLSearchParams(query));
    if (view !== current) {
      const main = document.querySelector(`[data-view="${view}"]`);
      main.classList.remove('enter');
      void main.offsetWidth;
      main.classList.add('enter');
      window.scrollTo(0, 0);
    }
    current = view;
  }
  window.addEventListener('hashchange', route);
  route();
})();

(() => {
  'use strict';

  const catalog = window.glamCatalog;
  const grid = document.querySelector('#collections .collection-grid');
  if (!grid) return;
  const cards = [...grid.querySelectorAll('.collection-card')].map(card => ({
    id: card.dataset.filter, card
  }));
  let data;
  let failed = false;

  function render() {
    if (!data) {
      catalog.message(grid, failed ? 'unavailable' : 'loading');
      return;
    }
    grid.replaceChildren();
    const directory = new Map(data.categories.map(category => [category.id, category]));
    for (const { id, card, state } of catalog.order(cards, data.products, directory)) {
      card.dataset.stock = state;
      const heading = card.querySelector('h3');
      heading.textContent = catalog.label(id, heading.textContent);
      const status = card.querySelector('small');
      status.hidden = state !== 'sold';
      status.textContent = state === 'sold' ? catalog.t('sold') : '';
      if (state !== 'empty') grid.append(card);
    }
  }

  new MutationObserver(render).observe(document.documentElement, { attributes: true, attributeFilter: ['lang'] });
  render();
  catalog.load().then(result => {
    data = result;
    render();
  }).catch(() => {
    failed = true;
    render();
  });
})();

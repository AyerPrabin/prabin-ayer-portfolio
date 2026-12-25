(() => {
  const filters = document.querySelector('#choose-project');
  if (filters) {
    const cards = Array.from(document.querySelectorAll('#project-results [data-area]'));
    const buttons = filters.querySelectorAll('button');
    function filter(area) {
      let count = 0;
      cards.forEach(card => {
        card.hidden = area !== 'all' && card.dataset.area !== area;
        if (!card.hidden) count++;
        else card.querySelectorAll('video').forEach(video => video.pause());
      });
      buttons.forEach(b => b.setAttribute('aria-pressed', String(b.dataset.show === area)));
      filters.querySelector('output').textContent = count === 1 ? '1 project' : count + ' projects';
    }
    buttons.forEach(b => b.addEventListener('click', () => filter(b.dataset.show)));
    // A jump link can point to a project hidden by the current filter.
    function revealTarget() {
      const target = document.getElementById(location.hash.slice(1));
      if (target && target.hidden && cards.includes(target)) {
        filter('all');
        target.scrollIntoView();
      }
    }
    window.addEventListener('hashchange', revealTarget);
    document.querySelectorAll('a[href^="#"]').forEach(link => link.addEventListener('click', () => {
      if (location.hash === link.hash) revealTarget();
    }));
    filters.hidden = false;
    filter('all');
  }
  const copy = document.querySelector('#copy-email');
  if (copy && navigator.clipboard) {
    const email = copy.previousElementSibling;
    copy.hidden = false;
    let timer;
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(email.textContent.trim());
        copy.textContent = 'Email copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(email);
        const selection = window.getSelection();
        selection.removeAllRanges();
        selection.addRange(range);
        copy.textContent = 'Email selected. Copy manually.';
      }
      clearTimeout(timer);
      timer = setTimeout(() => { copy.textContent = 'Copy email'; }, 3500);
    });
  }
})();

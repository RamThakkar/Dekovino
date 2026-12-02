/* Presentation-only navigation. This does not authenticate or grant role access. */
(() => {
  const roles = [
    ['customer', 'Customer', 'index.html#home'],
    ['admin', 'Admin', 'admin/'],
    ['designer', 'Designer', 'designer/'],
    ['client', 'Client', 'client/'],
    ['dealer', 'Dealer', 'dealer/']
  ];
  const isRolesPage = location.pathname.endsWith('/roles.html');

  function activeRole() {
    if (!isRolesPage) return 'customer';
    const role = location.hash.match(/^#workspace\/(admin|designer|client|dealer)(?:\/|$)/)?.[1];
    return role || 'admin';
  }

  function markup(role) {
    const name = roles.find(([id]) => id === role)?.[1] || 'Admin';
    return `<details class="demo-switcher"><summary aria-label="View as ${name}; choose another workspace"><span class="demo-switcher-prefix">View as:</span><span class="demo-switcher-name">${name}</span><span data-icon="ChevronDown" aria-hidden="true"></span></summary><nav class="demo-switcher-menu" aria-label="Choose workspace">${roles.map(([id, label, href]) => `<a href="${href}"${id === role ? ' aria-current="page"' : ''}>${label}${id === role ? '<span data-icon="Check" aria-hidden="true"></span>' : ''}</a>`).join('')}</nav></details>`;
  }

  function render() {
    const header = isRolesPage ? document.querySelector('body > header') : document.querySelector('.site-header .header-main');
    if (!header) return;
    if (isRolesPage) header.classList.add('legacy-demo-header');
    let host = header.querySelector('.demo-switcher-host');
    if (!host) {
      host = document.createElement('div');
      host.className = 'demo-switcher-host';
      header.append(host);
    }
    const role = activeRole();
    if (host.dataset.role !== role) {
      host.innerHTML = markup(role);
      host.dataset.role = role;
      if (typeof spaceIcons === 'function') spaceIcons(host);
    }
  }

  if (isRolesPage) {
    window.addEventListener('hashchange', render);
  } else {
    const app = document.querySelector('#app');
    if (app) new MutationObserver(render).observe(app, { childList: true });
  }

  document.addEventListener('click', event => {
    const open = document.querySelector('.demo-switcher[open]');
    if (open && !open.contains(event.target)) open.open = false;
  });
  document.addEventListener('keydown', event => {
    if (event.key === 'Escape') {
      const open = document.querySelector('.demo-switcher[open]');
      if (open) {
        open.open = false;
        open.querySelector('summary')?.focus();
      }
    }
  });
  render();
  if (isRolesPage && (!location.hash || location.hash === '#roles')) location.replace('#workspace/admin');
})();

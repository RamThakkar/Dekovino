// Keep password visibility available in the retained legacy first-access forms.
(() => {
  function enhance() {
    document.querySelectorAll('input[type="password"]:not([data-visibility-control])').forEach(input => {
      input.dataset.visibilityControl = 'true';
      const wrap = document.createElement('span'); wrap.className = 'legacy-password-control';
      input.before(wrap); wrap.append(input);
      const button = document.createElement('button'); button.type = 'button'; button.setAttribute('aria-label', 'Show password'); button.setAttribute('aria-pressed', 'false');
      const icon = document.createElement('span'); icon.dataset.icon = 'Eye'; icon.dataset.size = '18'; button.append(icon); wrap.append(button); window.spaceIcons?.(wrap);
      button.addEventListener('click', () => { const shown = input.type === 'password'; input.type = shown ? 'text' : 'password'; button.setAttribute('aria-label', shown ? 'Hide password' : 'Show password'); button.setAttribute('aria-pressed', String(shown)); button.replaceChildren(); const next = document.createElement('span'); next.dataset.icon = shown ? 'EyeOff' : 'Eye'; next.dataset.size = '18'; button.append(next); window.spaceIcons?.(button); });
    });
  }
  new MutationObserver(enhance).observe(document.body, { childList: true, subtree: true }); enhance();
})();

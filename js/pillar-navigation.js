(() => {
  const links = document.getElementById('nav-links');
  const toggle = document.getElementById('nav-toggle');
  const mobile = matchMedia('(max-width:1240px)');
  const buttons = [...links.querySelectorAll('.nav-dropdown-toggle')];
  const setPanel = selected => {
    buttons.forEach(button => {
      const open = button === selected;
      button.parentElement.classList.toggle('open', open);
      button.setAttribute('aria-expanded', String(open));
      document.getElementById(button.getAttribute('aria-controls')).inert = !open;
    });
  };
  function drawer(open) {
    setPanel(null);
    links.classList.toggle('open', open);
    links.inert = mobile.matches && !open;
    toggle.classList.toggle('open', open);
    toggle.setAttribute('aria-expanded', String(open));
    toggle.setAttribute('aria-label', open ? 'Close navigation menu' : 'Open navigation menu');
    if (open) {
      links.scrollTop = 0;
      buttons[0].focus({preventScroll:true});
    }
  }
  drawer(false);
  mobile.addEventListener('change', () => drawer(false));
  toggle.addEventListener('click', () => drawer(!links.classList.contains('open')));
  buttons.forEach(button => {
    button.addEventListener('click', () => {
      setPanel(button.getAttribute('aria-expanded') === 'true' ? null : button);
      if (mobile.matches) button.scrollIntoView({block:'nearest',behavior:'instant'});
    });
    button.addEventListener('keydown', event => {
      if (event.key !== 'ArrowDown') return;
      event.preventDefault();
      setPanel(button);
      button.parentElement.querySelector('a').focus();
    });
  });
  function dismiss(event) {
    if (toggle.contains(event.target)) return;
    if (!links.contains(event.target)) drawer(false);
    else if (!event.target.closest('.nav-dropdown.open')) setPanel(null);
  }
  document.addEventListener('focusin', dismiss);
  document.addEventListener('click', dismiss);
  links.addEventListener('click', event => {
    if (event.target.closest('a')) drawer(false);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || document.querySelector('dialog[open]')) return;
    const active = buttons.find(button => button.getAttribute('aria-expanded') === 'true');
    if (active) {
      setPanel(null);
      active.focus();
    } else if (links.classList.contains('open')) {
      drawer(false);
      toggle.focus();
    }
  });
})();

(() => {
  'use strict';
  const active = Date.now() >= Date.parse('2026-12-23T00:00:00Z') && Date.now() < Date.parse('2027-01-03T00:00:00Z');
  const banner = document.getElementById('christmas-offer');
  if (banner) banner.hidden = !active;
  document.querySelectorAll('[data-christmas-hide]').forEach(element => {
    element.hidden = active;
    if (active) element.style.display = 'none';
    else element.style.removeProperty('display');
  });
  document.querySelectorAll('[data-christmas-signup]').forEach(link => {
    link.textContent = active ? 'Sign Up for Departure Board for Less This Christmas ↗' : 'Create your own departure board ↗';
  });
})();

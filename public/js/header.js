(function () {
  var header = document.getElementById('ibcHeader');
  var main = header.querySelector('.ibc-header-main');
  var menu = document.getElementById('ibcMobileMenu');
  var searchButton = document.getElementById('ibcMobileSearchToggle');
  var searchForm = document.getElementById('ibcMobileSearchForm');
  var searchInput = document.getElementById('ibcMobileSearchInput');
  var lastScroll = Math.max(0, window.scrollY);
  var distance = 0;

  searchForm.hidden = true;
  searchButton.hidden = false;
  searchButton.addEventListener('click', function () {
    var open = searchForm.hidden;
    searchForm.hidden = !open;
    searchButton.setAttribute('aria-expanded', String(open));
    searchButton.setAttribute('aria-label', open ? 'Close search' : 'Open search');
    if (open) searchInput.focus();
  });

  window.addEventListener('scroll', function () {
    var scroll = Math.max(0, window.scrollY);
    var delta = scroll - lastScroll;
    lastScroll = scroll;

    if (scroll === 0) {
      header.classList.remove('ibc-header-main-hidden');
      distance = 0;
      return;
    }
    if (menu.open || (main.contains(document.activeElement) && document.activeElement.matches('input, textarea, select'))) {
      distance = 0;
      return;
    }
    if (!delta) return;
    if ((distance > 0 && delta < 0) || (distance < 0 && delta > 0)) distance = 0;
    distance += delta;
    if (Math.abs(distance) >= 8) {
      header.classList.toggle('ibc-header-main-hidden', distance > 0);
      // Changing the header height can adjust the browser's scroll anchor.
      lastScroll = Math.max(0, window.scrollY);
      distance = 0;
    }
  }, { passive: true });
})();

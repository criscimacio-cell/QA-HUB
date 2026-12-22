// Runs before the page is drawn. Reads the theme cached by the app (the server value
// is the source of truth; the app updates this cache whenever settings load or change).
;(function () {
  try {
    var saved = localStorage.getItem('qa-companion-theme')
    var dark =
      saved === 'dark' ||
      ((saved === null || saved === 'system') &&
        window.matchMedia('(prefers-color-scheme: dark)').matches)
    document.documentElement.classList.toggle('dark', dark)
    var accent = localStorage.getItem('qa-companion-accent')
    if (accent && accent !== 'crimson' && /^[a-z]+$/.test(accent)) document.documentElement.dataset.accent = accent
  } catch (e) {
    /* storage blocked: fall back to light until settings load */
  }
})()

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
  } catch (e) {
    /* storage blocked: fall back to light until settings load */
  }
})()

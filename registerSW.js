if ('serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('./sw.js', document.baseURI), {
      scope: './',
    }).catch((error) => {
      console.warn('Offline support could not be enabled.', error);
    });
  });
}

fetch('/api/demo').then(response => response.json()).then(({ token }) => {
  const script = document.createElement('script');
  script.src = '/biscuit.js';
  script.dataset.project = token;
  document.head.append(script);
});

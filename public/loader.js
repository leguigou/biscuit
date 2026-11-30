(() => {
  const current = document.currentScript;
  const token = current.dataset.project;
  if (!/^bc_[a-f\d]{36}$/.test(token || '')) return;
  const runtime = document.createElement('script');
  runtime.dataset.project = token;
  runtime.src = new URL('/embed/' + token + '/runtime.js', current.src).href;
  if (current.nonce) runtime.nonce = current.nonce;
  document.head.append(runtime);
})();

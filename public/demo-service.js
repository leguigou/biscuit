(() => {
  let count = 1;
  try {
    count += Number(localStorage.getItem('biscuit_demo_hits') || 0);
    localStorage.setItem('biscuit_demo_hits', String(count));
  } catch {}
  document.getElementById('demo-run').textContent = 'Script exécuté · ' + count + ' chargement(s) autorisé(s).';
})();

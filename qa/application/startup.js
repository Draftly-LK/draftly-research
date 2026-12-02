const content = document.getElementById('question-content');

if (location.protocol === 'file:') {
  content.innerHTML = `
    <h1>Open the review workspace in your browser</h1>
    <p>Use the <a href="http://127.0.0.1:8767/">local review workspace</a>.
    If the link is unavailable, run <code>python qa/application/build.py --serve</code> from the repository root.</p>`;
} else {
  document.getElementById('loading-status').hidden = false;
  import('./app.js').catch(error => {
    console.error('Could not start the review workspace', error);
    content.innerHTML = `
      <h1>Review workspace unavailable</h1>
      <p>Reload the page. If the problem persists, run <code>python qa/application/build.py --serve</code>
      from the repository root to rebuild and serve the workspace.</p>`;
  });
}

// Tiny webhook sink for Alertmanager so the demo works with no Slack or email.
// POST /alerts receives notifications; GET / shows the latest ones.
const http = require('http');
const alerts = [];
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

http.createServer((req, res) => {
  if (req.method === 'POST' && req.url === '/alerts') {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      try {
        for (const a of JSON.parse(body).alerts || []) {
          const row = { at: new Date().toISOString(), status: a.status, name: a.labels.alertname, severity: a.labels.severity, summary: a.annotations.summary, description: a.annotations.description };
          alerts.unshift(row);
          console.log('[alert]', JSON.stringify(row));
        }
        alerts.length = Math.min(alerts.length, 50);
      } catch (e) { console.error('bad payload', e.message); }
      res.end('ok');
    });
    return;
  }
  if (req.url === '/healthz') return res.end('ok');
  const rows = alerts.map((a) => `<tr class="${esc(a.status)}"><td>${esc(a.at.slice(11, 19))}</td><td>${esc(a.status)}</td><td>${esc(a.severity)}</td><td><b>${esc(a.name)}</b><br>${esc(a.summary)}<br><small>${esc(a.description)}</small></td></tr>`).join('');
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="5"><title>Alert inbox</title>
<style>body{font:16px system-ui;margin:2rem auto;max-width:900px;padding:0 1rem}table{width:100%;border-collapse:collapse}td,th{padding:.6rem;border-bottom:1px solid #ddd;text-align:left;vertical-align:top}.firing td:nth-child(2){color:#c62d4c;font-weight:700}.resolved td:nth-child(2){color:#0c8f6a;font-weight:700}</style>
<h1>Alert inbox</h1><p>Alertmanager notifications received by this demo webhook. Refreshes every 5 seconds.</p>
<table><tr><th>Time (UTC)</th><th>Status</th><th>Severity</th><th>Alert</th></tr>${rows || '<tr><td colspan="4">No alerts yet. Open the store, go to Chaos mode and break something.</td></tr>'}</table>`);
}).listen(9099, () => console.log('alert receiver on :9099'));

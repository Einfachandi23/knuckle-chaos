// Auto-update from GitHub Releases for the portable EXE.
// On start the latest release is checked; if it is newer, the game shows a button. On click the new
// KnuckleChaos.exe is downloaded next to the running one, a tiny helper script swaps the files once
// the game has closed, and the new version starts.
const { app, net } = require('electron');
const fs = require('fs');
const path = require('path');
const os = require('os');
const { spawn } = require('child_process');

let cfg = {};
try {
  cfg = JSON.parse(fs.readFileSync(path.join(__dirname, 'update.json'), 'utf8'));
} catch {}

const cmp = (a, b) => {
  const pa = String(a).replace(/^v/, '').split('.').map(Number), pb = String(b).replace(/^v/, '').split('.').map(Number);
  for (let i = 0; i < 3; i++) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
};

let latest = null;

async function check() {
  if (!cfg.repo) return null;
  try {
    const r = await net.fetch(`https://api.github.com/repos/${cfg.repo}/releases/latest`, { headers: { 'User-Agent': 'KnuckleChaos-Updater', Accept: 'application/vnd.github+json' } });
    if (!r.ok) return null;
    const rel = await r.json();
    const asset = (rel.assets || []).find((a) => /\.exe$/i.test(a.name));
    if (!asset) return null;
    if (cmp(rel.tag_name, app.getVersion()) <= 0) return null;
    latest = { version: rel.tag_name.replace(/^v/, ''), url: asset.browser_download_url, size: asset.size, notes: (rel.body || '').slice(0, 600) };
    return latest;
  } catch {
    return null;
  }
}

async function install(onProgress) {
  if (!latest) throw new Error('Kein Update gefunden');
  const target = process.env.PORTABLE_EXECUTABLE_FILE;
  if (!target) throw new Error('Auto-Update geht nur mit der EXE-Version');
  const dir = path.dirname(target);
  const tmp = path.join(dir, 'KnuckleChaos.update.exe');
  const r = await net.fetch(latest.url, { headers: { 'User-Agent': 'KnuckleChaos-Updater' } });
  if (!r.ok || !r.body) throw new Error('Download fehlgeschlagen (' + r.status + ')');
  const total = +r.headers.get('content-length') || latest.size || 0;
  const out = fs.createWriteStream(tmp);
  const reader = r.body.getReader();
  let got = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    got += value.length;
    if (!out.write(Buffer.from(value))) await new Promise((res) => out.once('drain', res));
    onProgress?.(total ? got / total : 0);
  }
  await new Promise((res, rej) => out.end((e) => (e ? rej(e) : res())));
  if (total && fs.statSync(tmp).size !== total) throw new Error('Download unvollständig');
  // helper: wait until we exited, swap the files, start the new version
  const bat = path.join(os.tmpdir(), 'knucklechaos-update.cmd');
  fs.writeFileSync(
    bat,
    [
      '@echo off',
      'ping 127.0.0.1 -n 3 > nul',
      ':retry',
      `move /y "${tmp}" "${target}" > nul 2>&1`,
      'if errorlevel 1 ( ping 127.0.0.1 -n 2 > nul & goto retry )',
      `start "" "${target}"`,
      'del "%~f0"',
    ].join('\r\n'),
  );
  spawn('cmd.exe', ['/c', bat], { detached: true, stdio: 'ignore', windowsHide: true }).unref();
  setTimeout(() => app.quit(), 300);
}

module.exports = { check, install, current: () => app.getVersion() };

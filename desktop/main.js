const { app, BrowserWindow, protocol, net, Menu, ipcMain } = require('electron');
const { startRelay, localIPs } = require('./relay.js');
const updater = require('./updater.js');
const path = require('path');
const { pathToFileURL } = require('url');

protocol.registerSchemesAsPrivileged([{ scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

function createWindow() {
  const win = new BrowserWindow({
    width: 1600, height: 900, minWidth: 960, minHeight: 540,
    backgroundColor: '#000000', title: 'Knuckle Chaos', autoHideMenuBar: true, fullscreen: !process.env.KK_SMOKE,
    icon: path.join(__dirname, 'game', 'icon.png'),
    webPreferences: { contextIsolation: true, sandbox: true, backgroundThrottling: false, preload: path.join(__dirname, 'preload.js'), allowRunningInsecureContent: true },
  });
  Menu.setApplicationMenu(null);
  win.loadURL('app://game/index.html');
  // automated self-test (only when KK_SMOKE=<output file> is set)
  if (process.env.KK_SMOKE) {
    const errs = [];
    win.webContents.on('console-message', (e, level, msg) => { if (level >= 2) errs.push(msg); });
    win.webContents.once('did-finish-load', async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(6000);
      const js = (c) => win.webContents.executeJavaScript(c);
      const menu = await js(`JSON.stringify({state: game.state, map: game.mapDef.name, fighting: game.npcs.filter(n=>n.state==='fight').length, thumbs: [...document.querySelectorAll('.card .art')].filter(e=>e.style.backgroundImage).length})`);
      await js('game.startMap(1)');
      await wait(2500);
      const play = await js(`JSON.stringify({state: game.state, npcs: game.npcs.length, time: game.stats.time.toFixed(1)})`);
      const music = await js(`Promise.all(['audio/disco.mp3','audio/bar.mp3'].map(u=>fetch(u).then(r=>u+':'+r.status+':'+r.headers.get('content-length')))).then(a=>a.join(' '))`);
      const media = await js(`new Promise(res=>{ const a=new Audio('audio/bar.mp3'); a.oncanplay=()=>res('canplay '+a.duration.toFixed(0)+'s'); a.onerror=()=>res('error '+(a.error&&a.error.code)); setTimeout(()=>res('timeout'),5000); })`);
      const coop = await js(`typeof (window.knuckle && window.knuckle.host) + ' / lobby ' + !!document.getElementById('btnMP')`);
      const list = await js(`import('app://game/js/lobby.js').then(L => L.watchLobby(() => {}).then(w => new Promise(r => setTimeout(() => { w.close(); r('servers ' + (L.LOBBY_INFO.brokers || []).length + ' rtc ' + (typeof RTCPeerConnection)); }, 7000)))).catch(e => 'ERR ' + e.message)`);
      require('fs').writeFileSync(process.env.KK_SMOKE, `MENU ${menu}\nPLAY ${play}\nMUSIC ${music}\nMEDIA ${media}\nCOOP ${coop}\nLIST ${list}\nERRORS ${JSON.stringify(errs)}\n`);
      app.quit();
    });
  }
  // automated co-op join test (only when KK_JOIN=<ip> and KK_JOINOUT=<file> are set)
  if (process.env.KK_JOIN) {
    win.webContents.once('did-finish-load', async () => {
      const wait = (ms) => new Promise((r) => setTimeout(r, ms));
      await wait(5000);
      const js = (c) => win.webContents.executeJavaScript(c);
      await js(`import('app://game/js/net.js').then(N => N.joinGame(game, ${JSON.stringify(process.env.KK_JOIN)}))`);
      await wait(6000);
      const st = await js(`import('app://game/js/net.js').then(N => JSON.stringify({ role: N.NET.role, peer: N.NET.peer, status: N.NET.status, state: game.state, map: game.mapDef && game.mapDef.id, npcs: game.npcs.length, gotSnap: N.NET.gotSnap }))`);
      require('fs').writeFileSync(process.env.KK_JOINOUT, st);
      app.quit();
    });
  }
  win.webContents.on('before-input-event', (e, input) => {
    if (input.type === 'keyDown' && input.key === 'F11') win.setFullScreen(!win.isFullScreen());
  });
}

// keep achievements and best times from the old "Klotzkopf Krawall" builds
// (KK_PROFILE lets a second copy run side by side for local co-op testing)
app.setPath('userData', path.join(app.getPath('appData'), 'Klotzkopf Krawall' + (process.env.KK_PROFILE ? '-' + process.env.KK_PROFILE : '')));

// co-op: the host starts a small relay server on demand
let relay = null;
ipcMain.handle('kc-host', async () => {
  if (!relay) relay = await startRelay(+process.env.KK_PORT || 27015);
  return { port: relay.port, ips: localIPs() };
});
ipcMain.handle('kc-quit', () => app.quit());
ipcMain.handle('kc-version', () => app.getVersion());
ipcMain.handle('kc-update-check', () => (process.env.KK_SMOKE ? null : updater.check()));
ipcMain.handle('kc-update-install', async (e) => {
  try {
    await updater.install((p) => e.sender.send('kc-update-progress', p));
    return { ok: true };
  } catch (err) {
    return { ok: false, error: err.message };
  }
});

app.whenReady().then(() => {
  const root = path.join(__dirname, 'game');
  protocol.handle('app', (req) => {
    const u = new URL(req.url);
    const file = path.normalize(path.join(root, decodeURIComponent(u.pathname)));
    if (!file.startsWith(root)) return new Response('forbidden', { status: 403 });
    const types = { '.html': 'text/html', '.js': 'text/javascript', '.mp3': 'audio/mpeg', '.png': 'image/png', '.json': 'application/json', '.css': 'text/css' };
    try {
      const buf = require('fs').readFileSync(file);
      return new Response(buf, { headers: { 'content-type': types[path.extname(file).toLowerCase()] || 'application/octet-stream', 'content-length': String(buf.length) } });
    } catch {
      return new Response('not found', { status: 404 });
    }
  });
  createWindow();
});
app.on('window-all-closed', () => app.quit());

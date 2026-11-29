// copies the web game into the desktop app folder
const fs = require('fs'), path = require('path');
const src = path.join(__dirname, '..', 'game'), dst = path.join(__dirname, 'game');
fs.rmSync(dst, { recursive: true, force: true });
fs.cpSync(src, dst, { recursive: true, filter: (p) => !p.endsWith('artifact.html') });
console.log('game synced');

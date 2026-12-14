const { spawnSync } = require('child_process');
const fs = require('fs');
const path = require('path');

const repoRoot = path.resolve(__dirname, '..');
const iconsDir = path.join(repoRoot, 'apps', 'electron-app', 'resources', 'icons');
const svgPath = path.join(iconsDir, 'thoth-icon.svg');
const pngPath = path.join(iconsDir, 'thoth-icon.png');
const icoPath = path.join(iconsDir, 'thoth-icon.ico');

if (process.argv.includes('--electron-worker')) {
    const { app, BrowserWindow } = require('electron');
    app.disableHardwareAcceleration();
    app.whenReady().then(async () => {
        const svg = fs.readFileSync(svgPath, 'utf8');
        const html = `<!doctype html><html><body style="margin:0;background:transparent;overflow:hidden;">${svg}</body></html>`;
        const win = new BrowserWindow({
            show: false,
            width: 256,
            height: 256,
            transparent: true,
            frame: false
        });
        await win.loadURL('data:text/html;charset=utf-8,' + encodeURIComponent(html));
        await new Promise(r => setTimeout(r, 300));
        const img = await win.webContents.capturePage();
        const sizes = [256, 128, 64, 48, 32, 16];
        const pngs = sizes.map(s => img.resize({ width: s, height: s, quality: 'best' }).toPNG());
        fs.writeFileSync(pngPath, pngs[0]);

        const count = sizes.length;
        const header = Buffer.alloc(6);
        header.writeUInt16LE(0, 0);
        header.writeUInt16LE(1, 2);
        header.writeUInt16LE(count, 4);
        const dir = Buffer.alloc(16 * count);
        let offset = 6 + 16 * count;
        for (let i = 0; i < count; i++) {
            const s = sizes[i];
            const buf = pngs[i];
            dir[i * 16 + 0] = s === 256 ? 0 : s;
            dir[i * 16 + 1] = s === 256 ? 0 : s;
            dir[i * 16 + 2] = 0;
            dir[i * 16 + 3] = 0;
            dir.writeUInt16LE(1, i * 16 + 4);
            dir.writeUInt16LE(32, i * 16 + 6);
            dir.writeUInt32LE(buf.length, i * 16 + 8);
            dir.writeUInt32LE(offset, i * 16 + 12);
            offset += buf.length;
        }
        fs.writeFileSync(icoPath, Buffer.concat([header, dir, ...pngs]));
        console.log(`Generated PNG (${pngs[0].length} bytes) and multi-size ICO (${offset} bytes).`);
        app.quit();
    });
} else {
    const electronExe = path.join(repoRoot, 'node_modules', 'electron', 'dist', process.platform === 'win32' ? 'electron.exe' : 'electron');
    const res = spawnSync(electronExe, [__filename, '--electron-worker'], { stdio: 'inherit' });
    process.exit(res.status ?? 0);
}

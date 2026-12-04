const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const read = (file) => fs.readFileSync(path.join(root, file), 'utf8');

test('direct Windows installer builds report the workspace version', () => {
  const version = read('Cargo.toml').match(/\[workspace\.package\]\s+version = "([^"]+)"/)[1];
  for (const edition of ['server', 'host', 'viewer']) {
    const fallback = read(`packaging/windows/avtohmver-${edition}.nsi`).match(/!define PRODUCT_VERSION "([^"]+)"/)[1];
    assert.equal(fallback, version, `${edition} installer version`);
  }
});

test('Host and Viewer package native Slint binaries without Tauri', () => {
  const manifest = read('desktop/Cargo.toml');
  assert.match(manifest, /^default-run = "AvtoHmver"$/m);
  assert.doesNotMatch(manifest, /tauri/);
  assert.doesNotMatch(read('viewer/Cargo.toml'), /tauri/);
  assert.match(read('desktop/build.rs'), /slint_build/);
  assert.match(read('viewer/build.rs'), /slint_build/);
});

test('Windows Server installer has explicit user and machine scope plus opt-in P-HAR', () => {
  const nsis = read('packaging/windows/avtohmver-server.nsi');
  const register = read('packaging/windows/Register-AvtoHmverServer.ps1');
  const build = read('packaging/windows/build-server-installers.ps1');
  assert.match(nsis, /RequestExecutionLevel admin/);
  assert.match(nsis, /RequestExecutionLevel user/);
  assert.match(nsis, /Set up P-HAR after installation/);
  assert.match(nsis, /-Scope "\$\{SERVER_SCOPE\}"/);
  assert.match(register, /New-ScheduledTaskAction/);
  assert.match(register, /New-Service -Name 'AvtoHmverServer' -BinaryPathName \$binPath/);
  assert.match(register, /"\{0\}" --background --windows-service --install-scope all-users/);
  assert.match(register, /WaitForStatus\(\[System\.ServiceProcess\.ServiceControllerStatus\]::Running/);
  assert.match(register, /phar-intent --enabled true/);
  assert.ok(register.indexOf('phar-intent --enabled true') < register.indexOf('& $startServer'));
  assert.match(build, /Get-Command -Name \$name -CommandType Application/);
  assert.match(build, /ProgramFilesX86/);
  assert.match(build, /NSIS\\makensis\.exe/);
});

test('Host and Viewer installers require the media runtime needed by native playback', () => {
  const manifest = read('packaging/bundles/manifest.toml');
  const fetch = read('packaging/bundles/fetch-tools.sh');
  const build = read('packaging/windows/build-desktop-installers.ps1');
  const host = read('packaging/windows/avtohmver-host.nsi');
  const viewer = read('packaging/windows/avtohmver-viewer.nsi');
  assert.match(manifest, /\[mpv\][\s\S]*stage = \["mpv\.exe", "\*\.dll"\]/);
  assert.match(manifest, /\[mpv-dev\][\s\S]*stage = \["\*\.dll"\]/);
  assert.match(fetch, /ffmpeg\.exe ffprobe\.exe mpv\.exe gallery-dl\.exe libmpv-2\.dll/);
  assert.match(build, /ToolsDirectory is required/);
  assert.match(build, /ToolMode = 'libraries'/);
  assert.match(host, /File \/r "\$\{AVTOHMVER_STAGE\}\\tools\\\*\.\*"/);
  assert.doesNotMatch(host, /File \/nonfatal \/r "\$\{AVTOHMVER_STAGE\}\\tools/);
  assert.match(viewer, /File \/r "\$\{AVTOHMVER_STAGE\}\\tools\\\*\.\*"/);
  assert.match(viewer, /THIRD_PARTY_NOTICES\.md/);
  assert.match(host, /File "\$\{AVTOHMVER_STAGE\}\\LICENSE"/);
  assert.match(viewer, /File "\$\{AVTOHMVER_STAGE\}\\LICENSE"/);
  assert.match(read('packaging/windows/avtohmver-server.nsi'), /File "\$\{AVTOHMVER_STAGE\}\\LICENSE"/);
});

test('Windows Host installer exposes and removes the separate Library and Game Launcher entries', () => {
  const host = read('packaging/windows/avtohmver-host.nsi');
  assert.match(host, /CreateShortcut "\$SMPROGRAMS\\AvtoHmver\\AvtoHmver Library\.lnk" "\$INSTDIR\\AvtoHmver\.exe" ""/);
  assert.match(host, /CreateShortcut "\$SMPROGRAMS\\AvtoHmver\\AvtoHmver Game Launcher\.lnk" "\$INSTDIR\\AvtoHmver\.exe" "--game-launcher"/);
  assert.match(host, /Delete "\$SMPROGRAMS\\AvtoHmver\\AvtoHmver Library\.lnk"/);
  assert.match(host, /Delete "\$SMPROGRAMS\\AvtoHmver\\AvtoHmver Game Launcher\.lnk"/);
});

test('Linux scope packages carry appropriate service definitions', () => {
  const systemd = read('packaging/linux/avtohmver-server.service');
  const userSystemd = read('packaging/linux/avtohmver-server-user.service');
  const portable = read('packaging/linux/install-current-user.sh');
  const postinst = read('packaging/linux/postinst');
  assert.match(systemd, /AVTOHMVER_INSTALL_SCOPE=all-users/);
  assert.match(systemd, /User=avtohmver/);
  assert.match(userSystemd, /--install-scope current-user/);
  assert.match(userSystemd, /__AVTOHMVER_SERVER_PATH__/);
  assert.match(portable, /systemctl --user enable --now/);
  assert.match(postinst, /systemctl enable --now avtohmver-server\.service/);
  for (const edition of ['server', 'host', 'viewer']) {
    assert.match(read(`packaging/linux/build-${edition}-deb.sh`), /\$root\/LICENSE/);
  }
});

test('release workflow builds native Windows and Linux binaries without browser runtimes', () => {
  const workflow = read('.github/workflows/desktop-release.yml');
  assert.match(workflow, /validate:/);
  assert.match(workflow, /windows:/);
  assert.match(workflow, /linux:/);
  assert.match(workflow, /windows-installers:/);
  assert.match(workflow, /smoke-desktop-installers\.ps1/);
  assert.match(workflow, /build-server-installers\.ps1/);
  const release = workflow.slice(workflow.indexOf('\n  release:'));
  const needs = release.match(/^\s+needs:\s*\[([^\]]+)\]/m)?.[1].split(',').map(value => value.trim()) || [];
  for (const gate of ['dependency-security', 'fanservice-browser', 'windows-installers', 'linux', 'windows-mod-source']) {
    assert.ok(needs.includes(gate), `release must wait for ${gate}`);
  }
  assert.match(workflow, /cargo build -vv --release --locked -p \$\{\{ matrix\.package \}\} --bin/);
  assert.match(workflow, /RUST_LOG: debug/);
  assert.match(workflow, /RUST_BACKTRACE: full/);
  assert.doesNotMatch(workflow, /tauri|webkit|macos/i);
  assert.equal(fs.existsSync(path.join(root, '.github/workflows/windows-release.yml')), false);
});

test('the tagged release reuses the Windows mod archive built on ordinary CI runs', () => {
  const workflow = read('.github/workflows/desktop-release.yml');
  const build = workflow.slice(workflow.indexOf('\n  windows-mod-source:'), workflow.indexOf('\n  release:'));
  const release = workflow.slice(workflow.indexOf('\n  release:'));
  assert.doesNotMatch(build, /^\s+if:/m);
  assert.match(build, /git archive .*HEAD LICENSE mod/);
  assert.match(build, /sha256sum/);
  assert.match(build, /actions\/upload-artifact@v4\s+with:\s+name: fanservice-windows-mod-source/);
  assert.match(release, /if: startsWith\(github\.ref, 'refs\/tags\/v'\)/);
  assert.match(release, /actions\/download-artifact@v4\s+with:\s+name: fanservice-windows-mod-source\s+path: release-artifacts\/fanservice/);
  assert.doesNotMatch(release, /git archive/);
});

test('obsolete desktop WebView configuration is absent', () => {
  for (const file of ['desktop/tauri.conf.json', 'viewer/tauri.conf.json', 'viewer/static/index.html']) {
    assert.equal(fs.existsSync(path.join(root, file)), false);
  }
});

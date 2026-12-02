const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");

const main = fs.readFileSync(path.join(__dirname, "../electron/main.cjs"), "utf8");
const preload = fs.readFileSync(path.join(__dirname, "../electron/preload.cjs"), "utf8");

for (const action of ["get-version", "check", "download", "install"]) {
    assert.match(main, new RegExp(`secureHandle\\("updates:${action}"`), `updates:${action} uses trusted renderer IPC`);
}
assert.match(main, /function secureHandle\(channel, handler\)[\s\S]*?isTrustedRenderer\(event\)[\s\S]*?isValidIpcArguments\(args\)/,
    "update handlers inherit trusted-frame and payload validation");
for (const method of ["getAppVersion", "checkForUpdates", "downloadUpdate", "restartAndInstallUpdate", "onUpdateState"]) {
    assert.match(preload, new RegExp(`${method}:`), `${method} is exposed through preload`);
}
assert.doesNotMatch(preload, /exposeInMainWorld\([^,]+,\s*ipcRenderer\)/, "raw ipcRenderer is not exposed");
assert.doesNotMatch(preload, /updates:[^\n]*\([^)]*url/i, "renderer cannot pass update URLs");
console.log("Update IPC boundary tests passed.");

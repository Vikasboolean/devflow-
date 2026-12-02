const assert = require("node:assert/strict");
const { EventEmitter } = require("node:events");
const { createUpdateManager, STARTUP_DELAY_MS, CHECK_INTERVAL_MS } = require("../electron/update-manager.cjs");

function fixture(isPackaged = true) {
    const autoUpdater = new EventEmitter();
    autoUpdater.checkForUpdates = async () => ({ updateInfo: null });
    autoUpdater.downloadUpdate = async () => [];
    autoUpdater.quitAndInstall = () => { autoUpdater.installed = true; };
    const sent = [];
    const timers = [];
    const manager = createUpdateManager({
        app: { isPackaged }, autoUpdater, send: state => sent.push(state),
        setTimeoutFn: (fn, ms) => { timers.push({ fn, ms }); return timers.length; },
        setIntervalFn: (fn, ms) => { timers.push({ fn, ms }); return timers.length; }
    });
    return { manager, autoUpdater, sent, timers };
}

async function run() {
    {
        const f = fixture(false);
        assert.equal(f.manager.initialize(), false, "development skips updater initialization");
        assert.equal(f.timers.length, 0);
        assert.deepEqual(await f.manager.check(), { success: false, reason: "unavailable-or-in-progress" });
        assert.equal(f.sent.length, 0);
    }
    {
        const f = fixture();
        assert.equal(f.manager.initialize(), true, "packaged app initializes updater");
        assert.equal(f.manager.initialize(), false, "initializer is idempotent");
        assert.deepEqual(f.timers.map(timer => timer.ms), [STARTUP_DELAY_MS, CHECK_INTERVAL_MS]);
        await f.manager.check();
        assert.ok(f.sent.some(state => state.status === "checking"));
        f.autoUpdater.emit("update-not-available", { version: "1.0.0" });
        assert.ok(f.sent.some(state => state.status === "up-to-date"));
        assert.deepEqual(f.manager.install(), { success: false }, "install is gated until explicit action after download");
        assert.equal(f.autoUpdater.installed, undefined);

        f.autoUpdater.emit("update-available", { version: "1.0.1" });
        f.autoUpdater.downloadUpdate = async () => { throw new Error("network interrupted"); };
        assert.deepEqual(await f.manager.download(), { success: false });
        assert.ok(f.sent.some(state => state.status === "error" && state.phase === "download"), "download failure exposes retry phase");
        f.autoUpdater.downloadUpdate = async () => [];
        assert.deepEqual(await f.manager.download(), { success: true });
        f.autoUpdater.emit("download-progress", { percent: 42, transferred: 42, total: 100 });
        assert.ok(f.sent.some(state => state.status === "downloading" && state.percent === 42));
        f.autoUpdater.emit("update-downloaded", { version: "1.0.1" });
        assert.ok(f.sent.some(state => state.status === "downloaded" && state.version === "1.0.1"));
        assert.deepEqual(f.manager.install(), { success: true });
        assert.equal(f.autoUpdater.installed, true);
        f.manager.dispose();
    }
    {
        const f = fixture();
        let finish;
        f.autoUpdater.checkForUpdates = () => new Promise(resolve => { finish = resolve; });
        f.manager.initialize();
        const first = f.manager.check();
        const second = await f.manager.check();
        assert.deepEqual(second, { success: false, reason: "unavailable-or-in-progress" }, "overlapping checks are blocked");
        finish({});
        await first;
        f.manager.dispose();
    }
    {
        const f = fixture();
        f.autoUpdater.checkForUpdates = async () => { throw new Error("offline"); };
        f.manager.initialize();
        await f.manager.check();
        f.autoUpdater.emit("error", new Error("offline"));
        assert.equal(f.sent.filter(state => state.status === "error").length, 1, "duplicate errors are suppressed");
        f.manager.dispose();
    }
    console.log("Update manager tests passed.");
}

run().catch(error => { console.error(error); process.exitCode = 1; });

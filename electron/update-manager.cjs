const STARTUP_DELAY_MS = 30_000;
const CHECK_INTERVAL_MS = 4 * 60 * 60 * 1000;

function createUpdateManager({ app, autoUpdater, send, setTimeoutFn = setTimeout, setIntervalFn = setInterval }) {
    let initialized = false;
    let checkInFlight = false;
    let downloadInFlight = false;
    let available = false;
    let downloaded = false;
    let errorReported = false;
    let startupTimer;
    let periodicTimer;

    function publish(status, details = {}) {
        send({ status, version: details.version || null, percent: details.percent ?? null, transferred: details.transferred ?? null, total: details.total ?? null, message: details.message || null, phase: details.phase || null });
    }

    function reportError(message, phase) {
        if (errorReported) return;
        errorReported = true;
        publish("error", { message, phase });
    }

    async function check() {
        if (!initialized || checkInFlight) return { success: false, reason: "unavailable-or-in-progress" };
        checkInFlight = true;
        errorReported = false;
        publish("checking");
        try {
            await autoUpdater.checkForUpdates();
            return { success: true };
        } catch {
            reportError("Could not check for updates. Check your connection and try again.", "check");
            return { success: false };
        } finally {
            checkInFlight = false;
        }
    }

    function initialize() {
        if (initialized || !app.isPackaged) return false;
        initialized = true;
        autoUpdater.autoDownload = false;
        autoUpdater.autoInstallOnAppQuit = false;
        autoUpdater.allowPrerelease = false;
        autoUpdater.on("checking-for-update", () => publish("checking"));
        autoUpdater.on("update-available", info => {
            available = true;
            downloaded = false;
            publish("available", { version: info?.version });
        });
        autoUpdater.on("update-not-available", info => {
            available = false;
            publish("up-to-date", { version: info?.version });
        });
        autoUpdater.on("download-progress", progress => publish("downloading", progress));
        autoUpdater.on("update-downloaded", info => {
            downloaded = true;
            publish("downloaded", { version: info?.version });
        });
        autoUpdater.on("error", _error => {
            const isChecking = checkInFlight;
            const message = isChecking
                ? "Could not check for updates. Check your connection and try again."
                : "The update could not be downloaded. Check your connection and try again.";
            reportError(message, isChecking ? "check" : "download");
        });
        startupTimer = setTimeoutFn(() => { void check(); }, STARTUP_DELAY_MS);
        periodicTimer = setIntervalFn(() => { void check(); }, CHECK_INTERVAL_MS);
        return true;
    }

    async function download() {
        if (!initialized || !available || downloaded || downloadInFlight) return { success: false };
        downloadInFlight = true;
        errorReported = false;
        try {
            await autoUpdater.downloadUpdate();
            return { success: true };
        } catch {
            reportError("The update could not be downloaded. Check your connection and try again.", "download");
            return { success: false };
        } finally {
            downloadInFlight = false;
        }
    }

    function install() {
        if (!initialized || !downloaded) return { success: false };
        autoUpdater.quitAndInstall();
        return { success: true };
    }

    function dispose() {
        if (startupTimer) clearTimeout(startupTimer);
        if (periodicTimer) clearInterval(periodicTimer);
    }

    return { initialize, check, download, install, dispose };
}

module.exports = { createUpdateManager, STARTUP_DELAY_MS, CHECK_INTERVAL_MS };

# DevFlow automatic updates

## Architecture

The packaged Windows x64 application uses `electron-updater` with Electron Builder's GitHub Releases provider. The verified Git remote is `https://github.com/Vikasboolean/devflow-.git`; the configured release repository is `Vikasboolean/devflow-`. Updates use HTTPS and the provider's normal certificate validation. There is no token, signing key, or update URL in application or renderer code.

`electron/update-manager.cjs` initializes only when `app.isPackaged` is true. It waits 30 seconds after startup, checks every four hours, and serializes concurrent checks. Checks report availability without downloading. The user can start a download from the update card, watch progress while continuing to browse, then explicitly choose **Restart & Update** after the download completes. No update forces an exit. Errors are shown in the card without native dialog loops. electron-updater handles interrupted and incomplete downloads; installation is offered only after its `update-downloaded` event.

The preload exposes only version, check, download, install, and update-state subscription methods. The existing `secureHandle` trusted-renderer check and payload validation guard renderer requests. No raw `ipcRenderer` is exposed. The update provider is fixed by the builder configuration; the renderer cannot provide a URL.

The existing `app.setPath("userData", ...browser-pro)` path remains stable, so updates do not reset browser data. Existing NSIS install settings and the current v1.0.0 baseline are retained.

### First updater-enabled release

Version 1.0.1 is the first release containing this updater. Existing 1.0.0 installations do not contain `electron-updater` or the GitHub feed metadata and cannot discover 1.0.1. Users must download and run the 1.0.1 NSIS installer manually once. Subsequent updater-enabled versions can be discovered and installed through DevFlow.

## Dependencies and configuration

`electron-updater` is a production dependency. Electron Builder's GitHub provider is configured in `package.json` with `owner: Vikasboolean`, `repo: devflow-`, and `releaseType: release`. The existing Windows x64 NSIS target is unchanged. Electron Builder generates `latest.yml` and the installer blockmap when building with update metadata enabled by the configured provider.

GitHub publishing requires a credential in the build/release environment with permission to create releases. Supply it through the environment or `gh` authentication; never commit it or put it in renderer files. This task does not publish a release or build an installer.

## Release procedure

1. Make and review the DevFlow changes.
2. Set the next version in `package.json` and `package-lock.json`, then commit the release source. The first updater-enabled release uses 1.0.1; for a later release after 1.0.1:

   ```powershell
   npm version 1.0.2 --no-git-tag-version
   git add package.json package-lock.json
   git commit -m "Release v1.0.2"
   ```

   Do not reuse an old `latest.yml`.
3. On Windows, build the x64 NSIS installer and update metadata:

   ```powershell
   npm ci
   npm run build
   npx electron-builder --win nsis --x64 --publish never
   ```

4. Confirm the output versioned installer, matching `.blockmap`, and `latest.yml` are present in `release/`. Inspect `latest.yml`; its version and referenced filename must match this exact installer.
5. Create and publish the matching GitHub release, uploading those generated files. For example, after setting the version to `1.0.2` and confirming filenames:

   ```powershell
   gh release create v1.0.2 `
     release/DevFlow-Setup-1.0.2-x64.exe `
     release/DevFlow-Setup-1.0.2-x64.exe.blockmap `
     release/latest.yml `
     --title "DevFlow 1.0.2" `
     --notes-file release/RELEASE_NOTES.md
   ```

   `gh release create` publishes the release by default. Do not pass `--draft`. Verify the release page lists all three assets and is not marked draft before announcing it. If the generated artifact names differ, use the actual matching names from `latest.yml` and the build output.
6. Installed packaged clients check at startup after the delay and then every four hours. Users can also select **Check for updates** in the update card.

Never upload a stale `latest.yml` or blockmap with a different installer. Do not overwrite the existing `v1.0.0` release. The first updater-enabled 1.0.1 installer must be distributed to current 1.0.0 users manually.

## Testing

Automated, offline manager checks:

```powershell
node tests/update-manager.test.cjs
node tests/update-ipc.test.cjs
npm run test:security
```

`update-manager.test.cjs` covers development-mode non-initialization, packaged initialization, no-update and available events, check overlap, download progress/completion, duplicate error suppression, and the explicit install gate. `update-ipc.test.cjs` checks that update IPC uses the existing trusted-renderer and payload validation path and exposes no raw IPC or URL parameter. When running an Electron environment, also use:

```powershell
npm run test:packaged
npm run test:phase1
```

For an updater integration test, use an isolated Windows VM or test account and a dedicated test GitHub repository. Since the original v1.0.0 baseline has no updater, use an updater-enabled 1.0.1 test build as the starting installation, then publish a 1.0.2 test release to the test repository. Configure the test builds' GitHub owner/repository at build time; do not change the production repository configuration in the release build. Attach each test build's matching installer, blockmap, and `latest.yml`, then verify check, download, progress, restart approval, and successful relaunch. This test configuration is build-time-only and must never ship. No test release is created by this release-preparation task.

For user-data preservation, seed bookmarks, history, settings, a saved login/session, and open tabs in the isolated v1.0.0 install. Record the files under the app's existing userData directory, update to v1.0.1, then confirm the records and session are still present. Never point the test at a daily-use profile.

## Troubleshooting

- **No update is found:** confirm the release is published, its tag matches `package.json`, `latest.yml` is attached, and its referenced installer and blockmap are attached with exact names.
- **Download fails:** verify connectivity to GitHub and retry from the update card. Do not install manually downloaded metadata from another host.
- **A version is skipped:** compare the installed version, release tag, `latest.yml` version, and artifact names. Publish a new version rather than reusing an existing version's metadata.
- **Development mode shows no updater:** this is expected. The updater is deliberately disabled when `app.isPackaged` is false.
- **GitHub publishing fails:** check the release environment's `gh` login or publishing credential and repository permissions. Do not put credentials in source or logs.

## Windows signing

The current project has no configured Windows code-signing identity. Windows may display SmartScreen or publisher warnings for unsigned installers, and update trust is weaker for users. Before public distribution, sign the NSIS installer with a trusted code-signing certificate, protect the private key in the release environment, and verify the signature before publishing. Never commit the certificate or key. HTTPS and update metadata validation remain enabled regardless of signing status.

# DevFlow 1.0.1

DevFlow 1.0.1 is the first release with automatic update support.

## Updates

- Packaged DevFlow checks GitHub Releases after startup and every four hours.
- Users can check manually, review available versions, download in the background, and choose when to restart and install.
- Update checks are limited to the configured `Vikasboolean/devflow-` GitHub repository.

## Upgrade from 1.0.0

DevFlow 1.0.0 does not contain the updater. Install the 1.0.1 Windows x64 installer manually once. The installer upgrades DevFlow in its existing installation location; browser data remains under `%APPDATA%\browser-pro` and is not reset by the update.

## Security and compatibility

- Existing NSIS directory-selection and shortcut behavior is retained.
- The Windows installer is unsigned. Windows may show SmartScreen or unknown-publisher warnings.

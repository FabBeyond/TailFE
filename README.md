# TailFE

A customizable, cross-platform file manager built with Electron and React, with Vim-style keyboard controls.

> **Status:** early development (v0.3.0-alpha). Builds for Linux, Windows and macOS. On macOS, drives don't show in the sidebar yet.

![TailFE](docs/tailfe_screenshot.png)

## Features

- **Tabs**, each with its own back/forward history
- **Sidebar** with Places, favourite folders, drives and an expandable folder tree
- **Favourites**: right-click a folder and choose _Add to favourites_; right-click a favourite to remove it
- **File list** with type-specific icons, sorting, an optional "folders on top" mode, and per-folder grouping by date modified
- **Drag and drop** to move files between folders, and out of TailFE into other apps
- **Archives**: create `.zip` archives and extract them, with protection against zip bombs
- **Properties panel** showing location, contents, size, last modified and permissions
- **Safety prompts** before deleting files and before running executables
- **Settings** for startup path, zoom, corner roundness, hidden files and more, saved to disk

## Keyboard Controls

### Normal Mode

| Key                                     | Action                                                 |
| --------------------------------------- | ------------------------------------------------------ |
| <kbd>j</kbd> / <kbd>k</kbd>             | Move the selection down / up                           |
| <kbd>g</kbd><kbd>g</kbd> / <kbd>G</kbd> | Jump to the first / last file                          |
| <kbd>Enter</kbd>                        | Open the selected file or folder                       |
| <kbd>Esc</kbd>                          | Clear the selection                                    |
| <kbd>d</kbd><kbd>d</kbd>                | Delete the selected files                              |
| <kbd>F2</kbd>                           | Rename the selected file                               |
| <kbd>i</kbd>                            | Enter insert mode                                      |
| <kbd>I</kbd>                            | Edit the path in the address bar                       |
| <kbd><</kbd> / <kbd>></kbd>             | Back / forward in the tab's history                    |
| <kbd>,</kbd> / <kbd>.</kbd>             | Zoom out / in                                          |
| <kbd>g</kbd><kbd>t</kbd>                | Open a new tab                                         |
| <kbd>g</kbd><kbd>T</kbd>                | Close the current tab                                  |
| <kbd>H</kbd> / <kbd>L</kbd>             | Switch to the previous / next tab                      |
| <kbd>a</kbd><kbd>g</kbd><kbd>t</kbd>    | Open the selected folder in a new tab                  |
| <kbd>A</kbd><kbd>g</kbd><kbd>t</kbd>    | Open the selected folder in a new tab and switch to it |

### Insert Mode

| Key                                | Action                                            |
| ---------------------------------- | ------------------------------------------------- |
| <kbd>Enter</kbd>                   | Open the typed folder                             |
| <kbd>.</kbd> then <kbd>Enter</kbd> | Go up one folder per `.` typed (`..` goes up two) |
| <kbd>Backspace</kbd>               | Delete the last typed character                   |
| <kbd>Esc</kbd>                     | Back to normal mode                               |

### Menus and Popups

These keys apply while a context menu, popup, properties panel or settings window is open.

| Key                         | Action                          |
| --------------------------- | ------------------------------- |
| <kbd>j</kbd> / <kbd>l</kbd> | Move focus to the next item     |
| <kbd>k</kbd> / <kbd>h</kbd> | Move focus to the previous item |
| <kbd>Esc</kbd>              | Close                           |

## Building

Requirements: [Node.js](https://nodejs.org/) and npm. On Linux, `xdg-mime` (part of `xdg-utils`) is needed to open files with their default app.

```bash
git clone https://github.com/FabBeyond/tailfe.git
cd tailfe
npm install
npm run dev
```

If you get the following error:

```
error during start dev server and electron
Error: electron uninstall
...
```

run this command to fix it:

```bash
node node_modules/electron/install.js
```

## Scripts

| Command                | What it does                                   |
| ---------------------- | ---------------------------------------------- |
| `npm run dev`          | Start in development mode with hot reload      |
| `npm run start`        | Preview the production build                   |
| `npm run build`        | Build the app into `out/`                      |
| `npm run build:unpack` | Build an unpacked app into `dist/` for testing |
| `npm run build:linux`  | Package for Linux                              |
| `npm run build:win`    | Package for Windows                            |
| `npm run build:mac`    | Package for macOS                              |
| `npm test`             | Run the test suite once                        |
| `npm run test:watch`   | Run tests in watch mode                        |
| `npm run lint`         | Run ESLint                                     |
| `npm run format`       | Format with Prettier                           |

## Project Structure

```
src/
├── main/        Electron main process: file system access, archives, drives, config files
├── preload/     Exposes a safe `window.api` to the renderer
└── renderer/    React UI
    └── src/
        ├── components/   TopBar, Sidebar, Tab, File, ContextMenu, Properties, Settings, Confirmation, Toast
        ├── hooks/        State: useSettings, useFolderSettings, useTabs, useUI
        └── utils/        Keybinds, paths, file actions, drag and drop, file icons, focus navigation, resizing
tests/           Vitest + Testing Library tests
```

## License

[MIT](LICENSE) © FabBeyond

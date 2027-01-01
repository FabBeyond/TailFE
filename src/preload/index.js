import { contextBridge, ipcRenderer, webUtils } from "electron"

contextBridge.exposeInMainWorld("api", {
  readDir: (path) => ipcRenderer.invoke("read-dir", path),
  statEntries: (dirPath, names) => ipcRenderer.invoke("stat-entries", dirPath, names),
  deleteFile: (path) => ipcRenderer.invoke("delete-file", path),
  createFolder: (path) => ipcRenderer.invoke("create-folder", path),
  rename: (path, newPath, force) => ipcRenderer.invoke("rename", path, newPath, force),
  openFile: (path, token) => ipcRenderer.invoke("open-file", path, token),
  getPath: (name) => ipcRenderer.invoke("get-path", name),
  move: (oldPath, destDir, copy = false) => ipcRenderer.invoke("move", oldPath, destDir, copy),
  loadSettings: () => ipcRenderer.invoke("load-config", "settings"),
  saveSettings: (s) => ipcRenderer.invoke("save-config", "settings", s),
  loadFolderSettings: () => ipcRenderer.invoke("load-config", "folder-settings"),
  saveFolderSettings: (s) => ipcRenderer.invoke("save-config", "folder-settings", s),
  extractArchive: (path, opts) => ipcRenderer.invoke("extract-archive", path, opts),
  createArchive: (paths, destZip) => ipcRenderer.invoke("create-archive", paths, destZip),
  listDrives: () => ipcRenderer.invoke("list-drives"),
  exists: (path) => ipcRenderer.invoke("exists", path),
  startDrag: (paths, image) => ipcRenderer.send("start-drag", paths, image),
  getPathForFile: (file) => webUtils.getPathForFile(file),
  setWatchedDirs: (dirs) => ipcRenderer.send("set-watched-dirs", dirs),
  onDirChanged: (cb) => {
    const listener = (_e, dir) => cb(dir)
    ipcRenderer.on("dir-changed", listener)
    return () => ipcRenderer.removeListener("dir-changed", listener)
  },
  search: (id, dir, term) => ipcRenderer.invoke("search", id, dir, term),
  onSearchResults: (cb) => {
    const listener = (_e, data) => cb(data)
    ipcRenderer.on("search-results", listener)
    return () => ipcRenderer.removeListener("search-results", listener)
  },
  listThemes: () => ipcRenderer.invoke("list-themes"),
  onThemesChanged: (cb) => {
    const listener = (_e, themes) => cb(themes)
    ipcRenderer.on("themes-changed", listener)
    return () => ipcRenderer.removeListener("themes-changed", listener)
  },
  listApps: (path) => ipcRenderer.invoke("list-apps", path),
  openWith: (path, appId) => ipcRenderer.invoke("open-with", path, appId),
  setWindowTitle: (title) => ipcRenderer.invoke("set-window-title", title),
  getUniquePath: (path) => ipcRenderer.invoke("get-unique-path", path),
  platform: process.platform
})

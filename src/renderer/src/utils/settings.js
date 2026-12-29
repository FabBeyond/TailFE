const settingsCategories = [
  ["view", ["GENERAL", "FILES", "TOPBAR"]],
  ["general", ["GENERAL", "POPUPS"]],
  ["misc", ["GENERAL"]]
]
const settings = [
  {
    key: "columnWidths",
    editable: false,
    defaultValue: { nameCol: 300, sizeCol: 150, typeCol: 120 }
  },
  { key: "searchWidth", editable: false, defaultValue: 300 },
  { key: "sidebarWidth", editable: false, defaultValue: 200 },
  {
    key: "foldersOnTop",
    label: "Folders on top",
    desc: "Sort folders before files",
    type: "toggle",
    editable: true,
    defaultValue: true,
    category: "view",
    subcategory: "FILES"
  },
  { key: "sortingMode", editable: false, defaultValue: { key: "name", desc: false } },
  {
    key: "radiusPercent",
    label: "Roundness",
    desc: "Roundness of corners",
    min: 0,
    max: 100,
    unit: "px",
    type: "slider",
    editable: true,
    defaultValue: 50,
    category: "view",
    subcategory: "GENERAL"
  },
  { key: "categorizeDays", editable: false, defaultValue: false },
  {
    key: "places",
    editable: false,
    defaultValue: [
      { name: "Home", icon: "house", folder: "home" },
      { name: "Documents", icon: "file-text", folder: "documents" },
      { name: "Downloads", icon: "download", folder: "downloads" },
      { name: "Pictures", icon: "image", folder: "pictures" }
    ]
  },
  {
    key: "typeExclusions",
    label: "Hidden filetypes",
    desc: "Hide files depending on their type",
    type: "exclusion",
    editable: true,
    defaultValue: [""],
    category: "view",
    subcategory: "FILES"
  },
  {
    key: "longPathStyle",
    label: "Long Path Style",
    desc: "How long paths overflow in the address bar",
    type: "dropdown",
    options: [
      { id: "scroll", label: "Scroll" },
      { id: "ellipse", label: "Ellipse" }
    ],
    editable: true,
    defaultValue: "scroll",
    category: "view",
    subcategory: "TOPBAR"
  },
  {
    key: "theme",
    label: "Theme",
    desc: "Choose a custom app theme",
    type: "theme",
    editable: true,
    defaultValue: null,
    category: "view",
    subcategory: "GENERAL"
  },
  {
    key: "mainZoom",
    label: "File List Zoom",
    desc: "Size of files in the file list",
    type: "number",
    min: 1,
    unit: "px",
    editable: true,
    defaultValue: 20,
    category: "view",
    subcategory: "GENERAL"
  },
  {
    key: "completedSetup",
    label: "Completed settings setup",
    desc: "Wether the settings setup has been completed",
    type: "toggle",
    editable: true,
    defaultValue: false,
    category: "misc",
    subcategory: "GENERAL"
  },
  {
    key: "showDotFiles",
    label: "Show hidden files",
    desc: "Show dotfiles like .git or .config",
    type: "toggle",
    editable: true,
    defaultValue: false,
    category: "view",
    subcategory: "FILES"
  },
  {
    key: "darkenDotFiles",
    label: "Darken hidden files",
    desc: "Darken the text of hidden files",
    type: "toggle",
    editable: true,
    defaultValue: true,
    category: "view",
    subcategory: "FILES"
  },
  {
    key: "startupPath",
    label: "Startup path",
    desc: "Path shown on startup",
    type: "path",
    editable: true,
    defaultValue: "/",
    category: "general",
    subcategory: "GENERAL"
  },
  {
    key: "showDeleteConfirmation",
    label: "Delete confirmation popup",
    desc: "Open a popup to confirm file deletion",
    type: "toggle",
    editable: true,
    defaultValue: true,
    category: "general",
    subcategory: "POPUPS"
  },
  {
    key: "showExecutionConfirmation",
    label: "Execution confirmation popup",
    desc: "Open a popup to confirm execution of files",
    type: "toggle",
    editable: true,
    defaultValue: true,
    category: "general",
    subcategory: "POPUPS"
  },
  {
    key: "showZipBombWarning",
    label: "Zip bomb warning popup",
    desc: "Show a warning before extracting potential zip bombs",
    type: "toggle",
    editable: true,
    defaultValue: true,
    category: "general",
    subcategory: "POPUPS"
  },
  {
    key: "customFont",
    label: "Custom font",
    desc: "Enter a custom font name",
    type: "text",
    editable: true,
    defaultValue: "",
    category: "view",
    subcategory: "GENERAL"
  }
]

export function buildForSettings() {
  const editableSettings = settings.filter((setting) => setting.editable)

  return settingsCategories.map(([id, subcategories]) => ({
    id,
    label: id[0].toUpperCase() + id.slice(1),
    settings: subcategories.flatMap((subcategory) => [
      { type: "label", label: subcategory },
      ...editableSettings.filter(
        (setting) => setting.category === id && setting.subcategory === subcategory
      )
    ])
  }))
}
export function getDefaultValues() {
  return Object.fromEntries(settings.map((setting) => [setting.key, setting.defaultValue]))
}
export function getSetting(key) {
  return settings.find((setting) => setting.key === key)
}

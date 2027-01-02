// Tells the page it is open in the Windows app, and how many graphics chips this computer has: a web page is only told the one in use.
const { contextBridge, ipcRenderer } = require("electron");
contextBridge.exposeInMainWorld("rigHeroApp", ipcRenderer.sendSync("rig-hero"));

import { join, dirname } from 'path'
import { fileURLToPath } from 'url'
import { app, BrowserWindow, shell } from 'electron'


const IS_MACOS = process.platform === 'darwin'
let mainWindow: BrowserWindow | null = null


const installExtensions = async () => {
  try {
    const {
      installExtension,
      REDUX_DEVTOOLS,
      REACT_DEVELOPER_TOOLS
    } = await import('electron-devtools-installer')

    const options = {
      forceDownload: true,
      loadExtensionOptions: { allowFileAccess: true }
    }

    const extensions = await installExtension([
      REDUX_DEVTOOLS,
      REACT_DEVELOPER_TOOLS
    ], options)

    console.log('Added extensions: ', extensions
      .map(n => n.name)
      .join(', '))
  } catch (err) {
    console.error('Failed to install devtools extensions:',
      err)
  }
}

async function createWindow() {
  console.log('Electron __dirname:', __dirname)

  mainWindow = new BrowserWindow({
    width: 960,
    height: 780,
    minWidth: 960,
    minHeight: 260,

    show: false,
    frame: false,
    transparent: true,
    hasShadow: true,

    titleBarStyle: IS_MACOS ? 'hidden' : 'default',
    titleBarOverlay: IS_MACOS ,
    backgroundColor: '#15181F',
    trafficLightPosition: {
      x: 15,
      y: 20
    },

    webPreferences: {
      preload: join(__dirname, '../preload/index.mjs'),
      experimentalFeatures: true,
      sandbox: false,
    }
  })

  if (process.env.ELECTRON_RENDERER_URL) {
    mainWindow.loadURL(process.env.ELECTRON_RENDERER_URL)
    mainWindow.webContents.openDevTools()

  } else {
    mainWindow.loadFile(join(
      __dirname, '../renderer/index.html'))
  }

  mainWindow.webContents.on('did-finish-load', () => {
    mainWindow!.show()
    mainWindow!.focus()
  })

  mainWindow.on('closed', () => {
    mainWindow = null
  })

  // Make all links open in the browser, not in the app itself
  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https:')) shell.openExternal(url)
    return { action: 'deny' }
  })
}

app.whenReady()
  .then(async () => {
    if (!app.isPackaged && import.meta.env.DEV)
      await installExtensions()

    await createWindow()
  })
  .catch(err => console.error('Startup failed: ', err))

app.on('window-all-closed', () => {
  mainWindow = null

  if (process.platform !== 'darwin') app.quit()
})

app.on('activate', () => {
  const allWindows = BrowserWindow.getAllWindows()

  if (allWindows.length) allWindows[0].focus()
  else createWindow()
})

app.on('second-instance', () => {
  if (mainWindow) mainWindow.isMinimized()
    ? mainWindow.restore()
    : mainWindow.focus()
})

const { app, BrowserWindow, dialog, ipcMain, protocol, session } = require('electron')
const { extname, join, resolve, sep } = require('node:path')
const { readFile, stat, writeFile } = require('node:fs/promises')
const { openWorkspace } = require('./database.cjs')

const origin = 'xperience://workspace'
const renderer = resolve(__dirname, '../dist-desktop')
const maxArchiveBytes = 256 * 1024 * 1024
const assetTypes = new Map(Object.entries({
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.png': 'image/png', '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.ico': 'image/x-icon',
}))
protocol.registerSchemesAsPrivileged([{ scheme: 'xperience', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }])

if (!app.requestSingleInstanceLock()) app.quit()
else app.whenReady().then(start).catch(error => {
  dialog.showErrorBox('Xperience', error.message)
  app.quit()
})

async function start() {
  const workspace = openWorkspace(join(app.getPath('userData'), 'workspace.sqlite'))
  app.once('will-quit', workspace.close)

  protocol.handle('xperience', async request => {
    const url = new URL(request.url)
    if (url.host !== 'workspace' || request.method !== 'GET') return new Response(null, { status: 404 })
    if (url.pathname === '/local-media') {
      const path = url.searchParams.get('path')
      const file = path && path.length <= 1024 ? workspace.media(path) : undefined
      return file
        ? new Response(file.bytes, { headers: { 'Content-Type': file.mime, 'X-Content-Type-Options': 'nosniff' } })
        : new Response(null, { status: 404 })
    }
    const pathname = url.pathname === '/' ? '/desktop.html' : decodeURIComponent(url.pathname)
    const filename = resolve(renderer, `.${pathname}`)
    const type = assetTypes.get(extname(filename))
    if (!type || !filename.startsWith(renderer + sep)) return new Response(null, { status: 404 })
    try {
      const body = await readFile(filename)
      return new Response(body, { headers: { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' } })
    } catch (error) {
      if (error.code !== 'ENOENT' && error.code !== 'EISDIR') throw error
      return new Response(null, { status: 404 })
    }
  })

  session.defaultSession.webRequest.onBeforeRequest((details, callback) => {
    const url = new URL(details.url)
    callback({ cancel: !['xperience:', 'data:', 'blob:'].includes(url.protocol) })
  })
  session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
  const mainWindow = new BrowserWindow({
    width: 1440, height: 900, minWidth: 850, minHeight: 620, backgroundColor: '#111111',
    webPreferences: { preload: join(__dirname, 'preload.cjs'), sandbox: true, contextIsolation: true, nodeIntegration: false },
  })
  mainWindow.webContents.setWindowOpenHandler(() => ({ action: 'deny' }))
  mainWindow.webContents.on('will-navigate', event => event.preventDefault())
  mainWindow.webContents.on('will-attach-webview', event => event.preventDefault())
  app.on('second-instance', () => {
    if (mainWindow.isMinimized()) mainWindow.restore()
    mainWindow.focus()
  })

  function handle(name, handler) {
    ipcMain.handle(`workspace:${name}`, (event, ...args) => {
      if (event.sender !== mainWindow.webContents || event.senderFrame !== mainWindow.webContents.mainFrame
        || !event.senderFrame.url.startsWith(`${origin}/`)) throw new Error('Untrusted workspace request')
      return handler(...args)
    })
  }
  for (const name of ['list', 'upsert', 'remove', 'removeWhere', 'clear', 'clearAll', 'deleteTradingPlan', 'saveMedia']) handle(name, workspace[name])
  handle('importArchive', async () => {
    const selection = await dialog.showOpenDialog(mainWindow, { properties: ['openFile'], filters: [{ name: 'Xperience', extensions: ['xperience'] }] })
    if (selection.canceled) return null
    const file = selection.filePaths[0]
    if ((await stat(file)).size > maxArchiveBytes) throw new Error('Archive exceeds 256 MB')
    return workspace.importArchive(JSON.parse(await readFile(file, 'utf8')))
  })
  handle('exportArchive', async () => {
    const selection = await dialog.showSaveDialog(mainWindow, { defaultPath: 'Xperience.xperience', filters: [{ name: 'Xperience', extensions: ['xperience'] }] })
    if (selection.canceled) return false
    const archive = JSON.stringify(workspace.exportArchive())
    if (Buffer.byteLength(archive) > maxArchiveBytes) throw new Error('Archive exceeds 256 MB')
    await writeFile(selection.filePath, archive, { flag: 'wx' })
    return true
  })

  await mainWindow.loadURL(`${origin}/`)
}

app.on('window-all-closed', () => app.quit())

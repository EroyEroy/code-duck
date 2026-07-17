import { test, expect, _electron as electron, type ElectronApplication } from '@playwright/test'
import { IPC } from '../src/shared/ipc'

/** The sprite each wing layer is showing, in DOM order. */
const wingSprites = (): string[] =>
  [...document.querySelectorAll('.duck .layer')]
    .map((el) => ({ el, url: getComputedStyle(el).backgroundImage }))
    .filter(({ url }) => url.includes('wing-'))
    .filter(({ el }) => getComputedStyle(el).opacity !== '0')
    .map(({ url }) => (url.includes('wing-down') ? 'down' : 'up'))

/**
 * Boots the real app — built output, real main process — and checks the window
 * comes up configured the way the overlay needs.
 *
 * The unit tests cover counting and the mood rules; what they cannot catch is
 * main failing to boot at all: a bad rollup external, a preload that will not
 * load under sandbox, a renderer URL nothing is listening on. All three have
 * bitten this project already, so they get a test.
 */
let app: ElectronApplication

test.beforeEach(async () => {
  app = await electron.launch({ args: ['.'] })
})

test.afterEach(async () => {
  await app.close()
})

test('opens a window with the duck in it', async () => {
  const page = await app.firstWindow()
  await expect(page.locator('.duck')).toBeVisible()
})

test('every duck layer actually loads', async () => {
  // Asserting the elements exist is not enough: an absolute asset URL resolves
  // against the drive root under file://, so the duck can go invisible in a
  // packaged build while every element is still present and nothing errors.
  // That happened. Load each bitmap and check the bytes are really there.
  const page = await app.firstWindow()
  await page.waitForSelector('.duck .layer')

  const results = await page.evaluate(async () => {
    const urls = [...document.querySelectorAll('.duck .layer')].map(
      (el) => getComputedStyle(el).backgroundImage.match(/url\("?(.+?)"?\)/)?.[1] ?? null
    )

    return Promise.all(
      [...new Set(urls)].map(async (url) => {
        if (!url) return { url, ok: false }
        const ok = await new Promise<boolean>((resolve) => {
          const img = new Image()
          img.onload = () => resolve(img.naturalWidth > 0)
          img.onerror = () => resolve(false)
          img.src = url
        })
        return { url, ok }
      })
    )
  })

  expect(results.length).toBeGreaterThan(0)
  for (const layer of results) {
    expect(layer, `layer failed to load from ${layer.url}`).toMatchObject({ ok: true })
  }
})

test('the overlay floats above everything and is not resizable', async () => {
  const page = await app.firstWindow()
  await page.waitForSelector('.duck')

  const props = await app.evaluate(({ BrowserWindow }) => {
    const win = BrowserWindow.getAllWindows()[0]
    return {
      alwaysOnTop: win?.isAlwaysOnTop(),
      resizable: win?.isResizable()
    }
  })

  expect(props.alwaysOnTop).toBe(true)
  expect(props.resizable).toBe(false)

  // The window is created hidden and shown on ready-to-show, which lands a beat
  // after the DOM is queryable — so poll rather than assert on the first read.
  await expect
    .poll(() => app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0]?.isVisible()))
    .toBe(true)
})

test('exposes only the companion API to the renderer, never ipcRenderer', async () => {
  // contextIsolation is what stops anything but preload/index.ts from reaching
  // the keystroke feed. If this regresses, the privacy boundary is decorative.
  const page = await app.firstWindow()
  await page.waitForSelector('.duck')

  const exposed = await page.evaluate(() => ({
    hasCompanion: typeof window.companion === 'object',
    methods: Object.keys(window.companion ?? {}).sort(),
    hasRequire: 'require' in window,
    hasIpcRenderer: 'ipcRenderer' in window,
    hasProcess: 'process' in window
  }))

  expect(exposed.hasCompanion).toBe(true)
  expect(exposed.methods).toEqual(['onGaze', 'onInput', 'quit'])
  expect(exposed.hasRequire).toBe(false)
  expect(exposed.hasIpcRenderer).toBe(false)
  expect(exposed.hasProcess).toBe(false)
})

test('a keystroke taps exactly one wing', async () => {
  // The duck's whole point. This drives a batch the way the global hook does,
  // because the tap lasts 90ms — far too short to catch by screenshotting, which
  // is how it went unnoticed that the pressed wing was not rendering at all.
  const page = await app.firstWindow()
  await page.waitForSelector('.duck')

  // At rest: both wings raised, neither pressed.
  expect((await page.evaluate(wingSprites)).sort()).toEqual(['up', 'up'])

  await app.evaluate(({ BrowserWindow }, channel) => {
    BrowserWindow.getAllWindows()[0]?.webContents.send(channel, {
      at: Date.now(),
      counts: { type: 3, newline: 0, delete: 0, nav: 0, modifier: 0 },
      total: 3
    })
  }, IPC.InputBatch as string)

  // Exactly one pressed wing and one raised one. Sorted rather than in DOM order
  // because which side taps first is the machine's business, not this test's.
  //
  // The invariant that matters is the count: two visible wings, never three. The
  // bug was the raised wing staying put underneath the pressed one, giving the
  // duck a spare.
  await expect.poll(() => page.evaluate(wingSprites).then((w) => w.sort())).toEqual(['down', 'up'])
})

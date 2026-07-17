import { resolve } from 'node:path'
import { defineConfig } from 'electron-vite'
import react from '@vitejs/plugin-react'

const shared = resolve('src/shared')

/**
 * Only two things must stay outside the bundle, so we list them rather than
 * leaning on automatic dependency externalization (which fights with an explicit
 * rollupOptions.external — whichever is set last silently wins):
 *
 *  - electron: provided by the runtime. It also lives in devDependencies, so
 *    auto-externalization skips it and rollup inlines the npm launcher shim —
 *    the one whose job is to download the binary. The app then tries to install
 *    Electron from inside itself on startup and dies.
 *  - uiohook-napi: loads a .node prebuild at runtime; bundling it breaks resolution.
 *
 * Everything else is pure JS and is bundled in on purpose: fewer moving parts to
 * package, and nothing to unpack from the asar.
 */
const MAIN_EXTERNAL = ['electron', 'uiohook-napi']

export default defineConfig({
  main: {
    resolve: { alias: { '@shared': shared } },
    build: {
      externalizeDeps: false,
      rollupOptions: {
        external: MAIN_EXTERNAL,
        input: resolve('src/main/index.ts')
      }
    }
  },

  preload: {
    resolve: { alias: { '@shared': shared } },
    build: {
      // A sandboxed preload cannot require() anything out of node_modules, so
      // everything except electron itself has to be bundled in.
      externalizeDeps: false,
      rollupOptions: {
        external: ['electron'],
        input: resolve('src/preload/index.ts'),
        // Sandboxed preload must be CommonJS, and "type": "module" would make a
        // .js file ESM — hence the explicit .cjs extension.
        output: { format: 'cjs', entryFileNames: 'index.cjs' }
      }
    }
  },

  renderer: {
    root: resolve('src/renderer'),
    // Bind IPv4 explicitly. Vite otherwise listens on [::1] only, while Chromium
    // resolves "localhost" to 127.0.0.1 — the window then fails to load in dev
    // with ERR_CONNECTION_REFUSED even though the server is up.
    server: { host: '127.0.0.1', port: 5173, strictPort: true },
    // Sprites live in assets/ so both processes read one place: Vite serves them
    // to the renderer at /duck/*.png, while main loads assets/duck/duck-ico.png
    // off disk for the tray.
    publicDir: resolve('assets'),
    plugins: [react()],
    resolve: {
      alias: { '@shared': shared, '@': resolve('src/renderer/src') }
    },
    build: {
      rollupOptions: { input: resolve('src/renderer/index.html') }
    }
  }
})

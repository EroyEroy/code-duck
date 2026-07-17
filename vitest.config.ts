import { resolve } from 'node:path'
import { defineConfig } from 'vitest/config'

// Only the pure modules are unit-tested here: the classifier and the companion
// state machine. Neither imports Electron, so no app boot is needed.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts']
  },
  resolve: {
    alias: { '@shared': resolve('src/shared') }
  }
})

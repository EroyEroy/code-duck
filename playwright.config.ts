import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  // Two instances would fight over the single-instance lock and the global
  // keyboard hook, so these run one at a time.
  workers: 1,
  fullyParallel: false,
  timeout: 30_000,
  reporter: process.env.CI ? 'list' : 'line'
})

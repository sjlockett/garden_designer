import { defineConfig } from '@playwright/test'

export default defineConfig({
  testDir: './e2e',
  timeout: 60_000,
  // One app window at a time: parallel windows take focus from each other, and walk mode's mouse
  // capture is released when its window loses focus.
  workers: 1,
  reporter: 'list',
  // The performance check is slow and machine-dependent: run it with npm run test:perf.
  testIgnore: 'perf.spec.ts'
})

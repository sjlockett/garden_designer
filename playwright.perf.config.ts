import { defineConfig } from '@playwright/test'
import base from './playwright.config'

/** The performance check only (npm run test:perf); the default config leaves it out. */
export default defineConfig({ ...base, testIgnore: undefined, testMatch: 'perf.spec.ts', timeout: 120_000 })

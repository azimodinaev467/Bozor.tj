import { existsSync } from 'node:fs'
import { defineConfig } from 'vitest/config'

if (existsSync(new URL('.env', import.meta.url))) process.loadEnvFile(new URL('.env', import.meta.url))

export default defineConfig({ test: { testTimeout: 30_000, hookTimeout: 120_000 } })

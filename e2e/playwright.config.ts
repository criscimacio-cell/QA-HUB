import { defineConfig } from '@playwright/test'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

// A separate port and a fresh temporary data folder, so tests never touch your real data.
const PORT = 8799
const dataDir = mkdtempSync(join(tmpdir(), 'qa-companion-e2e-'))

export default defineConfig({
  testDir: './tests',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://127.0.0.1:${PORT}`,
    trace: 'off',
  },
  webServer: {
    // Requires a built frontend (npm run build in ../frontend); scripts/test.sh does both.
    command: 'uv run python -m app',
    cwd: '../backend',
    url: `http://127.0.0.1:${PORT}/api/v1/health`,
    reuseExistingServer: false,
    timeout: 30_000,
    env: {
      QA_COMPANION_PORT: String(PORT),
      QA_COMPANION_DATA_DIR: dataDir,
      // Nothing listens on port 9: AI shows "Not reachable" on every machine, so results
      // do not depend on whether Ollama is running.
      QA_COMPANION_OLLAMA_URL: 'http://127.0.0.1:9',
    },
  },
})

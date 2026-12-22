import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { applyAccent, applyTheme, followSystemTheme } from '../theme/theme'
import { api, ApiError, type Settings, type SettingsPatch, type Theme } from './api'

interface SettingsState {
  settings: Settings | null
  loadError: ApiError | null
  reload: () => Promise<void>
  update: (patch: SettingsPatch) => Promise<Settings>
}

const SettingsContext = createContext<SettingsState | null>(null)

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<Settings | null>(null)
  const [loadError, setLoadError] = useState<ApiError | null>(null)
  const themeRef = useRef<Theme>('system')

  const accept = useCallback((s: Settings) => {
    themeRef.current = s.theme
    applyTheme(s.theme)
    applyAccent(s.accent ?? 'crimson')
    setSettings(s)
  }, [])

  const reload = useCallback(async () => {
    try {
      accept(await api.getSettings())
      setLoadError(null)
    } catch (e) {
      setLoadError(e as ApiError)
    }
  }, [accept])

  const update = useCallback(
    async (patch: SettingsPatch) => {
      const s = await api.patchSettings(patch)
      accept(s)
      return s
    },
    [accept],
  )

  useEffect(() => {
    void reload()
    return followSystemTheme(() => themeRef.current)
  }, [reload])

  return (
    <SettingsContext.Provider value={{ settings, loadError, reload, update }}>{children}</SettingsContext.Provider>
  )
}

export function useSettings(): SettingsState {
  const ctx = useContext(SettingsContext)
  if (!ctx) throw new Error('useSettings must be used inside SettingsProvider')
  return ctx
}

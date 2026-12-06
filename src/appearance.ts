export const appearanceOptions = [
  { id: 'coc', name: 'CoC', description: '深海触须、秘仪之眼与旧档案金线。' },
  { id: 'dnd', name: 'D&D', description: '剑盾、法阵与羊皮纸上的黄铜镶边。' },
] as const

export type AppearanceTheme = typeof appearanceOptions[number]['id']

const storageKey = (userId: number) => `trpg-chat:appearance:${userId}`
const lastAppearanceKey = 'trpg-chat:appearance:last'

export function readAppearance(userId?: number): AppearanceTheme {
  try {
    const key = userId === undefined ? lastAppearanceKey : storageKey(userId)
    if (localStorage.getItem(key) === 'dnd') return 'dnd'
  } catch {
    // The theme still works for the current session when storage is unavailable.
  }
  return 'coc'
}

export function applyAppearance(theme: AppearanceTheme) {
  document.documentElement.dataset.theme = theme
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',
    getComputedStyle(document.documentElement).getPropertyValue('--background').trim())
}

export function rememberAppearance(theme: AppearanceTheme) {
  applyAppearance(theme)
  try {
    localStorage.setItem(lastAppearanceKey, theme)
  } catch {
    // The current page retains the theme in memory.
  }
}

export function saveAppearance(userId: number, theme: AppearanceTheme) {
  rememberAppearance(theme)
  try {
    localStorage.setItem(storageKey(userId), theme)
  } catch {
    // The current workspace retains the choice in memory.
  }
}

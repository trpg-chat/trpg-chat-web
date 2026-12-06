export const appearanceOptions = [
  { id: 'coc', name: 'CoC', description: '深海触须、秘仪之眼与旧档案金线。' },
  { id: 'dnd', name: 'D&D', description: '剑盾、法阵与羊皮纸上的黄铜镶边。' },
] as const

export type AppearanceTheme = typeof appearanceOptions[number]['id']

const storageKey = (userId: number) => `trpg-chat:appearance:${userId}`

export function readAppearance(userId: number): AppearanceTheme {
  try {
    if (localStorage.getItem(storageKey(userId)) === 'dnd') return 'dnd'
  } catch {
    // The theme still works for the current session when storage is unavailable.
  }
  return 'coc'
}

export function saveAppearance(userId: number, theme: AppearanceTheme) {
  try {
    localStorage.setItem(storageKey(userId), theme)
  } catch {
    // The current workspace retains the choice in memory.
  }
}

import type { AbilityRoll, CharacterCreation } from './characterCreationTypes'

// Attribute rolls remain the standard CoC seventh-edition creation rolls;
// occupation recipes and formulas below follow the user's CY23.3Plus workbook.
const abilities = [
  { key: 'str', label: '力量 STR' }, { key: 'con', label: '体质 CON' },
  { key: 'siz', label: '体型 SIZ' }, { key: 'dex', label: '敏捷 DEX' },
  { key: 'app', label: '外貌 APP' }, { key: 'int', label: '智力 INT' },
  { key: 'pow', label: '意志 POW' }, { key: 'edu', label: '教育 EDU' },
]


export const cocCharacterCreation: CharacterCreation = {
  careerLabel: '职业',
  // The dedicated CoC editor lazily loads occupation data from the backend.
  presets: [],
  abilities,
  rollAbilities: die => {
    const roll = (key: string, label: string, twoDice = false): AbilityRoll => {
      const dice = Array.from({ length: twoDice ? 2 : 3 }, () => die(6))
      const total = dice.reduce((sum, value) => sum + value, twoDice ? 6 : 0) * 5
      return { key, label: `${label}（${twoDice ? '(2D6+6)' : '3D6'} × 5）`, value: String(total), dice }
    }
    // These are the base rolls, before the player's age adjustments and EDU checks.
    return [
      ...abilities.map(({ key, label }) => roll(key, label, ['siz', 'int', 'edu'].includes(key))),
      roll('luck_initial', '起始幸运'),
    ]
  },
}

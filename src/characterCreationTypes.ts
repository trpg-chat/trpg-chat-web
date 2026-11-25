import type { SheetValues } from './characterSheetTypes'

export interface AbilityRoll {
  key: string
  label: string
  value: string
  dice?: number[]
}

export interface CareerPreset {
  id: string
  label: string
  patch: (values: SheetValues) => SheetValues
  description?: (values: SheetValues) => string
  creditRatingRange?: readonly [number, number]
  skills?: { key: string; label: string }[]
  skillCount?: number
  recommendedAbilities?: number[]
  allocateSkills?: (values: SheetValues) => { patch: SheetValues; summary: string } | { reason: string }
}

export interface BackgroundPreset extends CareerPreset {
  abilityKeys: string[]
}

export interface CharacterCreation {
  careerLabel: string
  presets: CareerPreset[]
  abilities: { key: string; label: string }[]
  rollAbilities?: (die: (sides: number) => number) => AbilityRoll[]
  standardArray?: number[]
  species?: CareerPreset[]
  backgrounds?: BackgroundPreset[]
}

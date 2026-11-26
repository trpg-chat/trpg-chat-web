import type { BackgroundPreset, CareerPreset, CharacterCreation } from './characterCreationTypes'
import type { SheetValues } from './characterSheetTypes'

// D&D 2024 Basic Rules, first-class creation (not multiclass advancement).
// https://www.dndbeyond.com/sources/dnd/br-2024/character-classes
// https://www.dndbeyond.com/sources/dnd/br-2024/character-origins
// https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character
const abilities = [
  { key: 'strength', label: '力量 STR' }, { key: 'dexterity', label: '敏捷 DEX' },
  { key: 'constitution', label: '体质 CON' }, { key: 'intelligence', label: '智力 INT' },
  { key: 'wisdom', label: '感知 WIS' }, { key: 'charisma', label: '魅力 CHA' },
]

const skillNames = {
  acrobatics: '体操', animalHandling: '驯兽', arcana: '奥秘', athletics: '运动',
  deception: '欺瞒', history: '历史', insight: '洞悉', intimidation: '威吓',
  investigation: '调查', medicine: '医药', nature: '自然', perception: '察觉',
  performance: '表演', persuasion: '游说', religion: '宗教', sleightOfHand: '巧手',
  stealth: '隐匿', survival: '求生',
}
type Skill = keyof typeof skillNames
const skillOptions = (skills: Skill[]) => skills.map(key => ({ key: `${key}Training`, label: skillNames[key] }))

interface ClassDefinition {
  id: string
  label: string
  die: number
  saves: string[]
  skills: Skill[]
  skillCount: number
  training: string
  casting?: string
  choices?: string
}

const classes: ClassDefinition[] = [
  {
    id: 'barbarian', label: '野蛮人', die: 12, saves: ['strength', 'constitution'],
    skills: ['animalHandling', 'athletics', 'intimidation', 'nature', 'perception', 'survival'], skillCount: 2,
    training: '护甲：轻甲、中甲、盾牌；武器：简易武器、军用武器。',
    choices: '另选两种武器精通。',
  },
  {
    id: 'bard', label: '吟游诗人', die: 8, saves: ['dexterity', 'charisma'],
    skills: Object.keys(skillNames) as Skill[], skillCount: 3,
    training: '护甲：轻甲；武器：简易武器；工具：自选三种乐器（待选）。', casting: 'charisma',
    choices: '另选三种乐器、戏法和准备法术。',
  },
  {
    id: 'cleric', label: '牧师', die: 8, saves: ['wisdom', 'charisma'],
    skills: ['history', 'insight', 'medicine', 'persuasion', 'religion'], skillCount: 2,
    training: '护甲：轻甲、中甲、盾牌；武器：简易武器。', casting: 'wisdom',
    choices: '另选神圣职能（保护者或奇术师），并选择戏法和准备法术；保护者的重甲及军用武器训练需补填。',
  },
  {
    id: 'druid', label: '德鲁伊', die: 8, saves: ['intelligence', 'wisdom'],
    skills: ['arcana', 'animalHandling', 'insight', 'medicine', 'nature', 'perception', 'religion', 'survival'], skillCount: 2,
    training: '护甲：轻甲、盾牌；武器：简易武器；工具：草药工具。', casting: 'wisdom',
    choices: '另选原初职能（术士或卫士），并选择戏法和准备法术；卫士的中甲及军用武器训练需补填。',
  },
  {
    id: 'fighter', label: '战士', die: 10, saves: ['strength', 'constitution'],
    skills: ['acrobatics', 'animalHandling', 'athletics', 'history', 'insight', 'intimidation', 'persuasion', 'perception', 'survival'], skillCount: 2,
    training: '护甲：轻甲、中甲、重甲、盾牌；武器：简易武器、军用武器。',
    choices: '另选战斗风格专长和三种武器精通。',
  },
  {
    id: 'monk', label: '武僧', die: 8, saves: ['strength', 'dexterity'],
    skills: ['acrobatics', 'athletics', 'history', 'insight', 'religion', 'stealth'], skillCount: 2,
    training: '护甲：无；武器：简易武器、具有轻型属性的军用武器；工具：自选一种工匠工具或乐器（待选）。',
    choices: '另选一种工匠工具或乐器。',
  },
  {
    id: 'paladin', label: '圣武士', die: 10, saves: ['wisdom', 'charisma'],
    skills: ['athletics', 'insight', 'intimidation', 'medicine', 'persuasion', 'religion'], skillCount: 2,
    training: '护甲：轻甲、中甲、重甲、盾牌；武器：简易武器、军用武器。', casting: 'charisma',
    choices: '另选两种武器精通和准备法术。',
  },
  {
    id: 'ranger', label: '游侠', die: 10, saves: ['strength', 'dexterity'],
    skills: ['animalHandling', 'athletics', 'insight', 'investigation', 'nature', 'perception', 'stealth', 'survival'], skillCount: 3,
    training: '护甲：轻甲、中甲、盾牌；武器：简易武器、军用武器。', casting: 'wisdom',
    choices: '另选两种武器精通和准备法术。',
  },
  {
    id: 'rogue', label: '游荡者', die: 8, saves: ['dexterity', 'intelligence'],
    skills: ['acrobatics', 'athletics', 'deception', 'insight', 'intimidation', 'investigation', 'perception', 'persuasion', 'sleightOfHand', 'stealth'], skillCount: 4,
    training: '护甲：轻甲；武器：简易武器、具有灵巧或轻型属性的军用武器；工具：盗贼工具。',
    choices: '另选两项已熟练技能获得专精、两种武器精通及盗贼黑话给予的另一门语言。',
  },
  {
    id: 'sorcerer', label: '术士', die: 6, saves: ['constitution', 'charisma'],
    skills: ['arcana', 'deception', 'insight', 'intimidation', 'persuasion', 'religion'], skillCount: 2,
    training: '护甲：无；武器：简易武器。', casting: 'charisma',
    choices: '另选戏法和准备法术。',
  },
  {
    id: 'warlock', label: '邪术师', die: 8, saves: ['wisdom', 'charisma'],
    skills: ['arcana', 'deception', 'history', 'intimidation', 'investigation', 'nature', 'religion'], skillCount: 2,
    training: '护甲：轻甲；武器：简易武器。', casting: 'charisma',
    choices: '另选魔能祈唤、戏法和准备法术；契约魔法使用独立法术位。',
  },
  {
    id: 'wizard', label: '法师', die: 6, saves: ['intelligence', 'wisdom'],
    skills: ['arcana', 'history', 'insight', 'investigation', 'medicine', 'nature', 'religion'], skillCount: 2,
    training: '护甲：无；武器：简易武器。', casting: 'intelligence',
    choices: '另选戏法、法术书法术和准备法术。',
  },
]

const constitutionModifier = (values: SheetValues) => {
  const score = values.constitution?.trim() ? Number(values.constitution) : 10
  return Math.floor((Math.min(30, Math.max(1, Number.isFinite(score) ? score : 10)) - 10) / 2)
}

// Only a known first-level character has a deterministic HP total here. Feats
// and other exceptional HP modifiers are intentionally left to the sheet editor.
const firstLevelHitPoints = (values: SheetValues, definition: ClassDefinition): SheetValues => {
  if (Number(values.level) !== 1) return {}
  const dwarfBonus = values.species === '矮人' ? 1 : 0
  const hp = String(definition.die + constitutionModifier(values) + dwarfBonus)
  return { maxHitPoints: hp, hitDice: `d${definition.die} × 1` }
}

// Basic Rules, Standard Array by Class (STR, DEX, CON, INT, WIS, CHA).
const recommendedAbilities: Record<string, number[]> = {
  barbarian: [15, 13, 14, 10, 12, 8],
  bard: [8, 14, 12, 13, 10, 15],
  cleric: [14, 8, 13, 10, 15, 12],
  druid: [8, 12, 14, 13, 15, 10],
  fighter: [15, 14, 13, 8, 10, 12],
  monk: [12, 15, 13, 10, 14, 8],
  paladin: [15, 10, 13, 8, 12, 14],
  ranger: [12, 15, 13, 8, 14, 10],
  rogue: [12, 15, 13, 14, 10, 8],
  sorcerer: [10, 13, 14, 8, 12, 15],
  warlock: [8, 14, 13, 12, 10, 15],
  wizard: [8, 12, 13, 15, 14, 10],
}

const classPresets: CareerPreset[] = classes.map(definition => ({
  id: definition.id,
  label: definition.label,
  recommendedAbilities: recommendedAbilities[definition.id],
  skills: skillOptions(definition.skills),
  skillCount: definition.skillCount,
  description: values => `初始职业：${definition.skillCount} 项技能自选；生命骰 d${definition.die}。`
    + (Number(values.level) === 1 ? `1 级基础生命值 = ${definition.die} + 体质调整值（矮人另加 1）。` : '高等级生命值与生命骰数量需手动填写。')
    + `起始装备需另选。${definition.choices ?? ''}`,
  patch: values => {
    const next: SheetValues = {
      class: definition.label, equipmentTraining: definition.training,
      spellcastingAbility: definition.casting ?? 'none',
    }
    for (const ability of abilities) {
      next[`${ability.key}SaveTraining`] = definition.saves.includes(ability.key) ? 'proficient' : 'none'
    }
    return { ...next, ...firstLevelHitPoints(values, definition) }
  },
}))

const speciesPreset = (id: string, label: string, speed: number, size: string | undefined, description: string): CareerPreset => ({
  id, label, description: () => description,
  patch: values => {
    const next: SheetValues = { species: label, speed: String(speed), ...(size ? { size } : {}) }
    const definition = classes.find(entry => entry.label === values.class)
    return { ...next, ...(definition ? firstLevelHitPoints({ ...values, ...next }, definition) : {}) }
  },
})

const species: CareerPreset[] = [
  speciesPreset('dragonborn', '龙裔', 30, '中型', '另选龙类祖先，并记录吐息、抗性和黑暗视觉等物种特性。'),
  speciesPreset('dwarf', '矮人', 30, '中型', '重算 1 级生命值时计入矮人坚韧的 +1。高等级生命和黑暗视觉等物种特性需补填。'),
  speciesPreset('elf', '精灵', 30, '中型', '另选精灵血统和敏锐感官的一项技能；木精灵速度改为 35 尺。记录血统法术、黑暗视觉等特性。'),
  speciesPreset('gnome', '侏儒', 30, '小型', '另选侏儒血统与血统施法属性；记录血统法术、黑暗视觉等物种特性。'),
  speciesPreset('goliath', '歌利亚', 35, '中型', '另选巨人祖先，并记录强大体格等物种特性。'),
  speciesPreset('halfling', '半身人', 30, '小型', '记录幸运、勇敢等物种特性。'),
  speciesPreset('human', '人类', 30, undefined, '体型需选择小型或中型；另选一项技能和一个起源专长，并记录足智多谋等物种特性。'),
  speciesPreset('orc', '兽人', 30, '中型', '记录肾上腺素激增、坚韧不屈和黑暗视觉等物种特性。'),
  speciesPreset('tiefling', '提夫林', 30, undefined, '体型需选择小型或中型；另选邪魔遗赠及施法属性，并记录血统法术、黑暗视觉等物种特性。'),
]

const backgroundPreset = (
  id: string, label: string, abilityKeys: string[], fixedSkills: Skill[], description: string,
): BackgroundPreset => ({
  id, label, abilityKeys, description: () => description,
  patch: values => {
    const next: SheetValues = { background: label }
    for (const skill of fixedSkills) {
      const key = `${skill}Training`
      next[key] = values[key] === 'expertise' ? 'expertise' : 'proficient'
    }
    return next
  },
})

const backgrounds: BackgroundPreset[] = [
  backgroundPreset('acolyte', '侍僧', ['intelligence', 'wisdom', 'charisma'], ['insight', 'religion'],
    '技能：洞悉、宗教。工具：书法工具。起源专长：魔法学徒（牧师），需另选法术和施法属性。起始装备另选。'),
  backgroundPreset('criminal', '罪犯', ['dexterity', 'constitution', 'intelligence'], ['sleightOfHand', 'stealth'],
    '技能：巧手、隐匿。工具：盗贼工具。起源专长：警觉。起始装备另选。'),
  backgroundPreset('sage', '贤者', ['constitution', 'intelligence', 'wisdom'], ['arcana', 'history'],
    '技能：奥秘、历史。工具：书法工具。起源专长：魔法学徒（法师），需另选法术和施法属性。起始装备另选。'),
  backgroundPreset('soldier', '士兵', ['strength', 'dexterity', 'constitution'], ['athletics', 'intimidation'],
    '技能：运动、威吓。工具：自选一种游戏工具。起源专长：凶蛮打手。起始装备另选。'),
]

export const dndCharacterCreation: CharacterCreation = {
  careerLabel: '初始职业', presets: classPresets, abilities, species, backgrounds,
  standardArray: [15, 14, 13, 12, 10, 8],
  rollAbilities: die => abilities.map(ability => {
    const dice = Array.from({ length: 4 }, () => die(6))
    const value = dice.reduce((total, value) => total + value, 0) - Math.min(...dice)
    return { ...ability, value: String(value), dice }
  }),
}

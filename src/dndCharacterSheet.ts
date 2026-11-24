import type { CharacterTemplate, SheetField, SheetValues } from './characterSheetTypes'

// Baseline D&D 2024 arithmetic. Class/species/feat exceptions remain manual.
// https://www.dndbeyond.com/sources/dnd/br-2024/playing-the-game
// https://www.dndbeyond.com/sources/dnd/br-2024/creating-a-character
const abilities = [
  ['strength', '力量 STR'], ['dexterity', '敏捷 DEX'], ['constitution', '体质 CON'],
  ['intelligence', '智力 INT'], ['wisdom', '感知 WIS'], ['charisma', '魅力 CHA'],
] as const
type Ability = typeof abilities[number][0]

const skills: ReadonlyArray<readonly [string, string, Ability]> = [
  ['acrobatics', '体操', 'dexterity'], ['animalHandling', '驯兽', 'wisdom'],
  ['arcana', '奥秘', 'intelligence'], ['athletics', '运动', 'strength'],
  ['deception', '欺瞒', 'charisma'], ['history', '历史', 'intelligence'],
  ['insight', '洞悉', 'wisdom'], ['intimidation', '威吓', 'charisma'],
  ['investigation', '调查', 'intelligence'], ['medicine', '医药', 'wisdom'],
  ['nature', '自然', 'intelligence'], ['perception', '察觉', 'wisdom'],
  ['performance', '表演', 'charisma'], ['persuasion', '游说', 'charisma'],
  ['religion', '宗教', 'intelligence'], ['sleightOfHand', '巧手', 'dexterity'],
  ['stealth', '隐匿', 'dexterity'], ['survival', '求生', 'wisdom'],
]

const numberValue = (values: SheetValues, key: string, fallback = 0): number => {
  const raw = values[key]
  const parsed = raw?.trim() ? Number(raw) : fallback
  return Number.isFinite(parsed) ? parsed : fallback
}
const signed = (value: number) => value >= 0 ? `+${value}` : String(value)
const abilityModifier = (values: SheetValues, ability: Ability) =>
  Math.floor((Math.min(30, Math.max(1, numberValue(values, ability, 10))) - 10) / 2)
const proficiencyBonus = (values: SheetValues) =>
  2 + Math.floor((Math.min(20, Math.max(1, Math.floor(numberValue(values, 'level', 1)))) - 1) / 4)
const skillBonus = (values: SheetValues, skill: string, ability: Ability) => {
  const training = values[`${skill}Training`]
  const multiplier = training === 'expertise' ? 2 : training === 'proficient' ? 1 : 0
  return abilityModifier(values, ability) + proficiencyBonus(values) * multiplier
    + numberValue(values, `${skill}Bonus`)
}
const numeric = (key: string, label: string, defaultValue = '0', min?: number, max?: number): SheetField =>
  ({ key, label, kind: 'number', defaultValue, min, max })
const text = (key: string, label: string): SheetField => ({ key, label })
const notes = (key: string, label: string): SheetField => ({ key, label, kind: 'textarea' })

export const dndCharacterSheet: CharacterTemplate = {
  title: 'D&D 2024 基础角色卡',
  sections: [
    {
      title: '角色资料',
      fields: [
        text('class', '职业 / 兼职及各职业等级'),
        text('subclass', '子职'), numeric('level', '角色总等级', '1', 1, 20),
        numeric('experience', '经验值 XP', '0', 0), text('species', '种族 / 物种'),
        text('background', '背景'), text('alignment', '阵营'), text('size', '体型'),
        text('age', '年龄'), text('appearance', '外貌'), text('languages', '语言'),
      ],
    },
    {
      title: '六项属性与豁免',
      fields: abilities.flatMap(([ability, label]): SheetField[] => [
        {
          ...numeric(ability, label, '10', 1, 30),
          detail: values => `属性调整值 ${signed(abilityModifier(values, ability))}`,
        },
        {
          key: `${ability}SaveTraining`, label: `${label}豁免`, kind: 'select', defaultValue: 'none',
          options: [{ value: 'none', label: '不熟练' }, { value: 'proficient', label: '熟练' }],
          detail: values => `豁免加值 ${signed(abilityModifier(values, ability)
            + (values[`${ability}SaveTraining`] === 'proficient' ? proficiencyBonus(values) : 0)
            + numberValue(values, `${ability}SaveBonus`))}`,
        },
        numeric(`${ability}SaveBonus`, `${label}豁免额外加值`),
      ]),
    },
    {
      title: '战斗与状态',
      fields: [
        numeric('armorClass', '护甲等级 AC（按装备 / 特性填写）', '', 0),
        numeric('hitPoints', '当前生命值 HP', '', 0), numeric('maxHitPoints', '生命值上限', '', 0),
        numeric('temporaryHitPoints', '临时生命值', '0', 0),
        text('hitDice', '生命骰（如 d10 × 3，兼职可分别记录）'),
        text('remainingHitDice', '剩余生命骰'), numeric('speed', '步行速度（尺）', '', 0),
        text('otherSpeeds', '其他速度（攀爬 / 游泳 / 飞行等）'),
        numeric('initiativeBonus', '先攻额外加值'), numeric('passivePerceptionBonus', '被动察觉额外加值'),
        {
          key: 'heroicInspiration', label: '英雄激励', kind: 'select', defaultValue: 'no',
          options: [{ value: 'no', label: '无' }, { value: 'yes', label: '有' }],
        },
        numeric('deathSaveSuccesses', '死亡豁免成功次数', '0', 0, 3),
        numeric('deathSaveFailures', '死亡豁免失败次数', '0', 0, 3),
        numeric('exhaustion', '力竭等级（惩罚由掷骰时应用）', '0', 0, 6),
        text('conditions', '当前状态'), text('senses', '特殊感官 / 黑暗视觉'),
        notes('defenses', '抗性、易伤、免疫与防御特性'),
      ],
    },
    {
      title: '技能熟练与加值',
      fields: skills.flatMap(([skill, label, ability]): SheetField[] => [
        {
          key: `${skill}Training`, label: `${label}（${abilities.find(([key]) => key === ability)?.[1]}）`,
          kind: 'select', defaultValue: 'none',
          options: [
            { value: 'none', label: '不熟练' }, { value: 'proficient', label: '熟练' },
            { value: 'expertise', label: '专精（双倍熟练）' },
          ],
          detail: values => `检定加值 ${signed(skillBonus(values, skill, ability))}`,
        },
        numeric(`${skill}Bonus`, `${label}额外加值（特性 / 魔法等）`),
      ]),
    },
    {
      title: '攻击、装备与能力',
      fields: [
        notes('attacks', '武器与攻击（名称、攻击加值、伤害、伤害类型、射程、精通）'),
        notes('equipmentTraining', '护甲训练、武器及工具熟练'),
        notes('equipment', '装备与物品（数量、重量、同调及消耗）'),
        notes('features', '职业 / 种族特性、专长与资源（上限、剩余、恢复方式）'),
        numeric('copper', '铜币 CP', '0', 0), numeric('silver', '银币 SP', '0', 0),
        numeric('electrum', '琥珀金币 EP', '0', 0), numeric('gold', '金币 GP', '0', 0),
        numeric('platinum', '铂金币 PP', '0', 0),
      ],
    },
    {
      title: '施法',
      fields: [
        {
          key: 'spellcastingAbility', label: '主要施法属性', kind: 'select', defaultValue: 'none',
          options: [{ value: 'none', label: '无 / 不适用' },
            ...abilities.map(([value, label]) => ({ value, label }))],
        },
        numeric('spellAttackBonus', '法术攻击额外加值'), numeric('spellSaveDcBonus', '法术豁免 DC 额外加值'),
        notes('cantrips', '戏法（名称与要点）'),
        notes('spells', '已知 / 准备法术（环阶、名称、施法时间、射程、成分、专注、仪式）'),
        notes('otherSpellcasting', '其他施法来源（兼职属性、攻击加值与 DC）'),
        ...Array.from({ length: 9 }, (_, index) => index + 1).flatMap(level => [
          numeric(`spellSlots${level}Max`, `${level} 环法术位上限`, '0', 0),
          numeric(`spellSlots${level}Remaining`, `${level} 环剩余法术位`, '0', 0),
        ]),
        numeric('pactSlotLevel', '契约魔法法术位环阶', '0', 0, 5),
        numeric('pactSlotsMax', '契约魔法法术位上限', '0', 0),
        numeric('pactSlotsRemaining', '契约魔法剩余法术位', '0', 0),
      ],
    },
    {
      title: '人物故事与备注',
      fields: [notes('personality', '性格与理想'), notes('bonds', '羁绊、组织与关系'),
        notes('backstory', '经历与目标'), notes('notes', '冒险笔记与特殊规则')],
    },
  ],
  metrics: values => {
    const pb = proficiencyBonus(values)
    const spellAbility = abilities.find(([key]) => key === values.spellcastingAbility)?.[0]
    const spellModifier = spellAbility ? abilityModifier(values, spellAbility) : undefined
    return [
      { label: '熟练加值', value: signed(pb) },
      { label: '先攻', value: signed(abilityModifier(values, 'dexterity') + numberValue(values, 'initiativeBonus')) },
      { label: '被动察觉', value: String(10 + skillBonus(values, 'perception', 'wisdom')
        + numberValue(values, 'passivePerceptionBonus')) },
      { label: '法术攻击', value: spellModifier === undefined ? '—'
        : signed(spellModifier + pb + numberValue(values, 'spellAttackBonus')) },
      { label: '法术豁免 DC', value: spellModifier === undefined ? '—'
        : String(8 + spellModifier + pb + numberValue(values, 'spellSaveDcBonus')) },
    ]
  },
}

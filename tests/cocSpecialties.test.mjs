import assert from 'node:assert/strict'
import test from 'node:test'
import { build } from 'esbuild'
import { fileURLToPath } from 'node:url'

const result = await build({
  stdin: {
    contents: "export * from './cocSpecialties'; export * from './cocSkillPoints'",
    resolveDir: fileURLToPath(new URL('../src/', import.meta.url)),
  },
  bundle: true, format: 'esm', write: false,
})
const { cocSpecialtyOptions, cocSkillRows, getCocSkillBase, readCocSkillPoints, writeCocSkillPoints, cocSkillValidationError,
  preferredCocRifleKey, cocAllocatedSkillPoints, cocFirearmSlots, cocProficiencies, cocSkillSlots, searchCocSpecialties } = await import(
  `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
)

test('each named specialty slot has distinct editable suggestions, including numbered rows', () => {
  for (const row of cocSkillRows.filter(row => row.specialty)) {
    const choices = cocSpecialtyOptions(row.key)
    assert.ok(choices.length > 1, row.key)
    assert.equal(choices.length, new Set(choices).size)
  }
  assert.deepEqual(cocSpecialtyOptions('art_craft_three'), cocSpecialtyOptions('art_craft'))
  assert.deepEqual(cocSpecialtyOptions('language_own'), cocSpecialtyOptions('language_other_two'))
})

const skill = key => cocSkillRows.find(row => row.key === key)
const save = values => writeCocSkillPoints(values, readCocSkillPoints(values))

test('all combat specialties use the printed percentage in every numbered slot', () => {
  const expected = {
    fighting_other: { 斧: 15, 链锯: 10, 连枷: 10, 绞索: 15, 矛: 20, 剑: 20, 鞭: 5 },
    firearms_other: { 弓术: 15, 喷火器: 10, 重武器: 10, 机枪: 10, '步枪 / 霰弹枪': 25, 冲锋枪: 15 },
  }
  for (const [group, options] of Object.entries(expected)) {
    assert.deepEqual(Object.keys(options).sort(), [...cocSpecialtyOptions(group)].sort())
    for (const suffix of ['', '_two', '_three']) {
      const row = skill(group + suffix)
      for (const [name, base] of Object.entries(options)) assert.equal(getCocSkillBase(row, { [row.specialty]: name }), base)
      assert.equal(getCocSkillBase(row, { [row.specialty]: '自定义' }), 0)
    }
  }
  for (const name of ['数学', '數學', 'ＭＡＴＨＳ', 'Mathematics']) assert.equal(getCocSkillBase(skill('science_two'), { science_two_specialty: name }), 10)
  for (const name of ['密码学', '取证科学', '气象学']) {
    assert.ok(cocSpecialtyOptions('science').includes(name))
    assert.equal(getCocSkillBase(skill('science'), { science_specialty: name }), 1)
  }
})

test('only a matching historical allocation earns the omitted base and migration is idempotent', () => {
  for (const [key, name, oldBase, newBase] of [['firearms_other_two', 'Shotgun', 0, 25], ['science', '數學', 1, 10]]) {
    const data = { [key + '_specialty']: name, [key]: String(oldBase + 12), coc_skill_parts: JSON.stringify({ [key]: [3, 5] }),
      coc_interest_allocations: JSON.stringify({ [key]: 4 }) }
    const migrated = save(data)
    assert.equal(migrated[key], String(newBase + 12))
    assert.deepEqual(JSON.parse(migrated.coc_skill_parts)[key], [3, 5])
    assert.deepEqual(save(migrated), migrated)
    const interestOnly = save({ [key + '_specialty']: name, [key]: String(oldBase + 4), coc_interest_allocations: data.coc_interest_allocations })
    assert.equal(interestOnly[key], String(newBase + 4))
    const manual = { [key + '_specialty']: name, [key]: '12' }
    assert.equal(save(manual)[key], '12')
    assert.deepEqual(save(save(manual)), save(manual))
    assert.equal(save({ ...data, coc_skill_bases: JSON.stringify({ [key]: oldBase }) })[key], data[key])
  }
})

test('classic era omits default modern skills and retains old investments', () => {
  for (const era of ['1920 年代', '１９２６', '煤氣燈', 'Victorian']) {
    const card = { era, computer_use: '5', electronics: '1' }
    assert.equal(save(card).computer_use, undefined)
    assert.equal(save(card).electronics, undefined)
    const old = { ...card, electronics: '30' }
    assert.equal(save(old).electronics, '30')
    assert.equal(cocSkillValidationError(old, readCocSkillPoints(old), undefined, old), undefined)
    const points = readCocSkillPoints(old)
    points.interest.electronics = 1
    assert.match(cocSkillValidationError(old, points, undefined, old), /时代/)
  }
  for (const era of ['', '现代', '自定义世界']) {
    assert.equal(save({ era }).computer_use, '5')
    assert.equal(save({ era }).electronics, '1')
  }
})

test('a manual campaign total below historical spending remains usable without refunding points', () => {
  const old = { firearms_other_specialty: '步枪', firearms_other: '10', coc_skill_parts: '{"firearms_other":[30,2]}' }
  const saved = save(old)
  assert.equal(saved.firearms_other, '10')
  assert.deepEqual(JSON.parse(saved.coc_skill_parts), { firearms_other: [30, 2] })
  assert.deepEqual(save(saved), saved)
  const updated = readCocSkillPoints(saved)
  updated.parts.firearms_other[0] = 32
  assert.equal(writeCocSkillPoints(saved, updated).firearms_other, '59')
})

test('named specialty validation respects choices, occupational restrictions, and legacy rows', () => {
  const data = { coc_occupation_preset: 'photographer', art_craft_specialty: '木工' }
  const photographer = { id: 'photographer', name: '摄影师', marks: { '技艺①': '摄影', '科学①': '生物' }, groups: [] }
  const points = readCocSkillPoints(data)
  points.parts.art_craft = [10, 0]
  assert.match(cocSkillValidationError(data, points, photographer), /摄影/)
  assert.equal(cocSkillValidationError({ ...data, art_craft_specialty: '攝影' }, points, photographer), undefined)
  assert.match(cocSkillValidationError({ ...data, art_craft_specialty: '' }, points, photographer), /请填写/)
  assert.equal(cocSkillValidationError({ ...data, art_craft_specialty: '摄影', science_specialty: '生物学' }, points, photographer), undefined)
  const duplicate = { firearms_other_specialty: '步枪', firearms_other_two_specialty: ' Shotgun ' }
  assert.match(cocSkillValidationError(duplicate, readCocSkillPoints(duplicate)), /相同/)
  assert.equal(cocSkillValidationError(duplicate, readCocSkillPoints(duplicate), undefined, duplicate), undefined)
  const legacy = { ...data, art_craft_specialty: '', art_craft: '15', coc_skill_parts: '{"art_craft":[10,0]}' }
  assert.equal(cocSkillValidationError(legacy, readCocSkillPoints(legacy), photographer, legacy), undefined)
  assert.match(cocSkillValidationError({ coc_career_choices: '{"group-1":["science"]}' }, readCocSkillPoints({})), /请填写/)
})

test('legacy rifle aliases use one proficiency and one set of budget entries', () => {
  const card = { firearms_rifle_shotgun: '48', firearms_other: '17', firearms_other_specialty: '来复枪',
    coc_skill_parts: '{"firearms_other":[12,0],"firearms_rifle_shotgun":[20,0]}',
    coc_interest_allocations: '{"firearms_other":5,"firearms_rifle_shotgun":3}' }
  const points = readCocSkillPoints(card)
  assert.equal(writeCocSkillPoints(card, points).firearms_other, '17')
  assert.equal(preferredCocRifleKey(card, points), 'firearms_rifle_shotgun')
  assert.deepEqual(cocAllocatedSkillPoints(card, points), { occupation: 20, interest: 3 })
  const manual = { ...card, firearms_rifle_shotgun: '95', coc_skill_parts: '{"firearms_other":[12,0]}', coc_interest_allocations: '{"firearms_other":5}' }
  assert.equal(preferredCocRifleKey(manual, readCocSkillPoints(manual)), 'firearms_other')
  const saved = save(manual)
  assert.equal(saved.firearms_rifle_shotgun, '95')
  assert.equal(preferredCocRifleKey(saved, readCocSkillPoints(saved)), 'firearms_other')
  const withCredit = { ...card, occupation_points: '50', credit_rating: '30' }
  assert.deepEqual(readCocSkillPoints(withCredit).parts.credit_rating, [30, 0])
})

test('rifles use the same three editable shooting slots, including searchable translations', () => {
  const empty = {}
  const slots = data => cocFirearmSlots(data, readCocSkillPoints(data))
  assert.deepEqual(slots(empty).map(slot => slot.key), ['firearms_other', 'firearms_other_two', 'firearms_other_three'])
  for (const slot of slots(empty)) {
    assert.equal(slot.rifle, false)
    for (const term of ['步枪', '散弹', '霰彈', 'shotg', '來復']) {
      assert.deepEqual(searchCocSpecialties(slot.key, term), ['步枪 / 霰弹枪'])
    }
    const selected = { [slot.key + '_specialty']: '步枪 / 霰弹枪' }
    const saved = save(selected)
    assert.equal(saved[slot.key], '25')
    assert.equal(saved.firearms_rifle_shotgun, undefined)
    assert.equal(slots(saved).find(row => row.rifle).key, slot.key)
  }
  const occupied = { firearms_other_specialty: '机枪', firearms_other_two_specialty: '弓术', firearms_other_three_specialty: '冲锋枪' }
  const legacy = { ...occupied, firearms_rifle_shotgun: '55' }
  assert.equal(slots(legacy).length, 3)
  assert.ok(slots(legacy).every(slot => !slot.rifle))
  assert.equal(save(legacy).firearms_rifle_shotgun, '55')
  delete legacy.firearms_other_two_specialty
  legacy.firearms_other_two = '0'
  assert.equal(slots(legacy).find(slot => slot.rifle).key, 'firearms_other_two')
  assert.equal(slots(legacy).find(slot => slot.rifle).source, 'firearms_rifle_shotgun')
})

test('a saved duplicate keeps the original underlying record while the active rifle can gain points', () => {
  const saved = { firearms_rifle_shotgun: '55', firearms_other: ' 17 ', firearms_other_specialty: ' Shotgun ',
    coc_skill_parts: '{"firearms_rifle_shotgun":[25,5],"firearms_other":[12,0]}', coc_interest_allocations: '{"firearms_other":5}' }
  const points = readCocSkillPoints(saved)
  points.interest.firearms_rifle_shotgun = 2
  assert.equal(cocSkillValidationError(saved, points, undefined, saved), undefined)
  const output = writeCocSkillPoints(saved, points)
  assert.equal(output.firearms_rifle_shotgun, '57')
  assert.equal(output.firearms_other, ' 17 ')
  assert.equal(output.firearms_other_specialty, ' Shotgun ')
  assert.deepEqual(JSON.parse(output.coc_skill_parts).firearms_other, [12, 0])
  assert.deepEqual(cocAllocatedSkillPoints(output, readCocSkillPoints(output)), { occupation: 25, interest: 2 })
  assert.equal(cocFirearmSlots(output, readCocSkillPoints(output)).filter(slot => slot.rifle).length, 1)
  const twoSlots = { firearms_other_specialty: '来复枪', firearms_other: '55', firearms_other_three_specialty: 'Shotgun', firearms_other_three: '30' }
  const layout = cocFirearmSlots(twoSlots, readCocSkillPoints(twoSlots))
  assert.equal(layout.length, 3)
  assert.equal(layout[0].keepRifle, true)
  assert.equal(layout[1].frozen, false)
  assert.equal(layout[2].frozen, true)
  assert.equal(save(twoSlots).firearms_other_three, '30')
})

test('absent totals can be rebuilt from authoring metadata, while invalid characteristics provide no derived defaults', () => {
  const card = { firearms_other_specialty: 'shotgun', coc_skill_parts: '{"firearms_other":[7,0]}', dex: '0', edu: '0x10' }
  const rebuilt = save(card)
  assert.equal(rebuilt.firearms_other, '32')
  assert.equal(rebuilt.dodge, undefined)
  assert.equal(rebuilt.language_own, undefined)
  assert.equal(save({ dex: '62.0', edu: '7e1' }).dodge, '31')
})

test('occupation hints prioritize known suggestions without altering the shared list', () => {
  assert.equal(cocSpecialtyOptions('science_two', '生物')[0], '生物学')
  assert.equal(cocSpecialtyOptions('art_craft', '摄影')[0], '摄影')
  assert.deepEqual(cocSpecialtyOptions('art_craft', '自定义提示'), cocSpecialtyOptions('art_craft'))
  assert.equal(cocSpecialtyOptions('science')[0], '数学')
})

test('the same canonical specialty is searchable across slots and counts once on historical cards', () => {
  for (const [group, name, alias, official] of [
    ['fighting_other', '斧', 'ＡＸＥ', 15], ['firearms_other', '机枪', 'machine gun', 10],
    ['science', '物理学', 'physics', 1], ['art_craft', '摄影', '攝影', 5], ['language_other', '英语', 'English', 1],
  ]) {
    const second = group + '_two', third = group + '_three'
    const data = { [group + '_specialty']: name, [group]: ' 81 ', [second + '_specialty']: alias, [second]: String(official + 9),
      coc_skill_parts: JSON.stringify({ [group]: [0, 0], [second]: [3, 2] }),
      coc_interest_allocations: JSON.stringify({ [group]: 0, [second]: 4 }) }
    const points = readCocSkillPoints(data)
    assert.ok(searchCocSpecialties(third, alias).includes(name))
    assert.equal(getCocSkillBase(skill(second), data), official)
    assert.equal(cocProficiencies(data, points).get(group).source, second)
    assert.deepEqual(cocAllocatedSkillPoints(data, points), { occupation: 3, interest: 4 })
    const slots = cocSkillSlots(data, points)
    assert.equal(slots.find(row => row.key === group).frozen, true)
    assert.equal(slots.find(row => row.key === second).locked, true)
    assert.equal(slots.find(row => row.key === third).frozen, false)
    assert.match(cocSkillValidationError(data, points), /相同/)
    points.interest[second] = 6
    assert.equal(cocSkillValidationError(data, points, undefined, data), undefined)
    const saved = writeCocSkillPoints(data, points)
    assert.equal(saved[second], String(official + 11))
    assert.equal(saved[group], ' 81 ')
    assert.deepEqual(JSON.parse(saved.coc_skill_parts)[group], [0, 0])
    assert.equal(JSON.parse(saved.coc_interest_allocations)[group], 0)
    assert.deepEqual(save(saved), saved)
    points.parts[second] = [0, 0]
    delete points.interest[second]
    assert.match(cocSkillValidationError(data, points, undefined, data), /有效记录/)
  }
})

test('fixed fighting and handgun rows can read a legacy slot while preserving its history and base', () => {
  for (const [key, slot, name, base] of [
    ['fighting_brawl', 'fighting_other_three', 'Brawling', 25], ['firearms_handgun', 'firearms_other_two', '手槍', 20],
  ]) {
    const data = { [key]: ' ' + base + ' ', [slot + '_specialty']: name, [slot]: '51' }
    const points = readCocSkillPoints(data)
    const layout = cocSkillSlots(data, points)
    assert.equal(layout.find(row => row.key === key).source, slot)
    assert.equal(layout.find(row => row.key === slot).frozen, true)
    assert.match(cocSkillValidationError(data, points), /固定技能栏/)
    points.interest[slot] = 1
    assert.equal(cocSkillValidationError(data, points, undefined, data), undefined)
    const saved = writeCocSkillPoints(data, points)
    assert.equal(saved[key], data[key])
    assert.equal(saved[slot], '52')
    assert.equal(cocAllocatedSkillPoints(saved, readCocSkillPoints(saved)).interest, 1)
  }
})

test('same spellings in different departments and related occupational options remain independent', () => {
  const card = { edu: '75', language_own_name: 'English', language_other_specialty: '英语', lore_specialty: 'xyz',
    science_specialty: 'xyz', pilot_specialty: '船艇', art_craft_specialty: '写作', art_craft_two_specialty: '文学' }
  assert.equal(cocSkillValidationError(card, readCocSkillPoints(card)), undefined)
  assert.deepEqual(searchCocSpecialties('pilot', '飛機'), ['飞行器'])
  assert.deepEqual(searchCocSpecialties('survival', 'sea'), ['海上'])
  assert.deepEqual(searchCocSpecialties('lore', 'folklore'), ['民间传说'])
  assert.deepEqual(searchCocSpecialties('language_own', '英語'), ['英语'])
  const custom = { ...card, science_three_specialty: 'Ｘ Y Z' }
  assert.match(cocSkillValidationError(custom, readCocSkillPoints(custom)), /相同/)
})

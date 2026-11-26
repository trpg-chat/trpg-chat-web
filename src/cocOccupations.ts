import type { SheetValues } from './characterSheetTypes'

export type OccupationAttribute = 'app' | 'dex' | 'pow' | 'str'

export interface Occupation {
  id: string
  label: string
  credit: [number, number]
  skills: string
  allocation: string[]
  specialties?: SheetValues
  attributes?: OccupationAttribute[]
  modernOnly?: boolean
}

const socialSkills = '魅惑、话术、恐吓、说服'
const interpersonal = `社交技能四选一（${socialSkills}）`
const twoInterpersonal = `社交技能四选二（${socialSkills}）`
const dexOrStr: OccupationAttribute[] = ['dex', 'str']

// Keeper Rulebook (7th edition), "Sample Occupations", pp. 40–41.
// Each allocation selects eight eligible skills, resolving choices for the suggested build.
export const cocOccupations: Occupation[] = [
  { id: 'antiquarian', label: '古董收藏家', credit: [30, 70],
    skills: `估价、艺术/手艺（任选专长）、历史、图书馆使用、外语、${interpersonal}、侦查、另选一项技能`,
    allocation: ['appraise', 'art_craft', 'history', 'library_use', 'language_other', 'persuade', 'spot_hidden', 'archaeology'],
    specialties: { art_craft_specialty: '修复', language_other_specialty: '拉丁语' } },
  { id: 'artist', label: '艺术家', credit: [9, 50], attributes: ['pow', 'dex'],
    skills: `艺术/手艺（任选专长）、历史或博物学、${interpersonal}、外语、心理学、侦查、另选两项技能`,
    allocation: ['art_craft', 'history', 'charm', 'language_other', 'psychology', 'spot_hidden', 'appraise', 'library_use'],
    specialties: { art_craft_specialty: '绘画', language_other_specialty: '法语' } },
  { id: 'athlete', label: '运动员', credit: [9, 70], attributes: dexOrStr,
    skills: `攀爬、跳跃、格斗（斗殴）、骑术、${interpersonal}、游泳、投掷、另选一项技能`,
    allocation: ['climb', 'jump', 'fighting_brawl', 'ride', 'charm', 'swim', 'throw', 'first_aid'] },
  { id: 'author', label: '作家', credit: [9, 30],
    skills: '艺术/手艺（文学）、历史、图书馆使用、博物学或神秘学、外语、母语、心理学、另选一项技能',
    allocation: ['art_craft', 'history', 'library_use', 'occult', 'language_other', 'language_own', 'psychology', 'listen'],
    specialties: { art_craft_specialty: '文学', language_other_specialty: '法语' } },
  { id: 'clergy', label: '神职人员', credit: [9, 60],
    skills: `会计、历史、图书馆使用、聆听、外语、${interpersonal}、心理学、另选一项技能`,
    allocation: ['accounting', 'history', 'library_use', 'listen', 'language_other', 'persuade', 'psychology', 'first_aid'],
    specialties: { language_other_specialty: '拉丁语' } },
  { id: 'criminal', label: '犯罪者', credit: [5, 65], attributes: dexOrStr,
    skills: `${interpersonal}、心理学、侦查、潜行；另从估价、乔装、格斗、射击、锁匠、机械维修、妙手中选择四项专长`,
    allocation: ['fast_talk', 'psychology', 'spot_hidden', 'stealth', 'disguise', 'fighting_brawl', 'locksmith', 'sleight_of_hand'] },
  { id: 'dilettante', label: '业余爱好者', credit: [50, 99], attributes: ['app'],
    skills: `艺术/手艺（任选专长）、射击、外语、骑术、${interpersonal}、另选三项技能`,
    allocation: ['art_craft', 'firearms_rifle_shotgun', 'language_other', 'ride', 'charm', 'appraise', 'history', 'navigate'],
    specialties: { art_craft_specialty: '摄影', language_other_specialty: '法语' } },
  { id: 'doctor', label: '医生', credit: [30, 80],
    skills: '急救、外语（拉丁语）、医学、心理学、科学（生物学）、科学（药学）、另选两项学术或个人专长技能',
    allocation: ['first_aid', 'language_other', 'medicine', 'psychology', 'science', 'science_pharmacy', 'psychoanalysis', 'library_use'],
    specialties: { language_other_specialty: '拉丁语', science_specialty: '生物学' } },
  { id: 'drifter', label: '流浪者', credit: [0, 5], attributes: ['app', ...dexOrStr],
    skills: `攀爬、跳跃、聆听、导航、${interpersonal}、潜行、另选两项技能`,
    allocation: ['climb', 'jump', 'listen', 'navigate', 'fast_talk', 'stealth', 'spot_hidden', 'first_aid'] },
  { id: 'engineer', label: '工程师', credit: [30, 60],
    skills: '艺术/手艺（制图）、电气维修、图书馆使用、机械维修、操作重型机械、科学（工程学）、科学（物理学）、另选一项技能',
    allocation: ['art_craft', 'electrical_repair', 'library_use', 'mechanical_repair', 'operate_heavy_machinery', 'science', 'science_physics', 'spot_hidden'],
    specialties: { art_craft_specialty: '制图', science_specialty: '工程学' } },
  { id: 'entertainer', label: '演艺人员', credit: [9, 70], attributes: ['app'],
    skills: `艺术/手艺（表演）、乔装、${twoInterpersonal}、聆听、心理学、另选两项技能`,
    allocation: ['art_craft', 'disguise', 'charm', 'fast_talk', 'listen', 'psychology', 'sleight_of_hand', 'spot_hidden'],
    specialties: { art_craft_specialty: '表演' } },
  { id: 'farmer', label: '农民', credit: [9, 30], attributes: dexOrStr,
    skills: `艺术/手艺（耕作）、汽车驾驶或驾驶马车、${interpersonal}、机械维修、博物学、操作重型机械、追踪、另选一项技能`,
    allocation: ['art_craft', 'drive_auto', 'persuade', 'mechanical_repair', 'natural_world', 'operate_heavy_machinery', 'track', 'first_aid'],
    specialties: { art_craft_specialty: '耕作' } },
  { id: 'hacker', label: '黑客', credit: [10, 70], modernOnly: true,
    skills: `计算机使用、电气维修、电子学、图书馆使用、侦查、${interpersonal}、另选两项技能`,
    allocation: ['computer_use', 'electrical_repair', 'electronics', 'library_use', 'spot_hidden', 'fast_talk', 'accounting', 'mechanical_repair'] },
  { id: 'journalist', label: '记者', credit: [9, 30],
    skills: `艺术/手艺（摄影）、历史、图书馆使用、母语、${interpersonal}、心理学、另选两项技能`,
    allocation: ['art_craft', 'history', 'library_use', 'language_own', 'fast_talk', 'psychology', 'listen', 'spot_hidden'],
    specialties: { art_craft_specialty: '摄影' } },
  { id: 'lawyer', label: '律师', credit: [30, 80],
    skills: `会计、法律、图书馆使用、${twoInterpersonal}、心理学、另选两项技能`,
    allocation: ['accounting', 'law', 'library_use', 'persuade', 'fast_talk', 'psychology', 'history', 'listen'] },
  { id: 'librarian', label: '图书管理员', credit: [9, 35],
    skills: '会计、图书馆使用、外语、母语、另选四项个人专长或研究领域相关的技能',
    allocation: ['accounting', 'library_use', 'language_other', 'language_own', 'history', 'anthropology', 'archaeology', 'occult'],
    specialties: { language_other_specialty: '拉丁语' } },
  { id: 'military-officer', label: '军官', credit: [20, 70], attributes: dexOrStr,
    skills: `会计、射击、导航、${twoInterpersonal}、心理学、生存、另选一项技能`,
    allocation: ['accounting', 'firearms_handgun', 'navigate', 'intimidate', 'persuade', 'psychology', 'survival', 'first_aid'],
    specialties: { survival_specialty: '林地' } },
  { id: 'missionary', label: '传教士', credit: [0, 30],
    skills: `艺术/手艺、急救、机械维修、医学、博物学、${interpersonal}、另选两项技能`,
    allocation: ['art_craft', 'first_aid', 'mechanical_repair', 'medicine', 'natural_world', 'persuade', 'language_other', 'navigate'],
    specialties: { art_craft_specialty: '木工', language_other_specialty: '法语' } },
  { id: 'musician', label: '音乐家', credit: [9, 30], attributes: ['dex', 'pow'],
    skills: `艺术/手艺（乐器）、${interpersonal}、聆听、心理学、另选四项技能`,
    allocation: ['art_craft', 'charm', 'listen', 'psychology', 'history', 'accounting', 'language_other', 'spot_hidden'],
    specialties: { art_craft_specialty: '钢琴', language_other_specialty: '意大利语' } },
  { id: 'parapsychologist', label: '超心理学家', credit: [9, 30],
    skills: '人类学、艺术/手艺（摄影）、历史、图书馆使用、神秘学、外语、心理学、另选一项技能',
    allocation: ['anthropology', 'art_craft', 'history', 'library_use', 'occult', 'language_other', 'psychology', 'spot_hidden'],
    specialties: { art_craft_specialty: '摄影', language_other_specialty: '拉丁语' } },
  { id: 'pilot', label: '飞行员', credit: [20, 70], attributes: ['dex'],
    skills: '电气维修、机械维修、导航、操作重型机械、驾驶（飞行器）、科学（天文学）、另选两项技能',
    allocation: ['electrical_repair', 'mechanical_repair', 'navigate', 'operate_heavy_machinery', 'pilot', 'science', 'spot_hidden', 'first_aid'],
    specialties: { pilot_specialty: '民用螺旋桨飞机', science_specialty: '天文学' } },
  { id: 'police-detective', label: '警探', credit: [20, 50], attributes: dexOrStr,
    skills: `艺术/手艺（表演）或乔装、射击（选择专长）、法律、聆听、${interpersonal}、心理学、侦查、另选一项技能`,
    allocation: ['disguise', 'firearms_handgun', 'law', 'listen', 'intimidate', 'psychology', 'spot_hidden', 'first_aid'] },
  { id: 'police-officer', label: '警员', credit: [9, 30], attributes: dexOrStr,
    skills: `格斗（斗殴）、射击、急救、${interpersonal}、法律、心理学、侦查、汽车驾驶或骑术`,
    allocation: ['fighting_brawl', 'firearms_handgun', 'first_aid', 'intimidate', 'law', 'psychology', 'spot_hidden', 'drive_auto'] },
  { id: 'private-investigator', label: '私家侦探', credit: [9, 30], attributes: dexOrStr,
    skills: `艺术/手艺（摄影）、乔装、法律、图书馆使用、${interpersonal}、心理学、侦查、另选一项技能（如锁匠或射击）`,
    allocation: ['art_craft', 'disguise', 'law', 'library_use', 'fast_talk', 'psychology', 'spot_hidden', 'locksmith'],
    specialties: { art_craft_specialty: '摄影' } },
  { id: 'professor', label: '教授', credit: [20, 70],
    skills: '图书馆使用、外语、母语、心理学、另选四项学术或个人专长技能',
    allocation: ['library_use', 'language_other', 'language_own', 'psychology', 'history', 'anthropology', 'archaeology', 'natural_world'],
    specialties: { language_other_specialty: '拉丁语' } },
  { id: 'soldier', label: '士兵', credit: [9, 30], attributes: dexOrStr,
    skills: '攀爬或游泳、闪避、格斗、射击、潜行、生存，再从急救、机械维修、外语中选两项',
    allocation: ['climb', 'dodge', 'fighting_brawl', 'firearms_rifle_shotgun', 'stealth', 'survival', 'first_aid', 'mechanical_repair'],
    specialties: { survival_specialty: '林地' } },
  { id: 'tribe-member', label: '部落成员', credit: [0, 15], attributes: dexOrStr,
    skills: '攀爬、格斗或投掷、博物学、聆听、神秘学、侦查、游泳、生存（任选专长）',
    allocation: ['climb', 'throw', 'natural_world', 'listen', 'occult', 'spot_hidden', 'swim', 'survival'],
    specialties: { survival_specialty: '林地' } },
  { id: 'zealot', label: '狂热者', credit: [0, 30], attributes: ['app', 'pow'],
    skills: `历史、${twoInterpersonal}、心理学、潜行、另选三项技能`,
    allocation: ['history', 'persuade', 'intimidate', 'psychology', 'stealth', 'occult', 'library_use', 'spot_hidden'] },
]

// Skills without a dedicated slot on the built-in sheet, including additional Science specialties.
export const extraOccupationSkills: Record<string, { label: string; base: number }> = {
  operate_heavy_machinery: { label: '操作重型机械', base: 1 },
  science_pharmacy: { label: '科学（药学）', base: 1 },
  science_physics: { label: '科学（物理学）', base: 1 },
}

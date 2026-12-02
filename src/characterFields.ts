import type { SheetField } from './characterSheetTypes'

export const cocPortraitMaxLength = 60000
export const MAX_SCENE_VALUE = 2_147_483_647
export const numeric = (key: string, label: string, max = MAX_SCENE_VALUE, defaultValue = ''): SheetField =>
  ({ key, label, kind: 'number', min: 0, max, defaultValue })

export const cocFields: SheetField[] = [
  numeric('hp_current', '当前生命 HP'),
  numeric('mp_current', '当前魔法 MP'),
  numeric('san_current', '当前理智 SAN', 99),
  numeric('san_day_start', '本游戏日开始时的理智', 99),
  numeric('san_day_loss', '本游戏日累计理智损失'),
  numeric('luck_current', '当前幸运', 99),
  numeric('credit_rating_current', '当前信用评级', 99),
  numeric('armor_current', '当前护甲'),
  numeric('movement_current', '当前移动率 MOV'),
  numeric('cash_current', '当前现金'),
  numeric('ammo_current', '当前弹药'),
  { key: 'conditions', label: '当前状态', kind: 'textarea' },
]

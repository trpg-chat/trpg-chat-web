import type { CocLibraryEntry } from './cocCardRecords'

const originalSpells = [
  {
    name: '余响封瓶', mp_cost: '2', san_cost: '1', casting_time: '1 分钟', other_cost: '一只可密封的玻璃瓶',
    effect: '封存同一房间内刚刚听到的一句声音。打开瓶子时可听见一次原声，随后瓶中只剩静默。封存的声音在下次日出时消失。',
  },
  {
    name: '逆雨足迹', mp_cost: '3', san_cost: '1D3', casting_time: '两轮', other_cost: '一滴雨水',
    effect: '照出指定门槛过去一小时内最近留下的一串足迹。足迹只延伸到门槛两侧各三步，无法显示留下足迹的人的身份。',
  },
  {
    name: '空房借梦', mp_cost: '4', san_cost: '1D3', casting_time: '10 分钟', other_cost: '一张无人使用的椅子',
    effect: '闭眼坐在房中，看见上一个在此入梦的人留下的一帧梦境。守秘人决定可见的画面。该画面只是一段主观记忆，可能混合真实与想象。',
  },
]

export const cocBuiltInSpells: CocLibraryEntry[] = originalSpells.map((spell, index) => ({
  id: -(index + 1), kind: 'SPELL', revision: 1, data: { ...spell, source: '营火原创示例' },
}))

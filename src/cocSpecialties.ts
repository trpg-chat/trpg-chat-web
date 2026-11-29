const languages = ['汉语', '英语', '法语', '德语', '日语', '拉丁语', '希伯来语', '梵语']

// Suggestions for the workbook's free-text specialty slots. Skill totals are stored separately.
const specialties: Record<string, readonly string[]> = {
  art_craft: ['表演', '摄影', '绘画', '书法', '文学', '乐器', '歌唱', '舞蹈', '木工', '厨艺', '制图', '修复', '伪造'],
  fighting_other: ['剑', '矛', '鞭', '链锯'],
  firearms_other: ['弓术', '步枪 / 霰弹枪', '冲锋枪', '机枪'],
  language_own: languages,
  language_other: languages,
  pilot: ['飞行器', '船艇', '热气球'],
  science: ['数学', '生物学', '化学', '物理学', '天文学', '地质学', '动物学', '植物学', '药学', '工程学'],
  survival: ['林地', '山地', '海上', '沙漠', '极地'],
  lore: ['地方传说', '民间传说', '宗教传说'],
}

export function cocSpecialtyOptions(skillKey: string, occupationHint?: string): readonly string[] {
  const options = specialties[skillKey.replace(/_(two|three)$/, '')] ?? []
  // Some workbook hints are abbreviated (e.g. 生物 for 生物学); suggest the complete name.
  const preferred = occupationHint && options.find(option => option === occupationHint
    || option === occupationHint + '学' || option === occupationHint + '语')
  return preferred ? [preferred, ...options.filter(option => option !== preferred)] : options
}

import type { SheetValues } from './characterSheetTypes'

export const assetKeys = [['asset_transport', '交通工具估值'], ['asset_home', '住所估值'], ['asset_luxuries', '奢侈品估值'], ['asset_securities', '股票或证券估值'], ['asset_other', '其他资产估值']]
const money = new Intl.NumberFormat('zh-CN', { maximumFractionDigits: 2 })
// Keeper Rulebook p.47, Table II. The middle four tiers scale cash and assets by CR.
const tiers = [
  { max: 0, living: '身无分文', classic: [0.5, 0, 0.5], modern: [10, 0, 10] },
  { max: 9, living: '拮据', classic: [1, 10, 2], modern: [20, 200, 40] },
  { max: 49, living: '标准', classic: [2, 50, 10], modern: [40, 1000, 200] },
  { max: 89, living: '小康', classic: [5, 500, 50], modern: [100, 10000, 1000] },
  { max: 98, living: '富裕', classic: [20, 2000, 250], modern: [400, 40000, 5000] },
  { max: 99, living: '富豪', classic: [50000, 5000000, 5000], modern: [1000000, 100000000, 100000] },
]

export function financeFields(values: SheetValues) {
  const credit = Number(values.credit_rating || 0)
  const tier = Number.isInteger(credit) && credit >= 0 ? tiers.find(item => credit <= item.max) : undefined
  const era = values.era?.normalize('NFKC').trim() ?? ''
  const amounts = /192\d|二十年代|^(?:古典|经典|經典|classic)$/i.test(era) ? tier?.classic
    : /现代|現代|当代|當代|\b(?:modern|contemporary)\b/i.test(era) ? tier?.modern : undefined
  const cardCurrency = values.currency?.trim() || '美元'
  const isDollar = /^(?:美元|美金|usd|us\$|\$)$/i.test(cardCurrency)
  const rate = Number(values.exchange_rate)
  const convert = !isDollar && Number.isFinite(rate) && rate > 0
  const referenceCurrency = convert ? cardCurrency : '美元'
  const multiplier = credit === 0 || credit === 99 ? 1 : credit
  const format = (amount: number, lowerBound = false) =>
    `${money.format(amount)}${lowerBound ? '+' : ''} ${referenceCurrency}`
  const scale = convert ? rate : 1
  const assets = amounts && amounts[1] * multiplier * scale
  const total = assetKeys.reduce((sum, [key]) => {
    const value = Number(values[key])
    return sum + (Number.isFinite(value) && value >= 0 ? value : 0)
  }, 0)
  return {
    living: tier?.living,
    referenceCash: amounts && format(amounts[0] * multiplier * scale),
    referenceCashHint: !era ? '请在基础信息填写时代，例如 1920 年代或现代。'
      : !tier ? '请检查信用评级是否为 0 至 99 的整数。'
      : !amounts ? '当前时代暂无参考现金表，可手动填写起始现金。' : undefined,
    referenceAssets: assets !== undefined ? format(assets, credit === 99) : undefined,
    referenceSpending: amounts && format(amounts[2] * scale),
    totalAssets: `${money.format(total)} ${cardCurrency}`,
    remaining: assets !== undefined && (isDollar || convert) ? format(assets - total, credit === 99) : undefined,
  }
}

import { cocPortraitMaxLength } from './cocCharacterSheet'
import { playFields } from './characterPlayState'
import type { SheetValues } from './characterSheetTypes'

const format = 'trpg-chat.coc-character'
const version = 1
export const cocCharacterFileMaxBytes = 512 * 1024
const fieldName = /^[A-Za-z][A-Za-z0-9_.-]{0,63}$/
const jpegPrefix = 'data:image/jpeg;base64,'
const jpegBase64 = /^[A-Za-z0-9+/]+={0,2}$/
const jpegFrameMarkers = new Set([0xc0, 0xc1, 0xc2, 0xc3, 0xc5, 0xc6, 0xc7, 0xc9, 0xca, 0xcb, 0xcd, 0xce, 0xcf])
const maxPortraitEdge = 2048
const excludedFields = new Set([
  ...playFields('COC7').map(field => field.key),
  'id', 'owner', 'ownerId', 'owner_id', 'revision', 'shareToken', 'share_token',
  'sessionId', 'session_id', 'channelId', 'channel_id', 'serverId', 'server_id', 'legacyPlayState', 'legacy_play_state',
  'constructor', 'prototype',
])

interface CocCharacterFile {
  sourceRevision: number
  character: { name: string; system: 'COC7'; data: SheetValues }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
}

function validPortrait(value: string) {
  if (value.length > cocPortraitMaxLength || !value.startsWith(jpegPrefix)) return false
  const content = value.slice(jpegPrefix.length)
  if (!jpegBase64.test(content)) return false
  try {
    const bytes = atob(content)
    if (!bytes.startsWith('\xFF\xD8') || !bytes.endsWith('\xFF\xD9')) return false
    // Check the frame dimensions before asking the browser to decode the raster.
    const readShort = (offset: number) => bytes.charCodeAt(offset) * 256 + bytes.charCodeAt(offset + 1)
    let offset = 2
    while (offset + 3 < bytes.length && bytes.charCodeAt(offset) === 0xff) {
      const marker = bytes.charCodeAt(offset + 1)
      if (marker === 0xff) {
        offset++
        continue
      }
      const length = readShort(offset + 2)
      if (length < 2 || offset + 2 + length > bytes.length) return false
      if (jpegFrameMarkers.has(marker) && length >= 8) {
        const height = readShort(offset + 5)
        const width = readShort(offset + 7)
        return width > 0 && width <= maxPortraitEdge && height > 0 && height <= maxPortraitEdge
      }
      offset += 2 + length
    }
    return false
  } catch {
    return false
  }
}

function cardData(data: unknown): SheetValues {
  if (!isObject(data)) throw new Error('文件中的人物卡内容须为对象。')
  const entries = Object.entries(data).filter(([key]) => !excludedFields.has(key))
  if (entries.length > 256) throw new Error('人物卡最多可包含 256 个字段。')
  let characters = 0
  const result: SheetValues = Object.create(null)
  for (const [key, value] of entries) {
    if (!fieldName.test(key) || typeof value !== 'string' || value.includes('\0')) {
      throw new Error('人物卡字段名称或内容类型无效。')
    }
    if (key === 'portrait') {
      if (value && !validPortrait(value)) throw new Error('调查员画像须为有效的 JPEG，最长边不超过 2048 像素，编码后最多 60000 个字符。')
    } else {
      characters += key.length + value.length
      if (value.length > 4000 || characters > 32768) throw new Error('人物卡单个字段最多 4000 个字符，总内容最多 32768 个字符。')
    }
    result[key] = value
  }
  return result
}

export function encodeCocCharacterFile(card: { name: string; revision: number; data: SheetValues }) {
  const content: CocCharacterFile = {
    sourceRevision: card.revision,
    character: { name: card.name, system: 'COC7', data: cardData(card.data) },
  }
  return JSON.stringify({ format, version, ...content }, null, 2)
}

export function decodeCocCharacterFile(text: string): CocCharacterFile {
  let value: unknown
  try {
    value = JSON.parse(text.replace(/^\uFEFF/, ''))
  } catch {
    throw new Error('无法读取 JSON，请选择从营火导出的人物卡文件。')
  }
  if (!isObject(value) || value.format !== format) throw new Error('请选择从营火导出的 CoC 人物卡 JSON 文件。')
  if (value.version !== version) throw new Error('此人物卡文件版本暂不支持。')

  const { character, sourceRevision } = value
  if (!isObject(character) || character.system !== 'COC7') throw new Error('此文件须包含一张 CoC 第七版人物卡。')
  const name = typeof character.name === 'string' ? character.name.trim() : ''
  if (!name || name.length > 80 || name.includes('\0')) throw new Error('人物名称须填写，最多 80 个字符。')
  if (typeof sourceRevision !== 'number' || !Number.isSafeInteger(sourceRevision) || sourceRevision < 1) {
    throw new Error('人物卡文件缺少有效的来源版本。')
  }
  return { sourceRevision, character: { name, system: 'COC7', data: cardData(character.data) } }
}

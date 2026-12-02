# 团录人物卡文件格式 v1

此格式用于在团录中导出和导入一张基础人物卡。文件使用 UTF-8 JSON，导入接受开头的 BOM，文件上限为 512 KiB。以下是使用虚构角色和自编字段的最小示例。

```json
{
  "format": "trpg-chat.coc-character",
  "version": 1,
  "sourceRevision": 1,
  "character": {
    "name": "林澈",
    "system": "COC7",
    "data": {
      "notes": "经营一家夜间修表铺。"
    }
  }
}
```

- format、version 和 character.system 使用示例中的固定值。sourceRevision 是原人物卡的版本号，取大于零的 JavaScript 安全整数。
- character.name 去掉首尾空白后须有 1 至 80 个 UTF-16 代码单元，且不能含 NUL。
- character.data 是字符串键到字符串值的映射。过滤保留字段后最多 256 项。字段名匹配 ^[A-Za-z][A-Za-z0-9_.-]{0,63}$。值不可含 NUL。除 portrait 外，每个值最多 4000 个 UTF-16 代码单元，字段名和值合计最多 32768 个。
- portrait 可以为空，或使用 data:image/jpeg;base64, 开头的 JPEG 数据 URL。导入检查 JPEG 标记及尺寸，两边最长 2048 像素，数据 URL 总长最多 60000 个代码单元。
- 顶层及 character 中的未知属性会被忽略。character.data 中会过滤账号、原卡 ID、分享令牌、场次状态等保留键。其余通过校验的自定义字段可保留。

参考实现位于 src/cocCharacterFile.ts，使用同目录的 characterFields.ts 和 characterSheetTypes.ts。调用方负责在读取文本前检查文件字节数；decodeCocCharacterFile 校验 JSON 内容。

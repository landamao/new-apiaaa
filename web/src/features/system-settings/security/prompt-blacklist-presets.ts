/*
Copyright (C) 2023-2026 QuantumNous

This program is free software: you can redistribute it and/or modify
it under the terms of the GNU Affero General Public License as
published by the Free Software Foundation, either version 3 of the
License, or (at your option) any later version.

This program is distributed in the hope that it will be useful,
but WITHOUT ANY WARRANTY; without even the implied warranty of
MERCHANTABILITY or FITNESS FOR A PARTICULAR PURPOSE. See the
GNU Affero General Public License for more details.

You should have received a copy of the GNU Affero General Public License
along with this program. If not, see <https://www.gnu.org/licenses/>.

For commercial licensing, please contact support@quantumnous.com
*/

/**
 * Common Chinese sexual-content terms that administrators can append to the
 * prompt blacklist with one click. Matching stays a plain substring check,
 * so keep entries specific enough to limit false positives.
 */
export const PROMPT_BLACKLIST_SEXUAL_PRESET = [
  '做爱',
  '做愛',
  '性交',
  '性爱',
  '啪啪啪',
  '打炮',
  '约炮',
  '炮友',
  '草逼',
  '操逼',
  '干逼',
  '肏逼',
  '逼水',
  '淫水',
  '骚逼',
  '鸡巴',
  '肉棒',
  '骚货',
  '婊子',
  '淫荡',
  '淫乱',
  '淫妇',
  '荡妇',
  '妓女',
  '嫖娼',
  '卖淫',
  '招嫖',
  '援交',
  '强奸',
  '轮奸',
  '迷奸',
  '诱奸',
  '乱伦',
  '射精',
  '射了',
  '内射',
  '颜射',
  '口交',
  '肛交',
  '乳交',
  '足交',
  '手淫',
  '自慰',
  '撸管',
  '打飞机',
  '高潮',
  '潮吹',
  '硬了',
  '勃起',
  '发情',
  '淫叫',
  '浪叫',
  '叫床',
  '呻吟',
  '精液',
  '淫秽',
  '色情',
  '黄片',
  '毛片',
  'A片',
  '裸聊',
  '裸照',
  '脱衣舞',
] as const

export const PROMPT_BLACKLIST_MAX_ENTRIES = 512

export type MergePromptBlacklistPresetResult =
  | { ok: true; value: string; added: number }
  | { ok: false; error: 'invalid-json' | 'not-array' | 'too-many' }

/**
 * Appends the preset words that are not already present, keeping the
 * administrator's existing entries and order. Invalid JSON is reported
 * instead of being overwritten so hand-edited lists are never lost.
 */
export function mergePromptBlacklistPreset(
  raw: string,
  preset: readonly string[] = PROMPT_BLACKLIST_SEXUAL_PRESET
): MergePromptBlacklistPresetResult {
  const trimmed = raw.trim()
  let parsed: unknown = []
  if (trimmed !== '') {
    try {
      parsed = JSON.parse(trimmed)
    } catch {
      return { ok: false, error: 'invalid-json' }
    }
  }
  if (
    !Array.isArray(parsed) ||
    parsed.some((entry) => typeof entry !== 'string')
  ) {
    return { ok: false, error: 'not-array' }
  }

  const next = [...(parsed as string[])]
  const seen = new Set(
    next.map((entry) => entry.trim()).filter((entry) => entry !== '')
  )
  let added = 0
  for (const word of preset) {
    const candidate = word.trim()
    if (!candidate || seen.has(candidate)) continue
    seen.add(candidate)
    next.push(candidate)
    added += 1
  }
  if (next.length > PROMPT_BLACKLIST_MAX_ENTRIES) {
    return { ok: false, error: 'too-many' }
  }
  return { ok: true, value: JSON.stringify(next, null, 2), added }
}

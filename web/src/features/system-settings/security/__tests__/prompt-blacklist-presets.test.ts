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
import { describe, expect, test } from 'vitest'

import {
  mergePromptBlacklistPreset,
  PROMPT_BLACKLIST_SEXUAL_PRESET,
} from '../prompt-blacklist-presets'

describe('prompt blacklist sexual preset', () => {
  test('contains the common terms requested for moderation', () => {
    expect(PROMPT_BLACKLIST_SEXUAL_PRESET).toContain('做爱')
    expect(PROMPT_BLACKLIST_SEXUAL_PRESET).toContain('高潮')
    expect(PROMPT_BLACKLIST_SEXUAL_PRESET).toContain('硬了')
    expect(PROMPT_BLACKLIST_SEXUAL_PRESET).toContain('射了')
    expect(PROMPT_BLACKLIST_SEXUAL_PRESET).toContain('射精')
  })

  test('fills an empty list with the whole preset', () => {
    const result = mergePromptBlacklistPreset('')
    expect(result.ok).toBe(true)
    if (!result.ok) return
    expect(result.added).toBe(PROMPT_BLACKLIST_SEXUAL_PRESET.length)
    expect(JSON.parse(result.value)).toEqual([
      ...PROMPT_BLACKLIST_SEXUAL_PRESET,
    ])
  })

  test('keeps existing entries and appends only missing words', () => {
    const result = mergePromptBlacklistPreset(
      JSON.stringify(['custom-word', '做爱']),
      ['做爱', '高潮', '硬了']
    )
    expect(result).toEqual({
      ok: true,
      added: 2,
      value: JSON.stringify(['custom-word', '做爱', '高潮', '硬了'], null, 2),
    })
  })

  test('reports already present presets without changing the list', () => {
    const result = mergePromptBlacklistPreset('["做爱"]', ['做爱'])
    expect(result).toEqual({
      ok: true,
      added: 0,
      value: JSON.stringify(['做爱'], null, 2),
    })
  })

  test('rejects invalid JSON and non-array values instead of overwriting', () => {
    expect(mergePromptBlacklistPreset('not json', ['做爱'])).toEqual({
      ok: false,
      error: 'invalid-json',
    })
    expect(mergePromptBlacklistPreset('{"words":[]}', ['做爱'])).toEqual({
      ok: false,
      error: 'not-array',
    })
    expect(mergePromptBlacklistPreset('[1,2]', ['做爱'])).toEqual({
      ok: false,
      error: 'not-array',
    })
  })

  test('rejects a merge that would exceed 512 entries', () => {
    const existing = Array.from({ length: 512 }, (_, index) => `word-${index}`)
    const result = mergePromptBlacklistPreset(JSON.stringify(existing), [
      '做爱',
    ])
    expect(result).toEqual({ ok: false, error: 'too-many' })
  })
})

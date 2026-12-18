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
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { expect, test } from 'vitest'

import { SettingsPageProvider } from '../../components/settings-page-context'
import { PromptSecuritySection } from '../prompt-security-section'

function Fixture() {
  const [container, setContainer] = useState<HTMLDivElement | null>(null)
  return (
    <>
      <div ref={setContainer} />
      <SettingsPageProvider actionsContainer={container}>
        <PromptSecuritySection
          defaultValues={{
            PromptBlacklist: '["keep-me"]',
            PromptBlacklistMode: 'block',
            SecureContentLogEnabled: true,
            SecureContentLogRawMode: false,
            SecureContentLogRetentionHours: 72,
            SecureContentLogMaxBytes: 262144,
            GeneratedImageRetentionDays: 0,
            IpLocationOnlineEnabled: true,
          }}
        />
      </SettingsPageProvider>
    </>
  )
}

test('preset button appends common terms without dropping existing entries', async () => {
  const user = userEvent.setup()
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  })
  render(
    <QueryClientProvider client={client}>
      <Fixture />
    </QueryClientProvider>
  )

  const textarea = await screen.findByRole('textbox', {
    name: 'Prompt blacklist (JSON array)',
  })
  await user.click(
    screen.getByRole('button', { name: 'Add common sexual-content preset' })
  )

  const parsed = JSON.parse((textarea as HTMLTextAreaElement).value)
  expect(parsed[0]).toBe('keep-me')
  expect(parsed).toContain('做爱')
  expect(parsed).toContain('射精')
})

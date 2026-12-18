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
import { describe, expect, it } from 'vitest'

import { buildSearchParams } from '../filter'
import { buildApiParams } from '../utils'

describe('log IP and client filters', () => {
  it('sends ip and client to the administrator log query', () => {
    const params = buildApiParams({
      page: 1,
      pageSize: 20,
      searchParams: { ip: '10.0.0.7', client: 'Cursor' },
      isAdmin: true,
    })

    expect(params).toMatchObject({ ip: '10.0.0.7', client: 'Cursor' })
  })

  it('drops ip and client from personal log queries', () => {
    const params = buildApiParams({
      page: 1,
      pageSize: 20,
      searchParams: { ip: '10.0.0.7', client: 'Cursor' },
      isAdmin: false,
    })

    expect(params).not.toHaveProperty('ip')
    expect(params).not.toHaveProperty('client')
  })

  it('keeps ip and client in the common log URL search params', () => {
    const params = buildSearchParams(
      { ip: '10.0.0.7', client: 'Cursor' },
      'common'
    )

    expect(params).toMatchObject({ ip: '10.0.0.7', client: 'Cursor' })
  })
})

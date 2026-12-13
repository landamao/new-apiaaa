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
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { AxiosAdapter } from 'axios'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'

import { api } from '@/lib/api'
import { useAuthStore } from '@/stores/auth-store'

import type { GeneratedImage } from '../../types'
import { GeneratedImagesView } from '../dialogs/generated-images-view'
import { RequestGeneratedImages } from '../dialogs/request-generated-images'

const image: GeneratedImage = {
  id: 12,
  created_at: 1790000000,
  user_id: 7,
  username: 'alice',
  token_id: 3,
  token_name: 'prod',
  channel_id: 6,
  model_name: 'gpt-image-2.6',
  request_id: 'req-image-1',
  prompt: 'a red fox in snow',
  source_url: '',
  mime_type: 'image/png',
  size_bytes: 2048,
  expires_at: 0,
}

const originalAdapter = api.defaults.adapter
const originalAuth = useAuthStore.getState().auth
const file = new Blob(['image bytes'], { type: 'image/png' })
const createObjectURL = vi.fn((_blob: Blob) => 'blob:generated-image')
const revokeObjectURL = vi.fn()
let queryClient: QueryClient
let respond: (url: URL) => unknown
const requests: URL[] = []
const adapter = vi.fn<AxiosAdapter>(async (config) => {
  const url = new URL(config.url ?? '', 'http://localhost')
  requests.push(url)
  return {
    data: await respond(url),
    status: 200,
    statusText: 'OK',
    headers: {},
    config,
  }
})

function renderSection(requestId = 'req-image-1') {
  return render(
    <QueryClientProvider client={queryClient}>
      <RequestGeneratedImages requestId={requestId} />
    </QueryClientProvider>
  )
}

beforeEach(() => {
  vi.stubGlobal(
    'URL',
    Object.assign(class extends URL {}, { createObjectURL, revokeObjectURL })
  )
  useAuthStore.setState({
    auth: { ...originalAuth, accessToken: 'test-image-access-token' },
  })
  queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, gcTime: 0 } },
  })
  requests.length = 0
  respond = () => ({ success: true, data: [] })
  api.defaults.adapter = adapter
})

afterEach(() => {
  cleanup()
  queryClient.clear()
  api.defaults.adapter = originalAdapter
  useAuthStore.setState({ auth: originalAuth })
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

it('stays hidden when the request produced no image', async () => {
  const view = renderSection()

  await waitFor(() => expect(requests.length).toBe(1))
  expect(requests[0].pathname).toBe('/api/generated-images/by-request')
  expect(requests[0].searchParams.get('request_id')).toBe('req-image-1')
  expect(view.container).toBeEmptyDOMElement()
})

it('authenticates the file request and uses the image blob for both the thumbnail and original', async () => {
  let resolveFile!: (blob: Blob) => void
  respond = (url) => {
    if (url.pathname === '/api/generated-images/by-request') {
      return { success: true, data: [image] }
    }
    return new Promise<Blob>((resolve) => {
      resolveFile = resolve
    })
  }
  const view = renderSection()

  expect(await screen.findByText('Generated Images (1)')).toBeVisible()
  await waitFor(() => expect(requests).toHaveLength(2))
  const config = adapter.mock.calls[1][0]
  expect(config.url).toBe('/api/generated-images/12/file')
  expect(config.headers.get('Authorization')).toBe(
    'Bearer test-image-access-token'
  )
  expect(config.responseType).toBe('blob')
  expect(screen.getByText('Loading...')).toBeVisible()
  expect(screen.queryByRole('link')).not.toBeInTheDocument()

  await act(async () => resolveFile(file))
  const link = await screen.findByRole('link', { name: image.prompt })
  expect(createObjectURL).toHaveBeenCalledWith(file)
  expect(link).toHaveAttribute('href', 'blob:generated-image')
  expect(link).toHaveAttribute('target', '_blank')
  expect(within(link).getByRole('img')).toHaveAttribute(
    'src',
    'blob:generated-image'
  )
  view.unmount()
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:generated-image')
})

it('opens the gallery preview and original without downloading the stored image again', async () => {
  const user = userEvent.setup()
  respond = (url) => {
    if (url.pathname === '/api/generated-images/') {
      return { success: true, data: { items: [image], total: 1 } }
    }
    if (url.pathname === '/api/generated-images/stats') {
      return {
        success: true,
        data: { total: 1, total_bytes: image.size_bytes },
      }
    }
    return file
  }
  render(
    <QueryClientProvider client={queryClient}>
      <GeneratedImagesView isRoot={false} />
    </QueryClientProvider>
  )

  expect(
    await screen.findByRole('img', { name: image.prompt })
  ).toHaveAttribute('src', 'blob:generated-image')
  await user.click(screen.getByRole('button', { name: 'View image' }))
  const dialog = await screen.findByRole('dialog', { name: image.prompt })
  expect(
    within(dialog).getByRole('img', { name: image.prompt })
  ).toHaveAttribute('src', 'blob:generated-image')
  expect(
    within(dialog).getByRole('link', { name: 'Open original' })
  ).toHaveAttribute('href', 'blob:generated-image')
  expect(requests.filter((url) => url.pathname.endsWith('/file'))).toHaveLength(
    1
  )
})

it.each(['application/json', 'image/svg+xml'])(
  'does not open a %s response as an image and can retry the download',
  async (type) => {
    const user = userEvent.setup()
    let result = new Blob(['{}'], { type })
    respond = (url) =>
      url.pathname.endsWith('/file') ? result : { success: true, data: [image] }
    renderSection()

    expect(await screen.findByText('Failed to load image')).toBeVisible()
    expect(screen.queryByRole('img')).not.toBeInTheDocument()
    expect(screen.queryByRole('link')).not.toBeInTheDocument()
    expect(createObjectURL).not.toHaveBeenCalled()

    result = file
    await user.click(screen.getByRole('button', { name: 'Retry' }))
    expect(
      await screen.findByRole('link', { name: image.prompt })
    ).toHaveAttribute('href', 'blob:generated-image')
  }
)

it('opens the original link instead of the stored file when the upstream only returned a link', async () => {
  respond = () => ({
    success: true,
    data: [{ ...image, source_url: 'https://cdn.example.com/a.png' }],
  })
  renderSection()

  const link = await screen.findByRole('link', { name: /a red fox in snow/i })
  expect(link).toHaveAttribute('href', 'https://cdn.example.com/a.png')
  const thumbnail = within(link).getByRole('img')
  expect(thumbnail).toHaveAttribute('src', 'https://cdn.example.com/a.png')
  expect(thumbnail).toHaveAttribute('referrerpolicy', 'no-referrer')
  expect(requests).toHaveLength(1)
  expect(createObjectURL).not.toHaveBeenCalled()

  fireEvent.error(thumbnail)
  expect(screen.getByText('Failed to load image')).toBeVisible()
  expect(requests).toHaveLength(1)
})

it('asks for nothing when the request id is empty', async () => {
  const user = userEvent.setup()
  const view = renderSection('')

  await user.click(document.body)
  expect(adapter).not.toHaveBeenCalled()
  expect(view.container).toBeEmptyDOMElement()
})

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
import { useQuery } from '@tanstack/react-query'
import { useInView } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'

import { ErrorState } from '@/components/error-state'
import { LoadingState } from '@/components/loading-state'
import { Button } from '@/components/ui/button'

import { getGeneratedImageFile } from '../../api'
import type { GeneratedImage } from '../../types'

export function GeneratedImageThumbnail(props: {
  image: GeneratedImage
  onPreview?: (src: string) => void
}) {
  const { t } = useTranslation()
  const placeholder = useRef<HTMLDivElement>(null)
  // Native lazy loading alone would still download every full-size blob.
  const visible = useInView(placeholder, {
    once: true,
    initial: typeof IntersectionObserver === 'undefined',
  })
  const file = useQuery({
    queryKey: ['generated-images', 'file', props.image.id],
    queryFn: ({ signal }) => getGeneratedImageFile(props.image.id, signal),
    enabled: visible && !props.image.source_url,
    staleTime: 'static',
    gcTime: 0,
    retry: false,
    meta: { errorToast: false },
  })
  const [local, setLocal] = useState<{ blob: Blob; src: string } | null>(null)
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  useEffect(() => {
    if (!file.data) return
    const src = URL.createObjectURL(file.data)
    setLocal({ blob: file.data, src })
    return () => URL.revokeObjectURL(src)
  }, [file.data])

  const localSrc = local?.blob === file.data ? local?.src : undefined
  const src = props.image.source_url || localSrc
  if (file.isError || src === failedSrc) {
    return (
      <ErrorState
        className='aspect-square min-h-0 gap-1 p-1'
        title={t('Failed to load image')}
        onRetry={() => {
          if (props.image.source_url) setFailedSrc(null)
          else void file.refetch()
        }}
      />
    )
  }
  if (!src) {
    return (
      <div ref={placeholder} className='aspect-square w-full'>
        <LoadingState size='sm' className='h-full min-h-0' />
      </div>
    )
  }

  const thumbnail = (
    <img
      src={src}
      alt={props.image.prompt || t('Generated image')}
      className='aspect-square w-full object-cover'
      loading='lazy'
      referrerPolicy='no-referrer'
      onError={() => setFailedSrc(src)}
    />
  )
  if (props.onPreview) {
    return (
      <Button
        type='button'
        variant='ghost'
        className='block h-auto w-full overflow-hidden rounded-none p-0'
        onClick={() => props.onPreview?.(src)}
        aria-label={t('View image')}
      >
        {thumbnail}
      </Button>
    )
  }
  return (
    <a
      href={src}
      target='_blank'
      rel='noreferrer'
      className='bg-muted/40 block overflow-hidden rounded border'
    >
      {thumbnail}
    </a>
  )
}

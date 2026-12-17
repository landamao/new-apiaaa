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
import { zodResolver } from '@hookform/resolvers/zod'
import { useEffect } from 'react'
import { useForm } from 'react-hook-form'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import * as z from 'zod'

import { Button } from '@/components/ui/button'
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { Switch } from '@/components/ui/switch'
import { Textarea } from '@/components/ui/textarea'

import {
  SettingsForm,
  SettingsSwitchContent,
  SettingsSwitchItem,
} from '../components/settings-form-layout'
import { SettingsPageFormActions } from '../components/settings-page-context'
import { SettingsSection } from '../components/settings-section'
import { useUpdateOption } from '../hooks/use-update-option'
import { mergePromptBlacklistPreset } from './prompt-blacklist-presets'

const SECURE_CONTENT_LOG_MAX_BYTES_LIMIT = 2 * 1024 * 1024

const promptSecuritySchema = z.object({
  PromptBlacklist: z.string().optional(),
  PromptBlacklistMode: z.enum(['block', 'warn']),
  SecureContentLogEnabled: z.boolean(),
  SecureContentLogRawMode: z.boolean(),
  SecureContentLogRetentionHours: z
    .number()
    .int()
    .min(1, 'Retention must be at least 1 hour'),
  SecureContentLogMaxBytes: z
    .number()
    .int()
    .min(1, 'Max bytes must be at least 1')
    .max(
      SECURE_CONTENT_LOG_MAX_BYTES_LIMIT,
      'Max bytes must not exceed 2097152'
    ),
  GeneratedImageRetentionDays: z
    .number()
    .int()
    .min(0, 'Retention must not be negative')
    .max(3650, 'Retention must not exceed 3650 days'),
  IpLocationOnlineEnabled: z.boolean(),
})

type PromptSecurityFormValues = z.infer<typeof promptSecuritySchema>

type PromptSecuritySectionProps = {
  defaultValues: PromptSecurityFormValues
}

export function PromptSecuritySection({
  defaultValues,
}: PromptSecuritySectionProps) {
  const { t } = useTranslation()
  const updateOption = useUpdateOption()
  const form = useForm<PromptSecurityFormValues>({
    resolver: zodResolver(promptSecuritySchema),
    defaultValues,
  })

  useEffect(() => {
    form.reset(defaultValues)
  }, [defaultValues, form])

  const handleApplyPreset = () => {
    const result = mergePromptBlacklistPreset(
      form.getValues('PromptBlacklist') ?? ''
    )
    if (!result.ok) {
      if (result.error === 'too-many') {
        toast.error(t('Prompt blacklist cannot exceed 512 entries'))
      } else {
        toast.error(t('Prompt blacklist must be a valid JSON string array'))
      }
      return
    }
    if (result.added === 0) {
      toast.info(t('All preset words are already in the list'))
      return
    }
    form.setValue('PromptBlacklist', result.value, { shouldDirty: true })
    toast.success(t('Added {{count}} preset words', { count: result.added }))
  }

  const onSubmit = async (values: PromptSecurityFormValues) => {
    const updates = Object.entries(values).filter(
      ([key, value]) =>
        value !== defaultValues[key as keyof PromptSecurityFormValues]
    )

    for (const [key, value] of updates) {
      await updateOption.mutateAsync({
        key,
        value: typeof value === 'number' ? String(value) : (value ?? ''),
      })
    }
  }

  return (
    <SettingsSection title={t('Prompt Security')}>
      <Form {...form}>
        <SettingsForm onSubmit={form.handleSubmit(onSubmit)}>
          <SettingsPageFormActions
            onSave={form.handleSubmit(onSubmit)}
            isSaving={updateOption.isPending}
            saveLabel='Save prompt security'
          />
          <div className='space-y-4'>
            <FormField
              control={form.control}
              name='PromptBlacklistMode'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('When a blacklist keyword matches')}</FormLabel>
                  <FormControl>
                    <Select
                      items={[
                        {
                          value: 'block',
                          label: t('Reject request (403)'),
                        },
                        {
                          value: 'warn',
                          label: t('Log warning and allow request'),
                        },
                      ]}
                      value={field.value}
                      onValueChange={field.onChange}
                    >
                      <SelectTrigger className='w-full max-w-md'>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent alignItemWithTrigger={false}>
                        <SelectGroup>
                          <SelectItem value='block'>
                            {t('Reject request (403)')}
                          </SelectItem>
                          <SelectItem value='warn'>
                            {t('Log warning and allow request')}
                          </SelectItem>
                        </SelectGroup>
                      </SelectContent>
                    </Select>
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Reject returns 403 prompt_blocked before the request reaches an upstream model. Log warning lets the request continue and writes a Prompt Warning entry to the usage logs with the matched keywords, user, token, and IP so administrators can filter and review it.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='PromptBlacklist'
              render={({ field }) => (
                <FormItem>
                  <div className='flex flex-wrap items-center justify-between gap-2'>
                    <FormLabel>{t('Prompt blacklist (JSON array)')}</FormLabel>
                    <Button
                      type='button'
                      variant='outline'
                      size='sm'
                      onClick={handleApplyPreset}
                    >
                      {t('Add common sexual-content preset')}
                    </Button>
                  </div>
                  <FormControl>
                    <Textarea
                      rows={8}
                      placeholder='["keyword1", "keyword2"]'
                      className='font-mono text-xs'
                      {...field}
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'JSON array of blocked keywords. Matching is Unicode-normalized and case-insensitive; at most 512 entries. The preset button appends common Chinese sexual-content terms without removing your existing entries.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='SecureContentLogEnabled'
              render={({ field }) => (
                <SettingsSwitchItem>
                  <SettingsSwitchContent>
                    <FormLabel>{t('Log request/response content')}</FormLabel>
                    <FormDescription>
                      {t(
                        'Record a redacted, size-capped copy of relay request and response text for administrator troubleshooting. Stored separately with its own retention; only administrators can view it.'
                      )}
                    </FormDescription>
                  </SettingsSwitchContent>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </SettingsSwitchItem>
              )}
            />

            <FormField
              control={form.control}
              name='SecureContentLogRawMode'
              render={({ field }) => (
                <SettingsSwitchItem>
                  <SettingsSwitchContent>
                    <FormLabel>
                      {t('Store raw request/response bodies')}
                    </FormLabel>
                    <FormDescription>
                      {t(
                        'Keep the verbatim request and response bodies instead of redacted text. No masking and no flattening, so credentials and personal data are stored as-is. Use only when collecting training data on infrastructure you control.'
                      )}
                    </FormDescription>
                  </SettingsSwitchContent>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </SettingsSwitchItem>
              )}
            />

            <FormField
              control={form.control}
              name='SecureContentLogRetentionHours'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Content log retention (hours)')}</FormLabel>
                  <FormControl>
                    <Input
                      type='number'
                      min='1'
                      step='1'
                      value={field.value ?? 24}
                      onChange={(e) =>
                        field.onChange(
                          Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                        )
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Entries older than this many hours are removed by the periodic cleanup task.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='GeneratedImageRetentionDays'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Generated image retention (days)')}</FormLabel>
                  <FormControl>
                    <Input
                      type='number'
                      min='0'
                      max='3650'
                      step='1'
                      value={field.value ?? 0}
                      onChange={(e) =>
                        field.onChange(
                          Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                        )
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Images users generate are kept on this server for this many days, then deleted with their files. Zero keeps them until an administrator deletes them.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name='IpLocationOnlineEnabled'
              render={({ field }) => (
                <SettingsSwitchItem>
                  <SettingsSwitchContent>
                    <FormLabel>{t('Look up IP locations online')}</FormLabel>
                    <FormDescription>
                      {t(
                        'The offline database answers most IPv4 addresses. When it has no answer, such as for IPv6, the address is sent to ip-api.com. Turn this off to keep every user IP on this server; those addresses then show no location.'
                      )}
                    </FormDescription>
                  </SettingsSwitchContent>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </SettingsSwitchItem>
              )}
            />

            <FormField
              control={form.control}
              name='SecureContentLogMaxBytes'
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Content log max bytes per side')}</FormLabel>
                  <FormControl>
                    <Input
                      type='number'
                      min='1'
                      max={String(SECURE_CONTENT_LOG_MAX_BYTES_LIMIT)}
                      step='1'
                      value={field.value ?? 262144}
                      onChange={(e) =>
                        field.onChange(
                          Math.max(0, Number.parseInt(e.target.value, 10) || 0)
                        )
                      }
                    />
                  </FormControl>
                  <FormDescription>
                    {t(
                      'Each request and response is capped at this many bytes before storage. Longer content is truncated; the response stream is never altered. Range 1-2097152, default 262144.'
                    )}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
        </SettingsForm>
      </Form>
    </SettingsSection>
  )
}

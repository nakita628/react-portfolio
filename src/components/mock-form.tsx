import type { ReactNode } from 'react'

import { FIELD } from '@/components/ui/field'
import type { MockOptions } from '@/lib/mock'

const EXAMPLES = [
  { value: 'true', label: 'Response examples' },
  { value: 'all', label: 'All examples' },
  { value: 'false', label: 'Never' },
]

/** The options that are numbers, each with what goes for it while it has none. */
const NUMBERS = [
  { name: 'seed', label: 'Seed', unset: 'none' },
  { name: 'delay', label: 'Delay (ms)', unset: '0' },
  { name: 'arrayMin', label: 'Array min', unset: '1' },
  { name: 'arrayMax', label: 'Array max', unset: '10' },
] as const

/** How a mock server answers, to be set. `children` goes after the fields. */
export function MockForm({
  options,
  locales,
  onChange,
  children,
}: {
  readonly options: MockOptions
  readonly locales: readonly MockOptions['locale'][]
  readonly onChange: (options: MockOptions) => void
  readonly children?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-(--erk-line) px-4 py-2 text-[12px] text-(--erk-muted) [&>label]:flex [&>label]:items-center [&>label]:gap-1.5">
      <label>
        Examples
        <select
          className={FIELD}
          value={String(options.useExamples)}
          onChange={({ target: { value } }) => {
            onChange({ ...options, useExamples: value === 'all' ? value : value === 'true' })
          }}
        >
          {EXAMPLES.map(({ value, label }) => (
            <option key={value} value={value}>
              {label}
            </option>
          ))}
        </select>
      </label>
      <label>
        Locale
        <select
          className={FIELD}
          value={options.locale}
          onChange={({ target }) => {
            const locale = locales[target.selectedIndex] ?? options.locale
            onChange({ ...options, locale })
          }}
        >
          {locales.map((locale) => (
            <option key={locale}>{locale}</option>
          ))}
        </select>
      </label>
      {NUMBERS.map(({ name, label, unset }) => (
        <label key={name}>
          {label}
          <input
            className={`w-16 ${FIELD}`}
            type="number"
            min={0}
            placeholder={unset}
            value={options[name] ?? ''}
            onChange={({ target }) => {
              const given = target.value !== '' && target.validity.valid
              onChange({ ...options, [name]: given ? target.valueAsNumber : undefined })
            }}
          />
        </label>
      ))}
      {children}
    </div>
  )
}

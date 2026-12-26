/**
 * PaperKnife - The Swiss Army Knife for PDFs
 * Copyright (C) 2026 kalki-kgp
 *
 * This program is free software: you can redistribute it and/or modify
 * it under the terms of the GNU Affero General Public License as published by
 * the Free Software Foundation, either version 3 of the License, or
 * (at your option) any later version.
 */

import { FormField, FormValue } from '../../../utils/pdfForm'

// 16px on phones: iOS zooms the whole page into any smaller input.
const fieldInputClass = 'w-full bg-gray-50 dark:bg-black rounded-xl px-4 py-3 border border-gray-100 dark:border-white/5 focus:border-terracotta-500 outline-none font-medium text-base md:text-sm dark:text-white disabled:opacity-50'

/** The ordinary, full-size control for a form field, away from the page itself. */
export default function FieldControl({ field, value, onChange }: { field: FormField, value: FormValue, onChange: (value: FormValue) => void }) {
  const disabled = field.readOnly
  switch (field.kind) {
    case 'text':
      return field.multiline
        ? <textarea dir="auto" aria-label={field.label} value={value as string} maxLength={field.maxLength} disabled={disabled} onChange={(e) => onChange(e.target.value)} rows={3} className={fieldInputClass} />
        : <input type="text" dir="auto" aria-label={field.label} value={value as string} maxLength={field.maxLength} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={fieldInputClass} />
    case 'checkbox':
      return (
        <label className="flex items-center gap-3 cursor-pointer">
          <input type="checkbox" checked={value as boolean} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="w-5 h-5 accent-terracotta-500" />
          <span className="text-sm font-medium text-gray-600 dark:text-zinc-300">{value ? 'Checked' : 'Not checked'}</span>
        </label>
      )
    case 'radio':
      return (
        <div className="flex flex-wrap gap-2">
          {field.options.map(option => (
            <button key={option} type="button" disabled={disabled} onClick={() => onChange(value === option ? '' : option)} className={`px-4 py-2 rounded-xl border text-sm font-bold transition-colors ${value === option ? 'bg-terracotta-500 border-terracotta-500 text-white' : 'bg-gray-50 dark:bg-black border-gray-100 dark:border-white/5 text-gray-600 dark:text-zinc-300 hover:border-terracotta-300'}`}>
              {option}
            </button>
          ))}
        </div>
      )
    case 'dropdown':
      return field.editable ? (
        <>
          <input type="text" dir="auto" aria-label={field.label} list={`opts-${field.name}`} value={value as string} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={fieldInputClass} />
          <datalist id={`opts-${field.name}`}>{field.options.map(option => <option key={option} value={option} />)}</datalist>
        </>
      ) : (
        <select aria-label={field.label} value={value as string} disabled={disabled} onChange={(e) => onChange(e.target.value)} className={fieldInputClass}>
          <option value="">—</option>
          {field.options.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
      )
    case 'list':
      return (
        <select aria-label={field.label} multiple={field.multiselect} value={field.multiselect ? value as string[] : (value as string[])[0] ?? ''} disabled={disabled} onChange={(e) => onChange(Array.from(e.target.selectedOptions, o => o.value).filter(Boolean))} className={fieldInputClass}>
          {!field.multiselect && <option value="">—</option>}
          {field.options.map(option => <option key={option} value={option}>{option}</option>)}
        </select>
      )
  }
}

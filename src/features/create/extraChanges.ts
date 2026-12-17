import type { DefaultField } from '@/features/bulk/defaultFields'
import { emptyDraft, fitDraft, type Draft } from '@/features/bulk/edits'
import { filledChange } from '@/features/transitions/transitions'
import type { CreateExtras, FieldChange } from '@/lib/api'

/** What was typed for the extra fields, by field key. */
export type ExtraDrafts = Record<string, Draft>

/** The changes the filled-in extra fields stand for, and whether every required one has its value. */
export function extraChanges(extras: CreateExtras | undefined, drafts: ExtraDrafts) {
  const changes = (extras?.required ?? []).map((field) => filledChange(field, drafts[field.key] ?? emptyDraft, []))
  return {
    changes: changes.filter((change): change is FieldChange => change !== null),
    complete: changes.every((change) => change !== null),
  }
}

/**
 * `current` with the defaults added for the required fields that have one and that nothing was typed for yet (a value
 * the field no longer offers is left out). The same object when there is nothing to add.
 */
export function seedDrafts(extras: CreateExtras | undefined, defaults: DefaultField[], current: ExtraDrafts): ExtraDrafts {
  const seeded: ExtraDrafts = {}
  for (const field of extras?.required ?? []) {
    if (field.key in current) continue
    const value = defaults.find((d) => d.key === field.key)?.value
    const fitted = value && fitDraft(field, value)
    if (fitted) seeded[field.key] = fitted
  }
  return Object.keys(seeded).length > 0 ? { ...current, ...seeded } : current
}

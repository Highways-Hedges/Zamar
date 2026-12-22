// The 15 new features, built as five pieces side by side. Each piece owns one
// file here; this is the only place that knows about all five.
import { BringExtras, BringSettings } from './Bring'
import { EditExtras, EditSettings } from './Edit'
import { StageExtras, StageSettings } from './Stage'
import { KeepExtras, KeepSettings } from './Keep'
import { GuideExtras, GuideSettings } from './Guide'

export function NextSettings() {
  return (
    <>
      <BringSettings />
      <EditSettings />
      <StageSettings />
      <KeepSettings />
      <GuideSettings />
    </>
  )
}

export function NextExtras() {
  return (
    <>
      <BringExtras />
      <EditExtras />
      <StageExtras />
      <KeepExtras />
      <GuideExtras />
    </>
  )
}

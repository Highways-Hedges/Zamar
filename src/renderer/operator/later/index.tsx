// The "later" features' parts of the operator window.

import { ListenSettings, ListenToolbar } from './listen'
import { RecordSettings, RecordToolbar } from './record'
import { RolesSettings, RolesToolbar } from './roles'
import { AddonsSettings, AddonsToolbar } from './addons'
import { SpanSettings, SpanToolbar } from './span'

export function LaterSettings() {
  return (
    <>
      <ListenSettings />
      <RecordSettings />
      <RolesSettings />
      <AddonsSettings />
      <SpanSettings />
    </>
  )
}

export function LaterToolbar() {
  return (
    <>
      <ListenToolbar />
      <RecordToolbar />
      <RolesToolbar />
      <AddonsToolbar />
      <SpanToolbar />
    </>
  )
}

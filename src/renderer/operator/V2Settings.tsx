// Settings for the version 2 features. Each feature draws its own part from
// ./v2/<Feature>Settings.tsx; most are Pro-only, decided inside each part.

import { BackrowSettings } from './v2/BackrowSettings'
import { ControlSettings } from './v2/ControlSettings'
import { NdiSettings } from './v2/NdiSettings'
import { PcoSettings } from './v2/PcoSettings'
import { PreacherSettings } from './v2/PreacherSettings'
import { StarterSettings } from './v2/StarterSettings'
import { SyncSettings } from './v2/SyncSettings'

export function V2Settings() {
  return (
    <>
      <NdiSettings />
      <ControlSettings />
      <PcoSettings />
      <SyncSettings />
      <PreacherSettings />
      <StarterSettings />
      <BackrowSettings />
    </>
  )
}

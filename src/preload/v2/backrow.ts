import type { BackrowApi } from '../../shared/v2/backrow'
import { call, listen } from './call'

export const backrowApi: BackrowApi = {
  room: () => call('v2:backrow:room'),
  setRoom: (patch) => call('v2:backrow:setRoom', patch),
  onRoom: (cb) => listen('v2:backrow:room', cb),
  pattern: () => call('v2:backrow:pattern'),
  setPattern: (id) => call('v2:backrow:setPattern', id),
  patternOff: () => call('v2:backrow:patternOff'),
  onPattern: (cb) => listen('v2:backrow:pattern', cb)
}

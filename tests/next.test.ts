// The five side-by-side pieces of the 15 new features each have their own
// channel names, so one piece can never answer another's calls.
import { describe, expect, it } from 'vitest'
import { NEXT_CHANNEL, NEXT_HELP, NEXT_WORDS } from '../src/shared/next'
import { HELP_TOPICS } from '../src/shared/help'
import { WORDS } from '../src/shared/words'

describe('homes for the 15 new features', () => {
  it('lets each piece use only its own channels', () => {
    for (const piece of ['bring', 'edit', 'stage', 'keep', 'guide']) {
      expect(NEXT_CHANNEL.test(`${piece}2:anything`)).toBe(true)
    }
    // Names older features already use must stay theirs.
    for (const taken of ['stage:get', 'songs:save', 'listen:start', 'other2:x', 'bring2:', 'xbring2:a']) {
      expect(NEXT_CHANNEL.test(taken)).toBe(false)
    }
  })

  it('feeds every piece into the shared word list and help list', () => {
    for (const key of Object.keys(NEXT_WORDS)) expect(WORDS).toHaveProperty(key)
    for (const topic of NEXT_HELP) expect(HELP_TOPICS).toContain(topic)
  })
})

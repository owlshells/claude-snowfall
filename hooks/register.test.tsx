import { expect, test } from 'claude-code/testing'
import type { On } from 'claude-code'

const BACKDROP = {
  plugin: 'snowfall',
  component: 'Backdrop',
  requestId: 'snow',
  props: { scene: 'snowfall', plugin: 'snowfall', glass: false },
} as const

const SNOW = {
  command: 'snow',
  origin: { kind: 'composer' },
  presentation: { isFullscreen: false, columns: 80 },
} as const

const START = { cwd: '/', surface: 'desktop', isInteractive: true } as const

const engine = (on: On, stored: Record<string, unknown> = {}) => {
  const seen: string[] = []
  on('store.get', (_, e) => ({ value: stored[e.key] }))
  on('store.set', (_, e) => {
    stored[e.key] = e.value

    return { value: undefined }
  })
  on('command.register', () => ({ value: { command: 'snow' } }))
  on('session.start', (_, e) => ({ cwd: e.cwd }))
  on('theme.set', () => {
    seen.push('set')

    return { value: { isDrawn: true, requestId: 'snow' } }
  })
  on('theme.clear', () => {
    seen.push('clear')

    return { value: { isDrawn: false, reason: 'cleared' } }
  })

  return seen
}

test('snow is up at the first start, and /snow turns it off and on', async ($, on) => {
  const stored: Record<string, unknown> = {}
  const seen = engine(on, stored)
  await $.session.start(START)
  expect(seen).toEqual(['set'])

  expect((await $.command.run({ ...SNOW, args: '' })).text).toBe('Snow is off.')
  expect(stored['isOn']).toBe(false)
  expect((await $.command.run({ ...SNOW, args: '' })).text).toBe('Snow is on.')
  expect(stored['isOn']).toBe(true)
  expect(seen).toEqual(['set', 'clear', 'set'])
})

test('a choice of off is remembered, and off again clears no other theme', async ($, on) => {
  const seen = engine(on, { isOn: false })
  await $.session.start(START)
  await $.command.run({ ...SNOW, args: 'off' })
  expect(seen).toEqual([])
})

test('the backdrop draws on the desktop', async ($, on) => {
  engine(on)
  const ui = await $.ui.mount({ ...BACKDROP, surface: 'desktop' })
  expect(await ui.find({ type: 'Shader' })).toBeDefined()
  expect(await ui.find({ type: 'Svg' })).toBeDefined()
  await ui.unmount()
})

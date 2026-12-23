import type { EngineInterface, Register } from 'claude-code'

import { STILL } from './still'

const SCENE = 'snowfall'
const KEY = 'isOn'

const show = ($: EngineInterface) =>
  $.theme.set({ backdrop: { scene: SCENE, glass: false } })

export const register: Register = on => {
  // Whether this session's snow is up now. The store holds the choice for later ones.
  let isShowing = false

  on('session.start', async ($, e, next) => {
    await $.command.register({
      name: 'snow',
      description: 'Turn the snowfall on or off',
      argumentHint: '[on|off]',
      immediate: true,
    })

    if ((await $.store.get(KEY)) !== false) {
      await show($)
      isShowing = true
    }

    return next(e)
  })

  on('command.run', { command: 'snow' }, async ($, e) => {
    const asked = e.args.trim().toLowerCase()

    if (asked !== '' && asked !== 'on' && asked !== 'off') {
      return { text: 'Use /snow, /snow on or /snow off.' }
    }
    const isOn = asked === '' ? !isShowing : asked === 'on'
    await $.store.set(KEY, isOn)

    if (isOn) {
      const set = await show($)
      isShowing = true

      return { text: set.isDrawn ? 'Snow is on.' : `Snow is on, but nothing here draws it: ${set.reason}` }
    }

    // A clear takes away any mod's theme, so only clear when the snow is up.
    if (isShowing) {
      await $.theme.clear()
      isShowing = false
    }

    return { text: 'Snow is off.' }
  })

  on('ui.render', { component: 'Backdrop' }, ($, e, next) => {
    if (e.surface !== 'desktop' || e.props.plugin !== 'snowfall' || e.props.scene !== SCENE) {
      return next(e)
    }
    const { Shader, Svg } = $.ui.resolve(e)

    return (
      <Shader module="./snow.ts">
        <Svg source={STILL} alt="Light snow falling" />
      </Shader>
    )
  })
}

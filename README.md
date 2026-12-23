# Snowfall for Claude

A mod that adds light snowfall behind the conversation in the Code tab of the Claude desktop app.

![Snow falling behind a Claude session, with a drift on top of the prompt box](assets/snowfall-demo.gif)

- Small, sparse flakes fall slowly and fade out toward the bottom of the window.
- A drift slowly builds along the top edge of the prompt box.
- Flakes move away from the mouse. Sweep across the drift to clear part of it, and it slowly fills back in.
- Works in dark and light mode. No sound.

## Install

At the prompt of a Claude Code terminal session:

```
/plugin install snowfall --marketplace owlshells/claude-snowfall
```

From a shell:

```
claude plugin install snowfall --marketplace owlshells/claude-snowfall
```

In the desktop app: click + next to the prompt box, then Plugins, Add marketplace with `owlshells/claude-snowfall`, then Add plugin.

Then start a new local session in the Code tab.

## Use

`/snow` turns the snow on or off. `/snow on` and `/snow off` work too. Your choice is remembered.

## Good to know

- It needs Claude Code 2.1.326 or later. It was built on 2.1.355.
- It draws in Code tab sessions only, not on the app's home page or in a terminal.
- With reduced motion on, the flakes hold still and there is no drift.
- A session has one theme at a time, so this replaces another mod's theme or backdrop.

## Adjust it

The settings are at the top of `hooks/snow.ts`: `FLAKES_AT` for how many flakes, `SLOW` and `FAST` for the fall speed, `DEEP` for the drift's height and `FILL` for how fast it refills.

## License

[MIT](LICENSE)

import {
  abs, buffer, clamp, composer, cos, dot, dt, exp, first, floor, fract, frame, instance, length, max, min, mix,
  picture, pointers, scene, shader, shapes, sin, size, smoothstep, sqrt, time, vec2, vec3, vec4, vertex,
} from 'claude-code/shader'
import type { Buffer } from 'claude-code/shader'

// All lengths are in points. y points up.
const FLAKES = 300 // the most a very large window gets
const FLAKES_AT = 200 // in a window of AREA
const AREA = 1512 * 945
const SLOW = 1 / 53 // falls a second, top to bottom
const FAST = 1 / 26
const SLANT = 0.1 // sideways travel for each point fallen
const DEEP = 15 // the drift's height once it is full
const FILL = 13 // seconds for a gap to fill about two thirds
const CORNER = 14 // the prompt box's corner radius
const REACH = 22 // how far from the pointer a sweep clears
const COLUMNS = 256
const PUFFS = 28

const hash = (n: number) => fract(sin(n * 12.9898 + 4.137) * 43758.5453)
const step1 = min(dt, 0.05)

const boxLeft = composer.x * size.x
const boxRight = composer.z * size.x
const boxTop = composer.w * size.y
const boxWide = max(boxRight - boxLeft, 1)
const hasBox = smoothstep(60, 120, boxRight - boxLeft)

// The app's own page color, read off a bare part of the still picture.
const ground = buffer({ size: [1, 1] }, () => vec4(scene.sample(vec2(0.5, 0.01)).rgb, 1))

// Where a sweep crosses the drift: x, y, how strong, speed across.
const sweep: Buffer = buffer({ size: [1, 1], float: 32 }, () => {
  let hit = vec4(0, 0, 0, 0)
  for (const p of pointers) {
    const moved = length(vec2(p.at - p.was))
    const isNear = p.at.y > boxTop - 14 && p.at.y < boxTop + DEEP + 16
    const isAcross = p.at.x > boxLeft - 8 && p.at.x < boxRight + 8
    if (moved > 0.4 && isNear && isAcross && p.gone === 0) {
      // Look at the snow just ahead: what is under the pointer is already swept.
      const ahead = p.at.x + clamp((p.at.x - p.was.x) * 9, -1, 1) * REACH * 1.7
      const there = drift.sample(vec2(clamp((ahead - boxLeft) / boxWide, 0, 1), 0.5)).x
      hit = vec4(p.at.x, p.at.y, there, clamp((p.at.x - p.was.x) / max(dt, 0.004), -900, 900))
    }
  }
  return hit
})

// How full the drift is along the box, 0 to 1.
const drift: Buffer = buffer({ size: [COLUMNS, 1], float: 32 }, p => {
  if (first) {
    return vec4(0, 0, 0, 0)
  }
  const old = drift.at(p.cell).x
  const sides = (drift.at(vec2(p.cell.x - 1, 0)).x + drift.at(vec2(p.cell.x + 1, 0)).x) * 0.5
  let full = old + (1 - old) * (1 - exp(-step1 / FILL))
  full = mix(full, sides, min(step1 * 1.5, 0.5))
  const x = boxLeft + p.uv.x * boxWide
  for (const q of pointers) {
    const isNear = max(q.at.y, q.was.y) > boxTop - 14 && min(q.at.y, q.was.y) < boxTop + DEEP + 16
    if (isNear && q.gone === 0 && length(vec2(q.at - q.was)) > 0.4) {
      const from = min(q.at.x, q.was.x)
      const to = max(q.at.x, q.was.x)
      const away = max(max(from - x, x - to), 0)
      full = min(full, 0.04 + 0.96 * smoothstep(REACH * 0.4, REACH * 1.9, away))
    }
  }
  return vec4(clamp(full, 0, 1), 0, 0, 1)
})

// Snow thrown up by a sweep: the life left, 1 on the frame a puff starts.
const life: Buffer = buffer({ size: [PUFFS, 1], float: 32 }, p => {
  if (first) {
    return vec4(0, 0, 0, 0)
  }
  const left = life.at(p.cell).x
  const hit = sweep.at(vec2(0, 0))
  if (left <= 0 && hit.z > 0.12 && hash(p.cell.x * 3.7 + fract(time) * 91) < 0.022) {
    return vec4(1, 0, 0, 0)
  }
  return vec4(max(left - step1 * mix(0.95, 1.5, hash(p.cell.x + 40)), 0), 0, 0, 0)
})

// Each puff's place and speed.
const puff: Buffer = buffer({ size: [PUFFS, 1], float: 32 }, p => {
  const now = puff.at(p.cell)
  if (life.at(p.cell).x >= 1) {
    const hit = sweep.at(vec2(0, 0))
    const n = p.cell.x * 5.3 + fract(time) * 57
    return vec4(
      hit.x + (hash(n) - 0.5) * 26,
      boxTop + 3 + hash(n + 1) * DEEP * hit.z,
      (hash(n + 2) - 0.5) * 60 + hit.w * 0.07,
      24 + hash(n + 3) * 46,
    )
  }
  const speed = vec2(now.zw * exp(-step1 * 1.6))
  speed.y = speed.y - 95 * step1
  return vec4(vec2(now.xy + speed * step1), speed)
})

const depthOf = (i: number) => hash(i + 0.5)
const turnsOf = (i: number, at: number) => hash(i + 71) + at * mix(SLOW, FAST, depthOf(i))

// How far each flake has been pushed off its path, and how fast it moves there.
const pushed: Buffer = buffer({ size: [FLAKES, 1], float: 32 }, p => {
  const i = p.cell.x
  if (first || floor(turnsOf(i, time)) !== floor(turnsOf(i, time - dt))) {
    return vec4(0, 0, 0, 0)
  }
  const now = pushed.at(p.cell)
  const at = vec2(pathOf(i) + now.xy)
  let speed = vec2(now.zw * exp(-step1 * 1.7) - now.xy * step1 * 0.35)
  for (const q of pointers) {
    if (q.gone === 0) {
      const gap = vec2(at - q.at)
      const far = length(gap)
      const near = 1 - smoothstep(12, 95, far)
      const wind = vec2((q.at - q.was) / max(dt, 0.004))
      const push = vec2(clamp(wind.x, -700, 700), clamp(wind.y, -700, 700))
      speed = vec2(speed + (gap / max(far, 1) * 75 + push * 0.9) * near * step1)
    }
  }
  return vec4(vec2(now.xy + speed * step1), speed)
})

const pathOf = (i: number) => {
  const turns = turnsOf(i, time)
  const fallen = fract(turns)
  const n = i * 1.31 + mod97(floor(turns)) * 17.7
  const across = hash(n) * (size.x + size.y * SLANT) - size.y * SLANT
  const sway = sin(time * mix(0.25, 0.5, hash(i + 9)) + i) * 4
  return vec2(across + fallen * size.y * SLANT + sway, size.y + 4 - fallen * (size.y + 8))
}
const mod97 = (n: number) => n - floor(n / 97) * 97

const isDark = (c: number) => 1 - smoothstep(0.35, 0.65, c)

// The drift's height at x, uneven and rounded off at both ends.
const heightAt = (x: number) => {
  const along = clamp((x - boxLeft) / boxWide, 0, 1)
  const full = drift.sample(vec2(along, 0.5)).x
  const humps =
    0.76 + 0.13 * sin(x * 0.021 + 1.3) + 0.08 * sin(x * 0.047 + 0.4) + 0.03 * sin(x * 0.113 + 2.1)
  const edge = clamp(min(x - boxLeft, boxRight - x) / 26, 0, 1)
  const round = sqrt(max(edge * (2 - edge), 0))
  return full * DEEP * mix(1, humps, smoothstep(0.05, 0.6, full)) * mix(0.35, 1, round)
}

const view = picture(p => {
  const page = ground.at(vec2(0, 0)).rgb
  const dark = isDark(page.g)
  let color = vec3(page)

  const x = p.point.x
  const y = p.point.y
  if (hasBox > 0 && x > boxLeft - 1 && x < boxRight + 1 && y > boxTop - CORNER && y < boxTop + DEEP + 4) {
    // The box's top edge at x, bent down around its corners.
    const bend = clamp(CORNER - min(x - boxLeft, boxRight - x), 0, CORNER)
    const edge = boxTop - CORNER + sqrt(max(CORNER * CORNER - bend * bend, 0))
    const high = heightAt(x)
    const cover =
      smoothstep(-0.6, 0.6, edge + high - y) *
      smoothstep(-3.5, -2.5, y - edge) *
      smoothstep(0, 1.5, high * 4) *
      smoothstep(-0.5, 0.5, min(x - boxLeft, boxRight - x))
    const grain = hash(floor(x) * 0.731 + floor(y) * 5.17) - 0.5
    const lit = clamp((y - edge) / DEEP, 0, 1)
    const snow = vec3(
      mix(vec3(0.84, 0.885, 0.935), vec3(0.905, 0.905, 0.9), dark) + (lit - 0.5) * 0.05 + grain * 0.025,
    )
    color = vec3(mix(color, snow, cover * hasBox))
  }
  return vec4(color, 1)
})

const corner = (v: number) => vec2((v - floor(v / 2) * 2) * 2 - 1, floor(v / 2) * 2 - 1)
const toView = (at: number) => vec2((at / size) * 2 - 1)

const flakes = shapes(
  { count: 4, instances: FLAKES, draw: 'strip', cover: 0.05 },
  (v, i) => {
    const wanted = clamp((FLAKES_AT * size.x * size.y) / AREA, 40, FLAKES)
    if (i >= wanted) {
      return { hide: true }
    }
    const depth = depthOf(i)
    const at = vec2(pathOf(i) + pushed.at(vec2(i, 0)).xy)
    const wide = mix(1.4, 3, depth * depth * 0.5 + depth * 0.5)
    const up = at.y / size.y
    const fade = smoothstep(0.02, 0.32, up) * (1 - smoothstep(0.93, 1, up) * 0.6)
    const c = corner(v)
    return {
      at: toView(vec2(at + c * (wide * 0.5 + 1.5))),
      a: vec4(vec2(c * (wide * 0.5 + 1.5)), wide * 0.5, mix(0.25, 0.8, depth) * fade),
      b: vec4(hash(i + 23) * 6.283, hash(i + 31), 0, 0),
    }
  },
  s => {
    const turn = s.b.x
    const q = vec2(s.a.x * cos(turn) - s.a.y * sin(turn), s.a.x * sin(turn) + s.a.y * cos(turn))
    // Longer one way than the other, with one side cut, so no fleck is a dot.
    const long = vec2(q.x * mix(0.8, 0.95, s.b.y), q.y * mix(1.2, 1.55, s.b.y) + abs(q.x) * 0.3)
    const cover = smoothstep(0.5, -0.5, length(long) - s.a.z)
    const dark = isDark(ground.at(vec2(0, 0)).g)
    const alpha = cover * s.a.w
    return vec4(vec3(mix(vec3(0.5, 0.54, 0.6), vec3(0.95, 0.945, 0.93), dark) * alpha), alpha)
  },
)

const puffs = shapes(
  { count: 4, instances: PUFFS, draw: 'strip', cover: 0.05 },
  (v, i) => {
    const left = life.at(vec2(i, 0)).x
    if (left <= 0) {
      return { hide: true }
    }
    const wide = mix(1.2, 2.7, hash(i + 3))
    const c = corner(v)
    return {
      at: toView(vec2(puff.at(vec2(i, 0)).xy + c * (wide + 1.5))),
      a: vec4(vec2(c * (wide + 1.5)), wide, smoothstep(0, 0.5, left) * 0.55),
    }
  },
  s => {
    const alpha = smoothstep(0.8, -0.8, length(s.a.xy) - s.a.z) * s.a.w
    const dark = isDark(ground.at(vec2(0, 0)).g)
    return vec4(vec3(mix(vec3(0.72, 0.76, 0.82), vec3(0.9, 0.9, 0.895), dark) * alpha), alpha)
  },
)

export default shader({ fps: 60, passes: [ground, sweep, drift, life, puff, pushed, view, flakes, puffs] })

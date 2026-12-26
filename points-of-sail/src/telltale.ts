/** Telltale colours by side of the boat, as navigation lights: red port, green starboard. */
export const TELLTALE = { port: '#c92a2a', starboard: '#2b8a3e' }


/** How each telltale is behaving for an angle of attack: 0 streaming, 1 fully lifting/stalled. */
export function telltaleState(attack: number, luffing: boolean) {
  if (luffing) return { lift: 1, stall: 0.6 }
  return {
    // Under-sheeted (or pinching): the air no longer meets the luff on the windward side.
    lift: Math.max(0, Math.min(1, (8 - attack) / 6)),
    // Over-sheeted: the air breaks away from the leeward side.
    stall: Math.max(0, Math.min(1, (attack - 27) / 10)),
  }
}

/**
 * How hard the windward yarn is pushed off the sail (0..1) when under-sheeted: from a slight
 * ease (about 14° of attack) up to fully lifting at 4°, and fully when luffing. The simple flow
 * models keep the windward face streaming right down to a luff, so the yarn gets this nudge on
 * top of the air it reads, the way a real one starts to lift and twitch as the sheet eases.
 */
export function windwardLift(attack: number, luffing: boolean) {
  if (luffing) return 1
  return Math.max(0, Math.min(1, (14 - attack) / 10))
}

/** Advice for the readout from the telltales. */
export function telltaleAdvice(attack: number, luffing: boolean, boomSide: number): string {
  const { lift, stall } = telltaleState(attack, luffing)
  // The leeward side is the side the boom is out on (+1 starboard).
  const lee = boomSide > 0 ? 'green' : 'red'
  const wind = boomSide > 0 ? 'red' : 'green'
  if (luffing) return 'Both telltales flapping: sheet in or bear away'
  if (attack < -6 && attack > -90) return 'Sail backed: let the boom come in'
  if (stall > 0.3) return `Leeward (${lee}) telltale stalling: ease the sheet`
  if (lift > 0.3) return `Windward (${wind}) telltale lifting: sheet in or bear away`
  return 'Both telltales streaming: well trimmed'
}

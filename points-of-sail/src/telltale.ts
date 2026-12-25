/** Windward and leeward telltale colours (the classic red and green). */
export const TELLTALE = { windward: '#d9480f', leeward: '#2b8a3e' }


/** How each telltale is behaving for an angle of attack: 0 streaming, 1 fully lifting/stalled. */
export function telltaleState(attack: number, luffing: boolean) {
  if (luffing) return { lift: 1, stall: 0.6 }
  return {
    // Under-sheeted (or pinching): the air no longer meets the luff on the windward side.
    lift: Math.max(0, Math.min(1, (9 - attack) / 7)),
    // Over-sheeted: the air breaks away from the leeward side.
    stall: Math.max(0, Math.min(1, (attack - 24) / 10)),
  }
}

/** Advice for the readout from the telltales. */
export function telltaleAdvice(attack: number, luffing: boolean): string {
  const { lift, stall } = telltaleState(attack, luffing)
  if (luffing) return 'Both telltales flapping: sheet in or bear away'
  if (stall > 0.3) return 'Leeward telltale stalling: ease the sheet'
  if (lift > 0.3) return 'Windward telltale lifting: sheet in or bear away'
  return 'Both telltales streaming: well trimmed'
}

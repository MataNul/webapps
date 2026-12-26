import { createContext, useContext } from 'react'

/**
 * How far the whole scene is turned (degrees clockwise): the wind direction. Text in the scene
 * turns back by this much (plus any frame it sits in) to stay upright.
 */
export const SceneTurn = createContext(0)

/** A transform that keeps text at (x, y) upright, inside frames turned by `extra` degrees too. */
export function useUpright() {
  const turn = useContext(SceneTurn)
  return (x: number, y: number, extra = 0) => {
    const t = turn + extra
    return Math.abs(t) > 0.01 ? `rotate(${-t} ${x} ${y})` : undefined
  }
}

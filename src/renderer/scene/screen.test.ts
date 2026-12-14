import { describe, expect, it } from 'vitest'
import { ndcToClient } from './screen'

describe('ndcToClient', () => {
  const rect = { left: 240, top: 56, width: 800, height: 600 }
  it('maps the centre of the view to the centre of the canvas in page coordinates', () => {
    expect(ndcToClient({ x: 0, y: 0 }, rect)).toEqual({ x: 640, y: 356 })
  })
  it('maps the corners, with NDC y up and client y down', () => {
    expect(ndcToClient({ x: -1, y: 1 }, rect)).toEqual({ x: 240, y: 56 })
    expect(ndcToClient({ x: 1, y: -1 }, rect)).toEqual({ x: 1040, y: 656 })
  })
})

// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Command, GardenApi, StartupResult } from '../../shared/api'
import { rectangle } from '../plot/geometry'
import { designOf, initialPlotState, usePlotStore } from '../state/plotStore'
import { serialiseDesign } from './format'

const nothing: StartupResult = { file: null, missing: null, recovery: null }
const blank = designOf(initialPlotState())
const big = serialiseDesign({ ...blank, groundType: 'soil' })

let api: { [K in keyof GardenApi]: ReturnType<typeof vi.fn> }
let mod: typeof import('./project')
let command: (c: Command) => void
let store: typeof usePlotStore

/** A fresh app: the module keeps timers and flags, so load it anew. */
async function start(startup: Partial<StartupResult> = {}) {
  vi.resetModules()
  api = {
    getVersion: vi.fn(),
    startup: vi.fn(async () => ({ ...nothing, ...startup })),
    open: vi.fn(async () => ({ ok: true, file: { name: 'Other', text: big } })),
    acceptOpened: vi.fn(async () => {}),
    newGarden: vi.fn(async () => {}),
    save: vi.fn(async () => ({ ok: true, name: 'Back' })),
    autosave: vi.fn(async () => true),
    discardAutosave: vi.fn(async () => {}),
    acceptRecovery: vi.fn(async () => {}),
    close: vi.fn(async () => {}),
    crashed: vi.fn(async () => {}),
    onCommand: vi.fn((run) => (command = run))
  }
  store = (await import('../state/plotStore')).usePlotStore
  mod = await import('./project')
  await mod.startProject(api as unknown as GardenApi)
  await settle()
}
const settle = () => vi.advanceTimersByTimeAsync(0)
const send = async (c: Command) => {
  command(c)
  await settle()
}
const question = () => mod.useProjectStore.getState().question
const reply = async (a: 'yes' | 'no' | 'cancel') => {
  mod.answer(a)
  await settle()
}
const edit = () => store.getState().setGroundType(store.getState().groundType === 'gravel' ? 'paving' : 'gravel')

beforeEach(async () => {
  vi.useFakeTimers()
  await start()
})
afterEach(() => vi.useRealTimers())

describe('unsaved changes', () => {
  it('show in the title, and undoing back to the saved garden clears them', async () => {
    expect(document.title).toBe('Untitled garden – Garden Designer')
    edit()
    expect(document.title).toBe('● Untitled garden – Garden Designer')
    await send({ type: 'save' })
    expect(document.title).toBe('Back – Garden Designer')
    edit()
    store.getState().undo()
    expect(document.title).toBe('Back – Garden Designer')
  })

  it('an edit that changes nothing is not one', () => {
    store.getState().setRectangle(10, 8)
    store.getState().setGroundType('lawn')
    expect(document.title).toBe('Untitled garden – Garden Designer')
  })

  it('an edit made while the file is being written still counts', async () => {
    let finish = (_: unknown) => {}
    edit()
    api.save.mockReturnValue(new Promise((r) => (finish = r)))
    await send({ type: 'save' })
    edit()
    finish({ ok: true, name: 'Back' })
    await settle()
    expect(document.title).toBe('● Back – Garden Designer')
  })

  it('a failed save keeps them and says why', async () => {
    edit()
    api.save.mockResolvedValue({ ok: false, cancelled: false, name: 'Back', error: 'The disk is full.' })
    await send({ type: 'save' })
    expect(question()).toMatchObject({ kind: 'message', text: expect.stringContaining('The disk is full.') })
    expect(document.title).toMatch(/^●/)
  })
})

describe('leaving a garden', () => {
  it('asks only when something is unsaved', async () => {
    await send({ type: 'close' })
    expect(api.close).toHaveBeenCalledWith(false)
    edit()
    await send({ type: 'new' })
    expect(question()).toEqual({ kind: 'unsaved', name: 'Untitled garden' })
    expect(api.newGarden).not.toHaveBeenCalled()
  })

  it('Cancel stays, Don’t save goes, Save saves first', async () => {
    edit()
    await send({ type: 'close' })
    await reply('cancel')
    expect(api.close).not.toHaveBeenCalled()

    await send({ type: 'open' })
    await reply('no')
    expect(api.save).not.toHaveBeenCalled()
    expect(store.getState().groundType).toBe('soil')
    expect(store.getState().canUndo()).toBe(false)
    expect(document.title).toBe('Other – Garden Designer')

    edit()
    await send({ type: 'close' })
    await reply('yes')
    expect(api.save).toHaveBeenCalledTimes(1)
    expect(api.close).toHaveBeenCalledTimes(1)
  })

  it('stays when that save is cancelled', async () => {
    edit()
    api.save.mockResolvedValue({ ok: false, cancelled: true })
    await send({ type: 'close' })
    await reply('yes')
    expect(api.close).not.toHaveBeenCalled()
  })

  it('a second command while asking is ignored', async () => {
    edit()
    await send({ type: 'new' })
    await send({ type: 'close' })
    expect(question()).toMatchObject({ kind: 'unsaved' })
    await reply('no')
    expect(api.newGarden).toHaveBeenCalledTimes(1)
    expect(api.close).not.toHaveBeenCalled()
  })

  it('finishes a half-typed field first, and leaves walk mode', async () => {
    const input = document.body.appendChild(document.createElement('input'))
    input.addEventListener('blur', edit)
    input.focus()
    store.getState().enterWalk()
    await send({ type: 'close' })
    expect(question()).toMatchObject({ kind: 'unsaved' })
    expect(store.getState().view).toBe('orbit')
    input.remove()
  })
})

describe('opening', () => {
  it('a damaged or newer file is refused and the garden stays', async () => {
    store.getState().loadDesign({ ...blank, boundary: rectangle(5, 5) })
    await send({ type: 'save' })
    for (const text of ['{', big.replace('"version":1', '"version":9')]) {
      api.open.mockResolvedValue({ ok: true, file: { name: 'Bad', text } })
      await send({ type: 'open' })
      expect(question()).toMatchObject({ kind: 'message', text: expect.stringContaining('“Bad”') })
    }
    expect(api.acceptOpened).not.toHaveBeenCalled()
    expect(store.getState().boundary).toEqual(rectangle(5, 5))
    expect(document.title).toBe('Back – Garden Designer')
  })
})

describe('safety copies', () => {
  it('are written once editing stops', async () => {
    edit()
    await vi.advanceTimersByTimeAsync(4000)
    edit()
    await vi.advanceTimersByTimeAsync(4000)
    expect(api.autosave).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(1000)
    expect(api.autosave).toHaveBeenCalledTimes(1)
    await vi.advanceTimersByTimeAsync(600_000)
    expect(api.autosave).toHaveBeenCalledTimes(1)
  })

  it('are written every two minutes if it never stops', async () => {
    for (let t = 0; t < 250; t++) {
      edit()
      await vi.advanceTimersByTimeAsync(1000)
    }
    expect(api.autosave).toHaveBeenCalledTimes(2)
  })

  it('are dropped by undoing back to the saved garden', async () => {
    edit()
    await vi.advanceTimersByTimeAsync(5000)
    store.getState().undo()
    expect(api.discardAutosave).toHaveBeenCalledTimes(1)
  })

  it('that can’t be written are mentioned once', async () => {
    api.autosave.mockResolvedValue(false)
    edit()
    await vi.advanceTimersByTimeAsync(5000)
    expect(question()).toMatchObject({ kind: 'message' })
    await reply('cancel')
    edit()
    await vi.advanceTimersByTimeAsync(5000)
    expect(question()).toBeNull()
  })
})

describe('starting', () => {
  const recovery = { name: 'Back', text: big, savedAt: 1 }

  it('shows the last garden', async () => {
    await start({ file: { name: 'Back', text: big } })
    expect(store.getState().groundType).toBe('soil')
    expect(api.acceptOpened).toHaveBeenCalled()
    expect(document.title).toBe('Back – Garden Designer')
  })

  it('says when the last garden is gone or damaged, and starts blank', async () => {
    await start({ missing: 'Back' })
    expect(question()).toMatchObject({ kind: 'message' })
    await start({ file: { name: 'Back', text: 'x' } })
    expect(question()).toMatchObject({ kind: 'message' })
    expect(api.acceptOpened).not.toHaveBeenCalled()
    expect(store.getState().groundType).toBe('lawn')
  })

  it('restores unsaved work, which then counts as unsaved', async () => {
    await start({ file: { name: 'Back', text: serialiseDesign(blank) }, recovery })
    expect(question()).toEqual({ kind: 'recovery', name: 'Back', savedAt: 1 })
    await reply('yes')
    expect(api.acceptRecovery).toHaveBeenCalled()
    expect(store.getState().groundType).toBe('soil')
    expect(document.title).toBe('● Back – Garden Designer')
  })

  it('turned down, it is not offered again; closing without answering keeps it', async () => {
    await start({ recovery })
    await reply('no')
    expect(api.discardAutosave).toHaveBeenCalled()
    await start({ recovery })
    await send({ type: 'close' })
    expect(api.close).toHaveBeenCalledWith(true)
  })
})

it('keys: Ctrl+S, Ctrl+Shift+S, Ctrl+O, Ctrl+N, F1', () => {
  const key = (k: string, o: KeyboardEventInit = { ctrlKey: true }) => mod.commandForKey(new KeyboardEvent('keydown', { key: k, ...o }))?.type
  expect([key('s'), key('S', { ctrlKey: true, shiftKey: true }), key('o'), key('n'), key('F1', {})]).toEqual(['save', 'save-as', 'open', 'new', 'shortcuts'])
  expect([key('s', {}), key('n', { ctrlKey: true, altKey: true }), key('z')]).toEqual([undefined, undefined, undefined])
})

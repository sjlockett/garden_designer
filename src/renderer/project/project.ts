import { create } from 'zustand'
import type { Command, GardenApi, GardenFile } from '../../shared/api'
import { DESIGN_KEYS, designOf, initialPlotState, usePlotStore, type PlotData } from '../state/plotStore'
import type { Design } from '../terrain/types'
import { parseDesign, serialiseDesign } from './format'

/** A safety copy is written this long after the last edit… */
const QUIET = 5_000
/** …or this long after the first edit it lacks, if the edits don't stop. */
const LONGEST = 120_000

export type Question =
  | { kind: 'unsaved'; name: string }
  | { kind: 'recovery'; name: string; savedAt: number }
  | { kind: 'message'; text: string }
  | { kind: 'shortcuts' }
export type Answer = 'yes' | 'no' | 'cancel'

export type ProjectStore = {
  /** The current garden's name; empty while it is untitled. */
  name: string
  /** The design as last saved or opened. Null: whatever is on screen has never been saved (recovered work). */
  saved: Design | null
  /** The dialog on screen. */
  question: Question | null
  /** Goes up each time another garden is put on screen, so the views start afresh. */
  opened: number
}

export const useProjectStore = create<ProjectStore>()(() => ({ name: '', saved: designOf(usePlotStore.getState()), question: null, opened: 0 }))

const project = useProjectStore.getState
const plot = usePlotStore.getState

/** By reference: every edit makes new objects and undo brings back the old ones, so this is instant for any garden. */
export function isUnsaved(s: PlotData, saved: Design | null): boolean {
  return saved === null || DESIGN_KEYS.some((k) => s[k] !== saved[k])
}
const unsaved = (): boolean => isUnsaved(plot(), project().saved)
const shown = (name: string): string => name || 'Untitled garden'

let api: GardenApi
let reply: ((a: Answer) => void) | null = null
let busy = false
let timer: ReturnType<typeof setTimeout> | null = null
/** When the first edit without a safety copy was made. */
let waitingSince: number | null = null
/** A safety copy is on offer for the next start. */
let copied = false
let toldAboutCopies = false

function ask(question: Question): Promise<Answer> {
  useProjectStore.setState({ question })
  return new Promise((resolve) => (reply = resolve))
}

/** Answer the dialog on screen. */
export function answer(a: Answer): void {
  const resolve = reply
  reply = null
  useProjectStore.setState({ question: null })
  resolve?.(a)
}

/** Show a dialog that nothing waits for. */
function tell(question: Question): void {
  reply = null
  useProjectStore.setState({ question })
}

function updateTitle(): void {
  const title = `${unsaved() ? '● ' : ''}${shown(project().name)} – Garden Designer`
  if (document.title !== title) document.title = title
}

/** The design or what counts as saved has changed: plan the next safety copy, or drop the last one. */
function onChange(): void {
  updateTitle()
  if (timer !== null) clearTimeout(timer)
  timer = null
  if (!unsaved()) {
    waitingSince = null
    if (copied) void api.discardAutosave()
    copied = false
    return
  }
  waitingSince ??= Date.now()
  timer = setTimeout(() => void writeCopy(), Math.max(0, Math.min(QUIET, waitingSince + LONGEST - Date.now())))
}

async function writeCopy(): Promise<void> {
  timer = null
  waitingSince = null
  copied = true
  const ok = await api.autosave(serialiseDesign(designOf(plot()))).catch(() => false)
  if (ok || toldAboutCopies || project().question !== null) return
  toldAboutCopies = true
  tell({ kind: 'message', text: 'Safety copies can’t be written at the moment, so save your garden often. The disk may be full.' })
}

/** Finish a half-typed field, which saves its value when it loses focus. */
function commitField(): HTMLElement | null {
  const field = document.activeElement
  if (!(field instanceof HTMLElement) || field === document.body) return null
  field.blur()
  return field
}

/** Put a design on screen as the current garden. */
function show(design: Design, name: string, saved: boolean): void {
  plot().loadDesign(design)
  useProjectStore.setState({ name, saved: saved ? designOf(plot()) : null, opened: project().opened + 1 })
  onChange()
}

function refusal(name: string, reason: 'newer' | 'damaged'): Question {
  const text =
    reason === 'newer'
      ? `“${shown(name)}” was saved by a newer version of Garden Designer. Update the app to open it.`
      : `“${shown(name)}” can’t be opened. The file is damaged or isn’t a garden.`
  return { kind: 'message', text }
}

async function save(as: boolean): Promise<boolean> {
  const design = designOf(plot())
  const result = await api.save(serialiseDesign(design), as)
  if (result.ok) {
    // Anything edited while the file was being written is still unsaved.
    copied = false
    useProjectStore.setState({ name: result.name, saved: design })
    onChange()
    return true
  }
  if (!result.cancelled) tell({ kind: 'message', text: `“${shown(result.name)}” couldn’t be saved. ${result.error} Your changes are still here: try again, or use Save As to put them somewhere else.` })
  return false
}

/** Whether the current garden may go: it is saved, or the person says so. */
async function mayLeave(): Promise<boolean> {
  if (!unsaved()) return true
  const a = await ask({ kind: 'unsaved', name: shown(project().name) })
  return a === 'yes' ? await save(false) : a === 'no'
}

async function open(recent?: number): Promise<void> {
  const result = await api.open(recent)
  if (!result.ok) {
    if (!result.cancelled) tell({ kind: 'message', text: `“${shown(result.name)}” can’t be opened. ${result.error}` })
    return
  }
  const { name, text } = result.file
  const parsed = parseDesign(text)
  if (!parsed.ok) return tell(refusal(name, parsed.reason))
  await api.acceptOpened()
  show(parsed.design, name, true)
}

/** Carry out a menu, toolbar or keyboard command. */
export async function runCommand(command: Command): Promise<void> {
  const waiting = project().question?.kind
  if (waiting === 'recovery' && command.type === 'close') return await api.close(true)
  if (busy || waiting === 'unsaved' || waiting === 'recovery' || plot().dragging) return
  if (waiting !== undefined) answer('cancel')
  if (command.type === 'shortcuts') return tell({ kind: 'shortcuts' })

  busy = true
  try {
    const field = commitField()
    if (command.type === 'save' || command.type === 'save-as') {
      await save(command.type === 'save-as')
      field?.focus()
      return
    }
    plot().cancelBoundary()
    plot().leaveWalk()
    if (!(await mayLeave())) return
    if (command.type === 'close') await api.close(false)
    else if (command.type === 'new') {
      await api.newGarden()
      copied = false
      show(designOf(initialPlotState()), '', true)
    } else await open(command.type === 'open-recent' ? command.recent : undefined)
  } catch (e) {
    tell({ kind: 'message', text: `Something went wrong: ${e instanceof Error ? e.message : String(e)}` })
  } finally {
    busy = false
  }
}

/** The file command a key press asks for, if any. They work in text fields and while walking too. */
export function commandForKey(e: KeyboardEvent): Command | null {
  if (e.altKey) return null
  if (e.key === 'F1') return { type: 'shortcuts' }
  if (!e.ctrlKey && !e.metaKey) return null
  const k = e.key.toLowerCase()
  if (k === 's') return { type: e.shiftKey ? 'save-as' : 'save' }
  if (e.shiftKey) return null
  return k === 'n' ? { type: 'new' } : k === 'o' ? { type: 'open' } : null
}

async function offerRecovery(file: GardenFile, savedAt: number): Promise<void> {
  const parsed = parseDesign(file.text)
  if (parsed.ok && (await ask({ kind: 'recovery', name: shown(file.name), savedAt })) === 'yes') {
    await api.acceptRecovery()
    copied = true
    show(parsed.design, file.name, false)
  } else await api.discardAutosave()
}

/** Connect to the main process and put the last garden on screen. Resolves once it is there; any questions follow. */
export async function startProject(gardenApi: GardenApi): Promise<void> {
  api = gardenApi
  api.onCommand((c) => void runCommand(c))
  window.addEventListener('keydown', (e) => {
    const command = commandForKey(e)
    if (command === null) return
    e.preventDefault()
    if (!e.repeat) void runCommand(command)
  })
  usePlotStore.subscribe((s, before) => {
    if (DESIGN_KEYS.some((k) => s[k] !== before[k])) onChange()
  })

  const { file, missing, recovery } = await api.startup()
  let problem: Question | null = missing === null ? null : { kind: 'message', text: `Your last garden, “${missing}”, can’t be found. It may have been moved or renamed: use Open to find it.` }
  if (file !== null) {
    const parsed = parseDesign(file.text)
    if (parsed.ok) {
      await api.acceptOpened()
      show(parsed.design, file.name, true)
    } else problem = refusal(file.name, parsed.reason)
  }
  updateTitle()
  void (async () => {
    if (recovery !== null) await offerRecovery(recovery, recovery.savedAt).catch(() => {})
    if (problem !== null && project().question === null) tell(problem)
  })()
}

import { createHash } from 'node:crypto'
import { mkdir, open, readdir, readFile, rename, rm, stat } from 'node:fs/promises'
import { basename, dirname, join, relative, resolve, sep } from 'node:path'
import type { OpenResult, SaveResult, StartupResult } from '../shared/api'

const EXTENSION = '.garden'
const RECENT_LIMIT = 8
const COPIES_KEPT = 5
const MAX_BYTES = 50_000_000
/** Where safety copies of gardens never saved to a file go. */
const UNTITLED = 'untitled'
const COPY_NAME = /^\d{4}-\d{2}-\d{2}T[\d-]+Z\.garden$/

type Recovery = { copy: string; path: string | null; savedAt: number }
type State = { recent: string[]; last: string | null; recovery: Recovery | null }

export const gardenName = (path: string): string => basename(path).replace(/\.garden$/i, '')

/** Replace a file in one step: whatever goes wrong, `path` holds either the old text or the new, never half. */
export async function writeWhole(path: string, text: string): Promise<void> {
  const temporary = `${path}.${process.pid}.tmp`
  try {
    const file = await open(temporary, 'w')
    try {
      await file.writeFile(text, 'utf8')
      await file.sync()
    } finally {
      await file.close()
    }
    await renameOver(temporary, path)
  } catch (e) {
    await rm(temporary, { force: true }).catch(() => {})
    throw e
  }
}

/** On Windows a virus scanner or cloud sync can hold a file for a moment: try a few times. */
async function renameOver(from: string, to: string): Promise<void> {
  for (let tries = 1; ; tries++) {
    try {
      return await rename(from, to)
    } catch (e) {
      if (tries === 5 || !['EPERM', 'EACCES', 'EBUSY'].includes(errorCode(e))) throw e
      await new Promise((done) => setTimeout(done, 60 * tries))
    }
  }
}

const errorCode = (e: unknown): string => (e as NodeJS.ErrnoException | null)?.code ?? ''

function reason(e: unknown): string {
  switch (errorCode(e)) {
    case 'ENOENT':
      return 'The file or its folder can’t be found.'
    case 'EACCES':
    case 'EPERM':
    case 'EROFS':
      return 'Windows won’t allow it. The file may be read-only or in use.'
    case 'EBUSY':
      return 'Another program is using the file.'
    case 'ENOSPC':
      return 'The disk is full.'
    default:
      return e instanceof Error ? e.message : String(e)
  }
}

async function readGarden(path: string): Promise<string> {
  const info = await stat(path)
  if (!info.isFile() || info.size > MAX_BYTES) throw new Error('It isn’t a garden file.')
  return await readFile(path, 'utf8')
}

/**
 * The garden files on disk: the current path, the recent list and the safety copies, all kept in `dir`.
 * Calls run one at a time in the order made, so a safety copy can never land after the save that replaces it.
 */
export class GardenFiles {
  private state: State = { recent: [], last: null, recovery: null }
  private path: string | null = null
  /** What was read last, waiting for the renderer to accept it. */
  private opened: string | null = null
  private queue: Promise<unknown> = Promise.resolve()

  constructor(
    private readonly dir: string,
    private readonly onRecentChange: () => void = () => {}
  ) {}

  /** The current garden's file, or null while it is untitled. */
  get current(): string | null {
    return this.path
  }
  get recent(): readonly string[] {
    return this.state.recent
  }
  get copiesFolder(): string {
    return join(this.dir, 'autosave')
  }

  startup(): Promise<StartupResult> {
    return this.inTurn(async () => {
      this.state = await this.readState()
      this.onRecentChange()
      const { last, recovery } = this.state
      const result: StartupResult = { file: null, missing: null, recovery: null }
      this.path = null
      if (last !== null) {
        try {
          result.file = { name: gardenName(last), text: await readGarden(last) }
          this.opened = last
        } catch {
          result.missing = gardenName(last)
        }
      }
      if (recovery !== null) {
        try {
          const text = await readGarden(join(this.copiesFolder, recovery.copy))
          result.recovery = { name: recovery.path === null ? '' : gardenName(recovery.path), text, savedAt: recovery.savedAt }
        } catch {
          await this.remember({ recovery: null })
        }
      }
      return result
    })
  }

  read(path: string): Promise<OpenResult> {
    return this.inTurn(async () => {
      try {
        const text = await readGarden(path)
        this.opened = path
        return { ok: true, file: { name: this.isCopy(path) ? '' : gardenName(path), text } }
      } catch (e) {
        if (errorCode(e) === 'ENOENT') await this.remember({ recent: this.state.recent.filter((p) => p !== path) })
        return { ok: false, cancelled: false, name: gardenName(path), error: reason(e) }
      }
    })
  }

  /** The file just read is now the current garden. A safety copy opened by hand stays untitled, so Save can't overwrite it. */
  accept(): Promise<void> {
    return this.inTurn(async () => {
      if (this.opened === null) return
      const path = this.isCopy(this.opened) ? null : this.opened
      this.opened = null
      this.path = path
      await this.remember(path === null ? {} : this.withRecent(path))
    })
  }

  newGarden(): Promise<void> {
    return this.inTurn(async () => {
      this.path = null
      await this.remember({ recovery: null })
    })
  }

  save(path: string, text: string): Promise<SaveResult> {
    return this.inTurn(async () => {
      try {
        await writeWhole(path, text)
      } catch (e) {
        return { ok: false, cancelled: false, name: gardenName(path), error: reason(e) }
      }
      this.path = path
      await this.remember({ ...this.withRecent(path), recovery: null })
      return { ok: true, name: gardenName(path) }
    })
  }

  autosave(text: string): Promise<boolean> {
    return this.inTurn(async () => {
      try {
        const now = new Date()
        const folder = this.path === null ? UNTITLED : folderFor(this.path)
        const copy = join(folder, `${now.toISOString().replace(/[:.]/g, '-')}${EXTENSION}`)
        await mkdir(join(this.copiesFolder, folder), { recursive: true })
        await writeWhole(join(this.copiesFolder, copy), text)
        this.state = { ...this.state, recovery: { copy, path: this.path, savedAt: now.getTime() } }
        await this.writeState()
        await this.prune(folder)
        return true
      } catch {
        return false
      }
    })
  }

  discardAutosave(): Promise<void> {
    return this.inTurn(() => this.remember({ recovery: null }))
  }

  /** The recovered garden goes on belonging to its own file. It stays on offer until it is saved or turned down. */
  acceptRecovery(): Promise<void> {
    return this.inTurn(async () => {
      this.path = this.state.recovery?.path ?? null
    })
  }

  /** Wait for everything asked for so far. */
  settled(): Promise<void> {
    return this.inTurn(async () => {})
  }

  private inTurn<T>(work: () => Promise<T>): Promise<T> {
    const result = this.queue.then(work)
    this.queue = result.catch(() => {})
    return result
  }

  private withRecent(path: string): Pick<State, 'recent' | 'last'> {
    return { recent: [path, ...this.state.recent.filter((p) => p !== path)].slice(0, RECENT_LIMIT), last: path }
  }

  private isCopy(path: string): boolean {
    const inside = relative(resolve(this.copiesFolder), resolve(path))
    return inside !== '' && inside !== '..' && !inside.startsWith(`..${sep}`) && resolve(this.copiesFolder, inside) === resolve(path) && !/^[a-z]:/i.test(inside)
  }

  /** Change the state file. Not being able to write it only costs the recent list, so it is no reason to fail. */
  private async remember(patch: Partial<State>): Promise<void> {
    if (Object.keys(patch).length === 0) return
    this.state = { ...this.state, ...patch }
    if ('recent' in patch) this.onRecentChange()
    await this.writeState().catch(() => {})
  }

  private get stateFile(): string {
    return join(this.dir, 'gardens.json')
  }

  private async writeState(): Promise<void> {
    await mkdir(dirname(this.stateFile), { recursive: true })
    await writeWhole(this.stateFile, JSON.stringify(this.state))
  }

  private async readState(): Promise<State> {
    const empty: State = { recent: [], last: null, recovery: null }
    try {
      const s = JSON.parse(await readFile(this.stateFile, 'utf8')) as Partial<Record<keyof State, unknown>>
      const r = s.recovery as Partial<Recovery> | null | undefined
      const copyOk = typeof r?.copy === 'string' && this.isCopy(join(this.copiesFolder, r.copy))
      return {
        recent: Array.isArray(s.recent) ? s.recent.filter((p): p is string => typeof p === 'string').slice(0, RECENT_LIMIT) : [],
        last: typeof s.last === 'string' ? s.last : null,
        recovery: copyOk ? { copy: r.copy!, path: typeof r.path === 'string' ? r.path : null, savedAt: Number(r.savedAt) || 0 } : null
      }
    } catch {
      return empty
    }
  }

  private async prune(folder: string): Promise<void> {
    const all = (await readdir(join(this.copiesFolder, folder))).filter((n) => COPY_NAME.test(n)).sort()
    for (const name of all.slice(0, -COPIES_KEPT)) await rm(join(this.copiesFolder, folder, name), { force: true })
  }
}

/** A folder name for a garden file's safety copies: readable, and different for files of the same name elsewhere. */
function folderFor(path: string): string {
  const name = gardenName(path).replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 40) || 'garden'
  return `${name}-${createHash('sha256').update(path).digest('hex').slice(0, 8)}`
}

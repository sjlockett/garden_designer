import { chmod, mkdir, mkdtemp, readdir, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { GardenFiles } from './gardenFiles'

let root: string
let data: string
let files: GardenFiles
const at = (name: string) => join(root, name)

beforeEach(async () => {
  root = await mkdtemp(join(tmpdir(), 'garden-'))
  data = at('data')
  files = new GardenFiles(data)
  await files.startup()
})
afterEach(async () => {
  await chmod(root, 0o755)
  await rm(root, { recursive: true, force: true })
})
/** Start the app again. */
const restart = async () => {
  files = new GardenFiles(data)
  return await files.startup()
}

describe('GardenFiles', () => {
  it('starts with nothing, and with a damaged state file', async () => {
    const nothing = { file: null, missing: null, recovery: null }
    expect(await restart()).toEqual(nothing)
    await mkdir(data, { recursive: true })
    for (const text of ['{"recent":', 'null', '{"recent":3,"last":[],"recovery":{"copy":"../../x"}}']) {
      await writeFile(join(data, 'gardens.json'), text)
      expect(await restart()).toEqual(nothing)
    }
  })

  it('saves, and starts with that garden next time', async () => {
    expect(await files.save(at('Back.garden'), 'one')).toEqual({ ok: true, name: 'Back' })
    expect(files.current).toBe(at('Back.garden'))
    expect(await restart()).toEqual({ file: { name: 'Back', text: 'one' }, missing: null, recovery: null })
    // Current only once the renderer has accepted it.
    expect(files.current).toBeNull()
    await files.accept()
    expect(files.current).toBe(at('Back.garden'))
  })

  it('a save that fails leaves the old file, no scraps and the current garden', async () => {
    await files.save(at('a.garden'), 'one')
    await mkdir(at('folder.garden'))
    expect(await files.save(at('folder.garden'), 'two')).toMatchObject({ ok: false, cancelled: false, name: 'folder' })
    expect(await files.save(at('gone/b.garden'), 'two')).toMatchObject({ ok: false, error: expect.stringContaining('can’t be found') })
    expect(files.current).toBe(at('a.garden'))
    expect(await readFile(at('a.garden'), 'utf8')).toBe('one')
    expect((await readdir(root)).sort()).toEqual(['a.garden', 'data', 'folder.garden'])
  })

  it('opening changes the current garden only once accepted', async () => {
    await files.save(at('a.garden'), 'one')
    await writeFile(at('b.garden'), 'two')
    expect(await files.read(at('b.garden'))).toEqual({ ok: true, file: { name: 'b', text: 'two' } })
    expect(files.current).toBe(at('a.garden'))
    expect(files.recent).toEqual([at('a.garden')])
    await files.accept()
    expect(files.current).toBe(at('b.garden'))
    expect(files.recent).toEqual([at('b.garden'), at('a.garden')])
  })

  it('keeps eight recent gardens and drops one that has gone', async () => {
    for (let i = 0; i < 10; i++) await files.save(at(`${i}.garden`), 'x')
    expect(files.recent).toHaveLength(8)
    await rm(at('5.garden'))
    expect(await files.read(at('5.garden'))).toMatchObject({ ok: false, name: '5' })
    expect(files.recent).not.toContain(at('5.garden'))
    await rm(at('9.garden'))
    expect(await restart()).toMatchObject({ file: null, missing: '9' })
  })

  it('offers unsaved work after a crash, for a saved garden and an untitled one', async () => {
    await files.autosave('untitled work')
    expect((await restart()).recovery).toEqual({ name: '', text: 'untitled work', savedAt: expect.any(Number) })
    await files.save(at('a.garden'), 'one')
    await files.autosave('newer')
    expect(await restart()).toMatchObject({ file: { text: 'one' }, recovery: { name: 'a', text: 'newer' } })
    await files.acceptRecovery()
    expect(files.current).toBe(at('a.garden'))
    // Still on offer until it is saved.
    expect((await restart()).recovery).not.toBeNull()
    expect(await readFile(at('a.garden'), 'utf8')).toBe('one')
  })

  it('offers nothing once saved, turned down or replaced by a new garden', async () => {
    await files.autosave('x')
    await files.save(at('a.garden'), 'x')
    expect((await restart()).recovery).toBeNull()
    await files.autosave('x')
    await files.discardAutosave()
    expect((await restart()).recovery).toBeNull()
    await files.autosave('x')
    await files.newGarden()
    expect((await restart()).recovery).toBeNull()
  })

  it('a copy asked for before a save never outlives it', async () => {
    await Promise.all([files.autosave('old'), files.save(at('a.garden'), 'new')])
    expect((await restart()).recovery).toBeNull()
  })

  it('keeps five copies per garden', async () => {
    await files.save(at('a.garden'), 'x')
    for (let i = 0; i < 8; i++) {
      await files.autosave(`copy ${i}`)
      await new Promise((r) => setTimeout(r, 2))
    }
    const [folder] = await readdir(files.copiesFolder)
    const names = (await readdir(join(files.copiesFolder, folder))).sort()
    expect(names).toHaveLength(5)
    expect(await readFile(join(files.copiesFolder, folder, names[4]), 'utf8')).toBe('copy 7')
  })

  it('a safety copy opened by hand is an untitled garden', async () => {
    await files.autosave('x')
    const copy = join(files.copiesFolder, 'untitled', (await readdir(join(files.copiesFolder, 'untitled')))[0])
    expect(await files.read(copy)).toEqual({ ok: true, file: { name: '', text: 'x' } })
    await files.accept()
    expect(files.current).toBeNull()
    expect(files.recent).toEqual([])
  })

  it('says so when a copy cannot be written', async () => {
    await writeFile(files.copiesFolder, 'in the way').catch(async () => {
      await mkdir(data, { recursive: true })
      await writeFile(files.copiesFolder, 'in the way')
    })
    expect(await files.autosave('x')).toBe(false)
  })
})

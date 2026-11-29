import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { NAS_SCRIPTS } from '../helpers/shell.js'
import { PREP_SKIP_PATHS, prepPrune } from '../../src/shared/prep-skip.js'

// The wizard's prep step re-owns the install dir to the SSH user. A database
// folder owned by its image's own user (postgres, mysql) must be left out, or
// the walk takes a running database's files away from it. setup-folders.sh's
// SELF_OWNED_DIRS are the folders it deliberately never chowns, so every one
// whose owner isn't PUID has to be in PREP_SKIP_PATHS too.

const folders = readFileSync(resolve(NAS_SCRIPTS, 'setup-folders.sh'), 'utf8')
const selfOwned = (() => {
  const block = folders.match(/SELF_OWNED_DIRS=\(([\s\S]*?)\n\)/)
  if (!block) return []
  return [...block[1].matchAll(/"\$INSTALL_DIR\/([^"]+)"/g)].map((m) => m[1])
})()

describe('prep step skips the folders setup-folders.sh never chowns', () => {
  it('finds SELF_OWNED_DIRS', () => {
    expect(selfOwned).toContain('readmeabook/pgdata')
  })

  it('every database data folder and the RomM secrets are skipped', () => {
    for (const p of ['readmeabook/pgdata', 'romm/mysql', 'romm/secrets']) {
      expect(PREP_SKIP_PATHS).toContain(p)
      expect(selfOwned, `${p} is skipped by the prep step but setup-folders.sh doesn't create it`).toContain(p)
    }
  })

  it('every skipped path is one setup-folders.sh creates', () => {
    for (const p of PREP_SKIP_PATHS) expect(selfOwned).toContain(p)
  })

  it('builds a find clause that prunes each one', () => {
    const clause = prepPrune("'/vol/media'")
    expect(clause).toBe(
      "\\( -path '/vol/media'/readmeabook/pgdata -o -path '/vol/media'/romm/mysql -o -path '/vol/media'/romm/secrets \\) -prune",
    )
  })
})

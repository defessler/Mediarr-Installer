import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { PYTHON, NAS_SCRIPTS, runPython } from '../helpers/shell.js'

// Every service post-deploy-validate.sh expects a Homepage tile for has to
// actually get one from render_homepage_services() in setup-arr-config.py.
//
// The two halves are written separately. post-deploy greps services.yaml for
// "    - <Name>:" from an EXPECTED_TILES list of "ENABLE_X:Name" pairs, and
// setup-arr-config.py writes the tiles. A new service added to one and not the
// other shows up as a missing dashboard tile, or as a post-deploy warning
// about a tile that was never going to exist. This renders the real function
// with every flag on and checks each pair.

const ARR_PY = join(NAS_SCRIPTS, 'setup-arr-config.py')
const validate = readFileSync(join(NAS_SCRIPTS, 'post-deploy-validate.sh'), 'utf8')
const pairs = [...validate.matchAll(/"(ENABLE_[A-Z_]+):([^"]+)"/g)].map((m) => ({ flag: m[1], tile: m[2] }))

function render(env: Record<string, string>): string {
  const program = [
    'import importlib.util, json, sys',
    `spec = importlib.util.spec_from_file_location('arrcfg', ${JSON.stringify(ARR_PY)})`,
    'mod = importlib.util.module_from_spec(spec)',
    'spec.loader.exec_module(mod)',
    `ENV = json.loads(${JSON.stringify(JSON.stringify(env))})`,
    "sys.stdout.write(mod.render_homepage_services(ENV, '10.0.0.5'))",
  ].join('\n')
  return runPython(program).stdout
}

describe.skipIf(!PYTHON)('Homepage tiles', () => {
  it('reads the expected tiles from post-deploy-validate.sh', () => {
    expect(pairs.length).toBeGreaterThan(15)
    expect(pairs).toContainEqual({ flag: 'ENABLE_ROMM', tile: 'RomM' })
  })

  // post-deploy picks the media-server tiles by MEDIA_SERVER, so render once
  // per server and expect the tiles that mode lists.
  const PLEX_ONLY = new Set(['Plex', 'Tautulli'])
  const JELLYFIN_ONLY = new Set(['Jellyfin'])
  it.each([
    ['plex', JELLYFIN_ONLY],
    ['jellyfin', PLEX_ONLY],
  ])('renders a tile for every tile post-deploy expects (MEDIA_SERVER=%s)', (server, otherMode) => {
    const env: Record<string, string> = { MEDIA_SERVER: server, ENABLE_HOMEPAGE: 'true' }
    for (const { flag } of pairs) env[flag] = 'true'
    const yaml = render(env)
    for (const { flag, tile } of pairs) {
      if (otherMode.has(tile)) continue
      expect(yaml, `${flag}=true but services.yaml has no "    - ${tile}:" tile`).toMatch(
        new RegExp(`^    - ${tile.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}:`, 'm'))
    }
  })

  it('puts RomM on the dashboard at its port, and only when it is on', () => {
    const on = render({ ENABLE_PLEX: 'true', ENABLE_ROMM: 'true' })
    expect(on).toMatch(/^    - RomM:/m)
    expect(on).toContain('http://10.0.0.5:49165')
    const off = render({ ENABLE_PLEX: 'true' })
    expect(off).not.toMatch(/^    - RomM:/m)
  })
})

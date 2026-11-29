import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { PYTHON, NAS_SCRIPTS, runPython } from '../helpers/shell.js'

// Pins the ROMarr side of the Compressatorium wiring in setup-arr-config.py.
//
// ROMarr's batch Decompress reads `decompress_path` from its settings, and
// there's no way to set that through its API: PUT /api/v1/config keeps only
// keys in DEFAULT_SETTINGS. So the installer edits romarr.json on disk with
// the container stopped. Two ways that goes wrong quietly, each tested here:
// a write under a running container is lost on ROMarr's next save, and a
// path left behind after Compressatorium is turned off makes the Tasks button
// run a real decompression over the whole library.
//
// And _compressatorium_check is the one place that proves ROMarr's key is
// the token Compressatorium wants, so its 401 and its missing-prod.keys
// cases are pinned too.

const ARR_PY = join(NAS_SCRIPTS, 'setup-arr-config.py')
const LIB = '/data/Media/Games'

const NAMES = [
  '_ROMARR_LIBRARY_PATH', '_ROMARR_DECOMPRESS_PATH', 'romarr_decompress_settings',
  '_romarr_set_decompress_path', '_compressatorium_check',
]

const PRELUDE = [
  'import ast, json, os, tempfile, types',
  'from urllib.request import Request',
  'from urllib.error import HTTPError, URLError',
  `src = open(${JSON.stringify(ARR_PY)}, encoding='utf-8').read()`,
  'tree = ast.parse(src)',
  `NAMES = ${JSON.stringify(NAMES)}`,
  'def _name(n):',
  '    if isinstance(n, ast.FunctionDef): return n.name',
  '    if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name): return n.targets[0].id',
  'nodes = [n for n in tree.body if _name(n) in NAMES]',
  "missing = set(NAMES) - {_name(n) for n in nodes}",
  "assert not missing, f'not found in setup-arr-config.py: {missing}'",
  'log, calls = [], []',
  "ns = {'json': json, 'os': os, 'Request': Request, 'HTTPError': HTTPError, 'URLError': URLError,",
  "      'CONTAINER_RT': 'docker', 'time': types.SimpleNamespace(sleep=lambda s: None)}",
  "for lvl in ('ok', 'warn', 'fail', 'info', 'skip'):",
  '    ns[lvl] = (lambda l: lambda m: log.append([l, m]))(lvl)',
]

type Log = [string, string][]

/** romarr_decompress_settings alone: the settings it returns, or null. */
function plan(settings: Record<string, unknown>, enabled: boolean): Record<string, unknown> | null {
  const { stdout } = runPython([
    ...PRELUDE,
    'exec(compile(ast.Module(body=nodes, type_ignores=[]), "x", "exec"), ns)',
    `S = json.loads(${JSON.stringify(JSON.stringify(settings))})`,
    `print(json.dumps(ns['romarr_decompress_settings'](S, ${enabled ? 'True' : 'False'})))`,
  ].join('\n'))
  return JSON.parse(stdout.trim())
}

/** _romarr_set_decompress_path over a real temp romarr.json. `onStop` is the
 *  settings ROMarr's shutdown saves, to show the second read is the one used. */
function apply(opts: {
  settings: Record<string, unknown>
  enabled: boolean
  onStop?: Record<string, unknown>
  /** Exit code `docker stop` returns. */
  stopCode?: number
}): { ret: boolean; file: { settings: Record<string, unknown> }; calls: string[][]; log: Log } {
  const { stdout } = runPython([
    ...PRELUDE,
    `ON_STOP = json.loads(${JSON.stringify(JSON.stringify(opts.onStop ?? null))})`,
    `STOP_CODE = ${opts.stopCode ?? 0}`,
    'd = tempfile.mkdtemp()',
    "path = os.path.join(d, 'romarr.json')",
    `json.dump({'settings': json.loads(${JSON.stringify(JSON.stringify(opts.settings))}), 'other': 1}, open(path, 'w'))`,
    'def _run(cmd, **k):',
    '    calls.append(cmd)',
    "    if cmd[1] == 'stop' and ON_STOP is not None:",
    "        json.dump({'settings': ON_STOP, 'other': 1}, open(path, 'w'))",
    "    code = STOP_CODE if cmd[1] == 'stop' else 0",
    "    return types.SimpleNamespace(returncode=code, stdout='', stderr='boom' if code else '')",
    "ns['subprocess'] = types.SimpleNamespace(run=_run)",
    'exec(compile(ast.Module(body=nodes, type_ignores=[]), "x", "exec"), ns)',
    `ret = ns['_romarr_set_decompress_path'](path, ${opts.enabled ? 'True' : 'False'})`,
    'data = json.load(open(path))',
    "assert data['other'] == 1, 'the rest of romarr.json must survive'",
    "assert not os.path.exists(path + '.mediarr-tmp'), 'tmp file left behind'",
    "print(json.dumps({'ret': ret, 'file': data, 'calls': calls, 'log': log}))",
  ].join('\n'))
  return JSON.parse(stdout.trim().split('\n').pop()!)
}

/** _compressatorium_check against a stubbed urlopen. `answer` is the HTTP
 *  status, or 'down' for a refused connection on every try. */
function check(token: string, answer: number | 'down', body: unknown = {}, romarrOn = true): { ret: boolean; log: Log; auth: string | null; tries: number } {
  const { stdout } = runPython([
    ...PRELUDE,
    `ANSWER = json.loads(${JSON.stringify(JSON.stringify(answer))})`,
    `BODY = json.dumps(json.loads(${JSON.stringify(JSON.stringify(body))})).encode()`,
    "seen = {'auth': None, 'tries': 0}",
    'class _Resp:',
    '    status = 200',
    '    def __enter__(self): return self',
    '    def __exit__(self, *a): return False',
    '    def read(self): return BODY',
    'def _open(req, timeout=None):',
    "    seen['tries'] += 1",
    "    seen['auth'] = req.get_header('Authorization')",
    "    if ANSWER == 'down': raise URLError('refused')",
    '    if ANSWER != 200: raise HTTPError(req.full_url, ANSWER, "x", {}, None)',
    '    return _Resp()',
    "ns['urlopen'] = _open",
    'exec(compile(ast.Module(body=nodes, type_ignores=[]), "x", "exec"), ns)',
    `ret = ns['_compressatorium_check']('http://nas:49166', ${JSON.stringify(token)}, romarr_on=${romarrOn ? 'True' : 'False'})`,
    "print(json.dumps({'ret': ret, 'log': log, 'auth': seen['auth'], 'tries': seen['tries']}))",
  ].join('\n'))
  return JSON.parse(stdout.trim())
}

describe.skipIf(!PYTHON)('ROMarr decompress folder', () => {
  it('sets our library path when Compressatorium is on and none is set', () => {
    expect(plan({ a: 1 }, true)).toEqual({ a: 1, decompress_path: LIB })
  })

  it("leaves a path the user set alone, on or off", () => {
    expect(plan({ decompress_path: '/data/Media/Games/switch' }, true)).toBeNull()
    expect(plan({ decompress_path: '/data/Media/Games/switch' }, false)).toBeNull()
  })

  it('removes our path when Compressatorium is turned off', () => {
    expect(plan({ a: 1, decompress_path: LIB }, false)).toEqual({ a: 1 })
  })

  it('does nothing while off with no path', () => {
    expect(plan({ a: 1 }, false)).toBeNull()
  })

  it('stops ROMarr, writes the file, and starts it again', () => {
    const r = apply({ settings: { a: 1 }, enabled: true })
    expect(r.ret).toBe(true)
    expect(r.file.settings).toEqual({ a: 1, decompress_path: LIB })
    expect(r.calls).toEqual([['docker', 'stop', 'romarr'], ['docker', 'start', 'romarr']])
    expect(r.log.some(([l]) => l === 'ok')).toBe(true)
  })

  it('patches what ROMarr saved on shutdown, not the earlier read', () => {
    // A key the shutdown wrote has to survive, or the installer throws away a
    // change the user made in the UI a moment before the run.
    const r = apply({ settings: { a: 1 }, enabled: true, onStop: { a: 2, b: 3 } })
    expect(r.file.settings).toEqual({ a: 2, b: 3, decompress_path: LIB })
  })

  it("doesn't bounce the container when nothing changes", () => {
    const r = apply({ settings: { decompress_path: LIB }, enabled: true })
    expect(r.ret).toBe(true)
    expect(r.calls).toEqual([])
    expect(r.log).toEqual([['skip', 'ROMarr: decompress folder']])
    const off = apply({ settings: { a: 1 }, enabled: false })
    expect(off.calls).toEqual([])
    expect(off.log).toEqual([])
  })

  it("doesn't write under a ROMarr that wouldn't stop", () => {
    // Its next save would undo the write while the log said ok.
    const r = apply({ settings: { a: 1 }, enabled: true, stopCode: 1 })
    expect(r.ret).toBe(false)
    expect(r.file.settings).toEqual({ a: 1 })
    expect(r.calls.map((c) => c[1])).toEqual(['stop'])
    expect(r.log.map(([l]) => l)).toEqual(['warn'])
  })

  it('clears our path from the file when turned off', () => {
    const r = apply({ settings: { a: 1, decompress_path: LIB }, enabled: false })
    expect(r.file.settings).toEqual({ a: 1 })
    expect(r.calls.map((c) => c[1])).toEqual(['stop', 'start'])
  })
})

describe.skipIf(!PYTHON)('Compressatorium token check', () => {
  it('sends the token as a Bearer and reports the tools', () => {
    const r = check('tok', 200, { available: ['chd', 'nsz', 'rvz'] })
    expect(r.ret).toBe(true)
    expect(r.auth).toBe('Bearer tok')
    expect(r.log.map(([l]) => l)).toEqual(['ok'])
  })

  it("doesn't mention ROMarr when ROMarr is off", () => {
    expect(check('tok', 200, { available: ['nsz'] }, false).log[0][1]).not.toContain('ROMarr')
    expect(check('tok', 401, {}, false).log[0][1]).not.toContain('romarr')
    expect(check('tok', 200, { available: ['nsz'] }, true).log[0][1]).toContain('ROMarr')
  })

  it('says prod.keys are missing when Switch is unavailable', () => {
    const r = check('tok', 200, { available: ['chd'] })
    expect(r.ret).toBe(true)
    expect(r.log.map(([l]) => l)).toEqual(['ok', 'info'])
    expect(r.log[1][1]).toContain('prod.keys')
  })

  it('warns on a refused token, without retrying', () => {
    const r = check('tok', 401)
    expect(r.ret).toBe(false)
    expect(r.tries).toBe(1)
    expect(r.log[0][0]).toBe('warn')
    expect(r.log[0][1]).toContain('token')
  })

  it('warns, never fails, when it is down', () => {
    const r = check('tok', 'down')
    expect(r.ret).toBe(false)
    expect(r.tries).toBe(12)
    expect(r.log.map(([l]) => l)).toEqual(['warn'])
  })

  it('warns without calling out when the token is empty', () => {
    const r = check('', 200)
    expect(r.ret).toBe(false)
    expect(r.tries).toBe(0)
    expect(r.log[0][0]).toBe('warn')
  })
})

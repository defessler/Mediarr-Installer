import { describe, it, expect } from 'vitest'
import { join } from 'node:path'
import { PYTHON, NAS_SCRIPTS, runPython } from '../helpers/shell.js'

// Pins configure_romm() in setup-arr-config.py against a fake RomM.
//
// RomM has no env var for an admin, so the installer creates one the way
// RomM's own first-run screen does: POST /api/users, which needs no login
// while no admin exists yet (endpoints/user.py add_user, RomM 5.4.1). Its
// CSRF middleware still runs on that POST, so the call has to send back the
// romm_csrftoken cookie a GET set, in the x-csrftoken header too. Without
// that pair RomM answers 403 and the install shows its setup screen to the
// first person who opens it. Once an admin exists, Basic auth works and
// skips CSRF (handler/auth/middleware/csrf_middleware.py).

const ARR_PY = join(NAS_SCRIPTS, 'setup-arr-config.py')

const NAMES = [
  '_ROMM_USERNAME_RE', 'romm_admin_name', 'romm_password_ok', '_romm_csrf', 'configure_romm',
]

type Call = { method: string; path: string; auth: string[] | null; cookie: string | null; csrf: string | null; data: unknown }
type Outcome = { ret: { username: string; password: string; public_url: string } | null; calls: Call[]; log: [string, string][]; users: Record<string, string> }

function run(opts: {
  user?: string
  pass?: string
  /** Users RomM already has, name to password. Each one is an admin. */
  users?: Record<string, string>
  /** Heartbeat never answers. */
  down?: boolean
  /** Heartbeat answers but sets no CSRF cookie. */
  noCookie?: boolean
}): Outcome {
  const program = [
    'import ast, json, re, types',
    `src = open(${JSON.stringify(ARR_PY)}, encoding='utf-8').read()`,
    'tree = ast.parse(src)',
    `NAMES = ${JSON.stringify(NAMES)}`,
    'def _name(n):',
    '    if isinstance(n, ast.FunctionDef): return n.name',
    '    if isinstance(n, ast.Assign) and isinstance(n.targets[0], ast.Name): return n.targets[0].id',
    'nodes = [n for n in tree.body if _name(n) in NAMES]',
    "missing = set(NAMES) - {_name(n) for n in nodes}",
    "assert not missing, f'not found in setup-arr-config.py: {missing}'",
    "ns, log, calls = {'re': re}, [], []",
    "for lvl in ('ok', 'warn', 'fail', 'info', 'skip'):",
    '    ns[lvl] = (lambda l: lambda m: log.append([l, m]))(lvl)',
    "ns['section'] = lambda t: None",
    "ns['note_unreachable'] = lambda: None",
    "clock = iter([0] + [0] * 3 + [999] * 50)",
    "ns['time'] = types.SimpleNamespace(sleep=lambda s: None, time=lambda: next(clock))",
    `USERS = json.loads(${JSON.stringify(JSON.stringify(opts.users ?? {}))})`,
    `DOWN = ${opts.down ? 'True' : 'False'}`,
    `NOCOOKIE = ${opts.noCookie ? 'True' : 'False'}`,
    "TOKEN = 'signed.csrf.token'",
    'def _call(base, path, method="GET", data=None, auth=None, cookie=None, csrf=None):',
    "    calls.append({'method': method, 'path': path, 'auth': list(auth) if auth else None, 'cookie': cookie, 'csrf': csrf, 'data': data})",
    "    authed = bool(auth) and USERS.get(auth[0]) == auth[1]",
    "    if path == '/api/heartbeat':",
    "        if DOWN: return None, None, []",
    "        return {}, 200, ([] if NOCOOKIE else [f'romm_csrftoken={TOKEN}; Path=/; SameSite=Strict'])",
    "    if path == '/api/users/me':",
    "        return ({'username': auth[0]}, 200, []) if authed else (None, 403, [])",
    "    if path == '/api/users' and method == 'POST':",
    // The real middleware: no Basic login means the cookie and the header
    // must both carry the token RomM set.
    "        if not authed and not (cookie == f'romm_csrftoken={TOKEN}' and csrf == TOKEN):",
    "            return None, 403, []",
    "        if USERS and not authed:",
    "            return None, 403, []",
    "        USERS[data['username']] = data['password']",
    "        return {'id': 1}, 201, []",
    "    if path == '/api/tasks/run/scan_library':",
    "        return ({'task_name': 'scan_library'}, 200, []) if authed else (None, 403, [])",
    "    return None, 404, []",
    "ns['_romm_call'] = _call",
    'exec(compile(ast.Module(body=nodes, type_ignores=[]), "x", "exec"), ns)',
    `ret = ns['configure_romm']('http://nas:49165', ${JSON.stringify(opts.user ?? 'Admin')}, ${JSON.stringify(opts.pass ?? 'arrpass')})`,
    "print(json.dumps({'ret': ret, 'calls': calls, 'log': log, 'users': USERS}))",
  ].join('\n')
  return JSON.parse(runPython(program).stdout.trim())
}

const warnings = (o: Outcome) => o.log.filter(([l]) => l === 'warn').map(([, m]) => m).join(' ')

describe.skipIf(!PYTHON)('RomM wiring', () => {
  it('creates the first admin with the CSRF cookie and header RomM set', () => {
    const o = run({})
    const post = o.calls.find((c) => c.method === 'POST' && c.path === '/api/users')!
    expect(post.cookie).toBe('romm_csrftoken=signed.csrf.token')
    expect(post.csrf).toBe('signed.csrf.token')
    expect(post.data).toEqual({ username: 'admin', email: '', password: 'arrpass', role: 'admin' })
    expect(o.users).toEqual({ admin: 'arrpass' })
    expect(o.ret).toEqual({ username: 'admin', password: 'arrpass', public_url: 'http://nas:49165' })
  })

  it('starts a first library scan as that admin', () => {
    const o = run({})
    const scan = o.calls.find((c) => c.path === '/api/tasks/run/scan_library')!
    expect(scan.method).toBe('POST')
    expect(scan.auth).toEqual(['admin', 'arrpass'])
    expect(o.log.some(([l, m]) => l === 'ok' && m.includes('scan started'))).toBe(true)
  })

  it('skips creating an admin that already signs in', () => {
    const o = run({ users: { admin: 'arrpass' } })
    expect(o.calls.some((c) => c.method === 'POST' && c.path === '/api/users')).toBe(false)
    expect(o.log.some(([l]) => l === 'skip')).toBe(true)
    expect(o.ret?.username).toBe('admin')
  })

  it("leaves someone else's admin alone and returns no link", () => {
    const o = run({ users: { theirs: 'secret99' } })
    expect(o.ret).toBeNull()
    expect(o.users).toEqual({ theirs: 'secret99' })
    expect(warnings(o)).toContain('already has an admin')
  })

  it('creates nothing when ARR_PASSWORD is too short for RomM', () => {
    const o = run({ pass: 'abc' })
    expect(o.ret).toBeNull()
    expect(o.users).toEqual({})
    expect(warnings(o)).toContain('6 or more')
  })

  it('falls back to "admin" when ARR_USERNAME breaks RomM\'s username rule', () => {
    expect(run({ user: 'jo smith' }).users).toEqual({ admin: 'arrpass' })
    expect(run({ user: '' }).users).toEqual({ admin: 'arrpass' })
    expect(run({ user: 'Doki_Box' }).users).toEqual({ doki_box: 'arrpass' })
  })

  it('says the CSRF cookie is missing instead of blaming an existing admin', () => {
    const o = run({ noCookie: true })
    expect(o.ret).toBeNull()
    expect(o.calls.some((c) => c.method === 'POST')).toBe(false)
    expect(warnings(o)).toContain('CSRF cookie')
    expect(warnings(o)).not.toContain('already has an admin')
  })

  it('warns and backs off when RomM never answers', () => {
    const o = run({ down: true })
    expect(o.ret).toBeNull()
    expect(o.calls.every((c) => c.path === '/api/heartbeat')).toBe(true)
    expect(warnings(o)).toContain("didn't answer")
  })
})

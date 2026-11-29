// Folders under the install dir that the wizard's prep step must never
// re-own or re-mode. Paths are relative to INSTALL_DIR.
//
// readmeabook/pgdata and romm/mysql belong to a database user inside their
// image (postgres 102, mysql 999). Each entrypoint re-owns its folder on every
// start, and handing a running database's files to the SSH user locks the
// database out of them until a restart.
//
// romm/secrets holds RomM's generated database and auth secrets at mode 0600.
// The prep walk's g+rw would open them to every member of the NAS's users
// group.
//
// setup-folders.sh creates all of these without its usual chown, and
// prep-skip.test.ts keeps that list and this one in step.
export const PREP_SKIP_PATHS = ['readmeabook/pgdata', 'romm/mysql', 'romm/secrets'] as const

/** The `find` clause that prunes every PREP_SKIP_PATHS entry under `tq`, a
 *  shell-quoted install dir. Follow it with `-o <action>`. */
export function prepPrune(tq: string): string {
  return `\\( ${PREP_SKIP_PATHS.map((p) => `-path ${tq}/${p}`).join(' -o ')} \\) -prune`
}

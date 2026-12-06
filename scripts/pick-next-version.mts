import { execFileSync } from 'node:child_process'
import {
  appendFileSync,
  readFileSync,
  writeFileSync
} from 'node:fs'


// X.Y.Z
const STABLE = /^(\d+\.\d+)\.(\d+)$/
// X.Y.Z-<word>.N
const PRERELEASE = /^(\d+\.\d+\.\d+-[0-9A-Za-z-]+)\.(\d+)$/

const escape = (text: string): string =>
  text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

export const isPrerelease = (version: string): boolean =>
  PRERELEASE.test(version)

/**
 * Receives a "version" string and breaks it into two
 * sections: "line" and "number", "number" is simply the
 * last digit of the given version, and line is everything
 * else, e.g.:
 *
 * `0.1.2` -> { line: '0.1', number: 2 }
 * `1.0.0-beta.3` -> { line: '1.0.0-beta', number: 3 }
 *
 * This is so we only extract the information that is
 * relevant to us: the last digit that needs to be bumped,
 * while also keeping the information regarding the rest of
 * the version number.
 *
 * No, this was not written by a LLM, I just like writing
 * comments on my code. :)
 */
export function parseVersion(
  version: string
): { line: string; number: number } {
  const match = STABLE.exec(version) ??
                PRERELEASE.exec(version)

  if (!match) {
    throw new Error(
      `"${version}" is not a valid release version number: `
      + 'use X.Y.Z or X.Y.Z-<word>.N, e.g. 0.2.0 or '
      + '1.0.0-beta.1'
    )
  }

  return { line: match[1], number: Number(match[2]) }
}

/**
 * This is will typically receive a version string
 * representing the current version as the first parameter,
 * a list of tags from the remote as the second parameter,
 * and then it calculates what the next version number
 * should be from these two inputs.
 */
export function nextVersion(
  version: string,
  tags: readonly string[]
): string {
  const { line, number } = parseVersion(version)

  const pattern = new RegExp(`^v${escape(line)}\\.(\\d+)$`)
  const tagged = tags
    .map(tag => pattern.exec(tag))
    .filter(match => match !== null)
    .map(match => Number(match[1]) + 1)

    return `${line}.${Math.max(number, ...tagged)}`
}

/**
 * Grabs a list of all of the tags from the remote and
 * sanitizes each line of output from the `git ls-remote`
 * command so that we end up with a list of version numbers
 * in the format of `vX.Y.Z` or `vX.Y.Z-<word>.N`
 */
function remoteTags(): string[] {
  const output = execFileSync(
    'git',
    ['ls-remote', '--tags', '--refs', 'origin'],
    { encoding: 'utf8' }
  )

  return output
    .split('\n')
    .filter(Boolean)
    .map(row =>
      row.split('\t')[1].replace('refs/tags/', ''))
}

/**
 * Simple check to see if the `released` version string
 * contains a valid version that comes after `current`
 */
export function shouldBump(
  current: string,
  released: string
): boolean {
  const from = parseVersion(current)
  const to = parseVersion(released)

  return from.line === to.line && to.number > from.number
}

/**
 * Receives the text contents of the package.json file and
 * modifies it so that it's "version" field equals the
 * "version" string parameter.
 *
 * @param text - text contents of the package.json file
 * @param version - the version to be placed as the value of
 * package.json's "version" field
 *
 * @returns text contents of the package.json updated with
 * the new version field value
 */
export function setVersion(
  text: string,
  version: string
): string {
  const pattern = /^ {2}"version": "[^"]*"/gm
  const matches = text.match(pattern) ?? []

  if (matches.length !== 1) {
    throw new Error(
      'Expected one top-level "version" field in'
      + `package.json, found ${matches.length}`
    )
  }

  return text.replace(pattern, `  "version": "${version}"`)
}

/**
 * writes to stdout *or* to a file if running from a
 * Github Actions environment
 */
function report(output: string): void {
  if (process.env.GITHUB_OUTPUT)
    appendFileSync(process.env.GITHUB_OUTPUT, output)
  else
    process.stdout.write(output)
}

/**
 *
 * Picks the version of the next release, and bumps
 * package.json to it afterwards. package.json's `version`
 * is the last version released, and the next release
 * takes the next number on its line, after the highest
 * existing tag:
 *
 *   0.1.0        (line 0.1)        -> 0.1.1, 0.1.2, ...
 *   1.0.0-beta.3 (line 1.0.0-beta) -> 1.0.0-beta.4, ...
 *
 * Moving to a new line is a manual edit to its first
 * version (0.2.0, 1.0.0-rc.1), which is released as is.
 *
 * Run by the release workflow, which reads its outputs
 * from $GITHUB_OUTPUT. Without it, prints them:
 *
 *   node scripts/pick-next-version.mts      version=, prerelease=
 *   node scripts/pick-next-version.mts bump <version>  bumped=
 *
 * No dependencies: Node 24 runs it as is, stripping the
 * types, so it uses only erasable TypeScript. `.mts`
 * makes it an ES module, as package.json has no `type`.
 */
if (import.meta.main) {
  const pkg = new URL(
    '../packages/app/package.json',
    import.meta.url
  )
  const text = readFileSync(pkg, 'utf8')
  const { version: current } = JSON.parse(text)
  const [command, released] = process.argv.slice(2)

  if (command === 'bump') {
    const bumped = shouldBump(current, released)
    if (bumped)
      writeFileSync(pkg, setVersion(text, released))

    report(`bumped=${bumped}\n`)
  } else {
    const version = nextVersion(current, remoteTags())

    report(`version=${version}\n`
      + `prerelease=${isPrerelease(version)}`)
  }
}

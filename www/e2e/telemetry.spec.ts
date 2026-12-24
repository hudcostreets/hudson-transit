import { execFileSync } from 'node:child_process'
import { test, expect, seededR2 } from './fixtures'

/** Rows from the local `wrangler dev`'s D1 (`DB`), which `pnpm db:local` migrated. */
function d1<Row>(sql: string): Row[] {
  const out = execFileSync('pnpm', ['exec', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', sql], { encoding: 'utf-8', stdio: ['ignore', 'pipe', 'ignore'] })
  return (JSON.parse(out) as { results: Row[] }[])[0].results
}

/** A visitor's name, `visitor · <place> · <browser>/<os>`, without the place (`request.cf`'s, which varies by where
 *  the test runs, and is absent offline). */
const unplaced = (name: string) => { const parts = name.split(' · '); return [parts[0], parts[parts.length - 1]] }

test.describe('Telemetry', () => {
  test.skip(!seededR2, 'reads the local wrangler dev\'s D1')

  test('a visit and its section error are kept, once each', async ({ page, errors }, { project }) => {
    // Automated browsers don't log (CI's smoke tests and screenshots would be visits); this one opts in
    await page.addInitScript(() => { Object.assign(window, { sessionLogInTests: true, sectionFault: 'hourly' }) })
    await page.goto('/nyc')
    await expect(page.locator('section#hourly .section-error')).toBeVisible()
    const sid = await page.evaluate(() => sessionStorage.getItem('session-log-sid'))
    expect(sid).toMatch(/^[0-9a-f-]{36}$/)
    // A hidden page flushes at once (by `sendBeacon`), rather than at the 10-second tick
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
      document.dispatchEvent(new Event('visibilitychange'))
    })

    type Session = { via: string, email: string | null, first_url: string, n_errors: number, subject_name: string }
    const sessions = () => d1<Session>(`select via, email, first_url, n_errors, subject_name from session_log where sid = '${sid}'`)
    await expect.poll(() => sessions().length, { timeout: 15_000 }).toBe(1)
    const [session] = sessions()
    expect({ ...session, subject_name: unplaced(session.subject_name) }).toEqual({
      via: 'public',
      email: null,
      first_url: '/nyc',
      n_errors: 1,
      subject_name: ['visitor', project.name === 'phone' ? 'Chrome/Android' : 'Chrome/Windows'],
    })
    // What Slack and the admin pages list for the visit: the page, then the error
    expect(d1(`select kind, line, path from activity_events where session_id = '${sid}' order by ts, id`)).toEqual([
      { kind: 'view', line: '/nyc', path: '/nyc' },
      { kind: 'error', line: 'caught: Error: sectionFault: hourly', path: null },
    ])
    // `rootErrorHandlers` still prints the caught error, as React's default does, and only once
    expect(errors).toEqual(['console: Error: sectionFault: hourly'])
  })

  test("an automated browser that doesn't opt in isn't logged", async ({ page, errors }) => {
    const sessionLog: string[] = []
    page.on('request', r => { if (new URL(r.url()).pathname.startsWith('/api/session-log')) sessionLog.push(`${r.method()} ${r.url()}`) })
    await page.goto('/nyc')
    await expect(page.locator('section#hourly .pltly-svg-plot')).toHaveCount(1)
    expect(await page.evaluate(() => sessionStorage.getItem('session-log-sid'))).toBeNull()
    expect(sessionLog).toEqual([])
    expect(errors).toEqual([])
  })
})

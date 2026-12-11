// GET /api/keepalive — one tiny database read a day, so Supabase does not pause
// the project.
//
// Supabase pauses a Free plan project after about a week without database
// activity. Mindful has quiet weeks (school holidays), and a paused project
// takes the whole app down until someone resumes it from the dashboard. A
// Vercel schedule in vercel.json calls this once a day instead.
//
// What it reads, and why that is safe: one SELECT on `profiles` as the `anon`
// role, using the public anon key the browser already ships. No user token is
// sent, so row-level security answers for nobody and the query returns no
// rows. The body is thrown away unread either way: this function only needs
// Postgres to have run a query, never what came back. Nothing a student wrote
// is read, logged or returned. It does not use the service-role key.
//
// Environment:
//   CRON_SECRET   required. Vercel sends it as `Authorization: Bearer <secret>`
//                 on every scheduled call. Without it, or with a different
//                 header, this answers 401 and touches nothing, so the URL is
//                 useless to anyone else. Server only: never a VITE_ name.
//   SUPABASE_URL / SUPABASE_ANON_KEY (or the VITE_ pair) — see _lib/auth.js.

import { timingSafeEqual } from 'node:crypto'
import { bearerToken, supabaseRestConfig, sendJson } from './_lib/auth.js'

export const config = { maxDuration: 10 }

function secretMatches(given, expected) {
  const a = Buffer.from(String(given ?? ''))
  const b = Buffer.from(String(expected ?? ''))
  return a.length === b.length && timingSafeEqual(a, b)
}

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return sendJson(res, 405, { error: 'Use GET.' })
  }

  const secret = process.env.CRON_SECRET
  if (!secret || !secretMatches(bearerToken(req), secret)) {
    return sendJson(res, 401, { error: 'Unauthorized.' })
  }

  const supabase = supabaseRestConfig()
  if (!supabase) return sendJson(res, 503, { error: 'This deployment is not configured for that.' })

  let response
  try {
    response = await fetch(`${supabase.url}/rest/v1/profiles?select=id&limit=1`, {
      headers: { apikey: supabase.key, Authorization: `Bearer ${supabase.key}` },
    })
  } catch {
    return sendJson(res, 502, { ok: false })
  }
  // Discard the body unread; see the note at the top.
  await response.body?.cancel().catch(() => {})

  // A non-2xx status still means the request reached the project, but report it
  // as a failure so it shows in the schedule's run history.
  return sendJson(res, response.ok ? 200 : 502, { ok: response.ok })
}

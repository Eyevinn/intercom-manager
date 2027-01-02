// Per-route request limits for @fastify/rate-limit.
//
// CONTEXT (issue #470): on Liivo the platform ingress forwards requests WITHOUT
// the caller's own address, so every request from an instance reaches the
// manager looking like the same source. @fastify/rate-limit keys on
// `request.ip`, so ONE budget is shared by the whole crew on an instance,
// across all productions and lines. #469 did not change this on Liivo. We keep
// keying on the address ON PURPOSE (see AC3 below), so the limits must be large
// enough for a whole crew together, not for a single person.
//
// Frontend steady per-SESSION request cadence (a "session" == one line a person
// is connected to), measured from intercom-frontend:
//   - line metadata  GET  /production/:p/line/:l     60 req/min  (1s refresh,
//                          use-line-polling.ts LINE_METADATA_REFRESH_MS=1000)
//   - heartbeat      GET  /heartbeat/:sessionId        6 req/min  (10s,
//                          use-heartbeat.ts HEARTBEAT_INTERVAL_MS=10000)
//   - participants   POST .../participants   long-poll: ~2.4 req/min steady
//                          (25s timeout), BUT every instance-wide users:change
//                          wakes every open long-poll and each one re-issues, so
//                          a join storm scales with the crew size.
//   - join (session) POST /session           one request per join.
//
// A person on L lines opens L sessions, so their cadence is L x the above.
//
// PLANNED CREW: size the defaults for RATE_LIMIT_PLANNED_USERS people
// (default 24) each on RATE_LIMIT_LINES_PER_USER lines (default 2) behind one
// address => 48 concurrent sessions. That is 2x the AC1 minimum (12 people x 2
// lines = 24 sessions), so the AC1 crew has comfortable margin.
//
// Arithmetic for the defaults (48 planned sessions):
//   - line:         48 x 60/min = 2880, +25% headroom (seed + jitter) -> 3600.
//                   Ceiling 3600 / 60 = 60 sessions = 30 people on 2 lines.
//   - heartbeat:    48 x  6/min =  288, x2 headroom (backoff resets) -> 600.
//                   Ceiling 600 / 6 = 100 sessions, not the binding route.
//   - participants: sized like line (3600). A 48-session join storm costs about
//                   48 joins x ~24 avg open long-polls ~= 2300 re-polls in the
//                   worst minute, under 3600.
//   - join:         48 planned joins/min + AC4 rejoin churn, x2 headroom -> 120.
//
// Binding route is line GET, so the defaults comfortably support the planned 24
// people on 2 lines (48 sessions) and up to 30 people x 2 lines (60 sessions)
// before the line budget is the limit.
//
// AC3 (abuse protection must survive rotating session ids): the rate-limit key
// stays `request.ip` and NEVER includes the session id, so rotating the session
// id in the URL cannot split the budget. For a 10,000 req/min flood to get 429
// on at least half, a per-route limit must be <= 5000 (then >= 5000 rejected).
// Every default below is well under that, and ABUSE_CEILING clamps any env
// override so AC3 holds regardless of configuration.

// Largest per-route limit we allow. Keeps a 10k/min flood over the "429 on at
// least half" line (AC3) even if the planned-crew env vars are set very high.
const ABUSE_CEILING = 4000;

function envInt(name: string, fallback: number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number.parseInt(raw.trim(), 10);
  return Number.isFinite(n) && n > 0 ? n : fallback;
}

function clamp(n: number): number {
  return Math.min(Math.max(1, Math.ceil(n)), ABUSE_CEILING);
}

// Per-session steady cadence (requests/min) the frontend generates.
const LINE_REFRESH_PER_MIN = 60; // use-line-polling.ts, 1s interval
const HEARTBEAT_PER_MIN = 6; // use-heartbeat.ts, 10s interval

const plannedUsers = envInt('RATE_LIMIT_PLANNED_USERS', 24);
const linesPerUser = envInt('RATE_LIMIT_LINES_PER_USER', 2);
const plannedSessions = plannedUsers * linesPerUser; // default 48

export const RATE_LIMIT_TIME_WINDOW = '1 minute';

export const RATE_LIMITS = {
  // Polled every 1s per session; the binding route for crew capacity.
  line: clamp(
    envInt('RATE_LIMIT_LINE_MAX', plannedSessions * LINE_REFRESH_PER_MIN * 1.25)
  ),
  // Heartbeat every 10s per session.
  heartbeat: clamp(
    envInt(
      'RATE_LIMIT_HEARTBEAT_MAX',
      Math.max(600, plannedSessions * HEARTBEAT_PER_MIN * 2)
    )
  ),
  // Long-poll; sized like line to absorb join-storm re-poll amplification.
  participants: clamp(
    envInt(
      'RATE_LIMIT_PARTICIPANTS_MAX',
      plannedSessions * LINE_REFRESH_PER_MIN * 1.25
    )
  ),
  // One request per join; covers a full planned-crew join within a minute.
  join: clamp(envInt('RATE_LIMIT_JOIN_MAX', Math.max(120, plannedSessions * 2)))
};

// Exposed for the PR capacity statement / tests: how many people on
// `linesPerUser` lines the line budget (the binding route) allows on one
// instance.
export const PLANNED_CREW = {
  users: plannedUsers,
  linesPerUser,
  sessions: plannedSessions,
  lineCapacitySessions: Math.floor(RATE_LIMITS.line / LINE_REFRESH_PER_MIN)
};

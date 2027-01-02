import rateLimit from '@fastify/rate-limit';
import { TypeBoxTypeProvider } from '@fastify/type-provider-typebox';
import Fastify from 'fastify';
import apiReAuth from './api_re_auth';
import apiShare from './api_share';
import { getApiProductions } from './api_productions';
import { CoreFunctions } from './api_productions_core_functions';
import { ConnectionQueue } from './connection_queue';
import { RATE_LIMITS, PLANNED_CREW } from './config/rate-limits';

jest.mock('./log');

// These tests exercise the per-route rate limits added for issue #201. They
// register the plugins directly with @fastify/rate-limit (global: false),
// mirroring the harness used in api_whip.test.ts, so they do not depend on the
// full app wiring.

const mockProductionManager = {
  updateUserLastSeen: jest.fn().mockResolvedValue(true),
  checkUserStatus: jest.fn().mockResolvedValue(undefined),
  requireProduction: jest.fn().mockResolvedValue({ lines: [] }),
  getLine: jest.fn().mockResolvedValue(undefined),
  createProduction: jest
    .fn()
    .mockResolvedValue({ name: 'test', _id: { toString: () => 'prod-1' } }),
  once: jest.fn(),
  emit: jest.fn()
} as any;

const mockDbManager = {
  getSessionsByQuery: jest.fn().mockResolvedValue([])
} as any;

const coreFunctions = new CoreFunctions(
  mockProductionManager,
  new ConnectionQueue()
);

// The reauth handler exchanges OSC_ACCESS_TOKEN for a service token via fetch
// and stores it in a cookie. Rate limiting runs in the onRequest hook, before
// the handler, so we stub fetch to resolve instantly (no network, no retry
// sleeps) and decorate reply.cookie (the real @fastify/cookie plugin cannot be
// loaded under this Jest config) so the handler completes fast and the test is
// deterministic.
const originalFetch = global.fetch;

const createReAuthServer = async () => {
  const fastify = Fastify().withTypeProvider<TypeBoxTypeProvider>();
  fastify.decorateReply('cookie', function (this: any) {
    return this;
  });
  await fastify.register(rateLimit, { global: false });
  fastify.register(apiReAuth, { prefix: 'api/v1' });
  await fastify.ready();
  return fastify;
};

const createProductionsServer = async () => {
  const fastify = Fastify().withTypeProvider<TypeBoxTypeProvider>();
  await fastify.register(rateLimit, { global: false });
  fastify.register(getApiProductions(), {
    prefix: 'api/v1',
    smbServerBaseUrl: 'http://localhost',
    endpointIdleTimeout: '60',
    smbServerApiKey: 'dummy-key',
    dbManager: mockDbManager,
    productionManager: mockProductionManager,
    coreFunctions
  });
  await fastify.ready();
  return fastify;
};

const createShareServer = async () => {
  const fastify = Fastify().withTypeProvider<TypeBoxTypeProvider>();
  await fastify.register(rateLimit, { global: false });
  fastify.register(apiShare, {
    prefix: 'api/v1',
    publicHost: 'https://example.com',
    dbManager: mockDbManager
  });
  await fastify.ready();
  return fastify;
};

describe('rate limiting (#201)', () => {
  beforeEach(() => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ token: 'mock-token' })
    }) as any;
  });

  afterEach(() => {
    jest.clearAllMocks();
    global.fetch = originalFetch;
  });

  describe('GET /api/v1/reauth', () => {
    it('allows requests under the 5/min limit', async () => {
      const fastify = await createReAuthServer();

      for (let i = 0; i < 5; i++) {
        const response = await fastify.inject({
          method: 'GET',
          url: '/api/v1/reauth'
        });
        expect(response.statusCode).not.toBe(429);
      }

      await fastify.close();
    });

    it('returns 429 once the 5/min limit is exceeded', async () => {
      const fastify = await createReAuthServer();

      for (let i = 0; i < 5; i++) {
        await fastify.inject({ method: 'GET', url: '/api/v1/reauth' });
      }

      const response = await fastify.inject({
        method: 'GET',
        url: '/api/v1/reauth'
      });

      expect(response.statusCode).toBe(429);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: expect.stringMatching(/Too many/i)
        })
      );

      await fastify.close();
    });
  });

  describe('GET /api/v1/heartbeat/:sessionId', () => {
    it('allows requests under the limit', async () => {
      const fastify = await createProductionsServer();

      for (let i = 0; i < RATE_LIMITS.heartbeat; i++) {
        const response = await fastify.inject({
          method: 'GET',
          url: '/api/v1/heartbeat/session-1'
        });
        expect(response.statusCode).not.toBe(429);
      }

      await fastify.close();
    });

    it('returns 429 once the limit is exceeded', async () => {
      const fastify = await createProductionsServer();

      for (let i = 0; i < RATE_LIMITS.heartbeat; i++) {
        await fastify.inject({
          method: 'GET',
          url: '/api/v1/heartbeat/session-1'
        });
      }

      const response = await fastify.inject({
        method: 'GET',
        url: '/api/v1/heartbeat/session-1'
      });

      expect(response.statusCode).toBe(429);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: expect.stringMatching(/Too many/i)
        })
      );

      await fastify.close();
    });
  });
});

// Issue #470: on Liivo every request from an instance reaches the manager with
// the same source address, so one @fastify/rate-limit budget is shared by the
// whole crew. These tests assert (a) a realistic crew-sized burst of
// normal-cadence requests stays under the limit, and (b) a single-client flood
// is still throttled EVEN when every request rotates the session id (AC3), i.e.
// the limit keys on the address, not the session id.
describe('rate limiting (#470) shared-address crew', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  // AC1 minimum: 12 people on 2 lines = 24 sessions behind one address.
  const AC1_PEOPLE = 12;
  const AC1_LINES = 2;
  const AC1_SESSIONS = AC1_PEOPLE * AC1_LINES; // 24

  it('lets an AC1 crew-minute of heartbeats through (24 sessions x 6/min)', async () => {
    const fastify = await createProductionsServer();
    // 6 heartbeats/min/session (10s interval) x 24 sessions = 144 requests.
    const crewMinute = AC1_SESSIONS * 6;
    expect(crewMinute).toBeLessThanOrEqual(RATE_LIMITS.heartbeat);

    let throttled = 0;
    for (let i = 0; i < crewMinute; i++) {
      // Each session uses its own id in the URL; they still share one IP budget.
      const response = await fastify.inject({
        method: 'GET',
        url: `/api/v1/heartbeat/session-${i % AC1_SESSIONS}`
      });
      if (response.statusCode === 429) throttled += 1;
    }
    expect(throttled).toBe(0);

    await fastify.close();
  }, 30000);

  it('lets an AC1 crew-minute of line polls through (24 sessions x 60/min)', async () => {
    const fastify = await createProductionsServer();
    // 60 line-metadata refreshes/min/session (1s interval) x 24 sessions = 1440.
    const crewMinute = AC1_SESSIONS * 60;
    expect(crewMinute).toBeLessThanOrEqual(RATE_LIMITS.line);

    let throttled = 0;
    for (let i = 0; i < crewMinute; i++) {
      const response = await fastify.inject({
        method: 'GET',
        url: `/api/v1/production/1/line/${i % AC1_SESSIONS}`
      });
      if (response.statusCode === 429) throttled += 1;
    }
    expect(throttled).toBe(0);

    await fastify.close();
  }, 30000);

  it('lets an AC2 crew all join within a minute (24 joins)', async () => {
    const fastify = await createProductionsServer();
    expect(AC1_SESSIONS).toBeLessThanOrEqual(RATE_LIMITS.join);

    let throttled = 0;
    for (let i = 0; i < AC1_SESSIONS; i++) {
      const response = await fastify.inject({
        method: 'POST',
        url: '/api/v1/session',
        headers: { 'x-api-key': 'dummy-key' },
        body: { productionId: 1, lineId: i % AC1_LINES, username: `u${i}` }
      });
      // The handler may 4xx/5xx against the mocks, but must never 429 here.
      if (response.statusCode === 429) throttled += 1;
    }
    expect(throttled).toBe(0);

    await fastify.close();
  });

  it('still throttles a 10k/min flood that rotates the session id (AC3, heartbeat)', async () => {
    const fastify = await createProductionsServer();
    const FLOOD = 10_000;

    let throttled = 0;
    for (let i = 0; i < FLOOD; i++) {
      // Every request uses a DIFFERENT session id; the budget must not split.
      const response = await fastify.inject({
        method: 'GET',
        url: `/api/v1/heartbeat/attacker-${i}`
      });
      if (response.statusCode === 429) throttled += 1;
    }
    // At least half of 10,000 must be refused (limit <= 5000).
    expect(throttled).toBeGreaterThanOrEqual(FLOOD / 2);

    await fastify.close();
  }, 60000);

  it('still throttles a 10k/min flood that rotates the line id (AC3, line)', async () => {
    const fastify = await createProductionsServer();
    const FLOOD = 10_000;

    let throttled = 0;
    for (let i = 0; i < FLOOD; i++) {
      const response = await fastify.inject({
        method: 'GET',
        url: `/api/v1/production/1/line/${i}`
      });
      if (response.statusCode === 429) throttled += 1;
    }
    expect(throttled).toBeGreaterThanOrEqual(FLOOD / 2);

    await fastify.close();
  }, 60000);

  it('documents the planned crew capacity (binding route: line)', () => {
    // Defaults plan for 24 people on 2 lines = 48 sessions; the line budget is
    // the binding route and allows line/60 sessions before it is the limit.
    expect(PLANNED_CREW.sessions).toBe(48);
    expect(PLANNED_CREW.lineCapacitySessions).toBe(
      Math.floor(RATE_LIMITS.line / 60)
    );
    // Comfortably covers the AC1 minimum of 24 sessions.
    expect(PLANNED_CREW.lineCapacitySessions).toBeGreaterThanOrEqual(
      AC1_SESSIONS
    );
    // AC3 ceiling: every route limit leaves a 10k flood over the half line.
    for (const max of Object.values(RATE_LIMITS)) {
      expect(max).toBeLessThanOrEqual(5000);
    }
  });
});

describe('rate limiting (#256)', () => {
  afterEach(() => {
    jest.clearAllMocks();
  });

  describe('POST /api/v1/production', () => {
    it('allows requests under the 10/min limit', async () => {
      const fastify = await createProductionsServer();

      for (let i = 0; i < 10; i++) {
        const response = await fastify.inject({
          method: 'POST',
          url: '/api/v1/production',
          body: { name: 'test', lines: [{ name: 'line-1' }] }
        });
        expect(response.statusCode).not.toBe(429);
      }

      await fastify.close();
    });

    it('returns 429 once the 10/min limit is exceeded', async () => {
      const fastify = await createProductionsServer();

      for (let i = 0; i < 10; i++) {
        await fastify.inject({
          method: 'POST',
          url: '/api/v1/production',
          body: { name: 'test', lines: [{ name: 'line-1' }] }
        });
      }

      const response = await fastify.inject({
        method: 'POST',
        url: '/api/v1/production',
        body: { name: 'test', lines: [{ name: 'line-1' }] }
      });

      expect(response.statusCode).toBe(429);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: expect.stringMatching(/Too many/i)
        })
      );

      await fastify.close();
    });
  });

  describe('POST /api/v1/share', () => {
    it('allows requests under the 5/min limit', async () => {
      const fastify = await createShareServer();

      for (let i = 0; i < 5; i++) {
        const response = await fastify.inject({
          method: 'POST',
          url: '/api/v1/share',
          body: { path: '/mypath/to/share' }
        });
        expect(response.statusCode).not.toBe(429);
      }

      await fastify.close();
    });

    it('returns 429 once the 5/min limit is exceeded', async () => {
      const fastify = await createShareServer();

      for (let i = 0; i < 5; i++) {
        await fastify.inject({
          method: 'POST',
          url: '/api/v1/share',
          body: { path: '/mypath/to/share' }
        });
      }

      const response = await fastify.inject({
        method: 'POST',
        url: '/api/v1/share',
        body: { path: '/mypath/to/share' }
      });

      expect(response.statusCode).toBe(429);
      expect(JSON.parse(response.body)).toEqual(
        expect.objectContaining({
          error: expect.stringMatching(/Too many/i)
        })
      );

      await fastify.close();
    });
  });
});

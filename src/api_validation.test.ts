jest.mock('./log', () => ({
  Log: () => ({
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn()
  })
}));

import api from './api';
import { Production } from './models';

// Minimal mock fixtures
const mockProductions: Production[] = [
  {
    _id: 1,
    name: 'prod-1',
    lines: [{ name: 'line-1', id: 'lid-1', smbConferenceId: 'smb-1' }]
  }
];

const mockDbManager = {
  connect: jest.fn().mockResolvedValue(undefined),
  disconnect: jest.fn().mockResolvedValue(undefined),
  getProduction: jest.fn().mockResolvedValue(undefined),
  getProductions: jest.fn().mockResolvedValue([]),
  getProductionsLength: jest.fn().mockResolvedValue(0),
  updateProduction: jest.fn().mockResolvedValue(undefined),
  addProduction: jest.fn().mockResolvedValue({}),
  deleteProduction: jest.fn().mockResolvedValue(true),
  setLineConferenceId: jest.fn().mockResolvedValue(undefined),
  addIngest: jest.fn().mockResolvedValue({}),
  getIngest: jest.fn().mockResolvedValue(undefined),
  getIngestsLength: jest.fn().mockResolvedValue(0),
  getIngests: jest.fn().mockResolvedValue([]),
  updateIngest: jest.fn().mockResolvedValue(undefined),
  deleteIngest: jest.fn().mockResolvedValue(true),
  saveUserSession: jest.fn().mockResolvedValue(undefined),
  getSession: jest.fn().mockResolvedValue(null),
  deleteUserSession: jest.fn().mockResolvedValue(true),
  updateSession: jest.fn().mockResolvedValue(true),
  getSessionsByQuery: jest.fn().mockResolvedValue([]),
  addPreset: jest.fn().mockResolvedValue({}),
  getPreset: jest.fn().mockResolvedValue(undefined),
  getPresets: jest.fn().mockResolvedValue([]),
  deletePreset: jest.fn().mockResolvedValue(true),
  updatePreset: jest.fn().mockResolvedValue(undefined),
  addShareLink: jest.fn().mockResolvedValue({}),
  getShareLink: jest.fn().mockResolvedValue(undefined),
  addIngestIo: jest.fn().mockResolvedValue({}),
  getIngestIo: jest.fn().mockResolvedValue(undefined),
  getIngestIos: jest.fn().mockResolvedValue([]),
  updateIngestIo: jest.fn().mockResolvedValue(undefined),
  deleteIngestIo: jest.fn().mockResolvedValue(true),
  deleteIngestIos: jest.fn().mockResolvedValue(undefined),
  deleteShareLink: jest.fn().mockResolvedValue(true)
};

const mockIngestManager = {
  load: jest.fn().mockResolvedValue(undefined),
  startPolling: jest.fn()
} as any;

const mockCoreFunctions = {
  getAllLinesResponse: jest.fn().mockImplementation((production) =>
    production.lines.map((l: any) => ({
      name: l.name,
      id: l.id,
      smbConferenceId: l.smbConferenceId,
      participants: [],
      programOutputLine: l.programOutputLine || false
    }))
  ),
  createConferenceForLine: jest.fn().mockResolvedValue('mock-conference-id'),
  createEndpoint: jest.fn().mockResolvedValue({
    audio: { ssrcs: [12345], 'payload-type': {}, 'rtp-hdrexts': [] }
  }),
  createConnection: jest.fn().mockResolvedValue('sdp-offer-mock')
} as any;

const mockProductionManager = {
  createProduction: jest.fn().mockResolvedValue(mockProductions[0]),
  checkUserStatus: jest.fn().mockResolvedValue(undefined),
  requireProduction: jest.fn().mockImplementation(async (id: number) => {
    const found = mockProductions.find((p) => p._id === id);
    if (!found) throw new Error(`Production ${id} not found`);
    return found;
  }),
  updateProduction: jest.fn().mockResolvedValue({ _id: 1, name: 'updated' }),
  addProductionLine: jest.fn().mockResolvedValue(undefined),
  updateProductionLine: jest.fn().mockResolvedValue({}),
  getUsersForLine: jest.fn().mockImplementation(() => []),
  userSessions: {},
  getProductions: jest
    .fn()
    .mockImplementation(async (limit: number, offset: number) =>
      mockProductions.slice(offset, offset + limit)
    ),
  getNumberOfProductions: jest.fn().mockResolvedValue(1),
  getLine: jest
    .fn()
    .mockImplementation((lines: any[], id: string) =>
      lines.find((l: any) => l.id === id)
    ),
  requireLine: jest.fn().mockImplementation((lines: any[], id: string) => {
    const found = lines.find((l: any) => l.id === id);
    if (!found) throw new Error(`Line ${id} not found`);
    return found;
  }),
  isSessionRemoved: jest.fn().mockReturnValue(false),
  updateUserLastSeen: jest.fn().mockReturnValue(true),
  updateUserEndpoint: jest.fn().mockResolvedValue(undefined),
  updateSessionHasVideo: jest.fn().mockResolvedValue(undefined),
  deleteProductionLine: jest.fn().mockResolvedValue(undefined),
  deleteProduction: jest.fn().mockResolvedValue(true),
  hasActiveSessions: jest.fn().mockResolvedValue(false),
  removeUserSession: jest.fn(),
  createUserSession: jest.fn().mockResolvedValue(undefined),
  getActiveUsers: jest.fn().mockResolvedValue([]),
  getProduction: jest.fn().mockImplementation(async (id: number) => {
    return mockProductions.find((p) => p._id === id) || null;
  }),
  emit: jest.fn()
} as any;

describe('Input Validation', () => {
  let server: any;
  let setIntervalSpy: jest.SpyInstance;
  let consoleErrorSpy: jest.SpyInstance;

  beforeAll(() => {
    setIntervalSpy = jest
      .spyOn(global, 'setInterval')
      .mockImplementation(jest.fn());
    consoleErrorSpy = jest
      .spyOn(console, 'error')
      .mockImplementation(() => undefined);
  });

  beforeAll(async () => {
    server = await api({
      title: 'validation-test',
      smbServerBaseUrl: 'http://localhost',
      endpointIdleTimeout: '60',
      publicHost: 'https://example.com',
      dbManager: mockDbManager,
      productionManager: mockProductionManager,
      ingestManager: mockIngestManager,
      coreFunctions: mockCoreFunctions
    });
  });

  afterAll(async () => {
    await server.close();
    setIntervalSpy.mockRestore();
    consoleErrorSpy.mockRestore();
  });

  // ── ProductionId param validation ──────────────────────────────

  describe('ProductionId param validation', () => {
    test.each([
      ['non-numeric', 'abc'],
      ['special characters', 'id!@#'],
      ['float', '1.5'],
      ['negative', '-1']
    ])(
      'GET /production/:productionId rejects %s productionId',
      async (_label, badId) => {
        const response = await server.inject({
          method: 'GET',
          url: `/api/v1/production/${badId}`
        });
        expect(response.statusCode).toBe(400);
      }
    );

    test('PATCH /production/:productionId rejects non-numeric id', async () => {
      const response = await server.inject({
        method: 'PATCH',
        url: '/api/v1/production/abc',
        body: { name: 'valid-name' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('DELETE /production/:productionId rejects non-numeric id', async () => {
      const response = await server.inject({
        method: 'DELETE',
        url: '/api/v1/production/abc'
      });
      expect(response.statusCode).toBe(400);
    });
  });

  // ── ProductionLine param validation ────────────────────────────

  describe('ProductionLine param validation', () => {
    test('GET /production/:id/line rejects non-numeric productionId', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/production/abc/line'
      });
      expect(response.statusCode).toBe(400);
    });

    test('GET /production/:id/line/:lineId rejects non-numeric productionId', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/production/abc/line/lid-1'
      });
      expect(response.statusCode).toBe(400);
    });

    test('POST /production/:id/line rejects non-numeric productionId', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production/abc/line',
        body: { name: 'new-line' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('PATCH /production/:id/line/:lineId rejects non-numeric productionId', async () => {
      const response = await server.inject({
        method: 'PATCH',
        url: '/api/v1/production/abc/line/lid-1',
        body: { name: 'updated' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('DELETE /production/:id/line/:lineId rejects non-numeric productionId', async () => {
      const response = await server.inject({
        method: 'DELETE',
        url: '/api/v1/production/abc/line/lid-1'
      });
      expect(response.statusCode).toBe(400);
    });
  });

  // ── Session param validation ───────────────────────────────────

  describe('Session param validation', () => {
    test('PATCH /session/:sessionId accepts non-empty sessionId', async () => {
      const response = await server.inject({
        method: 'PATCH',
        url: '/api/v1/session/valid-session-id',
        body: { sdpAnswer: 'v=0\r\n' }
      });
      // Should not be 400 — it will fail deeper (no session found), but param is valid
      expect(response.statusCode).not.toBe(400);
    });

    test('PATCH /session/:sessionId returns 204 with empty body on success', async () => {
      mockDbManager.getSession.mockResolvedValueOnce({
        productionId: '1',
        lineId: 'lid-1',
        endpointId: 'endpoint-1',
        sessionDescription: { audio: {} }
      });
      mockCoreFunctions.handleAnswerRequest = jest
        .fn()
        .mockResolvedValue(undefined);
      const response = await server.inject({
        method: 'PATCH',
        url: '/api/v1/session/valid-session-id',
        body: { sdpAnswer: 'v=0\r\n' }
      });
      expect(response.statusCode).toBe(204);
      expect(response.body).toBe('');
    });

    test('PATCH /session/:sessionId rejects missing sdpAnswer with 400', async () => {
      const response = await server.inject({
        method: 'PATCH',
        url: '/api/v1/session/valid-session-id',
        body: {}
      });
      expect(response.statusCode).toBe(400);
    });

    test('PATCH /session/:sessionId rejects wrong-type sdpAnswer with 400', async () => {
      // Use a non-coercible type (object) — Fastify/AJV coerces scalar
      // primitives like numbers to strings, but not objects/arrays.
      const response = await server.inject({
        method: 'PATCH',
        url: '/api/v1/session/valid-session-id',
        body: { sdpAnswer: { unexpected: 'object' } }
      });
      expect(response.statusCode).toBe(400);
    });

    test('PATCH /session/:sessionId rejects sdpAnswer exceeding maxLength with 400', async () => {
      const response = await server.inject({
        method: 'PATCH',
        url: '/api/v1/session/valid-session-id',
        body: { sdpAnswer: 'x'.repeat(65537) }
      });
      expect(response.statusCode).toBe(400);
    });

    test('DELETE /session/:sessionId accepts non-empty sessionId', async () => {
      const response = await server.inject({
        method: 'DELETE',
        url: '/api/v1/session/valid-session-id'
      });
      expect(response.statusCode).not.toBe(400);
    });

    test('GET /heartbeat/:sessionId accepts non-empty sessionId', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/heartbeat/valid-session-id'
      });
      expect(response.statusCode).not.toBe(400);
    });
  });

  // ── Body validation: NewProduction ─────────────────────────────

  describe('POST /production body validation', () => {
    test('rejects empty name', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production',
        body: { name: '', lines: [{ name: 'l1' }] }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects name exceeding 200 characters', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production',
        body: { name: 'x'.repeat(201), lines: [{ name: 'l1' }] }
      });
      expect(response.statusCode).toBe(400);
    });

    test('accepts name at exactly 200 characters', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production',
        body: { name: 'x'.repeat(200), lines: [{ name: 'l1' }] }
      });
      expect(response.statusCode).toBe(200);
    });

    test('rejects empty line name', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production',
        body: { name: 'valid-prod', lines: [{ name: '' }] }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects line name exceeding 200 characters', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production',
        body: {
          name: 'valid-prod',
          lines: [{ name: 'x'.repeat(201) }]
        }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects missing name field', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production',
        body: { lines: [{ name: 'l1' }] }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects missing lines field', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production',
        body: { name: 'valid-prod' }
      });
      expect(response.statusCode).toBe(400);
    });
  });

  // ── Body validation: NewProductionLine ─────────────────────────

  describe('POST /production/:id/line body validation', () => {
    test('rejects empty line name', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production/1/line',
        body: { name: '' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects line name exceeding 200 characters', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production/1/line',
        body: { name: 'x'.repeat(201) }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects missing name field', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production/1/line',
        body: {}
      });
      expect(response.statusCode).toBe(400);
    });
  });

  // ── Body validation: NewSession ────────────────────────────────

  describe('POST /session body validation', () => {
    test('rejects non-numeric productionId', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: { productionId: 'abc', lineId: 'lid-1', username: 'user' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects empty productionId', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: { productionId: '', lineId: 'lid-1', username: 'user' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects empty lineId', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: { productionId: '1', lineId: '', username: 'user' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects empty username', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: { productionId: '1', lineId: 'lid-1', username: '' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects lineId exceeding 200 characters', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: {
          productionId: '1',
          lineId: 'x'.repeat(201),
          username: 'user'
        }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects username exceeding 200 characters', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: {
          productionId: '1',
          lineId: 'lid-1',
          username: 'x'.repeat(201)
        }
      });
      expect(response.statusCode).toBe(400);
    });

    test('rejects missing required fields', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: {}
      });
      expect(response.statusCode).toBe(400);
    });
  });

  // ── Participants route param validation ────────────────────────

  describe('POST /production/:id/line/:lineId/participants param validation', () => {
    test('rejects non-numeric productionId', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/production/abc/line/lid-1/participants'
      });
      expect(response.statusCode).toBe(400);
    });
  });

  // ── Heartbeat route param validation ───────────────────────────

  describe('GET /heartbeat/:sessionId param validation', () => {
    test('returns 200 for known alive session', async () => {
      mockProductionManager.updateUserLastSeen.mockReturnValueOnce(true);
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/heartbeat/alive-session'
      });
      expect(response.statusCode).toBe(200);
    });

    test('returns 410 for unknown session', async () => {
      mockProductionManager.updateUserLastSeen.mockReturnValueOnce(false);
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/heartbeat/dead-session'
      });
      expect(response.statusCode).toBe(410);
    });
  });

  // ── Ingest :ingestId param validation (regression for #257) ────
  // Routes are 501-gated by a preHandler, but Fastify runs schema
  // validation before preHandler, so a bad ingestId is rejected with
  // 400 while a valid numeric id falls through to the 501 stub.

  describe('Ingest :ingestId param validation', () => {
    test.each([
      ['non-numeric', 'abc'],
      ['empty-ish', ' '],
      ['float', '1.5'],
      ['negative', '-1'],
      ['special characters', 'id!@#']
    ])(
      'GET /ingest/:ingestId rejects %s ingestId with 400',
      async (_label, badId) => {
        const response = await server.inject({
          method: 'GET',
          url: `/api/v1/ingest/${encodeURIComponent(badId)}`
        });
        expect(response.statusCode).toBe(400);
      }
    );

    test('PATCH /ingest/:ingestId rejects non-numeric ingestId with 400', async () => {
      const response = await server.inject({
        method: 'PATCH',
        url: '/api/v1/ingest/abc',
        body: { label: 'valid-label' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('DELETE /ingest/:ingestId rejects non-numeric ingestId with 400', async () => {
      const response = await server.inject({
        method: 'DELETE',
        url: '/api/v1/ingest/abc'
      });
      expect(response.statusCode).toBe(400);
    });

    test('GET /ingest/:ingestId with a valid numeric id passes validation (501, not 400)', async () => {
      const response = await server.inject({
        method: 'GET',
        url: '/api/v1/ingest/123'
      });
      expect(response.statusCode).toBe(501);
    });
  });

  // ── maxLength constraints (defence-in-depth, #239) ─────────────
  // Unbounded Type.String() schemas now carry maxLength so oversized
  // payloads are rejected by AJV with 400 before reaching handlers.

  describe('maxLength constraints (#239)', () => {
    test('GET /production/:productionId rejects an oversized productionId', async () => {
      const response = await server.inject({
        method: 'GET',
        url: `/api/v1/production/${'1'.repeat(129)}`
      });
      // Rejected before the handler: Fastify caps params at maxParamLength
      // (default 100), so the route does not match at all → 404, and the
      // schema maxLength (128) would otherwise yield 400. Either way the
      // oversized value never reaches the handler.
      expect([400, 404, 414]).toContain(response.statusCode);
    });

    test('POST /session rejects productionId exceeding 128 chars', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: {
          productionId: '1'.repeat(129),
          lineId: 'lid-1',
          username: 'user'
        }
      });
      expect(response.statusCode).toBe(400);
    });

    test('POST /session accepts a valid productionId within bounds', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/session',
        body: { productionId: '1', lineId: 'lid-1', username: 'user' }
      });
      // Param/body are valid — the request proceeds past schema validation.
      expect(response.statusCode).not.toBe(400);
    });

    test('POST /ingest rejects label exceeding 200 chars (400, not 501)', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/ingest',
        body: { label: 'x'.repeat(201), ipAddress: '127.0.0.1' }
      });
      expect(response.statusCode).toBe(400);
    });

    test('POST /ingest rejects ipAddress exceeding 128 chars (400, not 501)', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/ingest',
        body: { label: 'valid', ipAddress: 'x'.repeat(129) }
      });
      expect(response.statusCode).toBe(400);
    });

    test('POST /ingest with valid body passes validation (501, not 400)', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/ingest',
        body: { label: 'valid', ipAddress: '127.0.0.1' }
      });
      expect(response.statusCode).toBe(501);
    });

    test('POST /ingest accepts a valid IPv6 ipAddress (501, not 400)', async () => {
      const response = await server.inject({
        method: 'POST',
        url: '/api/v1/ingest',
        body: { label: 'valid', ipAddress: '2001:db8::1' }
      });
      expect(response.statusCode).toBe(501);
    });

    test.each([
      'not-an-ip',
      'http://127.0.0.1',
      '127.0.0.1/../admin',
      '127.0.0.1:8080',
      'localhost',
      '999.999.999.999',
      '127.0.0.1 ',
      '127.0.0.1\r\nHost: evil'
    ])(
      'POST /ingest rejects malformed ipAddress %j (400, not 501)',
      async (ip) => {
        const response = await server.inject({
          method: 'POST',
          url: '/api/v1/ingest',
          body: { label: 'valid', ipAddress: ip }
        });
        expect(response.statusCode).toBe(400);
      }
    );
  });
});

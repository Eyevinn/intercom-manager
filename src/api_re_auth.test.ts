jest.mock('./log', () => ({
  Log: () => ({
    error: jest.fn(),
    warn: jest.fn(),
    info: jest.fn(),
    debug: jest.fn()
  })
}));

import Fastify from 'fastify';
import api from './api';
import { CoreFunctions } from './api_productions_core_functions';
import { ConnectionQueue } from './connection_queue';
import { UserSession } from './models';

jest.mock('./db/interface', () => ({
  getIngests: jest.fn().mockResolvedValue([]),
  connect: jest.fn()
}));

jest.mock('./ingest_manager', () => {
  return {
    IngestManager: jest.fn().mockImplementation(() => ({
      load: jest.fn().mockResolvedValue(undefined),
      startPolling: jest.fn()
    }))
  };
});

jest.mock('./db/mongodb');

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

const mockProductionManager = {
  checkUserStatus: jest.fn(),
  load: jest.fn().mockResolvedValue(undefined),
  createProduction: jest.fn().mockResolvedValue({}),
  getProductions: jest.fn().mockResolvedValue([]),
  getNumberOfProductions: jest.fn().mockResolvedValue(0),
  requireProduction: jest.fn().mockResolvedValue({}),
  updateProduction: jest.fn().mockResolvedValue({}),
  addProductionLine: jest.fn().mockResolvedValue(undefined),
  getLine: jest.fn().mockResolvedValue(undefined),
  getUsersForLine: jest.fn().mockResolvedValue([]),
  updateProductionLine: jest.fn().mockResolvedValue({}),
  deleteProductionLine: jest.fn().mockResolvedValue(undefined),
  deleteProduction: jest.fn().mockResolvedValue(true),
  hasActiveSessions: jest.fn().mockResolvedValue(false),
  removeUserSession: jest.fn().mockResolvedValue('session-id'),
  getUser: jest.fn().mockResolvedValue(undefined),
  requireLine: jest.fn().mockResolvedValue({}),
  updateUserLastSeen: jest.fn().mockResolvedValue(true),
  getProduction: jest.fn().mockResolvedValue(undefined),
  setLineId: jest.fn().mockResolvedValue(undefined),
  createUserSession: jest.fn(),
  updateUserEndpoint: jest.fn().mockResolvedValue(true),
  on: jest.fn(),
  once: jest.fn(),
  emit: jest.fn()
} as any;

const mockIngestManager = {
  load: jest.fn().mockResolvedValue(undefined),
  startPolling: jest.fn()
} as any;

const baseOptions = {
  title: 'my awesome service',
  smbServerBaseUrl: 'http://localhost',
  endpointIdleTimeout: '60',
  publicHost: 'https://example.com',
  dbManager: mockDbManager,
  productionManager: mockProductionManager,
  ingestManager: mockIngestManager
};

const createServer = (reAuthKey?: string) =>
  api({
    ...baseOptions,
    reAuthKey,
    coreFunctions: new CoreFunctions(
      mockProductionManager,
      new ConnectionQueue()
    )
  });

const mockTokenService = () => {
  const fetchMock = jest.fn().mockResolvedValue({
    ok: true,
    status: 200,
    statusText: 'OK',
    json: async () => ({ token: 'a-new-sat-token' })
  });
  global.fetch = fetchMock as unknown as typeof global.fetch;
  return fetchMock;
};

describe('reAuth api', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  test('returns 401 without credentials when a reauth key is configured', async () => {
    const fetchMock = mockTokenService();
    const server = await createServer('secret-123');

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth'
    });

    expect(response.statusCode).toBe(401);
    expect(response.headers['www-authenticate']).toContain('Bearer');
    expect(fetchMock).not.toHaveBeenCalled();
    expect(response.headers['set-cookie']).toBeUndefined();
  });

  test('returns 401 with a wrong bearer token', async () => {
    const fetchMock = mockTokenService();
    const server = await createServer('secret-123');

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth',
      headers: { authorization: 'Bearer wrong-key' }
    });

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('returns 401 with an empty bearer token', async () => {
    const fetchMock = mockTokenService();
    const server = await createServer('secret-123');

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth',
      headers: { authorization: 'Bearer' }
    });

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('returns 401 with a malformed authorization header (no Bearer prefix)', async () => {
    const fetchMock = mockTokenService();
    const server = await createServer('secret-123');

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth',
      headers: { authorization: 'secret-123' }
    });

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('returns 401 when the token is a proper prefix of the key', async () => {
    const fetchMock = mockTokenService();
    const server = await createServer('secret-123');

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth',
      headers: { authorization: 'Bearer secret-12' }
    });

    expect(response.statusCode).toBe(401);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  test('generates a new SAT token with a correct bearer token', async () => {
    const fetchMock = mockTokenService();
    const server = await createServer('secret-123');

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth',
      headers: { authorization: 'Bearer secret-123' }
    });

    expect(response.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(
      'https://token.svc.prod.osaas.io/servicetoken',
      expect.anything()
    );
    expect(response.json()).toEqual({ success: true });
    expect(response.json().token).toBeUndefined();
    expect(String(response.headers['set-cookie'])).toContain(
      'eyevinn-intercom-manager.sat=Bearer%20a-new-sat-token'
    );
  });

  test('allows unauthenticated access when no reauth key is configured', async () => {
    const fetchMock = mockTokenService();
    const server = await createServer(undefined);

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth'
    });

    expect(response.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  test('returns 500 when the token service is unavailable', async () => {
    global.fetch = jest
      .fn()
      .mockRejectedValue(new Error('network down')) as unknown as typeof fetch;
    const server = await createServer(undefined);

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth'
    });

    expect(response.statusCode).toBe(500);
  });
});

describe('reAuth OSC_ACCESS_TOKEN validation (#226)', () => {
  const originalToken = process.env.OSC_ACCESS_TOKEN;
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env.OSC_ACCESS_TOKEN = originalToken;
    global.fetch = originalFetch;
    jest.resetModules();
    jest.restoreAllMocks();
  });

  // api_re_auth reads OSC_ACCESS_TOKEN at module load, so load a fresh copy of
  // the plugin with a malformed token in the environment.
  const createReAuthServerWithToken = async (token: string) => {
    process.env.OSC_ACCESS_TOKEN = token;
    let apiReAuth: any;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      apiReAuth = require('./api_re_auth').default;
    });
    const fastify = Fastify();
    fastify.decorateReply('cookie', function (this: any) {
      return this;
    });
    fastify.register(apiReAuth, { prefix: 'api/v1' });
    await fastify.ready();
    return fastify;
  };

  test('returns 500 when OSC_ACCESS_TOKEN is malformed', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof global.fetch;
    const server = await createReAuthServerWithToken('not-a-jwt');

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth'
    });

    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({
      message: 'OSC_ACCESS_TOKEN is missing or malformed'
    });
    // The malformed token must never reach the OSC token service.
    expect(fetchMock).not.toHaveBeenCalled();

    await server.close();
  });

  test('proceeds to the token service with a well-formed JWT', async () => {
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ token: 'a-new-sat-token' })
    });
    global.fetch = fetchMock as unknown as typeof global.fetch;
    const server = await createReAuthServerWithToken(
      'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.dummy-signature'
    );

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth'
    });

    expect(response.statusCode).toBe(200);
    expect(fetchMock).toHaveBeenCalledTimes(1);

    await server.close();
  });
});

describe('reAuth without an OSC_ACCESS_TOKEN (#228)', () => {
  const originalToken = process.env.OSC_ACCESS_TOKEN;
  const originalFetch = global.fetch;

  afterEach(() => {
    process.env.OSC_ACCESS_TOKEN = originalToken;
    global.fetch = originalFetch;
    jest.resetModules();
    jest.restoreAllMocks();
  });

  // api_re_auth reads OSC_ACCESS_TOKEN at module load, so load a fresh copy of
  // the plugin with no token in the environment (non-OSC context).
  const createReAuthServerWithoutToken = async () => {
    delete process.env.OSC_ACCESS_TOKEN;
    let apiReAuth: any;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      apiReAuth = require('./api_re_auth').default;
    });
    const fastify = Fastify();
    fastify.decorateReply('cookie', function (this: any) {
      return this;
    });
    fastify.register(apiReAuth, { prefix: 'api/v1' });
    await fastify.ready();
    return fastify;
  };

  test('returns 200 { success: false } instead of 405 when no token is set', async () => {
    const fetchMock = jest.fn();
    global.fetch = fetchMock as unknown as typeof global.fetch;
    const server = await createReAuthServerWithoutToken();

    const response = await server.inject({
      method: 'GET',
      url: '/api/v1/reauth'
    });

    expect(response.statusCode).toBe(200);
    expect(response.json()).toEqual({ success: false });
    // No OSC context means the token service must not be contacted.
    expect(fetchMock).not.toHaveBeenCalled();

    await server.close();
  });
});

// Regression guard for #468: the renewed SAT must be stored under the fixed
// cookie name the OSC auth wall actually reads — `eyevinn-intercom-manager.sat`
// — regardless of OSC_ENVIRONMENT. An environment-suffixed name (the #371/#372
// regression, e.g. `eyevinn-intercom-manager.prod-se.sat`) is ignored by the
// wall, so reauth renews nothing and the next request gets 401.
describe('reAuth cookie name honoured by the OSC auth wall (#468)', () => {
  const originalToken = process.env.OSC_ACCESS_TOKEN;
  const originalEnvironment = process.env.OSC_ENVIRONMENT;
  const originalFetch = global.fetch;

  const VALID_JWT = 'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiJ0ZXN0In0.dummy-signature';

  afterEach(() => {
    process.env.OSC_ACCESS_TOKEN = originalToken;
    if (originalEnvironment === undefined) {
      delete process.env.OSC_ENVIRONMENT;
    } else {
      process.env.OSC_ENVIRONMENT = originalEnvironment;
    }
    global.fetch = originalFetch;
    jest.resetModules();
    jest.restoreAllMocks();
  });

  // api_re_auth reads OSC_ACCESS_TOKEN / OSC_ENVIRONMENT at module load, so load
  // a fresh copy of the plugin with the desired environment configured. The real
  // @fastify/cookie plugin cannot be loaded standalone under this Jest config
  // (see api_rate_limit.test.ts), so decorate reply.cookie with a recorder and
  // assert on the cookie name the handler passes to it.
  const createReAuthServerInEnvironment = async (environment: string) => {
    process.env.OSC_ACCESS_TOKEN = VALID_JWT;
    process.env.OSC_ENVIRONMENT = environment;
    const fetchMock = jest.fn().mockResolvedValue({
      ok: true,
      status: 200,
      statusText: 'OK',
      json: async () => ({ token: 'a-new-sat-token' })
    });
    global.fetch = fetchMock as unknown as typeof global.fetch;
    let apiReAuth: any;
    jest.isolateModules(() => {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      apiReAuth = require('./api_re_auth').default;
    });
    const cookieCalls: Array<{ name: string; value: string }> = [];
    const fastify = Fastify();
    fastify.decorateReply(
      'cookie',
      function (this: any, name: string, value: string) {
        cookieCalls.push({ name, value });
        return this;
      }
    );
    fastify.register(apiReAuth, { prefix: 'api/v1' });
    await fastify.ready();
    return { fastify, cookieCalls };
  };

  test('sets the fixed eyevinn-intercom-manager.sat cookie in prod', async () => {
    const { fastify, cookieCalls } = await createReAuthServerInEnvironment(
      'prod'
    );

    const response = await fastify.inject({
      method: 'GET',
      url: '/api/v1/reauth'
    });

    expect(response.statusCode).toBe(200);
    // AC1: the cookie the auth wall honours is set, so a request carrying only
    // this reauth-issued cookie is accepted on its next request.
    expect(cookieCalls).toHaveLength(1);
    expect(cookieCalls[0].name).toBe('eyevinn-intercom-manager.sat');
    expect(cookieCalls[0].value).toBe('Bearer a-new-sat-token');

    await fastify.close();
  });

  test('does not environment-suffix the cookie name on a cluster OSC_ENVIRONMENT', async () => {
    // docker-entrypoint derives OSC_ENVIRONMENT as a per-cluster name such as
    // `prod-se` on the Elastx cluster. The #371/#372 regression produced
    // `eyevinn-intercom-manager.prod-se.sat`, which the auth wall ignored (the
    // exact 401 reported in #468).
    const { fastify, cookieCalls } = await createReAuthServerInEnvironment(
      'prod-se'
    );

    const response = await fastify.inject({
      method: 'GET',
      url: '/api/v1/reauth'
    });

    expect(response.statusCode).toBe(200);
    expect(cookieCalls).toHaveLength(1);
    // The legacy share-link cookie name is honoured, and the broken
    // environment-suffixed name is NOT used.
    expect(cookieCalls[0].name).toBe('eyevinn-intercom-manager.sat');
    expect(cookieCalls[0].name).not.toContain('prod-se');

    await fastify.close();
  });
});

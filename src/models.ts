import { Static, Type } from '@sinclair/typebox';

export type NewProduction = Static<typeof NewProduction>;
export type NewProductionLine = Static<typeof NewProductionLine>;
export type Production = Static<typeof Production>;
export type ProductionResponse = Static<typeof ProductionResponse>;
export type ProductionListResponse = Static<typeof ProductionListResponse>;
export type DetailedProductionResponse = Static<
  typeof DetailedProductionResponse
>;
export type Line = Static<typeof Line>;
export type LineResponse = Static<typeof LineResponse>;
export type PatchLine = Static<typeof PatchLine>;
export type PatchLineResponse = Static<typeof PatchLineResponse>;
export type PatchProduction = Static<typeof PatchProduction>;
export type PatchProductionResponse = Static<typeof PatchProductionResponse>;
export type SmbEndpointDescription = Static<typeof SmbEndpointDescription>;
export type SmbAudioEndpointDescription = Static<
  typeof SmbAudioEndpointDescription
>;
export type DetailedConference = Static<typeof DetailedConference>;
export type Endpoint = Static<typeof Endpoint>;
export type UserResponse = Static<typeof UserResponse>;
export type UserSession = Static<typeof UserSession>;
export type Conference = Static<typeof Conference>;
export type NewSession = Static<typeof NewSession>;
export type SessionResponse = Static<typeof SessionResponse>;
export type SdpAnswer = Static<typeof SdpAnswer>;
export type ErrorResponse = Static<typeof ErrorResponse>;
export type IceCandidate = Static<typeof IceCandidate>;

export type NewIngest = Static<typeof NewIngest>;
export type Ingest = Static<typeof Ingest>;
export type IngestListResponse = Static<typeof IngestListResponse>;
export type PatchIngest = Static<typeof PatchIngest>;
export type PatchIngestResponse = Static<typeof PatchIngestResponse>;
export type IngestIo = Static<typeof IngestIo>;
export type NewIngestIo = Static<typeof NewIngestIo>;
export type PatchIngestIo = Static<typeof PatchIngestIo>;
export type IngestIoListResponse = Static<typeof IngestIoListResponse>;

export const Audio = Type.Object({
  'relay-type': Type.Array(
    Type.Union([
      Type.Literal('forwarder'),
      Type.Literal('mixed'),
      Type.Literal('ssrc-rewrite')
    ])
  )
});

export const DetailedConference = Type.Object({
  dtlsState: Type.String(),
  iceState: Type.String(),
  id: Type.String(),
  isActiveTalker: Type.Boolean(),
  isDominantSpeaker: Type.Boolean(),
  ActiveTalker: Type.Optional(
    Type.Object({
      noiseLevel: Type.Number(),
      ptt: Type.Boolean(),
      score: Type.Number()
    })
  )
});

export const AllocateConference = Type.Object({
  'last-n': Type.Integer(),
  'global-port': Type.Boolean()
});

export const AllocateEndpoint = Type.Object({
  action: Type.Literal('allocate'),
  'bundle-transport': Type.Object({
    'ice-controlling': Type.Boolean(),
    ice: Type.Literal(true),
    dtls: Type.Boolean(),
    sdes: Type.Boolean()
  }),
  audio: Audio,
  data: Type.Object({}),
  idleTimeout: Type.Integer()
});

export const NewProduction = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 200 }),
  lines: Type.Array(
    Type.Object({
      name: Type.String({ minLength: 1, maxLength: 200 }),
      programOutputLine: Type.Optional(Type.Boolean()),
      videoEnabled: Type.Optional(Type.Boolean())
    })
  )
});

export const NewProductionLine = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 200 }),
  programOutputLine: Type.Optional(Type.Boolean()),
  videoEnabled: Type.Optional(Type.Boolean())
});

const SmbCandidate = Type.Object({
  generation: Type.Any(),
  component: Type.Any(),
  protocol: Type.Any(),
  port: Type.Number(),
  ip: Type.String(),
  'rel-port': Type.Optional(Type.Number()),
  'rel-addr': Type.Optional(Type.String()),
  foundation: Type.Optional(Type.String()),
  priority: Type.Any(),
  type: Type.Optional(Type.String()),
  network: Type.Optional(Type.Number())
});

export const SmbTransport = Type.Object({
  'rtcp-mux': Type.Optional(Type.Boolean()),
  ice: Type.Optional(
    Type.Object({
      ufrag: Type.String(),
      pwd: Type.String(),
      candidates: Type.Array(SmbCandidate),
      controlling: Type.Optional(Type.Boolean())
    })
  ),
  dtls: Type.Optional(
    Type.Object({
      setup: Type.String(),
      type: Type.String(),
      hash: Type.String()
    })
  )
});

const RtcpFeedback = Type.Object({
  type: Type.String(),
  subtype: Type.String()
});

const AudioSmbPayloadParameters = Type.Object({
  minptime: Type.Optional(Type.String()),
  useinbandfec: Type.Optional(Type.String()),
  apt: Type.Optional(Type.String())
});

const AudioSmbPayloadType = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  clockrate: Type.Number(),
  channels: Type.Optional(Type.Number()),
  parameters: AudioSmbPayloadParameters,
  'rtcp-fbs': Type.Optional(Type.Array(RtcpFeedback))
});

const SmbRtpHeaderExtension = Type.Object({
  id: Type.Number(),
  uri: Type.String()
});

// SMB returns codec-specific fmtp parameters whose key set differs per codec
// (x-google-* for VP8, profile-level-id / packetization-mode for H264), so the
// keys cannot be enumerated here. Values are bounded to keep an unexpected
// bridge response from carrying an unbounded string into the session document.
const VideoSmbPayloadParameters = Type.Record(
  Type.String({ maxLength: 100 }),
  Type.String({ maxLength: 200 })
);

const VideoSmbPayloadType = Type.Object({
  id: Type.Number(),
  name: Type.String(),
  clockrate: Type.Number(),
  parameters: VideoSmbPayloadParameters,
  'rtcp-fbs': Type.Array(
    Type.Object({
      type: Type.String(),
      subtype: Type.Optional(Type.String()),
      payload: Type.Optional(Type.Number())
    })
  )
});

export const SmbVideoEndpointDescription = Type.Object({
  video: Type.Object({
    ssrcs: Type.Array(Type.Number()),
    'payload-type': VideoSmbPayloadType,
    'rtp-hdrexts': Type.Array(SmbRtpHeaderExtension),
    transport: SmbTransport
  }),
  data: Type.Optional(Type.Object({ port: Type.Number() })),
  idleTimeout: Type.Optional(Type.Number())
});

export const SmbEndpointDescription = Type.Object({
  'bundle-transport': Type.Optional(SmbTransport),
  audio: Type.Object({
    ssrcs: Type.Array(Type.Number()),
    // Optional: current SMB builds send `payload-types` and omit the singular
    // field (finos/SymphonyMediaBridge#352). Read via resolveAudioPayloadType.
    'payload-type': Type.Optional(AudioSmbPayloadType),
    'payload-types': Type.Optional(Type.Array(AudioSmbPayloadType)),
    'rtp-hdrexts': Type.Array(SmbRtpHeaderExtension)
  }),

  video: Type.Optional(
    Type.Object({
      ssrcs: Type.Optional(Type.Array(Type.Number())),
      'payload-type': Type.Optional(VideoSmbPayloadType),
      'payload-types': Type.Optional(Type.Array(VideoSmbPayloadType)),
      'rtp-hdrexts': Type.Optional(Type.Array(SmbRtpHeaderExtension)),
      streams: Type.Optional(
        Type.Array(
          Type.Object({
            id: Type.String(),
            content: Type.String(),
            sources: Type.Array(
              Type.Object({
                main: Type.Number(),
                feedback: Type.Optional(Type.Number())
              })
            )
          })
        )
      ),
      'ssrc-whitelist': Type.Optional(Type.Array(Type.Number()))
    })
  ),
  data: Type.Optional(Type.Object({ port: Type.Number() })),
  idleTimeout: Type.Optional(Type.Number()),
  neighbours: Type.Optional(Type.Object({ groups: Type.Array(Type.String()) }))
});

export type SmbVideoStream = NonNullable<
  NonNullable<SmbEndpointDescription['video']>['streams']
>[number];

export const SmbAudioEndpointDescription = Type.Object({
  audio: Type.Object({
    ssrcs: Type.Array(Type.Number()),
    // Optional: current SMB builds send `payload-types` and omit the singular
    // field (finos/SymphonyMediaBridge#352). Read via resolveAudioPayloadType.
    'payload-type': Type.Optional(AudioSmbPayloadType),
    'payload-types': Type.Optional(Type.Array(AudioSmbPayloadType)),
    'rtp-hdrexts': Type.Array(SmbRtpHeaderExtension),
    transport: SmbTransport
  }),
  data: Type.Optional(Type.Object({ port: Type.Number() })),
  idleTimeout: Type.Optional(Type.Number())
});

export const Endpoint = Type.Object({
  endpointId: Type.String(),
  sessionDescription: SmbEndpointDescription
});

export const Connections = Type.Record(Type.String(), Endpoint);

// ICE candidate type for WHIP Trickle ICE
export const IceCandidate = Type.Object({
  candidate: Type.String(),
  timestamp: Type.Number()
});

export const UserResponse = Type.Object({
  name: Type.String(),
  sessionId: Type.String(),
  endpointId: Type.Optional(Type.String()),
  isActive: Type.Boolean(),
  isWhip: Type.Boolean(),
  isWhepReceiver: Type.Optional(Type.Boolean()),
  hasVideo: Type.Boolean()
});

export const UserSession = Type.Object({
  _id: Type.String({ description: 'Unique session ID (MongoDB document ID' }),
  name: Type.String(),
  smbConferenceId: Type.String(),
  productionId: Type.String(),
  lineId: Type.String(),
  lastSeen: Type.Number(),
  lastSeenAt: Type.Optional(
    Type.String({
      format: 'date-time',
      description: 'ISO date for Mongo TTL index'
    })
  ),
  createdAt: Type.Optional(Type.String({ format: 'date-time' })),
  isActive: Type.Boolean(),
  isExpired: Type.Boolean(),
  endpointId: Type.Optional(Type.String()),
  sessionDescription: Type.Optional(SmbEndpointDescription),
  iceCandidates: Type.Optional(Type.Array(IceCandidate)),
  isWhip: Type.Boolean(),
  isWhepReceiver: Type.Optional(Type.Boolean()),
  hasVideo: Type.Boolean(),
  pinnedVideoSessionId: Type.Optional(Type.String())
});

export const Conference = Type.Object({
  id: Type.String(),
  userCount: Type.Number(),
  users: Type.Array(Type.String())
});

export const Line = Type.Object({
  name: Type.String({ maxLength: 200 }),
  id: Type.String(),
  smbConferenceId: Type.String(),
  programOutputLine: Type.Optional(Type.Boolean()),
  videoEnabled: Type.Optional(Type.Boolean()),
  whepSourceSessionId: Type.Optional(Type.Union([Type.String(), Type.Null()]))
});

export const LineResponse = Type.Object({
  name: Type.String(),
  id: Type.String(),
  smbConferenceId: Type.String(),
  participants: Type.Array(UserResponse),
  programOutputLine: Type.Optional(Type.Boolean()),
  videoEnabled: Type.Optional(Type.Boolean()),
  whepSourceSessionId: Type.Optional(Type.Union([Type.String(), Type.Null()]))
});

export const PatchLine = Type.Omit(Line, ['id', 'smbConferenceId']);
export const PatchLineResponse = Type.Omit(Line, ['smbConferenceId']);

export const SetLineWhepSourceRequest = Type.Object({
  pinnedSessionId: Type.Union([
    Type.String({ minLength: 1, maxLength: 200 }),
    Type.Null()
  ])
});

export const SetLineWhepSourceResponse = Type.Object({
  lineId: Type.String(),
  pinnedSessionId: Type.Union([Type.String(), Type.Null()])
});

export const SetSessionVideoSourceRequest = Type.Object({
  pinnedSessionId: Type.Union([
    Type.String({ minLength: 1, maxLength: 200 }),
    Type.Null()
  ])
});

export const SetSessionVideoSourceResponse = Type.Object({
  sessionId: Type.String(),
  pinnedSessionId: Type.Union([Type.String(), Type.Null()])
});

export const Production = Type.Object({
  _id: Type.Number(),
  name: Type.String({ maxLength: 200 }),
  lines: Type.Array(Line)
});

export const ProductionResponse = Type.Object({
  name: Type.String(),
  productionId: Type.String(),
  lines: Type.Optional(Type.Array(LineResponse))
});

export const PatchProduction = Type.Omit(Production, ['_id', 'lines']);
export const PatchProductionResponse = Type.Omit(Production, ['lines']);

export const ProductionListResponse = Type.Object({
  productions: Type.Array(ProductionResponse),
  offset: Type.Number(),
  limit: Type.Number(),
  totalItems: Type.Number()
});

export const DetailedProductionResponse = Type.Object({
  name: Type.String(),
  productionId: Type.String(),
  lines: Type.Array(LineResponse)
});

export const NewSession = Type.Object({
  productionId: Type.String({
    minLength: 1,
    maxLength: 128,
    pattern: '^[0-9]+$'
  }),
  lineId: Type.String({ minLength: 1, maxLength: 200 }),
  username: Type.String({ minLength: 1, maxLength: 200 })
});

export const SessionResponse = Type.Object({
  sdp: Type.String(),
  sessionId: Type.String()
});

export const SdpAnswer = Type.Object({
  sdpAnswer: Type.String({ maxLength: 65536 })
});

export const ErrorResponse = Type.Object({
  message: Type.String()
});

export const ShareRequest = Type.Object({
  path: Type.String({
    description: 'The application path to share',
    maxLength: 500,
    pattern: '^/(?![/\\\\]).*'
  }),
  reusable: Type.Optional(
    Type.Boolean({
      description:
        'When true, generate a reusable (non-single-use) link that stays ' +
        'valid for recurring sessions. A fresh single-use OSC delegate token ' +
        'is minted server-side on each access instead of being embedded once. ' +
        'Defaults to false (single-use).',
      default: false
    })
  )
});
export type ShareRequest = Static<typeof ShareRequest>;

export const ShareResponse = Type.Object({
  url: Type.String({ description: 'The share URL' })
});
export type ShareResponse = Static<typeof ShareResponse>;

// A persisted reusable share link. The resolvable application `path` is stored
// server-side and addressed by an opaque id; the single-use OSC delegate token
// is minted fresh on each redemption rather than embedded in the link. See
// #316.
export const ShareLink = Type.Object({
  _id: Type.String(),
  path: Type.String(),
  createdAt: Type.Number()
});
export type ShareLink = Static<typeof ShareLink>;

// Persisted share-link document ids carry this prefix so they are namespaced
// away from sequential integer production ids. The redeem/revoke DB reads guard
// on it to avoid resolving (and minting tokens for) arbitrary production
// documents via the share endpoints. See #316.
export const SHARE_LINK_ID_PREFIX = 'sharelink_';
export const INGEST_IO_ID_PREFIX = 'ingestio_';

export const ReAuthResponse = Type.Object({
  success: Type.Boolean({
    description:
      'True when a new OSC Service Access Token was issued. The token itself is only returned as an httpOnly cookie.'
  })
});
export type ReAuthResponse = Static<typeof ReAuthResponse>;

// WHIP/WHEP endpoint request body schema
// SDP offers are large multi-line blobs; 65536 matches the SdpAnswer bound and
// leaves ample room for real offers while rejecting abusive oversized payloads.
export const WhipWhepRequest = Type.String({
  description: 'WebRTC SDP offer',
  maxLength: 65536
});

// WHIP/WHEP endpoint response schema
export const WhipWhepResponse = Type.String({
  description: 'Created'
});

// Strict IPv4/IPv6 validation for the ingest device address. This is a security
// boundary: the value is later used for outbound device communication (see
// IngestManager.fetchDeviceData) so it must reject URL schemes, paths,
// credentials, whitespace and other injection vectors that could enable SSRF.
// `format` is not used because ajv-formats is not registered, so it would not be
// enforced — `pattern` is a core JSON Schema keyword and is always applied.
const IPV4_ADDRESS =
  '(?:(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])\\.){3}(?:25[0-5]|2[0-4][0-9]|1[0-9][0-9]|[1-9]?[0-9])';
const IPV6_ADDRESS =
  '(?:(?:[0-9a-fA-F]{1,4}:){7}[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,7}:|(?:[0-9a-fA-F]{1,4}:){1,6}:[0-9a-fA-F]{1,4}|(?:[0-9a-fA-F]{1,4}:){1,5}(?::[0-9a-fA-F]{1,4}){1,2}|(?:[0-9a-fA-F]{1,4}:){1,4}(?::[0-9a-fA-F]{1,4}){1,3}|(?:[0-9a-fA-F]{1,4}:){1,3}(?::[0-9a-fA-F]{1,4}){1,4}|(?:[0-9a-fA-F]{1,4}:){1,2}(?::[0-9a-fA-F]{1,4}){1,5}|[0-9a-fA-F]{1,4}:(?::[0-9a-fA-F]{1,4}){1,6}|:(?:(?::[0-9a-fA-F]{1,4}){1,7}|:))';
const IP_ADDRESS_PATTERN = `^(?:${IPV4_ADDRESS}|${IPV6_ADDRESS})$`;

export const NewIngest = Type.Object({
  label: Type.String({ maxLength: 200 }),
  ipAddress: Type.String({ maxLength: 128, pattern: IP_ADDRESS_PATTERN })
});

export const Ingest = Type.Object({
  _id: Type.Number(),
  label: Type.String(),
  ipAddress: Type.String(),
  deviceOutput: Type.Array(
    Type.Object({
      name: Type.String(),
      label: Type.String()
    })
  ),
  deviceInput: Type.Array(
    Type.Object({
      name: Type.String(),
      label: Type.String()
    })
  )
});

export const IngestListResponse = Type.Object({
  ingests: Type.Array(Ingest),
  offset: Type.Number(),
  limit: Type.Number(),
  totalItems: Type.Number()
});

export const PatchIngest = Type.Union([
  Type.Object({ label: Type.String({ maxLength: 200 }) }),
  Type.Object({
    deviceOutput: Type.Object({
      name: Type.String({ maxLength: 200 }),
      label: Type.String({ maxLength: 200 })
    })
  }),
  Type.Object({
    deviceInput: Type.Object({
      name: Type.String({ maxLength: 200 }),
      label: Type.String({ maxLength: 200 })
    })
  })
]);

export const PatchIngestResponse = Type.Omit(Ingest, ['ipAddress']);

// Ingest-IO: an input or output belonging to an ingest, stored as a
// sub-resource of that ingest (/ingest/:ingestId/io).
export const IngestIoDirection = Type.Union([
  Type.Literal('input'),
  Type.Literal('output')
]);

export const IngestIo = Type.Object({
  _id: Type.String(),
  ingestId: Type.Number(),
  name: Type.String(),
  label: Type.String(),
  direction: IngestIoDirection
});

export const NewIngestIo = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 200 }),
  label: Type.String({ maxLength: 200 }),
  direction: IngestIoDirection
});

export const PatchIngestIo = Type.Object(
  {
    name: Type.Optional(Type.String({ minLength: 1, maxLength: 200 })),
    label: Type.Optional(Type.String({ maxLength: 200 })),
    direction: Type.Optional(IngestIoDirection)
  },
  { minProperties: 1, additionalProperties: false }
);

export const IngestIoListResponse = Type.Object({
  ios: Type.Array(IngestIo)
});

// A single input/output device surfaced from an ingest. The frontend consumes
// the aggregated /devices list (see api_devices.ts) so each device carries the
// id and label of the ingest it belongs to alongside the device's own
// name/label that is already stored on the ingest model. No new device data is
// introduced here — this only flattens what deviceInput/deviceOutput already
// hold across all ingests into one list.
export const Device = Type.Object({
  ingestId: Type.Number(),
  ingestLabel: Type.String(),
  type: Type.Union([Type.Literal('input'), Type.Literal('output')]),
  name: Type.String(),
  label: Type.String()
});

export const DeviceListResponse = Type.Object({
  devices: Type.Array(Device)
});

export type Device = Static<typeof Device>;
export type DeviceListResponse = Static<typeof DeviceListResponse>;

export const PresetCall = Type.Object({
  productionId: Type.String({ minLength: 1, maxLength: 128 }),
  lineId: Type.String({ minLength: 1, maxLength: 128 }),
  lineUsedForProgramOutput: Type.Optional(Type.Boolean()),
  isProgramUser: Type.Optional(Type.Boolean()),
  lineName: Type.Optional(Type.String({ maxLength: 200 }))
});

export const NewPreset = Type.Object({
  name: Type.String({ minLength: 1, maxLength: 200 }),
  calls: Type.Array(PresetCall, { minItems: 1, maxItems: 20 }),
  // companionUrl points at the Companion module's WebSocket endpoint (ws://
  // or wss://); http(s) is also accepted. The pattern blocks dangerous schemes
  // like javascript:/data:/file: while the length cap bounds stored input.
  companionUrl: Type.Optional(
    Type.String({
      format: 'uri',
      pattern: '^(wss?|https?)://',
      maxLength: 2048
    })
  )
});

export const Preset = Type.Object({
  _id: Type.String(),
  name: Type.String(),
  calls: Type.Array(PresetCall),
  createdAt: Type.String(),
  companionUrl: Type.Optional(Type.String())
});

export const PresetListResponse = Type.Object({
  presets: Type.Array(Preset)
});

export const UpdatePreset = Type.Object({
  name: Type.Optional(Type.String({ minLength: 1, maxLength: 200 })),
  calls: Type.Optional(Type.Array(PresetCall, { minItems: 0, maxItems: 20 })),
  // Empty string is allowed and treated as removal by the PATCH handler; a
  // non-empty value must be a ws(s)/http(s) URL (pattern) within a sane length.
  companionUrl: Type.Optional(
    Type.Union([
      Type.String({
        format: 'uri',
        pattern: '^((wss?|https?)://.*)?$',
        maxLength: 2048
      }),
      Type.Null()
    ])
  )
});

export type PresetCall = Static<typeof PresetCall>;
export type NewPreset = Static<typeof NewPreset>;
export type Preset = Static<typeof Preset>;
export type PresetListResponse = Static<typeof PresetListResponse>;
export type TUpdatePreset = Static<typeof UpdatePreset>;

// ── Roles & permissions (#123) ──────────────────────────────────────────
// The set of user roles the manager understands. Each role maps to a fixed
// set of frontend feature flags (see src/roles.ts).
export const Role = Type.Union([
  Type.Literal('admin'),
  Type.Literal('editor'),
  Type.Literal('participant')
]);

// Which pages/features the frontend should enable for a given role. These are
// advisory flags for the UI; the backend still enforces its own API guards.
export const RoleFeatures = Type.Object({
  canCreateProduction: Type.Boolean(),
  canEditProduction: Type.Boolean(),
  canDeleteProduction: Type.Boolean(),
  canManageLines: Type.Boolean(),
  canRemoveParticipants: Type.Boolean(),
  canManageIngests: Type.Boolean(),
  canJoinLine: Type.Boolean()
});

export const PermissionsRequest = Type.Object({
  password: Type.String({ minLength: 1, maxLength: 512 })
});

export const PermissionsResponse = Type.Object({
  role: Role,
  features: RoleFeatures
});

export type Role = Static<typeof Role>;
export type RoleFeatures = Static<typeof RoleFeatures>;
export type PermissionsRequest = Static<typeof PermissionsRequest>;
export type PermissionsResponse = Static<typeof PermissionsResponse>;

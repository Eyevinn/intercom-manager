/**
 * Resolve the audio payload type to use from an SMB endpoint-description.
 *
 * SMB builds after Feb 2024 (finos/SymphonyMediaBridge#352) emit a
 * `payload-types` array instead of a single `payload-type` object. The audio
 * allocation returns both opus and telephone-event (PT 110), so picking the
 * first array entry is only safe because opus happens to be listed first —
 * select opus by name instead, then fall back to the first array entry and
 * finally the legacy singular field for older bridges.
 *
 * Shared between `connection.ts` (offer generation) and
 * `api_productions_core_functions.ts` (WHIP/WHEP configure) so the two sites
 * cannot drift. Generic over the concrete payload-type shape used by each
 * caller; only the `name` field is read here.
 */
export function resolveAudioPayloadType<T extends { name: string }>(audio: {
  'payload-type'?: T;
  'payload-types'?: T[];
}): T | undefined {
  const payloadTypes = audio['payload-types'];
  return (
    payloadTypes?.find((pt) => pt.name.toLowerCase() === 'opus') ??
    payloadTypes?.[0] ??
    audio['payload-type']
  );
}

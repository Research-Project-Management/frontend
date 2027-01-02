import type {
  ActiveModalState,
  ExperimentsModalId,
  ModalPayloadMap,
} from './common.types';

const isModalRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const stringValue = (value: unknown) => (typeof value === 'string' ? value : '');
const optionalString = (value: unknown) => (typeof value === 'string' ? value : undefined);
const nullableString = (value: unknown) =>
  value === null ? null : typeof value === 'string' ? value : undefined;
const stringArray = (value: unknown) =>
  Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : undefined;

function toModalDirections(value: unknown): Record<string, 'maximize' | 'minimize'> | undefined {
  if (!isModalRecord(value)) return undefined;
  const directions: Record<string, 'maximize' | 'minimize'> = {};
  for (const [key, direction] of Object.entries(value)) {
    if (direction === 'maximize' || direction === 'minimize') directions[key] = direction;
  }
  return directions;
}

export function toActiveModalState(id: ExperimentsModalId, raw: unknown): ActiveModalState {
  const record = isModalRecord(raw) ? raw : undefined;
  switch (id) {
    case 'rename-group': {
      const domainValue = record?.domain;
      const domain: ModalPayloadMap['rename-group']['domain'] =
        domainValue === 'ai-ml' || domainValue === 'systems' || domainValue === 'networks' ||
        domainValue === 'databases' || domainValue === 'security' || domainValue === 'software-eng'
          ? domainValue
          : undefined;
      const conclusionValue = record?.conclusionStatus;
      const conclusionStatus: ModalPayloadMap['rename-group']['conclusionStatus'] =
        conclusionValue === 'open' || conclusionValue === 'validated' ||
        conclusionValue === 'refuted' || conclusionValue === 'inconclusive'
          ? conclusionValue
          : undefined;
      return {
        id,
        payload: {
          groupId: stringValue(record?.groupId), code: stringValue(record?.code),
          name: stringValue(record?.name), domain,
          hypothesis: typeof record?.hypothesis === 'string' ? record.hypothesis : null,
          conclusionStatus, conclusionSummary: nullableString(record?.conclusionSummary),
          protocolId: nullableString(record?.protocolId), paperRefId: nullableString(record?.paperRefId),
        },
      };
    }
    case 'delete-group':
      return { id, payload: { groupId: stringValue(record?.groupId), code: stringValue(record?.code), name: stringValue(record?.name) } };
    case 'log-run':
      return { id, payload: record ? { experimentId: optionalString(record.experimentId) } : undefined };
    case 'delete-run':
      return { id, payload: { runIds: stringArray(record?.runIds) ?? [], label: stringValue(record?.label), permanent: typeof record?.permanent === 'boolean' ? record.permanent : undefined } };
    case 'export-latex':
      return { id, payload: record ? { runIds: stringArray(record.runIds), metricDirections: toModalDirections(record.metricDirections) } : undefined };
    case 'export-figure':
      return { id, payload: record ? { runIds: stringArray(record.runIds), metricKeys: stringArray(record.metricKeys) } : undefined };
    case 'create-sweep':
      return { id, payload: record ? { experimentId: optionalString(record.experimentId) } : undefined };
    case 'create-capsule':
      return { id, payload: record ? { runId: optionalString(record.runId) } : undefined };
    case 'connect-sdk':
      return { id, payload: record ? { experimentId: optionalString(record.experimentId) } : undefined };
    case 'revoke-token':
      return { id, payload: { tokenId: stringValue(record?.tokenId), tokenName: stringValue(record?.tokenName) } };
    default:
      return { id, payload: undefined };
  }
}

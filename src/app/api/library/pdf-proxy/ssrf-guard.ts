import dns from 'node:dns/promises';
import net from 'node:net';

const DISALLOWED_HOSTNAMES = new Set([
  'localhost',
  '127.0.0.1',
  '0.0.0.0',
  '::1',
  '::',
  'metadata.google.internal',
  'metadata.goog',
  '169.254.169.254',
]);

const DISALLOWED_IPV4_BLOCKLIST = (() => {
  const list = new net.BlockList();
  for (const [cidrPrefix, mask] of [
    ['0.0.0.0', 8],
    ['10.0.0.0', 8],
    ['100.64.0.0', 10],
    ['127.0.0.0', 8],
    ['169.254.0.0', 16],
    ['172.16.0.0', 12],
    ['192.0.0.0', 24],
    ['192.0.2.0', 24],
    ['192.168.0.0', 16],
    ['198.18.0.0', 15],
    ['198.51.100.0', 24],
    ['203.0.113.0', 24],
    ['224.0.0.0', 4],
    ['240.0.0.0', 4],
  ] as const) {
    list.addSubnet(cidrPrefix, mask, 'ipv4');
  }
  return list;
})();

const DISALLOWED_IPV6_BLOCKLIST = (() => {
  const list = new net.BlockList();
  for (const [cidrPrefix, mask] of [
    ['::', 128],
    ['::1', 128],
    ['64:ff9b::', 96],
    ['64:ff9b:1::', 48],
    ['100::', 64],
    ['2001::', 32],
    ['2001:db8::', 32],
    ['2002::', 16],
    ['fc00::', 7],
    ['fe80::', 10],
    ['ff00::', 8],
  ] as const) {
    list.addSubnet(cidrPrefix, mask, 'ipv6');
  }
  return list;
})();

function normalizeHostname(raw: string): string {
  return raw
    .toLowerCase()
    .trim()
    .replace(/^\[|\]$/g, '')
    .split('%')[0]
    .replace(/\.+$/, '');
}

function parseIpv6Hextets(ip: string): number[] | null {
  const withoutZone = ip.split('%')[0]?.trim().toLowerCase() ?? '';
  if (!withoutZone.includes(':')) return null;
  const doubleColonParts = withoutZone.split('::');
  if (doubleColonParts.length > 2) return null;

  const parseGroupList = (rawGroup: string): number[] | null => {
    if (!rawGroup) return [];
    const tokens = rawGroup.split(':');
    const out: number[] = [];
    for (let i = 0; i < tokens.length; i++) {
      const token = tokens[i];
      if (!token) return null;
      if (token.includes('.')) {
        if (i !== tokens.length - 1) return null;
        const octets = token.split('.').map((o) => (/^\d+$/.test(o) ? Number(o) : NaN));
        if (octets.length !== 4 || octets.some((o) => !Number.isInteger(o) || o < 0 || o > 255)) {
          return null;
        }
        out.push((octets[0] << 8) | octets[1], (octets[2] << 8) | octets[3]);
      } else {
        if (!/^[0-9a-f]{1,4}$/.test(token)) return null;
        out.push(Number.parseInt(token, 16));
      }
    }
    return out;
  };

  if (doubleColonParts.length === 1) {
    const groups = parseGroupList(doubleColonParts[0]);
    return groups && groups.length === 8 ? groups : null;
  }

  const head = parseGroupList(doubleColonParts[0]);
  const tail = parseGroupList(doubleColonParts[1]);
  if (!head || !tail) return null;
  const missing = 8 - (head.length + tail.length);
  if (missing < 1) return null;
  return [...head, ...new Array<number>(missing).fill(0), ...tail];
}

function isDisallowedIpv4FromHextets(hi: number, lo: number): boolean {
  const ipv4 = `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  return DISALLOWED_IPV4_BLOCKLIST.check(ipv4, 'ipv4');
}

export function isDisallowedIp(ip: string): boolean {
  const cleanIp = normalizeHostname(ip);
  if (!cleanIp) return true;
  if (cleanIp === '127.0.0.1' || cleanIp === '0.0.0.0' || cleanIp === '::1' || cleanIp === '::') {
    return true;
  }

  const ipFamily = net.isIP(cleanIp);
  if (ipFamily === 4) {
    return DISALLOWED_IPV4_BLOCKLIST.check(cleanIp, 'ipv4');
  }
  if (ipFamily === 6) {
    if (DISALLOWED_IPV6_BLOCKLIST.check(cleanIp, 'ipv6')) return true;
    const hextets = parseIpv6Hextets(cleanIp);
    if (!hextets) return true;
    const allZeroPrefix6 = hextets.slice(0, 6).every((h) => h === 0);
    if (allZeroPrefix6) return true;
    const isMapped = hextets.slice(0, 5).every((h) => h === 0) && hextets[5] === 0xffff;
    if (isMapped) {
      return isDisallowedIpv4FromHextets(hextets[6], hextets[7]);
    }
    if (hextets[0] === 0x0064 && (hextets[1] === 0xff9b || hextets[1] === 0x00ff)) {
      return isDisallowedIpv4FromHextets(hextets[6], hextets[7]);
    }
    if (hextets[0] === 0x2002 && isDisallowedIpv4FromHextets(hextets[1], hextets[2])) {
      return true;
    }
    return false;
  }

  // Block obfuscated integer/octal/hex IPv4 literals (e.g. 2130706433, 0177.0.0.1, 0x7f.1)
  if (/^(?:\d+|0x[0-9a-f]+|0[0-7]+)(?:\.(?:\d+|0x[0-9a-f]+|0[0-7]+)){0,3}$/i.test(cleanIp)) {
    return true;
  }
  return false;
}

function isPrivateOrDisallowedHost(rawHostname: string): boolean {
  const hostname = normalizeHostname(rawHostname);
  if (!hostname || DISALLOWED_HOSTNAMES.has(hostname)) {
    return true;
  }
  if (
    hostname.endsWith('.localhost') ||
    hostname.endsWith('.local') ||
    hostname.endsWith('.internal')
  ) {
    return true;
  }
  return isDisallowedIp(hostname);
}

export interface ResolvedHostTarget {
  address: string;
  family: 4 | 6;
}

export type ResolveHostResult =
  | { ok: true; target: ResolvedHostTarget }
  | { ok: false; reason: 'disallowed_host' | 'dns_failed' };

export async function resolveSafeHost(
  hostname: string,
  port?: string,
): Promise<ResolveHostResult> {
  if (port && port !== '80' && port !== '443') {
    return { ok: false, reason: 'disallowed_host' };
  }
  const norm = normalizeHostname(hostname);
  if (isPrivateOrDisallowedHost(norm)) {
    return { ok: false, reason: 'disallowed_host' };
  }
  try {
    const addresses = await dns.lookup(norm, { all: true });
    if (!addresses || addresses.length === 0) {
      return { ok: false, reason: 'dns_failed' };
    }
    for (const addr of addresses) {
      if (isDisallowedIp(addr.address)) {
        return { ok: false, reason: 'disallowed_host' };
      }
    }
    const first = addresses[0];
    return {
      ok: true,
      target: {
        address: first.address,
        family: first.family === 6 ? 6 : 4,
      },
    };
  } catch {
    return { ok: false, reason: 'dns_failed' };
  }
}

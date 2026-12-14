import { describe, it, expect } from 'vitest';
import { isDisallowedIp } from '@/app/api/library/pdf-proxy/ssrf-guard';

describe('PDF Proxy SSRF Guard (IPv4/IPv6 bypass hardening)', () => {
  it('blocks loopback, link-local, metadata, ULA, and transition IPv6 bypass addresses', () => {
    const blocked = [
      '127.0.0.1',
      '10.0.0.5',
      '172.16.0.1',
      '192.168.1.10',
      '169.254.169.254',
      '::1',
      '::',
      '::ffff:127.0.0.1',
      '0::ffff:127.0.0.1',
      '::ffff:169.254.169.254',
      '0:0:0:0:0:ffff:7f00:1',
      '64:ff9b::127.0.0.1',
      '64:ff9b::7f00:1',
      '64:ff9b:1::127.0.0.1',
      '2002:7f00:1::',
      'fc00::1',
      'fd12:3456::1',
      'fe80::1',
      '2130706433',
      '0177.0.0.1',
      '0x7f.1',
    ];
    for (const addr of blocked) {
      expect(isDisallowedIp(addr), `expected ${addr} to be blocked`).toBe(true);
    }
  });

  it('permits globally routable public IPv4 and IPv6 addresses', () => {
    const allowed = [
      '1.1.1.1',
      '8.8.8.8',
      '151.101.1.69',
      '2606:4700:4700::1111',
      '2001:4860:4860::8888',
    ];
    for (const addr of allowed) {
      expect(isDisallowedIp(addr), `expected ${addr} to be allowed`).toBe(false);
    }
  });
});

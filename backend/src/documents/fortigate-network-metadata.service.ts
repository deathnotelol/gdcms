import { Injectable, Logger } from '@nestjs/common';
import * as https from 'https';
import { URL } from 'url';

export interface FortigateClientMetadata {
  mac: string | null;
  hostname: string | null;
  networkInterface: string | null;
  vlanId: string | null;
  status: 'available' | 'unavailable';
}

/**
 * Best-effort lookup against FortiOS 7.2 DHCP monitor data.
 * Failures deliberately return unavailable metadata and never block document access.
 */
@Injectable()
export class FortigateNetworkMetadataService {
  private readonly logger = new Logger(FortigateNetworkMetadataService.name);
  private leaseCache: { expiresAt: number; records: any[] } | null = null;
  private leaseRequest: Promise<any> | null = null;

  async getDashboardOverview(): Promise<{
    deviceCount: number;
    vlanCount: number;
    vlans: Array<{ name: string; vlanId: string | null; deviceCount: number }>;
    devices: Array<{ ip: string | null; mac: string | null; hostname: string | null; networkInterface: string | null; vlanId: string | null }>;
  }> {
    const baseUrl = process.env.FORTIGATE_API_URL?.trim();
    const token = process.env.FORTIGATE_API_TOKEN?.trim();
    if (!baseUrl || !token) throw new Error('FortiGate API is not configured.');
    const url = new URL('/api/v2/monitor/system/dhcp', baseUrl);
    url.searchParams.set('vdom', process.env.FORTIGATE_VDOM?.trim() || 'root');
    const records = await this.getLeases(url, token);
    const devices = records
      .filter((item: any) => !item?.status || String(item.status).toLowerCase() === 'leased')
      .map((item: any) => {
        const networkInterface = typeof item?.interface === 'string' ? item.interface : null;
        const vlanId = networkInterface?.match(/\\bVLAN\\s*[-_ ]?(\\d+)\\b/i)?.[1] ?? null;
        return {
          ip: typeof item?.ip === 'string' ? item.ip : null,
          mac: typeof item?.mac === 'string' ? item.mac : null,
          hostname: typeof item?.hostname === 'string' ? item.hostname : null,
          networkInterface,
          vlanId,
        };
      });
    const vlanMap = new Map<string, { name: string; vlanId: string | null; deviceCount: number }>();
    for (const device of devices) {
      const name = device.networkInterface || 'Unknown interface';
      const current = vlanMap.get(name) ?? { name, vlanId: device.vlanId, deviceCount: 0 };
      current.deviceCount += 1;
      vlanMap.set(name, current);
    }
    return {
      deviceCount: devices.length,
      vlanCount: vlanMap.size,
      vlans: [...vlanMap.values()].sort((a, b) => a.name.localeCompare(b.name)),
      devices: devices.slice(0, 100).sort((a, b) => (a.ip ?? '').localeCompare(b.ip ?? '')),
    };
  }

  async lookupClient(ipAddress: string | null): Promise<FortigateClientMetadata> {
    const unavailable: FortigateClientMetadata = {
      mac: null,
      hostname: null,
      networkInterface: null,
      vlanId: null,
      status: 'unavailable',
    };
    const baseUrl = process.env.FORTIGATE_API_URL?.trim();
    const token = process.env.FORTIGATE_API_TOKEN?.trim();
    if (!ipAddress || !baseUrl || !token) return unavailable;
    const lookupIp = ipAddress.replace(/^::ffff:/i, '');

    try {
      const url = new URL('/api/v2/monitor/system/dhcp', baseUrl);
      url.searchParams.set('vdom', process.env.FORTIGATE_VDOM?.trim() || 'root');
      const records = await this.getLeases(url, token);
      const lease = records.find((item: any) =>
        String(item?.ip ?? '').trim() === lookupIp &&
        (!item?.status || String(item.status).toLowerCase() === 'leased'),
      );
      if (!lease) return unavailable;

      const networkInterface = typeof lease.interface === 'string'
        ? lease.interface
        : null;
      const vlanMatch = networkInterface?.match(/\bVLAN\s*[-_ ]?(\d+)\b/i);
      return {
        mac: typeof lease.mac === 'string' && lease.mac.trim() ? lease.mac.trim() : null,
        hostname: typeof lease.hostname === 'string' && lease.hostname.trim() ? lease.hostname.trim() : null,
        networkInterface,
        vlanId: vlanMatch?.[1] ?? null,
        status: 'available',
      };
    } catch {
      this.logger.warn('FortiGate DHCP metadata lookup unavailable; document access will continue.');
      return unavailable;
    }
  }

  /** Cache the DHCP lease table briefly to avoid a FortiGate API call per file preview. */
  private async getLeases(url: URL, token: string): Promise<any[]> {
    const now = Date.now();
    if (this.leaseCache && this.leaseCache.expiresAt > now) {
      return this.leaseCache.records;
    }
    let pending = this.leaseRequest;
    if (!pending) {
      pending = this.request(url, token).finally(() => {
        this.leaseRequest = null;
      });
      this.leaseRequest = pending;
    }
    const response = await pending;
    const records = Array.isArray(response?.results)
      ? response.results
      : Array.isArray(response?.data?.results)
        ? response.data.results
        : [];
    this.leaseCache = { records, expiresAt: Date.now() + 10_000 };
    return records;
  }

  private request(url: URL, token: string): Promise<any> {
    return new Promise((resolve, reject) => {
      let request: ReturnType<typeof https.get>;
      request = https.get(
        url,
        {
          headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
          agent: new https.Agent({
            rejectUnauthorized:
              String(process.env.FORTIGATE_TLS_REJECT_UNAUTHORIZED ?? 'true').toLowerCase() !== 'false',
          }),
          timeout: 1800,
        },
        (response) => {
          let body = '';
          response.setEncoding('utf8');
          response.on('data', (chunk) => {
            body += chunk;
            if (body.length > 2 * 1024 * 1024) {
              request.destroy(new Error('FortiGate response exceeded the size limit.'));
            }
          });
          response.on('end', () => {
            if (response.statusCode !== 200) {
              reject(new Error(`FortiGate returned HTTP ${response.statusCode ?? 'unknown'}.`));
              return;
            }
            try {
              resolve(JSON.parse(body));
            } catch {
              reject(new Error('FortiGate returned invalid JSON.'));
            }
          });
        },
      );
      request.on('timeout', () => request.destroy(new Error('FortiGate request timed out.')));
      request.on('error', reject);
    });
  }
}

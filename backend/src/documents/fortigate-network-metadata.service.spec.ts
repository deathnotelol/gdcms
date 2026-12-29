import { FortigateNetworkMetadataService } from './fortigate-network-metadata.service';

describe('FortigateNetworkMetadataService', () => {
  const originalUrl = process.env.FORTIGATE_API_URL;
  const originalToken = process.env.FORTIGATE_API_TOKEN;

  afterEach(() => {
    if (originalUrl === undefined) delete process.env.FORTIGATE_API_URL;
    else process.env.FORTIGATE_API_URL = originalUrl;
    if (originalToken === undefined) delete process.env.FORTIGATE_API_TOKEN;
    else process.env.FORTIGATE_API_TOKEN = originalToken;
  });

  it('returns unavailable metadata when FortiGate configuration is absent', async () => {
    delete process.env.FORTIGATE_API_URL;
    delete process.env.FORTIGATE_API_TOKEN;

    const service = new FortigateNetworkMetadataService();
    await expect(service.lookupClient('192.168.20.10')).resolves.toEqual({
      mac: null,
      hostname: null,
      networkInterface: null,
      vlanId: null,
      status: 'unavailable',
    });
  });

  it('returns unavailable metadata when the client IP is missing', async () => {
    process.env.FORTIGATE_API_URL = 'https://192.168.250.254';
    process.env.FORTIGATE_API_TOKEN = 'test-token';

    const service = new FortigateNetworkMetadataService();
    await expect(service.lookupClient(null)).resolves.toMatchObject({
      mac: null,
      status: 'unavailable',
    });
  });
});

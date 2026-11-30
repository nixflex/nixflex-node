import type { HttpClient, RequestOptions } from '../client.js';
import type { LiveMonitorCalls, MonitorPass, MonitorPassOptions } from '../types/monitor.js';

export class Monitor {
  constructor(private readonly http: HttpClient) {}

  listCalls(opts?: RequestOptions): Promise<LiveMonitorCalls> {
    return this.http.request('GET', '/monitor/calls', undefined, undefined, opts);
  }

  /** Mint a single-use credential on your server. Keep the returned URL private. */
  createPass(callId: string, options: MonitorPassOptions = {}, opts?: RequestOptions): Promise<MonitorPass> {
    if (typeof callId !== 'string' || !callId.length || callId.length > 128 || /[^A-Za-z0-9:_-]/.test(callId))
      throw new TypeError('Invalid monitor call ID.');
    return this.http.request('POST', '/monitor/calls/' + encodeURIComponent(callId) + '/pass', options, undefined, opts);
  }
}

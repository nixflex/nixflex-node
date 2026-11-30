import type Nixflex from '../index.js';
import type { MonitorPassOptions } from '../types/monitor.js';

export async function monitorCommand(client: Nixflex, args: string[], flags: Record<string, unknown>) {
  const {mode, takeover} = flags;
  const confirmed = flags.yes === true || flags.confirm === true;
  const allowed = ['key', 'base-url', 'json', 'mode', 'takeover', 'yes', 'confirm'];
  if (Object.keys(flags).some(name => !allowed.includes(name))) {
    throw new Error('Unknown option for monitor. Check the mode and takeover flags before continuing.');
  }
  const [, command, callId] = args;
  if (command === 'calls' && args.length === 2 && mode === undefined && takeover === undefined)
    return client.monitor.listCalls();
  if (command !== 'pass' || args.length !== 3)
    throw new Error('Use monitor calls or monitor pass <callId> [--mode audio|text] [--takeover] --yes.');
  if (mode !== undefined && mode !== 'audio' && mode !== 'text') throw new Error('Monitor mode must be audio or text.');
  if (takeover !== undefined && typeof takeover !== 'boolean') throw new Error('--takeover is a boolean flag.');
  if (takeover && mode === 'text') throw new Error('Takeover requires audio mode.');
  const options: MonitorPassOptions = {};
  if (mode !== undefined) options.mode = mode;
  if (takeover !== undefined) options.takeover = takeover;
  if (!confirmed) return { sent: false, call_id: callId, mode: mode ?? 'audio', takeover: takeover ?? false, hint: 'Add --yes or --confirm to create a pass.' };
  const result = await client.monitor.createPass(callId, options);
  let socket: URL;
  try { socket = new URL(result.socket_url); }
  catch { throw new Error('The monitor pass response did not contain a valid socket URL.'); }
  if (socket.protocol !== 'wss:' || socket.pathname !== '/monitor/listen' ||
      socket.searchParams.get('callId') !== callId || typeof result.pass !== 'string' ||
      !/^mon_[A-Za-z0-9_-]{43}$/.test(result.pass) || socket.searchParams.get('key') !== result.pass) {
    throw new Error('The monitor pass response did not contain the expected call-bound credential.');
  }
  return { socket_url: socket.href, warning: '60-second credential, do not share' };
}

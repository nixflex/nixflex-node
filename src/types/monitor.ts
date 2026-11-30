export type MonitorMode = 'audio' | 'text';
export interface MonitorPassOptions { mode?: MonitorMode; takeover?: boolean }
export interface MonitorPass {
  pass: string;
  expires_in: 60;
  call_id: string;
  mode: MonitorMode;
  takeover: boolean;
  socket_url: string;
}
export interface LiveMonitorCall {
  call_id: string;
  number: string;
  caller: string | null;
  direction: 'inbound' | 'outbound';
  state: string;
  started_at: number | null;
  agent_id: string | null;
  agent_name: string | null;
  listeners: number;
  taken_over: boolean;
  takeover_name: string | null;
}
export interface LiveMonitorCalls {
  calls: LiveMonitorCall[];
  live_count: number | null;
  listening_count: number | null;
  taken_over_count: number | null;
  status: 'available' | 'partial';
  complete: boolean;
  server_now: number;
}

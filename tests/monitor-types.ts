import Nixflex, { type GuardedAgentUpdate, type LiveMonitorCalls, type MonitorPass } from '../dist/index.js';

export async function monitorAndEdit(client: Nixflex, id: string) {
  const listing: LiveMonitorCalls = await client.monitor.listCalls();
  const count: number | null = listing.live_count;
  const receipt: MonitorPass = await client.monitor.createPass(id, {mode:'audio', takeover:true});
  const agent = await client.agents.get(id);
  if (!agent.settings_revision) return;
  const body: GuardedAgentUpdate = {
    if_revision: agent.settings_revision,
    if_voice: {voice_id: agent.voice_id, backup_voice_key: agent.backup_voice_key},
    changes: {allow_caller_wait:false, call_flag_rules:[{
      id:'refund', label:'Refund', watch_for:'refund request', enabled:false, paused:true, paused_by_card:true,
    }]},
  };
  await client.agents.update(id, body);
  // @ts-expect-error an envelope needs the revision from an agent read
  await client.agents.update(id, {changes:{welcome_message:'Hello'}});
  // @ts-expect-error only the two wire modes are supported
  await client.monitor.createPass(id, {mode:'video'});
  return {count, receipt};
}

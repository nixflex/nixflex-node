import Nixflex, { type AgentCreateParams, type GuardedAgentUpdate, type LiveMonitorCalls, type MonitorPass } from '../dist/index.js';

export async function monitorAndEdit(client: Nixflex, id: string) {
  const listing: LiveMonitorCalls = await client.monitor.listCalls();
  const count: number | null = listing.live_count;
  const receipt: MonitorPass = await client.monitor.createPass(id, {mode:'audio', takeover:true});
  const agent = await client.agents.get(id);
  if (!agent.settings_revision) return;
  const settings: AgentCreateParams = {
    transfer_policy: {enabled:true, destinations:[{id:'desk', label:'Desk', number:'+12025550123', when:'On request'}]},
    phone_menu_policy: {enabled:true, on_menu:'get_through', rules:'Choose reception.'},
    silence_reminder: {enabled:true, max_count:0},
    allow_caller_wait: false,
    caller_wait_rules: 'Wait on request.',
    end_call_rules: 'End after goodbye.',
    incall_sms_policy: {rules:'Send details on request.'},
    call_screening: {enabled:true, business_name:'Desk', public_reason:'Returning a call.'},
    call_flag_rules: [{id:'callback', label:'Callback', watch_for:'Call back', enabled:true, paused:true, paused_by_card:true}],
    webhook_events: ['call.completed'],
  };
  await client.agents.create(settings);
  await client.agents.update(id, settings);
  await client.agents.update(id, {if_revision: agent.settings_revision, changes: settings});
  // @ts-expect-error enabling transfer requires a destination
  await client.agents.create({transfer_policy:{enabled:true, destinations:[]}});
  // @ts-expect-error a transfer window needs a closed reply when enabled
  await client.agents.update(id, {transfer_policy:{enabled:true, destinations:[{id:'d',label:'D',number:'+12025550100',when:'Asked'}], window:{days:['mon'],start_minutes:0,end_minutes:60}}});
  // @ts-expect-error enabling a phone menu requires a mode
  await client.agents.update(id, {phone_menu_policy:{enabled:true}});
  // @ts-expect-error get_through requires rules
  await client.agents.create({phone_menu_policy:{enabled:true,on_menu:'get_through'}});
  // @ts-expect-error enabled silence reminder needs a count
  await client.agents.update(id, {if_revision:agent.settings_revision, changes:{silence_reminder:{enabled:true}}});
  // @ts-expect-error enabled screening requires both public text fields
  await client.agents.create({call_screening:{enabled:true,business_name:'Desk'}});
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

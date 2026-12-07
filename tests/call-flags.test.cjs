const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const { Nixflex, NixflexConflictError, NixflexInvalidRequestError, NixflexOutcomeUnknownError } = require('../dist/index.cjs');

const key = 'nxf_fixture:nxfs_fixture';
async function fixture(t, reply) {
  const requests = [];
  const server = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const raw = Buffer.concat(chunks).toString();
    const item = {method:req.method, path:req.url, body:raw ? JSON.parse(raw) : undefined};
    requests.push(item);
    const [status, body] = reply(item);
    res.writeHead(status, {'content-type':'application/json', 'x-request-id':'fixture-id'});
    res.end(JSON.stringify(body));
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  t.after(() => { server.closeAllConnections(); return new Promise(resolve => server.close(resolve)); });
  const baseUrl = 'http://127.0.0.1:' + server.address().port;
  const cli = (...args) => execFile(process.execPath, [path.resolve(__dirname, '../dist/cli/index.js'),
    ...args, '--key', key, '--base-url', baseUrl], {windowsHide:true});
  return {requests, cli, baseUrl, client:new Nixflex({apiKey:key, baseUrl, maxRetries:2})};
}
const archive_id = '12345678-abcd-4444-8888-123456789abc';
const matches = [{id:'a',label:'Callback'},{id:'b',label:'Quote'}];
const data = [{call_id:'c', call_flags:{matches,seen:false}, caller_name:null}];
const page = {data, total:2, unseen:9, limit:1, offset:0, has_more:true};
const filters = {call_id:['c','d+1'], flag:'a', agent:'agent', seen:false, limit:1, offset:0,
  since:'2026-12-01T00:00:00Z', until:'2026-12-07T01:00:00+01:00'};

test('flags preserve repeated IDs, dates, false, one row for two matches and explicit shared writes',async t=>{
  const {client,requests,cli} = await fixture(t, r => r.method==='POST' ? [200,{call_id:'c',seen:true}]
    : [200,r.path.includes('offset=1') ? {...page,data:[],offset:1,has_more:false} : page]);
  assert.deepEqual(await client.calls.listFlags(filters),page);
  const q = new URL(requests[0].path,'http://localhost').searchParams;
  assert.deepEqual(q.getAll('call_id'),filters.call_id);
  for(const [k,v] of Object.entries(filters)) if(k!=='call_id')assert.equal(q.get(k),String(v));
  assert.equal((await client.calls.listFlags({...filters,offset:1})).has_more,false);
  assert.deepEqual(JSON.parse((await cli('calls','flags','list','--call-id','c','--call-id','d+1','--seen','false','--json')).stdout),page);
  assert.match(requests[2].path,/call_id=c&call_id=d%2B1&seen=false/);
  assert.match((await cli('calls','flags','list')).stdout,/Callback, Quote/);
  assert.ok(requests.every(r=>r.method==='GET'));
  await client.calls.markFlagsSeen('c');
  await cli('calls','flags','seen','--call-id','c');
  for (const r of requests.slice(-2)) assert.deepEqual(r,{method:'POST',path:'/v1/calls/flags/seen',body:{call_id:'c'}});
  for(const f of [{seen:'false'},{agent:' '},{call_id:[]},{call_id:Array(51).fill('a')},{limit:51},{offset:-1},{cursor:'x'},{since:'yesterday'},{since:filters.until,until:filters.since}])
    assert.throws(()=>client.calls.listFlags(f));
  await assert.rejects(cli('calls','flags','seen','--call-id','a','--call-id','b'));
  assert.equal(requests.length,6);
});

test('denials, deleted and disabled flags, validation and outages are never empty success',async t=>{
  let status;
  const {client,cli} = await fixture(t,()=>[status,{error:{code:'fixture',message:'fixture'}}]);
  for(status of [400,401,403,404,503]){
    await assert.rejects(client.calls.listFlags(),e=>e.status===status);
    await assert.rejects(client.calls.markFlagsSeen('other'),e=>e.status===status);
  }
  status=403;
  await assert.rejects(cli('calls','flags','list','--json'), e=>e.code!==0);
});

test('ordinary calls, carrier ambiguity, voice dispositions and archived deletion keep separate paths',async t=>{
  const recipients=[{status:'failed',reason:'do_not_contact',status_label:'Not sent - do not contact',hold_reason:null},
    {status:'pending',hold_reason:'waiting_credit'},{status:'unknown'}];
  const {client,requests,cli}=await fixture(t, r=>[200,r.path.startsWith('/v1/campaigns/')?{recipients}:
    r.path.includes('/recording')?{status:'carrier_unconfirmed',url:null,expires_at:null}:
    r.path.startsWith('/v1/calls?')||r.path==='/v1/calls'?[{call_id:'x'}]:{deleted:true}]);
  assert.deepEqual(await client.calls.list(),[{call_id:'x'}]);
  assert.equal((await client.calls.recording('c')).status,'carrier_unconfirmed');
  assert.deepEqual((await client.campaigns.recipients('voice')).recipients,recipients);
  assert.equal(requests[2].path,'/v1/campaigns/voice?include=recipients');
  const args=['+12025550100','+12025550101'];
  await client.callers.delete(...args);
  assert.ok(!requests.at(-1).path.includes('?'));
  await client.callers.delete(...args,{archive_id});
  assert.ok(requests.at(-1).path.endsWith('?archive_id='+archive_id));
  assert.throws(()=>client.callers.delete(...args,{archive_id:''}));
  await cli('callers','delete',...args,'--archive-id',archive_id,'--json');
  await assert.rejects(cli('callers','delete',...args,'--archive_id='+archive_id,'--confirm'));
  await cli('callers','delete',...args,'--archive-id',archive_id,'--confirm');
  assert.equal(requests.length,6);
  assert.ok(requests.at(-1).path.endsWith('?archive_id='+archive_id));
});

test('verify bytes before parsing and deduplicate redeliveries by account, event and call',()=>{
  const {verifyWebhookSignature}=require('../dist/index.cjs');
  const raw=Buffer.from(JSON.stringify({event:'call.flagged',call_id:'c',agent_id:'a',flags:matches},null,2));
  const sig='t=500,v1='+require('node:crypto').createHmac('sha256','fixture').update('500.').update(raw).digest('hex');
  const processed=new Set();
  for(const body of [raw,raw,Buffer.from(JSON.stringify(JSON.parse(raw)))]) {
    if(!verifyWebhookSignature(body,sig,'fixture',{now:501}))continue;
    const e=JSON.parse(body);
    processed.add(['account',e.event,e.call_id].join('/'));
  }
  assert.equal(processed.size,1);
  assert.equal(verifyWebhookSignature(raw,sig,'fixture',{now:900}),false);
  assert.equal(verifyWebhookSignature(Buffer.from(JSON.stringify(JSON.parse(raw))),sig,'fixture',{now:501}),false);
});

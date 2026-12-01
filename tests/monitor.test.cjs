const { test } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { promisify } = require('node:util');
const execFile = promisify(require('node:child_process').execFile);
const { Nixflex, NixflexConflictError, NixflexInvalidRequestError, NixflexOutcomeUnknownError } = require('../dist/index.cjs');

const key = 'nxf_fixture:nxfs_fixture';
const revision = 'a'.repeat(24);
const rule = {id:'refund', label:'Refund', watch_for:'refund request', enabled:false, paused:true, paused_by_card:true};
const envelope = {if_revision:revision, if_voice:{voice_id:null}, changes:{call_flag_rules:[rule]}};
const listing = {calls:[], live_count:null, listening_count:null, taken_over_count:null, status:'partial', complete:false, server_now:123};
const pass = 'mon_' + 'x'.repeat(43);
const receipt = {pass, expires_in:60, call_id:'a:b', mode:'text', takeover:false, socket_url:'wss://fixture.invalid/monitor/listen?callId=a%3Ab&key='+pass+'&mode=text'};

test('published declarations expose monitor receipts, nullable counts and guarded updates', async () => {
  await execFile(process.execPath,[require.resolve('typescript/bin/tsc'),'--noEmit','--strict','--skipLibCheck',
    '--target','ES2022','--module','NodeNext','--moduleResolution','NodeNext','tests/monitor-types.ts'],
    {cwd:path.resolve(__dirname,'..'),windowsHide:true});
});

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

test('monitor public SDK reads partial counts and mints one encoded, call-bound pass', async t => {
  const {requests, client} = await fixture(t, item => item.method === 'GET' ? [200, listing] : [201, receipt]);
  assert.deepEqual(await client.monitor.listCalls(), listing);
  assert.deepEqual(await client.monitor.createPass('a:b', {mode:'text', takeover:false}), receipt);
  await client.monitor.createPass('a:b');
  for (const id of ['', '../other', 'x'.repeat(129), 'a\n']) assert.throws(() => client.monitor.createPass(id));
  assert.deepEqual(requests, [
    {method:'GET', path:'/v1/monitor/calls', body:undefined},
    {method:'POST', path:'/v1/monitor/calls/a%3Ab/pass', body:{mode:'text', takeover:false}},
    {method:'POST', path:'/v1/monitor/calls/a%3Ab/pass', body:{}},
  ]);
});

test('server-side SDK returns the credential without writing it to stdout or stderr', async t => {
  const {baseUrl, requests} = await fixture(t, () => [201, receipt]);
  const script = "const {Nixflex}=require('./dist/index.cjs');" +
    "new Nixflex({apiKey:'fixture:fixture',baseUrl:process.argv[1]}).monitor.createPass('a:b').then(r=>{if(!r.pass)process.exitCode=1});";
  const child = await execFile(process.execPath,['-e',script,baseUrl],{cwd:path.resolve(__dirname,'..'),windowsHide:true});
  assert.equal(child.stdout,''); assert.equal(child.stderr,''); assert.equal(requests.length,1);
});

test('unconfirmed and invalid CLI monitor writes send nothing; confirmed output prints credential once', async t => {
  const {cli, requests} = await fixture(t, r => r.method === 'GET' ? [200, listing] : [201, receipt]);
  assert.deepEqual(JSON.parse((await cli('monitor','calls','--json')).stdout), listing);
  const preview = await cli('monitor','pass','a:b','--mode','text','--json');
  assert.equal(JSON.parse(preview.stdout).sent, false);
  const explicitFalse = await cli('monitor','pass','a:b','--yes=false','--json');
  assert.equal(JSON.parse(explicitFalse.stdout).sent, false);
  await assert.rejects(cli('monitor','pass','a:b','--mode','text','--takeover','--yes'));
  await assert.rejects(cli('monitor','pass','a:b','--mod=text','--yes'));
  assert.equal(requests.length, 1);
  const printed = await cli('monitor','pass','a:b','--mode','text','--yes');
  assert.ok(printed.stdout.includes(receipt.socket_url));
  assert.ok(printed.stdout.includes('60-second credential, do not share'));
  assert.equal(printed.stdout.split(pass).length, 2);
  assert.equal(printed.stderr,'');
  assert.deepEqual(requests[1].body,{mode:'text'});
  await cli('monitor','pass','a:b','--takeover','--confirm');
  assert.deepEqual(requests[2].body,{takeover:true});
});

test('agent SDK and CLI retain flat and enveloped edits and never replay an uncertain pass', async t => {
  const {client, cli, requests} = await fixture(t, r => r.method === 'PUT' ? [200,{}] : [503,{error:{code:'monitor_unavailable'}}]);
  const flat = {if_revision:revision, if_voice:{language:'en'}, call_flag_rules:null};
  await client.agents.update('agent',flat);
  await client.agents.update('agent',envelope);
  await cli('agents','update','agent','--json','--body',JSON.stringify(envelope));
  assert.deepEqual(requests.map(r => r.body),[flat,envelope,envelope]);
  await assert.rejects(client.monitor.createPass('call'), e => e.code === 'outcome_unknown');
  assert.equal(requests.length,4);
});

test('MON-F2-SEATS-01 full audio seats are a definite 409 audio_seats_full: one request each, text hint in the SDK and both CLI output modes', async t => {
  const reason = 'Audio seats are full. Text mode is still available.';
  const code = 'audio_seats_full';
  // The exact engine refusal: api/monitorPass.js with api/errorHelper.js.
  const refusal = {error:{type:'conflict', code, message:reason, doc_url:'https://docs.nixflex.com/errors/'+code, details:{}}};
  const {client, cli, requests} = await fixture(t, () => [409, refusal]);
  await assert.rejects(client.monitor.createPass('call'), error => {
    assert.ok(error instanceof NixflexConflictError);
    assert.ok(!(error instanceof NixflexOutcomeUnknownError));
    assert.deepEqual([error.status, error.code, error.type, error.requestId], [409, code, 'conflict', 'fixture-id']);
    assert.equal(error.message, reason + ' Request a new pass with mode "text" to follow the transcript.');
    assert.equal(error.outcome, undefined);
    assert.equal(error.safe_to_retry, undefined);
    return true;
  });
  assert.equal(requests.length, 1);
  await assert.rejects(cli('monitor','pass','call','--yes'), error => {
    assert.equal(error.code, 1);
    assert.equal(error.stdout, '');
    assert.ok(error.stderr.includes('409 ' + code + ': ' + reason));
    assert.ok(error.stderr.includes('--mode text'));
    assert.ok(!error.stderr.includes('outcome_unknown'));
    return true;
  });
  assert.equal(requests.length, 2);
  await assert.rejects(cli('monitor','pass','call','--yes','--json'), error => {
    const result = JSON.parse(error.stdout).error;
    assert.equal(error.code, 1);
    assert.deepEqual([result.status, result.code, result.type], [409, code, 'conflict']);
    assert.ok(result.message.includes(reason));
    assert.ok(result.message.includes('--mode text'));
    assert.equal(result.outcome, undefined);
    assert.equal(result.safe_to_retry, undefined);
    return true;
  });
  assert.deepEqual(requests, Array(3).fill({method:'POST', path:'/v1/monitor/calls/call/pass', body:{}}));
});

test('503 monitor_unavailable retains the HTTP cause and makes one pass request per SDK or CLI invocation', async t => {
  const {client, cli, requests} = await fixture(t, () => [503, {error:{code:'monitor_unavailable', message:'Monitor service temporarily unavailable.'}}]);
  await assert.rejects(client.monitor.createPass('call'), error => {
    assert.equal(error.status, 503);
    assert.equal(error.code, 'outcome_unknown');
    assert.equal(error.details.original_code, 'monitor_unavailable');
    assert.equal(error.safe_to_retry, false);
    return true;
  });
  assert.equal(requests.length, 1);
  await assert.rejects(cli('monitor','pass','call','--yes'), error => {
    assert.equal(error.code, 1);
    assert.equal(error.stdout, '');
    assert.match(error.stderr, /503 outcome_unknown: Outcome unknown - check before retrying/);
    return true;
  });
  assert.equal(requests.length, 2);
  await assert.rejects(cli('monitor','pass','call','--yes','--json'), error => {
    const body = JSON.parse(error.stdout).error;
    assert.equal(error.code, 1);
    assert.deepEqual([body.status, body.code, body.details.original_code, body.safe_to_retry],
      [503, 'outcome_unknown', 'monitor_unavailable', false]);
    return true;
  });
  assert.deepEqual(requests, Array(3).fill({method:'POST',path:'/v1/monitor/calls/call/pass',body:{}}));
});

test('monitor pass keeps each definite engine refusal and never retries the write', async t => {
  const cases = [[400,"invalid_call_id"],[400,"invalid_mode"],[400,"invalid_request"],[403,"api_key_required"],[403,"monitor_disabled"],[403,"takeover_disabled"],[404,"call_not_live"],[409,"call_ended"],[429,"rate_limit_exceeded"]];
  let refusal;
  const {client, requests} = await fixture(t, () => [refusal[0],{error:{code:refusal[1],message:'Refused'}}]);
  for (refusal of cases) {
    await assert.rejects(client.monitor.createPass('c'), e => e.status === refusal[0] && e.code === refusal[1]);
  }
  assert.equal(requests.length,cases.length);
});

test('malformed pass receipt fails without printing its credential or repeating the write', async t => {
  const {cli, requests} = await fixture(t, () => [201, {...receipt, socket_url:'https://example.invalid/?key='+pass}]);
  await assert.rejects(cli('monitor','pass','a:b','--yes'), failure => {
    assert.equal(failure.stdout,''); assert.ok(!failure.stderr.includes(pass)); return true;
  });
  assert.equal(requests.length,1);
});

for (const [status, code, hint] of [[409,'settings_revision_conflict','latest settings'],[409,'agent_voice_conflict','latest voice'],
  [400,'empty_agent_update','at least one'],[400,'invalid_agent_field','rejected agent fields']]) {
  test('agent save surfaces '+code+' without a second write', async t => {
    const {client, requests} = await fixture(t, () => [status,{error:{code,details:{field:'changes'}}}]);
    await assert.rejects(client.agents.update('agent',envelope), e => {
      assert.ok(e instanceof (status === 409 ? NixflexConflictError : NixflexInvalidRequestError));
      assert.equal(e.status,status); assert.equal(e.code,code); assert.equal(e.requestId,'fixture-id');
      assert.ok(e.message.includes(hint)); assert.deepEqual(e.details,{field:'changes'}); return true;
    });
    assert.equal(requests.length,1);
    const cliError = await fixture(t, () => [status,{error:{code,details:{field:'changes'}}}]);
    await assert.rejects(cliError.cli('agents','update','agent','--json','--body',JSON.stringify(envelope)), failure => {
      const error = JSON.parse(failure.stdout).error;
      assert.equal(error.code,code); assert.ok(error.message.includes(hint)); return true;
    });
    assert.equal(cliError.requests.length,1);
  });
}

const {test} = require('node:test');
const a = require('node:assert/strict');
const {spawnSync} = require('node:child_process');
const path = require('node:path');
const {Nixflex} = require(process.env.K3_PACKED_SDK || '../dist/index.cjs');
const phone = '+12025550100', sender = '+12025550101', cursor = phone + ':' + sender;
const client = () => new Nixflex({apiKey:'fixture:fixture',baseUrl:'https://fixture.invalid'});

test('STOP-NODE-01 effective pages keep two scopes of the same recipient and encode opaque and old cursors once', async t => {
  const seen=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const u=new URL(url);
    a.equal(init.method,'GET'); a.equal(u.pathname,'/v1/contact-suppressions');
    seen.push(u);
    const more=!u.searchParams.has('after');
    return Response.json({entries:[{phone_number:phone,business_number:more?sender:'all',opted_out_business_number:sender}],next_cursor:more?cursor:null});
  });
  const contacts=client().contacts, filters={business_number:sender,scope:'effective',channel:'sms'};
  const first=await contacts.list(filters);
  const second=await contacts.list({...filters,after:first.next_cursor});
  a.deepEqual([...first.entries,...second.entries].map(row=>row.business_number),[sender,'all']);
  a.equal(second.entries[0].opted_out_business_number,sender);
  a.equal(second.next_cursor,null);
  a.deepEqual(Object.fromEntries(seen[1].searchParams),{...filters,after:cursor});
  a.match(seen[1].search,/after=%2B12025550100%3A%2B12025550101/);
  await contacts.list({business_number:'all',after:phone});
  a.deepEqual(Object.fromEntries(seen[2].searchParams),{business_number:'all',after:phone});
  await contacts.list({business_number:sender,source:'attributed'});
  a.deepEqual(Object.fromEntries(seen[3].searchParams),{business_number:sender,source:'attributed'});
});

test('STOP-NODE-02 write scope, response and refusal survive without fallback or retry', async t => {
  const seen=[];
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const body=JSON.parse(init.body);seen.push([init.method,body]);
    if(seen.length===3)return Response.json({error:{code:'suppression_locked'}},{status:409});
    if(seen.length===4)throw new TypeError('lost');
    return Response.json({business_number:body.business_number,channel:body.channel,
      ...(init.method==='POST'?{added:1,submitted:1}:{removed:true,phone_number:phone})});
  });
  const c=client().contacts;
  const add={phone_numbers:[phone],channel:'voice',business_number:sender};
  const remove={phone_number:phone,channel:'sms',business_number:'all'};
  a.deepEqual(await c.add(add),{added:1,submitted:1,channel:'voice',business_number:sender});
  a.deepEqual(await c.remove(remove),{removed:true,...remove});
  await a.rejects(c.remove({...remove,business_number:sender}),e=>e.code==='suppression_locked');
  await a.rejects(c.add(add),e=>e.code==='outcome_unknown');
  a.deepEqual(seen,[['POST',add],['DELETE',remove],['DELETE',{...remove,business_number:sender}],['POST',add]]);
});

test('STOP-NODE-03 invalid and unowned senders never fall back to all', async t => {
  const seen=[];
  t.mock.method(globalThis,'fetch',async (_,init)=>{
    const {business_number}=JSON.parse(init.body);
    seen.push(business_number);
    const invalid=business_number==='bad';
    return Response.json({error:{code:invalid?'invalid_business_number':'not_found'}},{status:invalid?400:404});
  });
  const c=client().contacts;
  await a.rejects(c.add({phone_numbers:[phone],business_number:'bad'}),e=>e.code==='invalid_business_number');
  await a.rejects(c.remove({phone_number:phone,business_number:sender}),e=>e.code==='not_found');
  a.deepEqual(seen,['bad',sender]);
});

function cli(...args){
  const mock = `globalThis.fetch=async(url,init)=>{
    console.error(JSON.stringify({method:init.method,query:Object.fromEntries(new URL(url).searchParams),body:JSON.parse(init.body||'null')}));
    return Response.json({entries:[{phone_number:'${phone}',business_number:'all',opted_out_business_number:'${sender}'},
      {phone_number:'${phone}',business_number:'${sender}'}],next_cursor:'${cursor}'});
  }`;
  const env={HOME:__dirname,USERPROFILE:__dirname,NIXFLEX_API_KEY:'nxf_fixture:nxfs_fixture'};
  for(const key of ['PATH','SystemRoot','TEMP','TMP'])if(process.env[key])env[key]=process.env[key];
  return spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),
    process.env.K3_PACKED_CLI||path.join(__dirname,'../dist/cli/index.js'),'contacts',...args,'--base-url','https://fixture.invalid'],
    {env,encoding:'utf8',timeout:20000,windowsHide:true});
}

test('STOP-CLI-01 scope column, evidence, effective query and lossless JSON',()=>{
  const r=cli('list','--business-number',sender,'--effective','--after',cursor);
  a.equal(r.status,0,r.stderr);
  a.deepEqual(JSON.parse(r.stderr).query,{business_number:sender,scope:'effective',after:cursor});
  a.match(r.stdout,/RECIPIENT\s+SCOPE/);a.match(r.stdout,/All my numbers/);
  a.ok(r.stdout.includes(cursor));a.ok(r.stdout.includes(sender));
  const json=cli('list','--business-number','all','--json');
  a.equal(JSON.parse(json.stdout).entries[1].business_number,sender);
  a.deepEqual(JSON.parse(json.stderr).query,{business_number:'all'});
});

test('STOP-CLI-02 exact preview, confirmed scoped writes and no accidental all-number fallback',()=>{
  for(const [cmd,body,verb] of [['add',{phone_numbers:[phone]},'Block'],['remove',{phone_number:phone},'Remove block for']]){
    const args=[cmd,'--body',JSON.stringify(body)];
    for(const flags of [[],['--business-number','all'],['--business-number',sender]]){
      const r=cli(...args,...flags,'--json');
      a.equal(r.status,0,r.stderr);a.equal(r.stderr,'');
      a.equal(JSON.parse(r.stdout).confirmation,verb+' '+phone+' on: '+(flags[1]===sender?sender:'All my numbers'));
    }
    const r=cli(...args,'--business-number',sender,'--confirm');
    a.equal(r.status,0,r.stderr);
    a.deepEqual(JSON.parse(r.stderr),{method:cmd==='add'?'POST':'DELETE',query:{},body:{...body,business_number:sender}});
    for(const flag of ['--confirm=false','--yes=false']){
      const blocked=cli(...args,flag);
      a.notEqual(blocked.status,0);a.doesNotMatch(blocked.stderr,/"method":/);
    }
    for(const bad of [['--channel','bad'],['--business-number','bad'],['--business_number',sender],['--effective'],['--business-number',sender,'--set','business_number=all']]){
      const blocked=cli(...args,...bad,'--confirm');
      a.notEqual(blocked.status,0);a.doesNotMatch(blocked.stderr,/"method":/);
    }
  }
});

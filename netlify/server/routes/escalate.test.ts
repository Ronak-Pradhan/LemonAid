import express from 'express';
import { afterEach, expect, it, vi } from 'vitest';
import { createEscalateRouter } from './escalate.ts';
import { createIssueService } from '../lib/issuesService.ts';
import { createStore, memoryBackend } from '../lib/store.ts';
import { sampleIssue } from '../lib/testing.ts';
import { createFilingStore, type FilingBackend } from '../lib/nyc311Store.ts';
import type { file311 } from '../lib/string/run311.ts';
import type { NYC311Filing } from '../../../shared/contract.ts';

const details = { address:'1 Test St', unit:'2A', borough:'Brooklyn', zip:'11201', category:'plumbing', problem:'Sink leaking', description:'Water leaking under kitchen sink.', contactName:'Test Resident',phone:'2125550100',email:'' };
const servers: ReturnType<ReturnType<typeof express>['listen']>[] = [];
afterEach(() => { vi.unstubAllEnvs(); for (const server of servers.splice(0)) server.close(); });
async function setup(execute = vi.fn<typeof file311>(async () => ({ manualUrl:'https://portal.311.nyc.gov/article/?kanumber=KA-01074', state:'submitted' as const, confirmationNumber:'311-12345678', submittedAt:new Date().toISOString() }))) {
  const store = createStore(memoryBackend()); await store.putIssue(sampleIssue());
  const service = createIssueService({getStore:async()=>store,hub:{publish:vi.fn()},coldNightSince:async()=>false});
  let record: {filing:NYC311Filing;version:string}|null = null;
  const backend:FilingBackend={read:async()=>record,compareAndSet:async(_k,v,f)=>{if((record?.version??null)!==v)return false;record={filing:f,version:String(Number(record?.version??0)+1)};return true;}};
  const filings=createFilingStore(backend);
  const app=express();app.use(express.json());app.use('/api',createEscalateRouter(service,async()=>filings,execute));
  const server=app.listen(0,'127.0.0.1');servers.push(server);await new Promise<void>(r=>server.once('listening',r));
  const base='http://127.0.0.1:'+ (server.address() as {port:number}).port+'/api/issues/issue-1/escalate';
  const post=(body:unknown)=>fetch(base,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)});
  return {post,store,service,execute,filings,base};
}
it('requires consent, valid details and a resident link',async()=>{
 const s=await setup();expect((await s.post({details})).status).toBe(400);expect((await s.post({consent:true,details:{}})).status).toBe(400);
 expect((await fetch(s.base+'?t=land',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({consent:true,details})})).status).toBe(403);expect(s.execute).not.toHaveBeenCalled();
});
it('demo mode never calls the browser or escalates the issue',async()=>{
 vi.stubEnv('MOCK_STRING','1');const s=await setup();await s.post({consent:true,details});await vi.waitFor(async()=>expect((await s.filings.read('issue-1'))?.state).toBe('demo'));
 expect(s.execute).not.toHaveBeenCalled();expect((await s.store.getIssue('issue-1'))?.status).toBe('open');
});
it('concurrent submissions execute once and only confirmation escalates',async()=>{
 vi.stubEnv('MOCK_STRING','0');vi.stubEnv('STRING_API_KEY','test');vi.stubEnv('ENABLE_NYC311_FILING','1');const s=await setup();
 await Promise.all([s.post({consent:true,details}),s.post({consent:true,details})]);
 await vi.waitFor(async()=>expect((await s.store.getIssue('issue-1'))?.status).toBe('escalated'));
 expect(s.execute).toHaveBeenCalledTimes(1);expect(JSON.stringify((await s.store.getIssue('issue-1')))).not.toContain('Test Resident');
});
it('an ambiguous failure prevents another browser execution',async()=>{
 vi.stubEnv('MOCK_STRING','0');vi.stubEnv('STRING_API_KEY','test');vi.stubEnv('ENABLE_NYC311_FILING','1');
 const execute=vi.fn(async()=>{throw Error('lost response');});const s=await setup(execute);
 await s.post({consent:true,details});await vi.waitFor(async()=>expect((await s.filings.read('issue-1'))?.state).toBe('unknown'));
 await s.post({consent:true,details});expect(execute).toHaveBeenCalledTimes(1);expect((await s.store.getIssue('issue-1'))?.status).toBe('open');
});

function live() {
 vi.stubEnv('MOCK_STRING','0'); vi.stubEnv('STRING_API_KEY','test'); vi.stubEnv('ENABLE_NYC311_FILING','1');
}
it.each(['failed','submitted'] as const)('does not escalate %s without genuine confirmation',async(state)=>{
 live();const execute=vi.fn<typeof file311>(async()=>({state,manualUrl:'https://portal.311.nyc.gov/article/?kanumber=KA-01074'}));const s=await setup(execute);
 expect((await s.post({consent:true,details})).status).toBe(202);
 await vi.waitFor(async()=>expect((await s.filings.read('issue-1'))?.state).toBe(state==='submitted'?'unknown':'failed'));
 expect((await s.store.getIssue('issue-1'))?.status).toBe('open');
 await s.post({consent:true,details}); expect(execute).toHaveBeenCalledTimes(1);
});
it('never retries an unknown result on POST or reload',async()=>{
 live();const execute=vi.fn<typeof file311>(async()=>({state:'unknown',manualUrl:'https://portal.311.nyc.gov/article/?kanumber=KA-01074'}));const s=await setup(execute);
 await s.post({consent:true,details});await vi.waitFor(async()=>expect((await s.filings.read('issue-1'))?.state).toBe('unknown'));
 for(let i=0;i<3;i++){expect((await fetch(s.base)).status).toBe(200);await s.post({consent:true,details});}
 expect(execute).toHaveBeenCalledTimes(1);
});
it('preserves repair edits made while the browser is filing',async()=>{
 live();let complete!:(value:Awaited<ReturnType<typeof file311>>)=>void;
 const execute=vi.fn<typeof file311>(()=>new Promise(resolve=>{complete=resolve;}));const s=await setup(execute);
 await s.post({consent:true,details});await vi.waitFor(()=>expect(execute).toHaveBeenCalledTimes(1));
 await s.service.update('issue-1',undefined,current=>({...current,unit:'9C',events:[...current.events,{at:new Date().toISOString(),actor:'system',kind:'test.concurrent',text:'Concurrent repair update'}]}));
 complete({state:'submitted',confirmationNumber:'311-12345678',submittedAt:new Date().toISOString(),manualUrl:'https://portal.311.nyc.gov/article/?kanumber=KA-01074'});
 await vi.waitFor(async()=>expect((await s.store.getIssue('issue-1'))?.status).toBe('escalated'));
 const issue=await s.store.getIssue('issue-1');expect(issue?.unit).toBe('9C');expect(issue?.events.some(e=>e.kind==='test.concurrent')).toBe(true);
});
it.each([undefined,'0'])('fails closed when live filing enable flag is %s',async(flag)=>{
 live();if(flag===undefined)delete process.env.ENABLE_NYC311_FILING;else vi.stubEnv('ENABLE_NYC311_FILING',flag);
 const s=await setup();const response=await s.post({consent:true,details});expect(response.status).toBe(503);
 expect((await response.json()).manualUrl).toBe('https://portal.311.nyc.gov/article/?kanumber=KA-01074');
 expect(s.execute).not.toHaveBeenCalled();expect(await s.filings.read('issue-1')).toBeNull();expect((await s.store.getIssue('issue-1'))?.status).toBe('open');
});

it.each(['open', 'claimed', 'fixed_pending'] as const)('GET restores legacy practice escalation to %s without a government receipt', async (expected) => {
 const s = await setup();
 const at = new Date().toISOString();
 const legacy = sampleIssue({
  status: 'escalated',
  escalation: { runId: 'legacy-practice', stoppedAt: 'review', liveViewUrl: 'https://example.com/old-session' },
  ...(expected !== 'open' ? { claimedAt: at } : {}),
  attempts: expected === 'fixed_pending' ? [{ n: 1, startedAt: at, fixedAt: at }] : [],
 });
 await s.store.putIssue(legacy);
 const response = await fetch(s.base);
 expect(response.status).toBe(200);
 expect((await response.json()).filing).toBeNull();
 const corrected = await s.store.getIssue('issue-1');
 expect(corrected?.status).toBe(expected);
 expect(corrected?.escalation).toBeUndefined();
 expect(corrected?.attempts).toEqual(legacy.attempts);
 expect(corrected?.events).toEqual(legacy.events);
 expect(await s.filings.read('issue-1')).toBeNull();
 expect(s.execute).not.toHaveBeenCalled();
 // Reloading the page leaves the corrected repair state stable.
 await fetch(s.base);
 expect((await s.store.getIssue('issue-1'))?.status).toBe(expected);
});

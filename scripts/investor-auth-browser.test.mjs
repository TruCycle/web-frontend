import assert from 'node:assert/strict'
import { mkdtemp, writeFile, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import test from 'node:test'
import { build } from 'vite'
import puppeteer from 'puppeteer'
import { startStaticServer } from './prerender.mjs'

const root=fileURLToPath(new URL('../',import.meta.url))
test('auth provider emits only confirmed actions, hydrates identity without replay and rejects superseded login', {timeout:60_000}, async()=>{
  const directory=await mkdtemp(join(root,'.investor-auth-'));let server,browser
  try {
    await writeFile(join(directory,'index.html'),'<div id="root"></div><script type="module" src="/entry.tsx"></script>')
    await writeFile(join(directory,'analytics.ts'),`export function captureInvestorEvent(name,properties){window.events.push({name,properties})} export function setInvestorIdentity(user){window.identities.push(user?.id??null)}`)
    await writeFile(join(directory,'api.ts'),`
      export const getCurrentUser=async()=>window.person;
      const result=()=>({user:window.person,tokens:{accessToken:'synthetic.'+btoa(JSON.stringify({sub:window.person.id,exp:Math.floor(Date.now()/1000)+3600}))+'.unsigned'}});
      const run=async()=>{if(window.fail)throw Error('synthetic failure');if(window.defer)await new Promise(resolve=>window.release=resolve);return result()};
      export const loginUser=run,refreshAuthTokens=run,upgradeToPartner=run;
      export const loginWithGoogle=async()=>({...await run(),isNewUser:window.isNewUser});
      export const registerUser=async()=>{await run();return {user:window.person,verificationDelivery:{status:'accepted'}}};
      export const verifyEmailToken=async()=>{await run();return {activated:window.activated.shift()===true}};
      export const revokeSession=async()=>{},requestPasswordReset=async()=>{},resetPassword=async()=>{};
    `)
    await writeFile(join(directory,'entry.tsx'),`
      import React from 'react';import{createRoot}from'react-dom/client';
      import{AuthSessionProvider}from'@/shared/context/AuthSessionContext';import{useAuthSession}from'@/shared/context/useAuthSession';
      window.events=[];window.identities=[];window.activated=[];window.person={id:'00000000-0000-4000-8000-000000000001',email:'synthetic@example.test',firstName:'Synthetic',lastName:'Person',roles:['customer']};
      function Probe(){window.auth=useAuthSession();return null};
      createRoot(document.getElementById('root')).render(React.createElement(React.StrictMode,null,React.createElement(AuthSessionProvider,null,React.createElement(Probe))));
    `)
    await build({root:directory,configFile:false,envDir:false,logLevel:'error',esbuild:{jsx:'automatic'},resolve:{alias:[
      {find:'@/features/auth/api/authApi',replacement:join(directory,'api.ts')},
      {find:'@/shared/lib/analytics/posthogAnalytics',replacement:join(directory,'analytics.ts')},
      {find:'@',replacement:join(root,'src')},
    ]},build:{outDir:join(directory,'dist')}})
    server=await startStaticServer({directory:join(directory,'dist')})
    browser=await puppeteer.launch({headless:true,args:['--no-sandbox'],...(process.env.CHROME_EXECUTABLE_PATH?{executablePath:process.env.CHROME_EXECUTABLE_PATH}:{})})
    const page=await browser.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message))
    await page.goto(`http://127.0.0.1:${server.address().port}`,{waitUntil:'networkidle0'})
    await page.waitForFunction(()=>window.auth&&!window.auth.isBootstrapping)
    const actions=await page.evaluate(async()=>{
      const attempt=async operation=>{try{await operation()}catch{/* Expected API failure. */}};
      window.fail=true;
      await attempt(()=>window.auth.login({email:'synthetic@example.test',password:'unused'},{rememberSession:false}));
      await attempt(()=>window.auth.register({}));await attempt(()=>window.auth.verifyEmail('private-token'));
      const failed=window.events.length;window.fail=false;
      // Old backend (no flag), then the activating request, then a re-click/refresh/retry.
      window.activated=[undefined,true,false,false];
      await window.auth.register({});
      for(let i=0;i<4;i++)await window.auth.verifyEmail('private-token');
      await window.auth.login({email:'synthetic@example.test',password:'unused'},{rememberSession:false});
      return {failed,events:window.events};
    })
    assert.equal(actions.failed,0)
    assert.deepEqual(actions.events.map(e=>e.name),['user_signed_up','email_verified','user_logged_in'])
    await page.waitForFunction(()=>window.auth.isAuthenticated)
    await page.evaluate(()=>window.auth.refreshUser())
    assert.equal(await page.evaluate(()=>window.events.length),3,'refresh cannot count a login')
    await page.evaluate(()=>window.auth.upgradeToPartner({postcode:'SW1A 1AA'}))
    await page.evaluate(()=>window.auth.logout())
    await page.waitForFunction(()=>!window.auth.isAuthenticated)
    await page.evaluate(()=>window.auth.loginWithGoogle('synthetic-google-token'))
    await page.waitForFunction(()=>window.auth.isAuthenticated)
    const events=await page.evaluate(()=>window.events)
    assert.deepEqual(events.map(e=>e.name),['user_signed_up','email_verified','user_logged_in','partner_upgraded','user_logged_out','user_logged_in'])
    assert.equal(events.at(-1).properties.method,'google')
    assert.equal(events.filter(e=>e.name==='user_signed_up').length,1,'Google new-user status must not be guessed')
    await page.reload({waitUntil:'networkidle0'})
    await page.waitForFunction(()=>window.auth&&!window.auth.isBootstrapping)
    assert.equal(await page.evaluate(()=>window.auth.isAuthenticated),true)
    assert.deepEqual(await page.evaluate(()=>window.events),[],'stored session hydration is not a new login')
    const superseded=await page.evaluate(async()=>{
      window.defer=true;const pending=window.auth.login({}, {rememberSession:false}).catch(()=>{});
      await new Promise(resolve=>setTimeout(resolve,0));await window.auth.logout();window.release();await pending;
      return window.events.map(e=>e.name);
    })
    assert.deepEqual(superseded,['user_logged_out'],'late login success cannot be counted after logout')
    await page.waitForFunction(()=>!window.auth.isAuthenticated)
    await page.evaluate(()=>{window.defer=false;window.isNewUser=true})
    await page.evaluate(()=>window.auth.loginWithGoogle('synthetic-id-token'))
    assert.deepEqual(await page.evaluate(()=>window.events.map(e=>e.name)),['user_logged_out','user_signed_up','user_logged_in'])
    assert.equal(await page.evaluate(()=>window.events.at(-2).properties.method),'google')
    assert.deepEqual(errors,[])
  } finally {
    if(browser)await browser.close();if(server)await new Promise(resolve=>server.close(resolve));await rm(directory,{recursive:true,force:true})
  }
})

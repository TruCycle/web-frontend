import assert from 'node:assert/strict'
import test from 'node:test'
import { createLoader } from './ts-module-loader.mjs'

const id='00000000-0000-4000-8000-000000000001'
const copy=value=>JSON.parse(JSON.stringify(value))
function fixture({ visionEnabled = true, decodeFails = false } = {}) {
  let response,error
  const events=[],requests=[]
  const load=createLoader({
    '@/shared/lib/api/client':{apiRequest:async(...args)=>{requests.push(args);if(error)throw error;return response},ActionRetryRequiredError:class extends Error{},RequestTimeoutError:class extends Error{}},
    '@/shared/lib/config/env':{env:{enableSmartSpot:visionEnabled}},
    '@/shared/lib/analytics/posthogAnalytics':{beginInvestorAction:()=> (name,input)=>{
      const safe=load('src/shared/lib/analytics/investorEvents.ts').sanitizeInvestorEvent(name,input)
      if(safe)events.push(copy(safe))
    }},
  }, {
    FormData, Blob,
    FileReader: class { readAsDataURL(){this.onload({target:{result:'data:image/jpeg;base64,c3ludGhldGlj'}})} },
    Image: class { width=500; height=500; set src(_value){if(decodeFails)this.onerror();else this.onload()} },
    document:{createElement:()=>({getContext:()=>({drawImage(){}}),toBlob:callback=>callback(new Blob(['synthetic'],{type:'image/jpeg'}))})},
  })
  return {load,events,requests,respond:data=>{response={data};error=null},fail:()=>{error=Error('synthetic failure')}}
}
const posted={id,title:'PRIVATE TITLE',description:'PRIVATE DESCRIPTION',category:'furniture',weightKg:0,isFlyTipped:true,
  location:{precision:'exact',latitude:51,longitude:0,address:'PRIVATE ADDRESS',postcode:'SW1A 1AA'}}
const postPayload={title:'PRIVATE TITLE',description:'PRIVATE DESCRIPTION',category:'furniture',images:[],location:{latitude:51,longitude:0,postcode:'SW1A 1AA'}}

test('found post uses confirmed data, real zero and coarse AI metadata; keeps HTTP payload free of analytics context',async()=>{
  const f=fixture(),api=f.load('src/features/found-items/api/foundItemsApi.ts');f.respond({item:posted})
  const result=await api.createFoundItem(postPayload,undefined,{aiSuggestedCategory:'furniture'})
  assert.equal(result.id,id)
  assert.deepEqual(f.events,[{name:'found_item_posted',properties:{category:'furniture',weight_kg:0,is_fly_tipped:true,postcode_district:'SW1A',ai_suggested_category:'furniture',ai_category_kept:true}}])
  assert.doesNotMatch(JSON.stringify(f.events),/PRIVATE|SW1A 1AA|latitude|longitude/)
  assert.equal('analytics' in f.requests[0][1].body,false)
  f.respond({item:{...posted,weightKg:null}});await api.createFoundItem(postPayload)
  assert.equal(f.events.at(-1).properties.weight_kg,null);assert.equal(f.events.at(-1).properties.ai_category_kept,null)
})

test('malformed post/claim responses and rejected API requests never emit success',async()=>{
  const f=fixture(),api=f.load('src/features/found-items/api/foundItemsApi.ts');f.respond({})
  await assert.rejects(api.createFoundItem(postPayload));await assert.rejects(api.claimFoundItem(id))
  f.fail();await assert.rejects(api.createFoundItem(postPayload));await assert.rejects(api.claimFoundItem(id))
  assert.deepEqual(f.events,[])
})

test('claim event contains only confirmed item UUID and a boolean, never the message',async()=>{
  const f=fixture(),api=f.load('src/features/found-items/api/foundItemsApi.ts')
  f.respond({claim:{id,foundItemId:id,claimerId:id,claimerName:'PRIVATE PERSON',message:'PRIVATE MESSAGE',status:'pending'}})
  await api.claimFoundItem(id,undefined,'PRIVATE MESSAGE')
  assert.deepEqual(f.events,[{name:'found_item_claimed',properties:{item_id:id,has_message:true}}])
})

test('listing request and approval emit only after successful mutations and keep void return contracts',async()=>{
  const f=fixture(),items=f.load('src/features/items/api/itemsApi.ts'),listings=f.load('src/features/listings/api/listingsApi.ts')
  f.fail();await assert.rejects(items.createItemClaim(id));await assert.rejects(listings.approveDonorListingClaim(id));assert.deepEqual(f.events,[])
  f.respond(null);assert.equal(await items.createItemClaim(id),undefined);assert.equal(await listings.approveDonorListingClaim(id),undefined)
  assert.deepEqual(f.events.map(e=>e.name),['listing_claim_requested','listing_claim_approved'])
})

for(const viaShop of [false,true])test(`manual collection requires first-completion outcome (shop=${viaShop})`,async()=>{
  const f=fixture(),api=f.load('src/features/items/api/itemsApi.ts')
  for(const data of [{status:'complete'},{status:'complete',scan_result:'already_completed'},{status:'complete',scan_result:'unknown'}]) {
    f.respond(data);assert.equal(await api.collectItem(id,viaShop?id:undefined),undefined)
  }
  assert.deepEqual(f.events,[])
  f.respond({status:'complete',scan_result:'completed'});assert.equal(await api.collectItem(id,viaShop?id:undefined),undefined)
  assert.deepEqual(f.events,[{name:'item_rescued',properties:{item_id:id,source:'listing',category:null,weight_kg:null,via_shop:viaShop}}])
  f.respond({status:'approved',scan_result:'completed'});await assert.rejects(api.collectItem(id));assert.equal(f.events.length,1)
})

test('partner shop creation drops address/name/full postcode and does not count edits or malformed success',async()=>{
  const f=fixture(),api=f.load('src/features/partner/api/partnerApi.ts'),payload={name:'PRIVATE SHOP',addressLine:'PRIVATE ADDRESS',postcode:'SW1A 1AA'}
  f.respond({});await assert.rejects(api.createPartnerShop(payload));assert.deepEqual(f.events,[])
  f.respond({id,...payload});await api.createPartnerShop(payload);await api.updatePartnerShop(id,payload)
  assert.deepEqual(f.events,[{name:'partner_shop_created',properties:{postcode_district:'SW1A'}}])
})

test('partner pickup counts rescue exactly on confirmed first completion and preserves repeated result',async()=>{
  const f=fixture(),api=f.load('src/features/partner/api/partnerApi.ts')
  for(const data of [{status:'complete',scan_result:'already_completed'},{scan_result:'completed'},{status:'approved',scan_result:'completed'}]) {
    f.respond(data);const result=await api.completePartnerPickup(id,id);assert.equal(result.scanResult,data.scan_result)
  }
  assert.deepEqual(f.events,[])
  f.respond({status:'complete',scan_result:'completed'});await api.completePartnerPickup(id,id)
  assert.deepEqual(f.events.map(e=>e.name),['partner_pickup_completed','item_rescued'])
  assert.equal(f.events[1].properties.via_shop,true);assert.equal(f.events[1].properties.weight_kg,null)
  f.fail();await assert.rejects(api.completePartnerPickup(id,id));assert.equal(f.events.length,2)
})

test('ambiguous repeat-success status, cancellation and dropoff do not invent transition events',async()=>{
  const f=fixture(),found=f.load('src/features/found-items/api/foundItemsApi.ts'),partner=f.load('src/features/partner/api/partnerApi.ts')
  f.respond({item:{...posted,status:'picked_up'}});await found.updateFoundItemStatus(id,'picked_up')
  f.respond(null);await found.cancelFoundItemClaim(id)
  f.respond({scan_result:'accepted'});await partner.confirmPartnerDropoff(id,id)
  assert.deepEqual(f.events,[])
})


test('Spot analysis records safe success/error outcomes; disabled and listing classifiers do not count Spot use',async()=>{
  const f=fixture(),api=f.load('src/shared/lib/vision/visionClassifier.ts')
  f.respond({success:true,data:{item_type:'PRIVATE MODEL TEXT',suggested_category:'furniture'}})
  assert.equal((await api.classifyImageWithWorker({})).category,'furniture')
  assert.equal(f.events[0].name,'spot_photo_analysed');assert.equal(f.events[0].properties.outcome,'success')
  assert.equal(f.events[0].properties.ai_category,'furniture');assert.ok(f.events[0].properties.duration_ms>=0)
  assert.doesNotMatch(JSON.stringify(f.events),/PRIVATE|base64|image/)
  await api.classifyImageWithWorker({},'listing');assert.equal(f.events.length,1)
  f.respond({success:false});assert.equal(await api.classifyImageWithWorker({}),null)
  assert.equal(f.events.at(-1).properties.outcome,'error');assert.equal(f.events.at(-1).properties.ai_category,null)
  f.fail();await assert.rejects(api.classifyImageWithWorker({}));assert.equal(f.events.length,3)
  const disabled=fixture({visionEnabled:false});assert.equal(await disabled.load('src/shared/lib/vision/visionClassifier.ts').classifyImageWithWorker({}),null)
  assert.deepEqual(disabled.requests,[]);assert.deepEqual(disabled.events,[])
  const badImage=fixture({decodeFails:true});await assert.rejects(badImage.load('src/shared/lib/vision/visionClassifier.ts').classifyImageWithWorker({}))
  assert.equal(badImage.events[0].properties.outcome,'error');assert.deepEqual(badImage.requests,[])
})


test('Google API preserves only a literal backend new-user boolean; missing/malformed flags cannot count signup',async()=>{
  const f=fixture(),api=f.load('src/features/auth/api/authApi.ts')
  for(const value of [true,false,undefined,null,'true',1,{}]) {
    f.respond({user:{id,email:'synthetic@example.test'},tokens:{accessToken:'synthetic-access'},is_new_user:value})
    const result=await api.loginWithGoogle('synthetic-id-token')
    assert.equal(result.isNewUser,typeof value==='boolean'?value:undefined)
  }
})


test('explicit first-transition metadata unlocks status/rescue, cancellation and accepted dropoff only',async()=>{
  const f=fixture(),found=f.load('src/features/found-items/api/foundItemsApi.ts'),partner=f.load('src/features/partner/api/partnerApi.ts')
  for(const transitioned of [false,undefined,'true']) {
    f.respond({item:{...posted,status:'picked_up'},transitioned});await found.updateFoundItemStatus(id,'picked_up')
    f.respond({transitioned});await found.cancelFoundItemClaim(id)
    f.respond({scan_result:'accepted',transitioned});await partner.confirmPartnerDropoff(id,id)
  }
  assert.deepEqual(f.events,[])
  f.respond({item:{...posted,status:'picked_up'},transitioned:true});await found.updateFoundItemStatus(id,'picked_up')
  f.respond({transitioned:true});assert.equal(await found.cancelFoundItemClaim(id),undefined)
  f.respond({scan_result:'accepted',transitioned:true});await partner.confirmPartnerDropoff(id,id)
  assert.deepEqual(f.events.map(e=>e.name),['found_item_status_changed','item_rescued','found_item_claim_cancelled','partner_dropoff_confirmed'])
  assert.equal(f.events[1].properties.weight_kg,0);assert.equal(f.events[1].properties.source,'found_item')
  assert.equal(f.events[2].properties.has_message,null)
  f.respond({scan_result:'rejected',transitioned:true});await partner.confirmPartnerDropoff(id,id)
  assert.equal(f.events.length,4)
})


test('completion measurements use confirmed category/weight, preserve zero and keep invalid weights unknown',async()=>{
  const f=fixture(),items=f.load('src/features/items/api/itemsApi.ts'),partner=f.load('src/features/partner/api/partnerApi.ts')
  for(const weight of [0,2.5,null,-1,'2.5']) {
    f.respond({status:'complete',scan_result:'completed',category:'Furniture',weight_kg:weight})
    await items.collectItem(id);await partner.completePartnerPickup(id,id)
    const rescues=f.events.filter(e=>e.name==='item_rescued').slice(-2)
    for(const event of rescues){assert.equal(event.properties.category,'furniture');assert.equal(event.properties.weight_kg,typeof weight==='number'&&weight>=0?weight:null)}
  }
})


// Real API client over a stubbed fetch, so the HTTP status/body shape is what the
// backend actually sends (a 204 carries no body; 200 carries the response envelope).
function transportFixture() {
  const events=[],replies=[]
  const load=createLoader({
    '@/shared/lib/config/env':{env:{apiBaseUrl:'http://api.invalid',enableSmartSpot:false}},
    '@/shared/lib/auth/session':{captureStoredSession:()=>null,getStoredAccessTokenExpiresAt:()=>null,isSameSessionIdentity:()=>true,SessionChangedError:class extends Error{}},
    '@/shared/lib/analytics/posthogAnalytics':{beginInvestorAction:()=> (name,input)=>{
      const safe=load('src/shared/lib/analytics/investorEvents.ts').sanitizeInvestorEvent(name,input)
      if(safe)events.push(copy(safe))
    }},
  }, {fetch:async()=>replies.shift(),AbortController,setTimeout,clearTimeout,Date})
  const reply=(status,body)=>replies.push(new Response(body===undefined?null:JSON.stringify(body),{status,headers:body===undefined?{}:{'Content-Type':'application/json'}}))
  return {load,events,reply}
}

test('claim cancellation counts only a 200 body that says this request cancelled the claim',async()=>{
  const f=transportFixture(),found=f.load('src/features/found-items/api/foundItemsApi.ts')
  f.reply(204);assert.equal(await found.cancelFoundItemClaim(id),undefined)
  assert.deepEqual(f.events,[],'204 has no body, so no transition can be confirmed')
  f.reply(200,{status:'success',message:'OK',data:{transitioned:true}});await found.cancelFoundItemClaim(id)
  assert.deepEqual(f.events,[{name:'found_item_claim_cancelled',properties:{item_id:id,has_message:null}}])
  f.reply(200,{status:'success',message:'OK',data:{transitioned:false}});await found.cancelFoundItemClaim(id)
  assert.equal(f.events.length,1,'a repeat cancel is not a second cancellation')
})

test('email verification reports activation only for a literal backend true',async()=>{
  const f=transportFixture(),auth=f.load('src/features/auth/api/authApi.ts')
  for(const activated of [true,false,undefined,null,'true',1]) {
    f.reply(200,{status:'success',message:'Email verified. Sign in to continue.',data:{verified:true,...(activated===undefined?{}:{activated})}})
    assert.deepEqual({...await auth.verifyEmailToken('synthetic-token')},{activated:activated===true},String(activated))
  }
  f.reply(200,{status:'success',message:'OK',data:{activated:true}})
  await assert.rejects(auth.verifyEmailToken('synthetic-token'),/could not be confirmed/)
})

test('handoff v2 completion emits item_rescued once per confirmed qr or code completion',async()=>{
  const f=fixture(),handoff=f.load('src/features/handoff/api/handoffApi.ts')
  f.fail();await assert.rejects(handoff.completeHandoff({token:'tok-fail'}))
  f.respond({status:'completed',item_id:'bad-status',claim_id:id,completed_at:'2026-12-09T15:14:43.752Z',method:'manual'})
  await assert.rejects(handoff.completeHandoff({itemId:id,code:'ABC123'}))
  assert.deepEqual(f.events,[])

  f.respond({status:'completed',item_id:id,claim_id:id,completed_at:'2026-12-09T15:14:43.752Z',method:'qr'})
  const [qrFirst,qrSecond]=await Promise.all([
    handoff.completeHandoff({token:'tok-qr-ok'}),
    handoff.completeHandoff({token:'tok-qr-ok'}),
  ])
  assert.equal(qrFirst.method,'qr')
  assert.equal(qrSecond.method,'qr')

  f.respond({status:'completed',item_id:id,claim_id:id,completed_at:'2026-12-09T15:16:30.620Z',method:'code'})
  const codeDone=await handoff.completeHandoff({itemId:id,code:'WKTG5E'})
  assert.equal(codeDone.method,'code')

  assert.deepEqual(f.events,[
    {name:'item_rescued',properties:{item_id:id,source:'listing',category:null,weight_kg:null,via_shop:false}},
    {name:'item_rescued',properties:{item_id:id,source:'listing',category:null,weight_kg:null,via_shop:false}},
  ])
})

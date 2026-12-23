// Run after build.py, in isolated browser storage. Fixtures are read-only.
const assert=require('node:assert/strict')
const {chromium}=require('playwright')
const {resolve,join}=require('node:path')
const {pathToFileURL}=require('node:url')
const fs=require('node:fs')
const root=resolve(__dirname,'../..')
const fixture=(kind,end)=>{
 const dir=join(root,'图片',kind+'图片')
 return join(dir,fs.readdirSync(dir).find(n=>n.endsWith(end)))
}
async function test(){
 const browser=await chromium.launch({channel:'chrome'})
 try{
  const p=await browser.newPage({viewport:{width:1360,height:870}})
  const errors=[];p.on('pageerror',e=>{console.error(e);errors.push(e.message)})
  await p.goto(pathToFileURL(join(root,'织间-详情页工作台.html')).href)
  await p.waitForSelector('.cover')
  const synthetic=await p.evaluate(()=>{
   const results=[]
   // Use paths independent of the editor, on light, dark and tinted paper.
   for(const [scale,background] of [[1,'#FAFAFA'],[.5,'#162439'],[2,'#cfdcc1']]){
    const el=canvas(600*scale,1700*scale),c=el.getContext('2d')
    c.scale(scale,scale);c.fillStyle=background;c.fillRect(0,0,600,1700)
    const boxes=[[60,42,480,480,'circle'],[34,595,220,320,'arch'],[308,600,250,300,'round'],[30,980,540,270,'ellipse'],[70,1350,460,300,'rect']]
    for(const [x,y,w,h,kind] of boxes){
     c.save();c.beginPath()
     if(kind==='ellipse'||kind==='circle')c.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2)
     else c.roundRect(x,y,w,h,kind==='arch'?[110,110,0,0]:kind==='round'?35:0)
     c.clip();c.fillStyle='#b54161';c.fillRect(x,y,w,h)
     c.fillStyle='#97485c'
     for(let k=0;k<w;k+=7)c.fillRect(x+k,y+5,2,h-10)
     c.restore()
    }
    const found=analyze(el)
    results.push([scale,found.map(r=>[r.shape,r.x,r.y,r.w,r.h,r.rad])])
    const clear=canvas(20,20)
    images.set('clear',clear);images.set('synthetic',el)
    const d=makeDoc('test',el.width,el.height,'#fff',found,[],'synthetic')
    for(const r of found)Object.assign(r,{pic:'clear',shape:'rect',w:14,h:14})
    const pix=renderArea(d,0,0,d.w,d.h).getContext('2d').getImageData(0,0,d.w,d.h).data
    let old=0
    for(let i=0;i<pix.length;i+=4)if(pix[i]-pix[i+1]>25)old++
    results.at(-1).push(old)
   }
   return results
  })
  console.log(JSON.stringify(synthetic))
  const variations=await p.evaluate(()=>{
   const list=[]
   for(const mode of ['touch','noise','dark','light','soft','band','gradient','pair','rotated']){
    const im=canvas(640,1240),c=im.getContext('2d')
    const bg=c.createLinearGradient(0,0,640,0)
    bg.addColorStop(0,'#b1a0b3');bg.addColorStop(1,'#ecdec1')
    c.fillStyle=mode==='dark'?'#16142e':mode==='gradient'?bg:'#eee8e5';c.fillRect(0,0,640,1240)
    if(mode==='noise'){let data=c.getImageData(0,0,640,1240);let n=33;for(let i=0;i<data.data.length;i+=4){let v=((n=Math.imul(n,1664525)+1013904223|0)>>>24)/7-18;for(let j=0;j<3;j++)data.data[i+j]+=v}c.putImageData(data,0,0)}
    const draw=(x,y,w,h,shape)=>{
    c.save();c.beginPath()
    if(shape==='circle')c.ellipse(x+w/2,y+h/2,w/2,h/2,mode==='rotated'?0.23:0,0,2*Math.PI)
    else c.roundRect(x,y,w,h,shape==='arch'?[w/2,w/2,0,0]:30)
    c.clip();c.fillStyle=mode==='soft'?'#ddddd5':'#af6750';c.fillRect(0,0,640,1240)
    if(mode!=='light'){c.fillStyle=mode==='soft'?'#dfd8d0':'#77331a';for(let i=0;i<640;i+=8)c.fillRect(i,y,3,h)}
    c.restore()}
    if(mode==='touch'){draw(0,0,640,640,'circle');draw(0,715,640,500,'arch')}
    else if(mode==='pair'){draw(18,30,270,270,'circle');draw(322,30,270,270,'circle');draw(65,460,530,650,'arch')}
    else if(mode==='band'){draw(50,25,540,540,'circle');c.fillStyle='#aa342a';c.fillRect(0,570,640,200);draw(150,815,340,340,'circle')}
    else{draw(50,25,540,420,'circle');draw(65,540,510,640,'arch')}
    list.push([mode,analyze(im).map(r=>r.shape)])
   }
   return Object.fromEntries(list)
  })
  console.log('Additional layouts',variations)
  for(const mode of ['noise','dark','light','soft','gradient'])assert.deepEqual(variations[mode],['ellipse','arch'])
  assert.deepEqual(variations.touch,['circle','arch'])
  assert.deepEqual(variations.band,['circle','circle'])
  assert.deepEqual(variations.pair,['circle','circle','arch'])
  assert.deepEqual(variations.rotated,['contour','arch'])
  const click=id=>p.locator('#'+id).click()
  const upload=async(id,file)=>{
   const chooser=p.waitForEvent('filechooser')
   await click(id);await (await chooser).setFiles(file)
  }
  await click('upload');await p.uncheck('#doOCR')
  await upload('pick',fixture('模板','197_100.jpg'))
  await click('parse');await p.waitForSelector('#studio')
  console.log(await p.evaluate(()=>doc.slots.map(r=>[r.shape,r.x,r.y,r.w,r.h,r.rad])))
  const result=await p.evaluate(()=>{
   const fresh=doc.slots.map(frameOf)
   const legacy={...doc,slots:photographBoxes(images.get(doc.bg)).filter(r=>r.photo||r.w*r.h>doc.w*doc.w*.1)}
   legacy.slots[0].x=1
   prepareFrames(legacy,false)
   const slot=legacy.slots[1],clear=canvas(80,80)
   images.set('transparent',clear)
   Object.assign(slot,{pic:'transparent',w:100,h:100,shape:'rect'})
   const source=slot.sourceFrame
   const render=(y,h)=>renderArea(legacy,0,y,doc.w,h)
   const y=source.y-5,h=source.h+10
   const pixels=render(y,h).getContext('2d').getImageData(0,0,doc.w,h).data
   let dark=0
   for(let v=0;v<h;v++)for(let u=0;u<doc.w;u++){
    const i=(v*doc.w+u)*4
    if(Math.hypot(u+.5-source.x-source.w/2,v+y+.5-source.y-source.h/2)<source.w/2+1&&pixels[i]<234)dark++
   }
   return {fresh,legacy:source,manual:legacy.slots[0].x,dark}
  })
  console.log('Residual dark pixels',result.dark)
  await click('finish');await p.waitForSelector('#batch')
  await p.locator('#list .layer').nth(1).click()
  await upload('replace',fixture('商品','198_100.jpg'));await p.waitForSelector('#shape')
  const value=()=>p.evaluate(()=>[selected.shape,selected.w,selected.h,selected.z])
  const initial=await value();console.log('Replaced',initial)
  const grip=p.locator('#marks .selected [data-handle="11"]')
  await grip.scrollIntoViewIfNeeded()
  const pos=await grip.boundingBox()
  await p.mouse.move(pos.x+6,pos.y+6);await p.mouse.down()
  await p.mouse.move(pos.x-80,pos.y-80,{steps:3});await p.mouse.up()
  const resized=await value()
  assert.ok(resized[1]<initial[1]&&resized[1]===resized[2]&&resized[3]===initial[3])
  await click('resetFrame')
  await p.selectOption('#shape','rect')
  await p.locator('#frameSize').press('Home')
  await p.locator('#dimw').fill('390');await p.locator('#dimw').press('Enter')
  console.log('Adjusted',await value())
  await p.locator('#z').press('Home')
  const adjusted=await value()
  await click('undo');assert.deepEqual(await value(),['rect',390,390,initial[3]])
  await click('redo');assert.deepEqual(await value(),adjusted)
  await click('save');await p.waitForSelector('#modal',{state:'hidden'})
  const saved=await p.evaluate(async()=>{
   const id=doc.id
   await openDoc(id,false)
   selectLayer(doc.slots[1])
   return [selected.shape,selected.w,selected.h,selected.z]
  })
  assert.deepEqual(saved,['rect',390,390,10])
  const bytes=await p.evaluate(async()=>{
   const pdf=await exportPDF(doc,pageCuts(doc),()=>{})
   return pdf.size
  })
  console.log('Resized frame PDF bytes',bytes);assert.ok(bytes>100000)
  await click('resetFrame');assert.deepEqual(await value(),['circle',753,753,10])
  await click('restore');assert.equal(await p.evaluate(()=>!!selected.pic),false)
  assert.equal(result.dark,0);assert.equal(result.manual,1)
  assert.deepEqual(result.legacy,result.fresh[1])
  assert.deepEqual(result.fresh.map(r=>r.shape),['rect','circle','rect','arch','rect','rect','round','rect','arch','ellipse','round','rect','rect','rect'])
  for(const [scale,boxes,old] of synthetic){
   assert.deepEqual(boxes.map(b=>b[0]),['circle','arch','round','ellipse','rect'])
   assert.equal(old,0)
  }
  assert.deepEqual(errors,[])
  console.log('Frame tests passed')
 }finally{await browser.close()}
}
test().catch(e=>{console.error(e);process.exitCode=1})

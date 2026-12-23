// Run after build.py with Node, Playwright and Chrome. Isolated temporary browser storage only.
const assert=require('node:assert/strict')
const fs=require('node:fs')
const path=require('node:path')
const {pathToFileURL}=require('node:url')
const {chromium}=require('playwright')
const root=path.resolve(__dirname,'../..')
const entry=path.join(root,'织间-详情页工作台.html')
const fixture=(kind,pattern)=>{
 const dir=path.join(root,'图片',kind+'图片')
 return path.join(dir,fs.readdirSync(dir).find(name=>pattern.test(name)))
}
const item=path.join(root,'织间工作台','assets','dusk.jpg')
const template=fixture('模板',/431_6\.jpg$/)
async function check(browser,folder){
 const p=await browser.newPage({viewport:{width:1360,height:820}})
 const errors=[]
 p.on('pageerror',e=>errors.push(e.message))
 p.setDefaultTimeout(16000)
 const click=s=>p.locator('#'+s).click()
 const ready=()=>p.waitForSelector('#modal',{state:'hidden'})
 const file=async(id,f)=>{
  const chooser=p.waitForEvent('filechooser')
  await click(id);await (await chooser).setFiles(f)
 }
 const crop=()=>p.evaluate(()=>[selected.z,selected.dx,selected.dy])
 if(folder){
  await p.route('http://localhost/',route=>route.fulfill({path:entry,contentType:'text/html'}))
  await p.addInitScript(()=>{window.showDirectoryPicker=()=>navigator.storage.getDirectory()})
  await p.goto('http://localhost/')
  await click('chooseHome');await click('cancel');await ready()
 }else await p.goto(pathToFileURL(entry).href)
 await click('upload');await p.uncheck('#doOCR');await file('pick',template);await click('parse')
 await p.waitForSelector('#studio');await click('finish');await p.waitForSelector('#batch')
 await file('replace',item);await p.waitForSelector('#checkLook')
 assert.deepEqual(await crop(),[150,0,31])
 assert.equal(await p.isChecked('#linked'),true)
 await click('checkLook')
 assert.equal(await p.locator('.lookPair canvas').count(),2)
 await click('close')
 const changes=await p.evaluate(()=>{
  const r=selected
  const original={...doc,linked:false,slots:[{...r,harmony:null}]}
  const pixels=d=>renderArea(d,0,0,d.w,d.h).getContext('2d').getImageData(0,0,d.w,d.h).data
  const a=pixels(original),b=pixels(doc)
  let color=0,peak=0,changed=0
  for(let y=r.y+100;y<r.y+r.h-100;y++)for(let x=r.x+10;x<r.x+r.w-10;x++){
   const i=4*(y*doc.w+x),delta=b[i]-a[i]
   if(delta)changed++
   color=Math.max(color,Math.abs(delta-b[i+1]+a[i+1]),Math.abs(delta-b[i+2]+a[i+2]))
   peak=Math.max(peak,Math.abs(delta))
  }
  return {color,peak,changed,paper:a[2]!==b[2]}
 })
 console.log('Core photo RGB shift, changed pixels, paper',changes)
 assert.ok(changes.color<=1);assert.ok(changes.peak<=9&&changes.changed>1000&&changes.paper)
 await click('reset');assert.deepEqual(await crop(),[100,50,50])
 await click('smartCrop');assert.deepEqual(await crop(),[150,0,31])
 await click('linked');assert.equal(await p.isChecked('#linked'),false)
 await click('undo');assert.equal(await p.isChecked('#linked'),true)
 await click('redo');assert.equal(await p.isChecked('#linked'),false)
 await click('linked');await click('restore')
 assert.equal(await p.evaluate(()=>dirty()),false)
 await click('undo')
 await p.locator('#light').press('Home')
 assert.equal(await p.inputValue('#light'),'0')
 await p.locator('#edge').press('End')
 await click('save');await ready()
 const id=await p.evaluate(()=>doc.id)
 await click('back')
 await p.evaluate(id=>openDoc(id,false),id)
 assert.deepEqual(await crop(),[150,0,31])
 assert.deepEqual(await p.evaluate(()=>[doc.linked,selected.harmony,dirty()]),[true,{light:0,edge:100},false])
 await click('recommendLook')
 assert.equal(await p.inputValue('#light'),'50')
 await click('preview');await p.waitForSelector('#previewBody canvas');await click('close')
 await click('finish')
 const download=folder?null:p.waitForEvent('download')
 await click('export')
 if(download){
  const f=await (await download).path()
  assert.equal(fs.readFileSync(f).subarray(0,4).toString(),'%PDF')
 }
 await ready()
 assert.match(await p.textContent('#toast'),/PDF|导出文件/)
 await click('back');await click('discard')
 await p.click('.cover[aria-label="暖冬磨毛四件套"]')
 await click('batch');await file('pickBatch',item);await p.check('#repeat');await click('apply')
 await p.waitForSelector('#checkLook')
 assert.equal(await p.evaluate(()=>doc.slots.filter(r=>r.pic&&r.harmony.light===50).length),15)
 const seam=await p.evaluate(()=>{
  const y=selected.y
  function jump(d){
   const a=renderArea(d,0,y-1,d.w,2).getContext('2d').getImageData(0,0,d.w,2).data
   let sum=0
   for(let j=0;j<d.w*4;j+=4)sum+=Math.abs(tone(a,j)-tone(a,j+d.w*4))
   return sum/d.w
  }
  return [jump(doc),jump({...doc,slots:[{...selected,harmony:{light:50,edge:0}}]})]
 })
 console.log('Hero boundary, enabled and disabled',seam)
 assert.ok(seam[0]<4&&seam[1]>seam[0]*2)
 await p.locator('#light').press('Home');await click('spreadLook')
 assert.ok(await p.evaluate(()=>doc.slots.every(s=>s.harmony.light===0&&s.z===s.suggested[0])))
 await click('undo')
 const result=await p.evaluate(async()=>{
  const d=makeDoc('接缝',400,600,'#ffffff',[create('上',0,0,400,300),create('下',0,300,400,300)])
  d.slots.forEach((s,i)=>Object.assign(s,{base:'blue',pic:i?'blue':'dusk',harmony:{...harmony.defaults}}))
  const pix=(y,h)=>renderArea(d,0,y,400,h).getContext('2d').getImageData(0,0,400,h).data
  const whole=pix(0,600),a=pix(0,300),b=pix(300,300)
  let jump=0
  for(let i=0;i<1600;i+=4)jump+=Math.abs(tone(a,a.length-1600+i)-tone(b,i))/400
  const pdf=await exportPDF(doc,pageCuts(doc),()=>{})
  return [jump,whole.every((v,i)=>v===(i<a.length?a[i]:b[i-a.length])),pdf.size]
 })
 console.log('Touching photos, strip equality, paginated PDF bytes',result)
 assert.ok(result[0]<4&&result[1]&&result[2]>100000)
 assert.deepEqual(errors,[])
 await p.context().close()
 console.log(folder?'Folder passed':'Browser passed')
}
;(async()=>{
 const browser=await chromium.launch({channel:'chrome'})
 try{await check(browser,false);await check(browser,true)}
 finally{await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1})

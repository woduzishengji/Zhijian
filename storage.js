// The browser stores a directory handle and the legacy data until the user cleans it up.
// Folder projects are small layout files with content-addressed, shared original images.
const library=(()=>{
 const structure={template:'模板库',work:'我的作品',assets:'图片素材',exports:'导出文件',backups:'数据备份'}
 const marker='织间.json',format='zhijian-folder-1',backupTag='ZHIJIAN-BACKUP-1\n'
 const imageName=/^zj-[a-f0-9]{64}\.(jpg|png|webp)$/
 const safeID=id=>typeof id==='string'&&/^[a-z0-9_-]{1,100}$/.test(id)&&!/^preset\d+$/.test(id)&&!['constructor','prototype','__proto__'].includes(id)
 const dataImg=/^data:image\/(jpeg|png|webp);base64,/
 const size=n=>n<1024?n+' B':n<1048576?(n/1024).toFixed(1)+' KB':n<1073741824?(n/1048576).toFixed(1)+' MB':(n/1073741824).toFixed(2)+' GB'
 const countText=a=>a.filter(x=>x.kind==='template').length+' 个模板 · '+a.filter(x=>x.kind==='work').length+' 个作品'
 const utf8=new TextEncoder()
 const hash=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('')
 const locked=fn=>navigator.locks?navigator.locks.request('zhijian-library-write-v1',fn):fn()
 const pref=k=>transaction(['preferences'],s=>s('preferences').get(k))
 const setPref=(k,v)=>transaction(['preferences'],s=>s('preferences').put(v,k),'readwrite')
 const browserKeys=()=>db?transaction(['docs'],s=>s('docs').getAllKeys()):Promise.resolve([])
 const browserList=()=>db?transaction(['catalog'],s=>s('catalog').getAll()):Promise.resolve([])
 const browserDoc=id=>transaction(['docs'],s=>s('docs').get(id))
 const browserLikes=async()=>db?(await pref('liked')||[]):[]
 let active=null,remembered=null,problem='',badFiles=[]
 const canPick=()=>typeof window.showDirectoryPicker==='function'
 const warn=(v,msg='数据文件格式异常，已停止操作。')=>{if(!v)throw Error(msg)}
 const progress=s=>{if($('progress'))$('progress').textContent=s}
 const done=()=>{busy=false;closeDialog()}
 const missing=e=>e.name==='NotFoundError'
 function validate(d,onDisk=false){
  warn(d&&safeID(d.id)&&!d.builtin&&['work','template'].includes(d.kind)&&typeof d.name==='string'&&Array.isArray(d.slots)&&Array.isArray(d.texts)&&d.assets&&typeof d.assets==='object')
  warn(Number.isInteger(d.w)&&Number.isInteger(d.h)&&d.w>0&&d.h>0&&d.w<=12000&&d.w*d.h<=96000000&&Number.isFinite(d.date))
  warn(typeof d.thumb==='string'&&dataImg.test(d.thumb))
  const numeric=(o,fields)=>fields.every(k=>o[k]===undefined||Number.isFinite(o[k]))
  for(const r of d.slots){
   warn(r&&typeof r.name==='string'&&numeric(r,['x','y','w','h','z','dx','dy','rad'])&&r.w>0&&r.h>0)
   for(const f of [r,r.sourceFrame,r.homeFrame])if(f){
    if(f!==r)warn(['x','y','w','h'].every(k=>Number.isFinite(f[k]))&&f.w>0&&f.h>0&&numeric(f,['rad']))
    if(f.outline||f.shape==='contour')warn(Array.isArray(f.outline)&&f.outline.length>=3&&f.outline.length<=180&&f.outline.every(p=>Array.isArray(p)&&p.length===2&&p.every(n=>Number.isFinite(n)&&n>=0&&n<=10000)))
   }
  }
  for(const t of d.texts)warn(t&&typeof t.t==='string'&&numeric(t,['x','y','size','tracking','leading','maxW','confidence'])&&/^#[a-f0-9]{6}$/i.test(t.ink)&&Object.hasOwn(fonts,t.font))
  for(const m of d.erasures||[])warn(m&&numeric(m,['x','y','w','h','pad'])&&m.w>0&&m.h>0&&m.w*m.h<=96000000&&(!m.flat||/^#[a-f0-9]{6}$/i.test(m.flat)))
  for(let [k,v] of Object.entries(d.assets))warn(safeID(k)&&!Object.hasOwn(bundled,k)&&typeof v==='string'&&(onDisk?imageName.test(v):dataImg.test(v)))
  for(const k of [d.bg,...d.slots.flatMap(r=>[r.base,r.pic])])if(k)warn(Object.hasOwn(bundled,k)||Object.hasOwn(d.assets,k),'项目缺少引用的图片。')
  return d
 }
 async function existing(dir,name){
  try{return await dir.getFileHandle(name)}catch(e){if(missing(e))return null;throw e}
 }
 async function writeFile(dir,name,body){
  const handle=await dir.getFileHandle(name,{create:true}),out=await handle.createWritable()
  try{await out.write(body);await out.close()}catch(e){await out.abort().catch(()=>{});throw e}
  return handle
 }
 async function uniqueFile(dir,name,ext){
  let stem=name.replace(/[<>:"/\\|?*\x00-\x1f]/g,'_').replace(/[. ]+$/,'').slice(0,100)||'织间'
  if(/^(con|prn|aux|nul|com\d|lpt\d)$/i.test(stem))stem='_'+stem
  for(let n=0;;n++){let file=stem+(n?' ('+n+')':'')+ext;if(!await existing(dir,file))return file}
 }
 async function loadMeta(root){
  let h=await existing(root,marker)
  if(!h)return null
  const meta=JSON.parse(await (await h.getFile()).text())
  warn(meta.format===format&&Array.isArray(meta.liked)&&meta.liked.every(id=>safeID(id)||/^preset\d+$/.test(id)),'此文件夹的织间版本不兼容或索引已损坏。')
  return meta
 }
 async function folder(picked,create){
  let root=picked,meta=await loadMeta(root)
  if(!meta&&create&&root.name!=='织间数据'){
   root=await picked.getDirectoryHandle('织间数据',{create:true})
   meta=await loadMeta(root)
  }
  if(!meta){
   warn(create,'找不到织间数据目录，请重新选择存储文件夹。')
   for await(let entry of root.values())throw Error('「织间数据」已包含其他文件。请选择一个空文件夹，以免改动已有内容。')
   meta={format,liked:[],label:picked.name===root.name?root.name:picked.name+' / '+root.name}
   await writeFile(root,marker,JSON.stringify(meta))
  }
  const loc={root,label:meta.label||root.name}
  for(const [key,name] of Object.entries(structure)){
   // A missing library directory can mean a disconnected or incomplete disk copy.
   // Do not silently recreate it and then treat all its images as unreferenced.
   const required=['template','work','assets'].includes(key)
   try{loc[key]=await root.getDirectoryHandle(name,{create:!meta.ready||!required})}
   catch(e){if(missing(e))throw Error('数据文件夹缺少「'+name+'」。请恢复完整的织间数据目录，再重新连接。');throw e}
  }
  if(!meta.ready)await writeFile(root,marker,JSON.stringify({...meta,ready:true}))
  return loc
 }
 async function diskLayout(h,kind){
  const f=await h.getFile(),record=JSON.parse(await f.text())
  warn(record.format===format&&record.doc.kind===kind&&h.name===record.doc.id+'.zj','项目文件名或格式与记录不符。')
  return {d:validate(record.doc,true),bytes:f.size}
 }
 async function scan(loc){
  let list=[],invalid=[],used=new Set(),totals={template:0,work:0},seen=new Set()
  for(const kind of ['template','work']){
   for await(let h of loc[kind].values()){
    if(h.kind!=='file'||!h.name.endsWith('.zj'))continue
    try{
     const {d,bytes}=await diskLayout(h,kind)
     warn(!seen.has(d.id));seen.add(d.id)
     list.push(metadata(d));totals[kind]+=bytes
     Object.values(d.assets).forEach(k=>used.add(k))
    }catch(e){
     if(e.name==='NotAllowedError')throw e
     invalid.push(h.name)
    }
   }
  }
  return {list,invalid,used,totals}
 }
 async function assetBytes(url){
  const match=dataImg.exec(url)
  warn(match,'图片编码不支持，请使用 JPG、PNG 或 WebP。')
  const b=Uint8Array.from(atob(url.slice(match[0].length)),x=>x.charCodeAt(0))
  const name='zj-'+await hash(b)+'.'+(match[1]==='jpeg'?'jpg':match[1])
  return {b,name}
 }
 async function checkedImage(h,name){
  const file=await h.getFile()
  warn('zj-'+await hash(await file.arrayBuffer())===name.split('.')[0],'图片素材损坏，请从备份恢复。')
  return file
 }
 async function expand(loc,layout){
  const assets={},cache=new Map()
  for(const [k,name] of Object.entries(layout.assets)){
   if(!cache.has(name)){
    const h=await existing(loc.assets,name)
    warn(h,'「'+layout.name+'」缺少素材 '+name+'，请核对数据文件夹。')
    const file=await checkedImage(h,name)
    const mime=name.endsWith('jpg')?'jpeg':name.split('.').pop()
    cache.set(name,await read(new Blob([file],{type:'image/'+mime})))
   }
   assets[k]=cache.get(name)
  }
  return {...layout,assets}
 }
 async function get(id,loc=active){
  if(!loc)return browserDoc(id)
  warn(safeID(id))
  for(const kind of ['template','work']){
   const h=await existing(loc[kind],id+'.zj')
   if(h)return expand(loc,(await diskLayout(h,kind)).d)
  }
 }
 async function diskSave(loc,d){
  validate(d)
  const dest=loc[d.kind],file=d.id+'.zj',prior=await existing(dest,file)
  warn(!await existing(loc[d.kind==='work'?'template':'work'],file),'相同编号已用于其他项目。')
  if(prior&&(await prior.getFile()).size)await diskLayout(prior,d.kind)
  const refs={},seen=new Set()
  for(const [k,url] of Object.entries(d.assets)){
   const {b,name}=await assetBytes(url);refs[k]=name
   if(seen.has(name))continue
   seen.add(name)
   let h=await existing(loc.assets,name)
   if(!h||!(await h.getFile()).size)h=await writeFile(loc.assets,name,b)
   await checkedImage(h,name)
  }
  // Commit metadata only after every referenced image is durable.
  const raw=JSON.stringify({format,doc:{...d,assets:refs}})
  const saved=await writeFile(dest,file,raw)
  warn(await (await saved.getFile()).text()===raw,'未能核对项目，请检查磁盘空间。')
 }
 async function put(d,loc=active){
  if(loc)return diskSave(loc,d)
  return transaction(['catalog','docs'],s=>{s('docs').put(d,d.id);s('catalog').put(metadata(d),d.id)},'readwrite')
 }
 async function setLikes(liked,loc=active){
  if(!loc)return setPref('liked',liked)
  const info=await loadMeta(loc.root);warn(info)
  await writeFile(loc.root,marker,JSON.stringify({...info,liked}))
 }
 async function remove(m){
  await locked(async()=>{
   if(active){
    const handle=await active[m.kind].getFileHandle(m.id+'.zj')
    const prior=(await diskLayout(handle,m.kind)).d
    warn(prior.id===m.id&&prior.date===m.date,'该记录已在另一窗口修改，请重新加载。')
    await active[m.kind].removeEntry(handle.name)
   }else await transaction(['docs','catalog'],s=>{s('docs').delete(m.id);s('catalog').delete(m.id)},'readwrite')
   if(favorites.has(m.id))await setLikes([...favorites].filter(id=>id!==m.id))
  })
 }
 async function values(){
  if(!active)return {list:await browserList(),liked:await browserLikes()}
  let result=await scan(active),meta=await loadMeta(active.root)
  warn(meta,'找不到织间索引，请检查当前存储文件夹。')
  badFiles=result.invalid
  return {list:result.list,liked:meta.liked}
 }
 function same(a,b){
  return !!a&&!!b&&JSON.stringify({...a,id:null})===JSON.stringify({...b,id:null})
 }
 // Re-importing the same version is idempotent. Conflicts get separate, stable IDs.
 async function destination(d,loc){
  let key=d.id
  for(let n=0;;n++){
   const old=await get(key,loc)
   if(!old||same(old,d))return {id:key,copy:!!old}
   key='copy-'+(await hash(utf8.encode(JSON.stringify(d)))).slice(0,32)+(n?'-'+n:'')
  }
 }
 async function merge(source,likes,loc){
  let added=0,skipped=0,conflicts=0
  let targetLikes=new Set(loc?(await loadMeta(loc.root)).liked:await browserLikes())
  for(const id of likes)if(/^preset\d+$/.test(id))targetLikes.add(id)
  for await(let d of source){
   validate(d)
   let {id,copy}=await destination(d,loc)
   if(!copy){
    await put({...d,id},loc)
    warn(same(await get(id,loc),d),'「'+d.name+'」未通过回读校验，请保留原数据。')
    added++
    if(id!==d.id)conflicts++
   }else skipped++
   if(likes.includes(d.id))targetLikes.add(id)
  }
  await setLikes([...targetLikes],loc)
  return '新增 '+added+' 项，跳过相同的 '+skipped+' 项'+(conflicts?'。其中 '+conflicts+' 项有不同版本，已分别保留。':'。')
 }
 async function* browserRecords(keys){
  for(let [i,id] of keys.entries()){
   progress('正在核对浏览器数据　'+(i+1)+' / '+keys.length)
   yield await browserDoc(id)
  }
 }
 async function migrate(){
  warn(active)
  const keys=await browserKeys()
  return locked(async()=>merge(browserRecords(keys),await browserLikes(),active))
 }
 async function clearVerified(){
  // Verify again immediately before removing a browser copy. Recheck inside the IDB transaction.
  let removed=0,keys=await browserKeys()
  for await(let d of browserRecords(keys)){
   const result=await destination(d,active)
   if(!result.copy)continue
   let deleted=false
   await transaction(['docs','catalog'],s=>{
    const req=s('docs').get(d.id)
    req.onsuccess=()=>{
     if(same(req.result,d)){
      s('docs').delete(d.id);s('catalog').delete(d.id);deleted=true
     }
    }
   },'readwrite')
   if(deleted)removed++
  }
  return '已清理 '+removed+' 项。保留 '+(keys.length-removed)+' 项未迁移或内容不同的记录。'
 }


 async function usage(loc){
  if(!loc){
   let totals={template:0,work:0}
   for await(let d of browserRecords(await browserKeys()))totals[d.kind]+=new Blob([JSON.stringify(d)]).size
   return {totals,unused:[],bytes:0}
  }
  let {totals,used,invalid}=await scan(loc)
  let unused=[],bytes=0
  for(const k of ['assets','exports','backups']){
   totals[k]=0
   for await(const h of loc[k].values()){
    if(h.kind!=='file')continue
    const file=await h.getFile()
    totals[k]+=file.size
    if(k==='assets'&&imageName.test(h.name)&&!used.has(h.name)){
     unused.push(h.name);bytes+=file.size
    }
   }
  }
  return {totals,unused,bytes,invalid}
 }
 async function cleanFiles(old){
  await folder(active.root,false)
  const stats=await usage(active)
  warn(!stats.invalid.length,'存在无法解析的项目，请先修复后再清理。')
  let result=0,n=0
  for(const name of old){
   if(!stats.unused.includes(name)||!imageName.test(name))continue
   const file=await checkedImage(await active.assets.getFileHandle(name),name)
   await active.assets.removeEntry(name)
   result+=file.size;n++
  }
  return '清理了 '+n+' 张无引用图片，共 '+size(result)+'。'
 }
 async function writePDF(blob,title){
  return locked(async()=>{
   const name=await uniqueFile(active.exports,title,'.pdf')
   const h=await writeFile(active.exports,name,blob)
   warn((await h.getFile()).size===blob.size,'PDF 保存不完整。')
   return name
  })
 }
 // Framed backups let folder mode stream one project at a time, with independent checksums.
 const stamp=()=>new Date().toLocaleString('sv-SE').replace(/\D/g,'')
 async function backup(){
  const loc=active
  const keys=loc?(await scan(loc)):null
  if(loc)warn(!keys.invalid.length,'部分项目无法读取，为避免遗漏，请修复后再备份。')
  const ids=loc?keys.list.map(m=>m.id):await browserKeys()
  const liked=loc?(await loadMeta(loc.root)).liked:await browserLikes()
  const name='织间备份-'+stamp()
  const parts=[]
  let stream,h,filename
  if(loc){
   filename=await uniqueFile(loc.backups,name,'.zjb')
   h=await loc.backups.getFileHandle(filename,{create:true})
   stream=await h.createWritable()
  }
  let total=0
  async function chunk(b){total+=b.byteLength;if(stream)await stream.write(b);else parts.push(b)}
  async function frame(d){
   let b=utf8.encode(JSON.stringify(d))
   await chunk(utf8.encode(String(b.length).padStart(12,'0')+await hash(b)))
   await chunk(b)
  }
  try{
   await chunk(utf8.encode(backupTag))
   await frame({liked,count:ids.length})
   for(let [i,id] of ids.entries()){
    progress('备份中　'+(i+1)+' / '+ids.length)
    await frame(validate(await get(id,loc)))
   }
   if(stream){
    await stream.close()
    warn((await h.getFile()).size===total,'备份文件大小与预期不符。')
   }else download(new Blob(parts),name+'.zjb')
   return (loc?'已保存到「数据备份」中的 '+filename:'已生成备份，请在下载列表中查看')+'，共 '+ids.length+' 项，'+size(total)+'。'
  }catch(e){if(stream)await stream.abort().catch(()=>{});throw e}
 }
 async function unpack(file){
  let offset=0
  const take=n=>{warn(n>=0&&offset+n<=file.size,'备份不完整，无法读取。');let b=file.slice(offset,offset+n);offset+=n;return b}
  async function frame(){
   let head=await take(76).text()
   warn(/^\d{12}[a-f0-9]{64}$/.test(head),'备份格式不正确。')
   const b=await take(Number(head.slice(0,12))).arrayBuffer()
   warn(await hash(b)===head.slice(12),'备份校验失败，文件可能已损坏。')
   return JSON.parse(new TextDecoder().decode(b))
  }
  warn(await take(backupTag.length).text()===backupTag,'请选择由织间生成的 .zjb 备份。')
  let {count,liked}=await frame()
  warn(Number.isSafeInteger(count)&&count>=0&&Array.isArray(liked)&&liked.every(id=>safeID(id)||/^preset\d+$/.test(id)))
  async function* entries(){
   for(let i=0;i<count;i++){
    progress('正在核对备份　'+(i+1)+' / '+count)
    yield validate(await frame())
   }
   warn(offset===file.size,'备份数据长度异常。')
  }
  return {count,liked,entries}
 }
 async function restore(file){
  const before=await unpack(file)
  for await(const item of before.entries()){ /* Validate every frame before committing anything. */ }
  const pack=await unpack(file)
  return merge(pack.entries(),pack.liked,active)
 }
 function explain(err){
  if(err.name==='NotAllowedError'||err.name==='SecurityError')return '没有获得文件夹读写权限。请重新授权，或用桌面版 Chrome、Edge 打开工作台。'
  if(err.name==='NotFoundError')return '找不到存储文件夹或其中的文件。请检查磁盘是否已连接，并重新选择原文件夹。'
  if(err.name==='QuotaExceededError')return '存储空间不足，请检查目标磁盘。'
  return err.message||'无法访问文件夹。'
 }
 function updateStatus(){
  $('storage').textContent=active?'文件夹存储':remembered?'待重新连接':db?'浏览器存储':'选择文件夹'
  $('manageStorage').title=active?active.label+' · 管理存储':'管理存储与迁移'
  $('storageNote').hidden=!!active
  $('storageTip').textContent=remembered?'上次的文件夹尚未连接，当前显示浏览器中的记录。':'当前数据保存在浏览器中。可选择其他磁盘的文件夹，并迁移已有内容。'
  $('chooseHome').textContent=remembered?'重新连接':'选择存储文件夹'
  $('storageNote').classList.toggle('warning',!!remembered)
  $('badStorage').hidden=!active||!badFiles.length
  $('badStorage').textContent=badFiles.length+' 个项目文件无法读取，已暂停素材清理。请检查文件夹或恢复备份。'
 }
 async function remember(loc){
  remembered=loc?.root||null;problem=''
  if(db)try{await setPref('dataFolder',remembered)}catch{problem='此次已切换，浏览器无法记住位置。下次请重新选择。'}
 }
 async function switchTo(loc){
  const prior=active
  active=loc
  try{await refresh()}catch(e){active=prior;throw e}
  await remember(loc);updateStatus();home(section)
 }
 function report(title,message){
  dialog(title,'<p class="resultLine">'+esc(message)+'</p>','<button id="again">存储管理</button><button id="cancel" class="primary">完成</button>')
  $('again').onclick=run(panelStorage)
 }
 async function action(title,fn){
  loading(title)
  try{
   const msg=await locked(fn)
   await refresh()
   report(title+'完成',msg)
  }catch(e){
   await refresh().catch(()=>{})
   report('操作未完成',explain(e)+' 请保留原始数据，修复后可重试。')
  }
 }
 function migrationPrompt(){
  ask('迁移浏览器数据','将此浏览器中的模板、作品和收藏复制到「'+active.label+'」。逐项校验，保留原件。不同版本分别保存。','开始迁移',startTransfer)
 }
 async function pick(reconnect=false){
  if(!canPick())return panelStorage()
  try{
   let root
   if(reconnect&&remembered){
    root=remembered
    if(await root.requestPermission({mode:'readwrite'})!=='granted')throw Error('未获得目录读写权限。请检查浏览器设置，或重新选择文件夹。')
   }else root=await window.showDirectoryPicker({id:'zhijian-home',mode:'readwrite'})
   loading('正在连接文件夹')
   const loc=await locked(()=>folder(root,!reconnect))
   await switchTo(loc)
   const saved=await browserList(),likes=await browserLikes()
   if(!reconnect&&(saved.length||likes.length)){
    dialog('文件夹已连接','<p>今后的模板、作品和图片将保存到 <b>'+esc(loc.label)+'</b>。</p><div class="box">浏览器中有 '+countText(saved)+'，收藏 '+likes.length+' 项。迁移会核对每条记录，不会删除原件。</div><p>同一版本自动跳过，不同版本分别保留。也可以稍后在「存储管理」中迁移。</p>','<button id="cancel">稍后迁移</button><button class="primary" id="migrateNow">立即迁移</button>')
    $('migrateNow').onclick=()=>startTransfer()
   }else await panelStorage()
  }catch(e){
   if(e.name==='AbortError')return
   problem=explain(e);await panelStorage()
  }
 }
 async function startTransfer(){
  loading('正在迁移')
  try{
   const msg=await migrate()
   await refresh()
   report('迁移完成',msg+' 已核对写入内容，浏览器原件仍保留。确认无误后可在存储管理中清理。')
  }catch(e){
   await refresh().catch(()=>{})
   report('迁移未完成',explain(e)+' 浏览器原件未删除，已迁移的项目可跳过重试。')
  }
 }
 async function spacePanel(){
  loading('正在统计空间')
  const {totals,unused,bytes,invalid}=await usage(active)
  const total=Object.values(totals).reduce((s,n)=>s+n,0)
  dialog('存储空间','<div class="spaceTotal">'+size(total)+'</div><p>'+(active?'当前文件夹的项目、素材、PDF 和备份文件':'按项目内容估算，实际浏览器占用可能不同')+'</p>'+
   Object.entries(totals).map(([key,n])=>'<div class="row between spaceRow"><span>'+structure[key]+'</span><b>'+size(n)+'</b></div>').join('')+
   (active?'<div class="box">'+(invalid.length?'有项目无法读取，已暂停清理。':'有 '+unused.length+' 张未引用的图片，共 '+size(bytes)+'。只检查「图片素材」内由织间命名的文件。')+'</div>':''),
   '<button id="again">返回管理</button>'+(active?'<button id="cleanAssets" class="red" '+(!unused.length||invalid.length?'disabled':'')+'>清理未用素材</button>':''))
  $('again').onclick=run(panelStorage)
  if($('cleanAssets'))$('cleanAssets').onclick=()=>ask('清理未用素材？','将再次检查并永久删除最多 '+unused.length+' 张未被模板或作品引用的图片。请先备份，导出文件不受影响。','确认清理',()=>action('素材清理',()=>cleanFiles(unused)),true)
 }
 async function panelStorage(){
  const browser=await browserList()
  const where=active?active.label:'当前浏览器'
  const reconnect=remembered&&!active
  const helper=active?'模板、作品和图片写入所选文件夹。相同图片只保存一份。':'选择其他磁盘的专用文件夹，织间会在其中建立「织间数据」。也可直接选已有的「织间数据」。'
  dialog('存储管理','<div class="storageHero"><div class="row">'+icon('folder')+'<b>'+esc(where)+'</b></div><small>'+countText(docs.filter(d=>!d.builtin))+' · 不含内置模板</small><p>'+helper+'</p></div>'+
   (problem?'<p class="storageWarn">'+esc(problem)+'</p>':'')+
   (canPick()?'<div class="row storageButtons">'+(reconnect?'<button id="connect" class="primary">重新授权</button>':'')+'<button id="pickStorage" class="'+(reconnect?'':'primary')+'">'+icon('folder')+(active||reconnect?'更换文件夹':'选择存储文件夹')+'</button>'+(active||reconnect?'<button id="switchBrowser">使用浏览器</button>':'')+'</div>':'<p class="box">此窗口不支持直接写入文件夹。请先导出备份，再在桌面版 Chrome 或 Edge 中选择文件夹并恢复。</p>')+
   (active?'<div class="storageBlock"><h3>从浏览器迁移</h3><p>'+countText(browser)+'。迁移只复制数据，验证无误后可单独清理。</p><div class="row storageButtons"><button id="migrate">迁移旧数据</button><button id="purge" '+(!browser.length?'disabled':'')+'>清理已迁移副本</button></div></div>':'')+
   '<div class="storageBlock"><h3>备份与恢复</h3><p>包含可编辑的模板、作品、原图和收藏，不含导出的 PDF。'+(active?'备份写入「数据备份」，建议另存一份到其他磁盘。':'备份通过浏览器下载，可带到另一台电脑。')+'</p><div class="row storageButtons"><button id="makeBackup">'+icon('download')+'生成备份</button><button id="restoreBackup">'+icon('upload')+'恢复备份</button></div></div>',
   '<button id="usage">查看空间占用</button><div class="grow"></div><button class="primary" id="cancel">完成</button>')
  if($('pickStorage'))$('pickStorage').onclick=run(()=>pick(false))
  if($('connect'))$('connect').onclick=run(()=>pick(true))
  if($('switchBrowser'))$('switchBrowser').onclick=run(async()=>{
   warn(db,'浏览器存储不可用。')
   await switchTo(null);closeDialog();toast('已切换到浏览器，文件夹中的数据保持不变')
  })
  if($('migrate'))$('migrate').onclick=migrationPrompt
  if($('purge'))$('purge').onclick=()=>ask('清理浏览器里的旧副本？','仅删除此浏览器中与文件夹内容完全一致、且能重新读取的模板和作品。未迁移或已改动的记录会保留。请先确认文件夹中的项目可以正常打开。','确认清理',()=>action('副本清理',clearVerified),true)
  $('usage').onclick=run(spacePanel)
  $('makeBackup').onclick=()=>action('备份',backup)
  $('restoreBackup').onclick=()=>{
   const input=document.createElement('input');input.type='file';input.accept='.zjb'
   input.onchange=()=>{const f=input.files[0];if(f)ask('恢复备份？','将「'+f.name+'」合并到「'+where+'」。相同版本跳过，冲突版本分别保留。','确认恢复',()=>action('恢复',()=>restore(f)))}
   input.click()
  }
 }
 async function init(){
  if(db)remembered=await pref('dataFolder')
  if(remembered)try{
   if(await remembered.queryPermission({mode:'readwrite'})==='granted'){
    active=await folder(remembered,false)
    await loadMeta(active.root)
   }else problem='请重新授权上次使用的存储文件夹，或选择其他位置。'
  }catch(e){active=null;problem=explain(e)}
  $('manageStorage').onclick=run(panelStorage)
  $('chooseHome').onclick=run(()=>pick(!!remembered))
  updateStatus()
 }
 return {init,values,get,remove,updateStatus,writePDF,manage:panelStorage,
  save:d=>locked(()=>put(d)),like:ids=>locked(()=>setLikes(ids)),get folder(){return active},
  get disconnected(){return remembered&&!active}}
})()

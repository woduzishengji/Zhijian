const paths={
 grid:'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
 folder:'M3 19V5a1 1 0 0 1 1-1h5l3 3h8a1 1 0 0 1 1 1v11a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1Zm1-9h16',
 help:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 2.83c-1 .37-1 1.17-1 2.17M12 17h.01',
 heart:'M20.5 5.8a5.5 5.5 0 0 0-8.5.8 5.5 5.5 0 0 0-8.5-.8C.4 9 2 13 4 15l8 7 8-7c2-2 3.6-6 .5-9.2Z',
 search:'M18 10.5a7.5 7.5 0 1 1-15 0 7.5 7.5 0 0 1 15 0ZM16 16l5 5',
 sort:'M4 6h11M4 11h8M4 16h5M18 5v15l-3-3m3 3 3-3',down:'m6 9 6 6 6-6',up:'m6 15 6-6 6 6',
 dots:'M5 12a.7.7 0 1 1 0 .01M12 12a.7.7 0 1 1 0 .01M19 12a.7.7 0 1 1 0 .01',
 layers:'M2 7.5 12 2l10 5.5L12 13Zm0 5 10 5.5 10-5.5M2 17l10 5 10-5',
 upload:'M12 16V3M7 8l5-5 5 5M3 14v5a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-5',
 download:'M12 3v13m-5-5 5 5 5-5M3 15v4q0 2 2 2h14q2 0 2-2v-4',
 close:'m6 6 12 12M6 18 18 6',back:'m10 5-7 7 7 7M3 12h18',plus:'M5 12h14M12 5v14',minus:'M5 12h14',
 eye:'M2 12q10-16 20 0-10 16-20 0Zm13 0a3 3 0 1 1-6 0 3 3 0 1 1 6 0',
 pen:'m4 16 12-12q1-1 2 0l2 2q1 1 0 2L8 20l-5 1ZM14 6l4 4',
 undo:'m9 5-6 6 6 6M3 11h11q7 0 7 8',redo:'m15 5 6 6-6 6M21 11H10q-7 0-7 8',
 save:'M4 3h12l5 5v13H3V3Zm4 0v6h8V3M8 21v-8h8v8',
 frame:'M3 8V3h5M16 3h5v5M21 16v5h-5M8 21H3v-5M8 8h8v8H8Z',
 text:'M5 7V4h14v3M12 4v16M8 20h8',list:'M8 5h13M8 12h13M8 19h13M3 5h.1M3 12h.1M3 19h.1',
 tune:'M3 7h4m4 0h10M3 17h10m4 0h4M7 5h4v4H7ZM13 15h4v4h-4Z',
 trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',check:'m4 12 5 5L20 6'
}
const icon=k=>'<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="'+paths[k]+'"/></svg>'
document.querySelectorAll('[data-i]').forEach(el=>{el.insertAdjacentHTML('afterbegin',icon(el.dataset.i));if(!el.title)el.title=el.textContent})
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
function toast(msg){let el=$('toast');el.textContent=msg;el.hidden=false;clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.hidden=true,3000)}
const modal=$('modal')
let busy=false,dropAction=null
function closeDialog(){if(!busy){modal.close();modal.replaceChildren();dropAction=null}}
function dialog(title,body,footer='',wide=false){
 busy=false;dropAction=null;modal.className=wide?'wide':''
 modal.innerHTML='<div class="dhead row between"><h2>'+esc(title)+'</h2><button class="plain" id="close" aria-label="关闭">'+icon('close')+'</button></div><div class="body">'+body+'</div>'+(footer?'<div class="foot row">'+footer+'</div>':'')
 $('close').onclick=closeDialog
 if($('cancel'))$('cancel').onclick=closeDialog
 if(!modal.open)modal.showModal()
 modal.scrollTop=0
}
modal.oncancel=e=>{e.preventDefault();closeDialog()}
modal.onclick=e=>{if(e.target!==modal)return;let b=modal.getBoundingClientRect();if(e.clientX<b.left||e.clientX>b.right||e.clientY<b.top||e.clientY>b.bottom)closeDialog()}
function loading(msg){
 dialog(msg,'<div id="progress" class="sub">正在处理，请稍候…</div>')
 busy=true;$('close').disabled=true
}
function fail(err){busy=false;console.error(err);dialog('操作未完成','<p>'+esc(err.message||'请重试')+'</p>','<button id="cancel">知道了</button>')}
const run=fn=>async(...a)=>{try{await fn(...a)}catch(e){fail(e)}}
const tick=()=>new Promise(r=>setTimeout(r,24))
function ask(title,msg,action,cb,danger=false){
 dialog(title,'<p>'+esc(msg)+'</p>','<button id="cancel">取消</button><button id="okay" class="'+(danger?'red':'primary')+'">'+action+'</button>')
 $('okay').onclick=run(async()=>{closeDialog();await cb()})
}
function read(f){return new Promise((ok,no)=>{let r=new FileReader();r.onload=()=>ok(r.result);r.onerror=()=>no(Error('无法读取图片'));r.readAsDataURL(f)})}
function download(blob,name){
 const url=URL.createObjectURL(blob),a=document.createElement('a')
 a.href=url;a.download=name.replace(/[<>:"/\\|?*]/g,'_');a.click();setTimeout(()=>URL.revokeObjectURL(url),60000)
}
// Documents and their library metadata are updated in the same transaction.
let db,docs=[],defaults=[],favorites=new Set(),section='template',filter='all'
const metadata=d=>({id:d.id,kind:d.kind,name:d.name,date:d.date,w:d.w,h:d.h,count:d.slots.length,typeCount:d.texts.length,thumb:d.thumb,builtin:!!d.builtin})
async function openDB(){
 db=await new Promise((resolve,reject)=>{
  let r=indexedDB.open('zhijian-studio-v1',1)
  r.onupgradeneeded=()=>{for(let n of ['catalog','docs','preferences'])r.result.createObjectStore(n)}
  r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(r.error)
 })
}
function transaction(stores,action,mode='readonly'){
 return new Promise((ok,no)=>{
  if(!db)return no(Error('本地存储不可用，请使用普通窗口打开 Chrome 或 Edge，并允许存储网站数据。'))
  let tx=db.transaction(stores,mode),req=action(n=>tx.objectStore(n))
  tx.oncomplete=()=>ok(req?.result)
  tx.onabort=()=>no(Error('本地保存失败，请检查浏览器存储权限和磁盘空间。'))
 })
}
const getDoc=id=>defaults.find(d=>d.id===id)||library.get(id)
const storeDoc=d=>library.save(d)
async function refresh(){
 const {list,liked}=await library.values()
 docs=defaults.map(metadata).concat(list)
 favorites=new Set(liked)
 library.updateStatus()
 showCards()
}
function showCards(){
 let term=$('query').value.toLowerCase().trim()
 let arr=docs.filter(d=>d.kind===section&&d.name.toLowerCase().includes(term)&&(filter==='all'||(filter==='mine'?!d.builtin:favorites.has(d.id))))
 arr.sort((a,b)=>$('order').value==='name'?a.name.localeCompare(b.name,'zh'):$('order').value==='count'?b.count-a.count:b.date-a.date)
 const wrap=$('cards');wrap.replaceChildren()
 if(!arr.length){
  wrap.innerHTML='<div class="empty">'+icon(term?'search':'folder')+'<p>'+(term?'没有找到匹配的内容':filter==='liked'?'点击模板右上角的爱心，即可加入收藏':section==='work'?'还没有作品，选择一个模板开始创作吧':'还没有上传模板')+'</p><button id="emptyBtn">'+(term?'清空搜索':filter==='mine'?'上传详情页':'浏览模板')+'</button></div>'
  $('emptyBtn').onclick=()=>{if(term){$('query').value='';showCards()}else if(filter==='mine')uploadDialog();else home('template')}
 }
 for(let m of arr){
  let el=document.createElement('article'),liked=favorites.has(m.id),work=section==='work'
  el.className='card'
  el.innerHTML='<button class="cover" aria-label="'+esc(m.name)+'"><img alt=""><span class="cta"><b>'+(work?'继续编辑':'使用模板')+'</b></span></button>'+
  (work?'':'<button title="'+(liked?'取消收藏':'收藏模板')+'" class="like '+(liked?'on':'')+'">'+icon('heart')+'</button>')+
  '<div class="row desc"><div class="grow"><strong title="'+esc(m.name)+'">'+esc(m.name)+'</strong><div class="row meta" title="'+m.w+' × '+m.h+' px">'+icon('layers')+m.count+' 个图位<i></i>'+(m.typeCount?m.typeCount+' 个文字层':m.w+' × '+m.h+' px')+'</div></div><button class="plain" title="更多操作">'+icon('dots')+'</button></div>'
  el.querySelector('img').src=m.thumb
  el.querySelector('.cover').onclick=el.querySelector('strong').onclick=run(()=>openDoc(m.id,false))
  el.querySelector('.plain').onclick=()=>menu(m)
  if(!work)el.querySelector('.like').onclick=run(async()=>{
   let next=new Set(favorites);if(liked)next.delete(m.id);else next.add(m.id)
   await library.like([...next]);favorites=next;showCards()
  })
  wrap.append(el)
 }
}
function menu(m){
 const work=m.kind==='work'
 dialog(m.name,'<button class="full primary" id="use">'+(work?'继续编辑':'使用模板')+'</button>'+
 (!work?'<br><button class="full" id="adjust">'+(m.builtin?'复制并编辑模板':'编辑模板图位')+'</button>':'')+
 (!m.builtin?'<br><button class="full" id="rename">重命名</button><br><button class="full red" id="delete">删除'+(work?'作品':'模板')+'</button>':''))
 $('use').onclick=run(()=>openDoc(m.id,false))
 if(!work)$('adjust').onclick=run(()=>openDoc(m.id,true))
 if(m.builtin)return
 $('rename').onclick=()=>{
  dialog('重命名','<input id="inputName" class="full" maxlength="60" value="'+esc(m.name)+'">','<button id="cancel">取消</button><button class="primary" id="okay">保存</button>')
  $('okay').onclick=run(async()=>{
   const name=$('inputName').value.trim()
   if(!name)return $('inputName').focus()
   if(name===m.name)return closeDialog()
   loading('正在重命名')
   let d=await getDoc(m.id);d.name=name;await storeDoc(d)
   await refresh();busy=false;closeDialog()
  })
 }
 $('delete').onclick=()=>ask('确认删除？','删除「'+m.name+'」后无法恢复，其他模板和作品不受影响。','确认删除',async()=>{
  await library.remove(m);await refresh()
 },true)
}
function selectTab(t){
 filter=t
 for(let el of $('tabs').children)el.classList.toggle('on',el.dataset.tab===t)
 showCards()
}
function home(kind){
 section=kind;const w=kind==='work'
 $('studio').hidden=true;$('home').hidden=false;$('hero').hidden=$('tabs').hidden=w;$('newWork').hidden=!w
 $('libTitle').textContent=w?'我的作品':'模板库';$('query').placeholder=w?'搜索作品':'搜索模板';$('query').value=''
 $('templates').classList.toggle('on',!w);$('works').classList.toggle('on',w);$('libTitle').parentNode.classList.toggle('workhome',w)
 $('order').options[0].textContent=w?'最近编辑':'最近添加'
 selectTab('all');window.scrollTo(0,0)
}
$('tabs').onclick=e=>{let b=e.target.closest('button');if(b)selectTab(b.dataset.tab)}
$('order').onchange=$('query').oninput=showCards
$('templates').onclick=$('newWork').onclick=()=>home('template')
$('works').onclick=()=>home('work')
$('help').onclick=()=>dialog('使用帮助','<h3>01　上传并检查图位</h3><p>上传淘宝详情长图或多张切片。按文件名排序后可手动调整。系统根据背景、纹理和轮廓识别照片，支持拖动选框、拉伸四角、补框和移除误识别的图位。</p><h3>02　复用模板</h3><p>保存后点击模板封面开始创作。选择一个图位上传商品图，或批量按顺序填入。换图自动清除旧照片并沿用图框形状。拖四角调整整体大小，在「形状与尺寸」中改形状或宽高。「框内缩放」只改变取景，拖动照片可调整构图。点击模板下方的「···」可修改模板。</p><h3>03　保存和下载</h3><p>仅打开模板、预览或下载 PDF 不会新增作品。点击「保存作品」或在返回时选择「保存并返回」，即可在「我的作品」中继续编辑。PDF 可选整张长页或自动分页。在「文字」列表中搜索和校对文案。选中后可以改字、拖动或删除。「框选补字」可手动擦除漏识别的原字并补上文案。误识别了图案时，请用「还原到底图」。未修改的字形尽量保持原样，编辑后用本机字体排版。</p><div class="box">右上角可管理存储。选择文件夹后，点击「立即迁移」复制本浏览器中的模板、作品和收藏。核对后可清理已迁移的浏览器副本。其他浏览器中的记录可通过 .zjb 备份合并。请保留完整的「织间数据」目录。</div>')
function choose(multi,cb){
 let f=$('files');f.value='';f.multiple=multi;f.onchange=run(()=>{if(f.files.length)return cb([...f.files])});f.click()
}
const sorted=files=>[...files].filter(f=>/^image\/(jpeg|png|webp)$/i.test(f.type)).sort((a,b)=>a.name.localeCompare(b.name,'zh',{numeric:true}))
function uploadDialog(initial=[]){
 let queue=[],urls=[]
 function insert(files){
  let arr=sorted(files)
  if(!arr.length)return $('info').textContent='请选择 JPG、PNG 或 WebP 图片。'
  for(let f of arr){queue.push(f);urls.push(URL.createObjectURL(f))}
  listing()
 }
 function listing(){
  $('info').textContent=queue.length?'共 '+queue.length+' 张，按以下顺序从上到下拼接':'多张切片会按文件名自然排序，可手动调整顺序。'
  $('queue').innerHTML=queue.map((f,i)=>'<div class="row fileRow"><img src="'+urls[i]+'"><span class="grow">'+esc(f.name)+'</span>'+[-1,1,0].map((v,j)=>'<button class="plain" title="'+['上移','下移','移除'][j]+'" data-pos="'+i+'" data-dir="'+v+'" '+(!queue[i+v]?'disabled':'')+'>'+icon(['up','down','close'][j])+'</button>').join('')+'</div>').join('')
  $('parse').disabled=!queue.length
 }
 dialog('上传详情页','<button class="dropzone full" id="pick">'+icon('upload')+'<b>点击选择或拖放图片到这里</b><small>支持 JPG、PNG、WebP 长图或多张切片</small></button><label class="choice"><input id="doOCR" type="checkbox" checked><span><b>自动识别文字图层</b><small>在本机识别文案和位置。识别后可对照原图校正、移动或删除文字。</small></span></label><small id="info"></small><div id="queue"></div>','<button id="cancel">取消</button><button id="parse" class="primary">开始解析</button>')
 modal.addEventListener('close',()=>urls.forEach(u=>URL.revokeObjectURL(u)),{once:true})
 dropAction=insert
 $('pick').onclick=()=>choose(true,insert)
 $('queue').onclick=e=>{
  let b=e.target.closest('button');if(!b)return
  let i=+b.dataset.pos,n=+b.dataset.dir
  if(!n)URL.revokeObjectURL(urls[i])
  for(let a of [queue,urls])if(n)[a[i],a[i+n]]=[a[i+n],a[i]];else a.splice(i,1)
  listing()
 }
 listing();if(initial.length)insert(initial)
 $('parse').onclick=run(async()=>{
  const useOCR=$('doOCR').checked;loading('正在解析图位');await tick()
  let data=await read(queue[0]),im=await decode(data),seams=[]
  if(queue.length>1){
   const list=[im],w=im.width
   for(let f of queue.slice(1))list.push(await decode(await read(f)))
   let heights=list.map(a=>Math.round(a.height*w/a.width)),h=heights.reduce((a,b)=>a+b)
   if(h>32760||h*w>67000000)throw Error('拼接尺寸过大，请减少切片，或缩小图片宽度。')
   let c=canvas(w,h),ctx=c.getContext('2d'),y=0
   list.forEach((a,i)=>{ctx.drawImage(a,0,y,w,heights[i]);y+=heights[i];if(i<list.length-1)seams.push(y)})
   data=c.toDataURL('image/png');im=await decode(data)
  }
  if(im.width<12||im.height<12||im.width>12000||im.width*im.height>96000000)throw Error('图片尺寸不合适，请使用宽度不超过 12000 像素、总像素不超过 9600 万的详情图。')
  let id=uid();images.set(id,im)
  const slots=analyze(im,seams)
  let d=makeDoc(queue[0].name.replace(/\.[^.]+$/,'').slice(0,60),im.width,im.height,'#ffffff',slots,[],id)
  d.assets[id]=data
  const found=slots.length
  if(!found)d.slots.push(create('整张图片',0,0,im.width,im.height))
  if(useOCR)await recognizeDoc(d)
  startStudio(d,true,{imported:true})
  if(useOCR&&d.texts.length){showLayerMode(true);toast('已拆分 '+d.slots.length+' 个图位和 '+d.texts.length+' 个文字图层');return}
  if(useOCR){toast('没有识别到文字，可点「框选补字」手动添加');return}
  toast(found?'已识别 '+slots.length+' 个候选图位，请核对范围':'未找到清晰分区，已将整图设为图位。可移除后重新框选。')
 })
}
$('upload').onclick=()=>uploadDialog()
document.ondragover=e=>{e.preventDefault();if(!modal.open&&!$('home').hidden)$('drop').hidden=false}
document.ondragleave=e=>{if(!e.relatedTarget)$('drop').hidden=true}
document.ondrop=run(e=>{
 e.preventDefault();$('drop').hidden=true
 const files=[...e.dataTransfer.files]
 if(busy||!files.length)return
 if(modal.open)return dropAction?.(files)
 if(!$('home').hidden)uploadDialog(files)
 else if(!editing)batchDialog(files)
})
async function boot(){
 $('heroPhoto').src=bundled.blue
 await Promise.all(Object.entries(bundled).map(async([key,src])=>images.set(key,await decode(src))))
 defaults=presets();for(let d of defaults)d.thumb=cover(d)
 try{await openDB()}catch{$('storage').textContent='存储不可用'}
 await library.init()
 await refresh()
 if(library.disconnected)await library.manage()
}

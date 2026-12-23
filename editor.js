let doc,editing=false,selected,scale=1,zoom=1,drawing=false,historyLog=[],at=-1,clean=null,moving=null,libraryScroll=0
const all=()=>doc.slots.concat(doc.texts)
const isText=r=>r&&r.t!==undefined
const defaultCaption='双击编辑文字'
const titleForSave=()=>doc.name.trim()||(editing?'未命名模板':'未命名作品')
const editorState=()=>({name:titleForSave(),slots:doc.slots,texts:doc.texts,erasures:doc.erasures||[],scanned:!!doc.scanned,linked:!!doc.linked,pagePlan:doc.pagePlan||null})
function contentKey(){
 // Compare effective settings, keeping the original fields intact for undo and storage.
 const state=editorState()
 state.slots=state.slots.map(r=>['round','left','arch'].includes(r.shape)?r:{...r,rad:0})
 state.texts=state.texts.map(t=>({vertical:false,tracking:0,leading:1.2,align:'center',proofed:false,...t}))
 state.erasures=state.erasures.map(m=>({pad:0,...m}))
 return JSON.stringify(state)
}
const dirty=()=>!!doc&&clean!==contentKey()
function syncButtons(current=JSON.stringify(editorState())){
 // A field's change event records its edit on blur, before the undo click.
 const pending=current!==historyLog[at]?.s
 $('undo').disabled=at<=0&&!pending;$('redo').disabled=pending||at===historyLog.length-1
 $('saved').textContent=dirty()?'尚未保存 · '+(library.folder?'文件夹':'浏览器'):
  doc.id?'已保存到'+(library.folder?'文件夹':'浏览器'):editing?'保存后加入模板库':'保存后加入我的作品'
}
function record(){
 let s=JSON.stringify(editorState())
 if(s!==historyLog[at]?.s){
  invalidateRail()
  historyLog.splice(at+1);historyLog.push({s,i:all().indexOf(selected),textMode})
  if(historyLog.length>60)historyLog.shift()
  at=historyLog.length-1
 }
 syncButtons(s)
}
function rememberSelection(){
 // Undo should return to the layer being edited, even after browsing other layers.
 if(selected&&historyLog[at])historyLog[at].i=all().indexOf(selected)
}
function step(n){
 let next=historyLog[at+n];if(!next)return
 const oldPlan=JSON.stringify(doc.pagePlan)
 at+=n;Object.assign(doc,JSON.parse(next.s));selected=all()[next.i];textMode=selected?!!isText(selected):next.textMode;$('title').value=doc.name
 if(oldPlan!==JSON.stringify(doc.pagePlan)){
  pageRanges=ranges(readPlan());refreshPages();syncButtons();syncPage(true);return
 }
 invalidateRail()
 refreshEditor();syncButtons();jump()
}
$('undo').onclick=()=>step(-1);$('redo').onclick=()=>step(1)
function textButton(id,key,title){$(id).innerHTML=icon(key)+title;$(id).title=title}
async function openDoc(id,adjust){
 loading('正在打开')
 const d=await getDoc(id)
 if(!d)throw Error('找不到记录，请刷新页面后重试。')
 await hydrate(d)
 const copy={...d,erasures:structuredClone(d.erasures||[]),assets:{...d.assets},slots:structuredClone(d.slots),texts:structuredClone(d.texts)}
 if((adjust&&d.builtin)||(!adjust&&d.kind==='template')){
  delete copy.id;delete copy.builtin;copy.name=(d.name+(adjust?' · 副本':' · 新作品')).slice(0,60)
 }
 startStudio(copy,adjust)
}
function startStudio(d,adjust,{imported=false}={}){
 if(!$('home').hidden)libraryScroll=window.scrollY
 moving=null;textMode=false;compare=false;$('marks').hidden=false;$('right').inert=false
 $('original').classList.remove('tint');$('original').textContent='对照原图'
 $('needReview').checked=false;$('findText').value=''
 busy=false;closeDialog()
 doc=d;editing=adjust;doc.kind=adjust?'template':'work'
 prepareFrames(doc,editing)
 // A template-based draft can be recreated. Only a fresh import needs protection immediately.
 historyLog=[];at=-1;selected=all()[0];clean=imported?null:contentKey()
 $('home').hidden=true;$('studio').hidden=false;$('title').value=d.name
 $('modeLabel').textContent=adjust?'编辑模板':'创作'
 $('size').textContent=d.w+' × '+d.h+' px'
 $('listTitle').textContent=adjust?'模板图层':'作品图层'
 $('batch').hidden=adjust;$('add').hidden=!adjust
 textButton('save','save',adjust?'保存到模板库':'保存作品')
 textButton('finish',adjust?'check':'download',adjust?'保存并创作':'下载 PDF')
 $('scroll').scrollTop=$('list').scrollTop=$('properties').scrollTop=0
 startRail()
 if(selected&&!visibleLayer(selected))selected=all().find(visibleLayer)
 closeSides();zoom=1;setDraw(false);record();layout();refreshEditor(true)
 syncPage(true)
}
function snapshot(){
 const assets={}
 for(let k of [doc.bg,...doc.slots.flatMap(r=>[r.base,r.pic])])if(k&&doc.assets[k])assets[k]=doc.assets[k]
 return {...doc,slots:structuredClone(doc.slots),texts:structuredClone(doc.texts),assets,date:Date.now(),id:doc.id||uid(),thumb:cover(outputDoc())}
}
async function saveCurrent(go=false){
 doc.name=titleForSave();$('title').value=doc.name
 if(editing&&!doc.slots.length){toast('请至少框选一个图位');return}
 // An explicit first save is allowed even if the template is unchanged.
 const write=!doc.id||dirty()
 if(write){
  loading('正在保存');const saved=snapshot()
  await storeDoc(saved);doc.id=saved.id;clean=contentKey();record();await refresh()
  busy=false;closeDialog()
 }
 if(go){await openDoc(doc.id,false);toast('已进入创作，保存作品后可在「我的作品」中查看')}
 else if(editing){leave(write?'template':undefined);toast(write?'模板已保存，点击封面即可使用':'模板没有改动')}
 else toast(write?'作品已保存到「我的作品」':'作品没有改动')
}
function leave(dest){
 closeDialog();doc=selected=clean=moving=null;historyLog=[]
 for(let k of images.keys())if(!bundled[k])images.delete(k)
 for(let id of ['render','marks','list','properties','pageRows'])$(id).replaceChildren()
 if(dest)return home(dest)
 $('studio').hidden=true;$('home').hidden=false
 window.scrollTo(0,libraryScroll)
}
$('title').oninput=()=>{doc.name=$('title').value;syncButtons()}
$('title').onchange=()=>{$('title').value=doc.name=titleForSave();record()}
$('save').onclick=run(()=>saveCurrent())
$('back').onclick=()=>{
 if(!dirty())return leave()
 dialog('返回前保存更改？','<p>未保存的修改会丢失。</p>','<button id="discard" class="red">放弃更改</button><div class="grow"></div><button id="cancel">取消</button><button class="primary" id="keep">保存并返回</button>')
 $('discard').onclick=()=>leave()
 $('keep').onclick=run(async()=>{closeDialog();await saveCurrent();if(doc&&!dirty())leave('work')})
}
window.onbeforeunload=e=>{if(dirty()){e.preventDefault();e.returnValue=''}}
function paint(){
 if(raf){cancelAnimationFrame(raf);raf=null}
 const d=compare?doc:outputDoc(),f=Math.min(1,Math.max(820,$('page').clientWidth*1.2)/d.w)
 $('page').style.height=d.h*scale+'px'
 $('size').textContent=d.w+' × '+d.h+' px'
 const host=$('render');host.replaceChildren()
 // Render bounded strips with exact CSS heights to avoid cumulative drift.
 for(let y=0;y<d.h;y+=2200){
  let h=Math.min(d.h-y,2200)
  let tile=renderArea(compare?{...d,erasures:[],texts:[],slots:[]}:d,0,y,d.w,h,f)
  tile.style.height=(h*scale)+'px'
  host.append(tile)
 }
}
function layout(){
 if(!doc)return
 let v=$('scroll'),top=Math.max(0,v.scrollTop-25)/scale
 let width=Math.round(Math.min(Math.max(180,v.clientWidth-48),650)*zoom)
 scale=width/doc.w
 $('page').style.width=width+'px';$('page').style.height=doc.h*scale+'px'
 $('fit').textContent=Math.round(scale*100)+'%'
 $('less').disabled=zoom<=.4;$('more').disabled=zoom>=2.6
 paint();marks();if(top>0)v.scrollTop=25+top*scale
}
new ResizeObserver(()=>{if(doc)layout()}).observe($('scroll'))
for(let [id,z] of [['more',1.2],['less',1/1.2],['fit',0]])$(id).onclick=()=>{zoom=z?clamp(zoom*z,.4,2.6):1;layout();$('scroll').scrollLeft=($('page').offsetWidth-$('scroll').clientWidth)/2}
function jump(){
 if(!selected)return
 let v=$('scroll'),r=shownBox(selected)
 v.scrollTop=Math.max(0,25+r.y*scale-Math.max(36,(v.clientHeight-r.h*scale)/2))
 v.scrollLeft=Math.max(0,(r.x+r.w/2)*scale-v.clientWidth/2)
}
function scrollList(){
 let l=$('list'),a=l.querySelector('.on')
 if(a){let delta=a.getBoundingClientRect().top-l.getBoundingClientRect().top;if(delta<0||delta+a.offsetHeight>l.clientHeight)l.scrollTop+=delta-l.clientHeight/2}
}
function layerList(){
 updateTabs()
 let l=$('list'),scroll=l.scrollTop;l.replaceChildren()
 for(let r of visibleLayers()){
  const i=all().indexOf(r)
  let el=document.createElement('button');el.className='layer'+(r===selected?' on':'');el.dataset.index=i
  if(isText(r)){
   el.innerHTML='<span class="textThumb">T</span>';el.title=r.t||'原字模糊，待校对'
  }else el.append(thumbnail(doc,r))
  el.insertAdjacentHTML('beforeend','<div class="grow ellipsis">'+(isText(r)?esc(r.t||(r.review?'原字模糊，待校对':'空文字')):num(i)+'　'+esc(r.name))+'<small>'+(isText(r)?(r.review?'<span class="pending">待校对</span> · ':'')+r.size+' px · Y '+Math.round(r.y):r.w+' × '+r.h+(r.pic?' · 已替换':''))+'</small></div>')
  el.onclick=()=>{compareSource(false);selectLayer(r);jump();closeSides();openProps()}
  l.append(el)
 }
 l.scrollTop=scroll
 if(!l.children.length)l.innerHTML='<div class="empty">'+(textMode?'没有符合条件的文字':'可在画布框选图位')+'</div>'
}
function position(el,r){
 let a=shownBox(r)
 el.hidden=a.h<=0
 Object.assign(el.style,{left:a.x*scale+'px',top:a.y*scale+'px',width:a.w*scale+'px',height:a.h*scale+'px'})
 const del=el.querySelector('.deleteCaption')
 if(del){
  const left=a.x*scale,right=(a.x+a.w)*scale,top=a.y*scale,h=a.h*scale
  const spaceRight=doc.w*scale-right>=38,side=spaceRight||left>=38
  const x=spaceRight?right+7:left>=38?left-35:clamp(right-28,2,doc.w*scale-30)
  del.style.left=(x-left)+'px'
  del.style.top=(side?h/2-14:top>=34?-33:h+5)+'px'
 }
}
function marks(){
 let host=$('marks');host.replaceChildren()
 host.classList.toggle('textMode',textMode)
 if(drawing)return
 all().forEach((r,i)=>{
  let el=document.createElement('div'),on=r===selected
  el.dataset.index=i;el.className='zone'+(on?' selected':'')+(isText(r)?' caption':'')
  if(on&&isText(r)&&!r.mask){
   const del=document.createElement('button')
   del.className='deleteCaption';del.type='button';del.title='删除这层文字（Delete / 退格键）'
   del.setAttribute('aria-label','删除选中文字');del.innerHTML=icon('trash')
   del.onpointerdown=e=>e.stopPropagation()
   del.onclick=e=>{e.stopPropagation();if(selected===r)removeLayer()}
   el.append(del)
  }
  position(el,r)
  if(!isText(r)){
   el.innerHTML='<b>'+num(i)+'</b>'
   if(on&&(editing||r.pic))for(let k of ['00','10','01','11'])el.insertAdjacentHTML('beforeend','<i data-handle="'+k+'" style="left:'+k[0]*100+'%;top:'+k[1]*100+'%;cursor:'+(k[0]===k[1]?'nwse':'nesw')+'-resize"></i>')
  }
  host.append(el)
 })
}
function selectLayer(r){
 railMode(false)
 const switchTab=textMode!==!!isText(r)
 selected=r;textMode=!!isText(r);rememberSelection()
 setDraw(false)
 if(switchTab)layerList()
 Array.from($('list').children).forEach(el=>el.classList.toggle('on',all()[+el.dataset.index]===r))
 scrollList();panel();$('properties').scrollTop=0
}
function refreshEditor(skipPaint=false){
 if(!skipPaint)paint()
 layerList();marks();panel();scrollList()
}
function commit(){record();refreshEditor()}
function setDraw(v){
 drawing=v;$('marks').classList.toggle('draw',v)
 textButton('add',v===true?'close':'plus',v===true?'取消框选':'框选图位')
 $('boxText').textContent=v==='type'?'取消补字':'框选补字';marks()
}
$('add').onclick=()=>{compareSource(false);setDraw(drawing!==true);closeSides();if(drawing)toast('在画布上拖出矩形，松开后生成图位')}
$('addText').onclick=()=>{
 compareSource(false);textMode=true;$('findText').value='';$('needReview').checked=false
 let y=clamp(Math.round(originalY(($('scroll').scrollTop+$('scroll').clientHeight/2-25)/scale)),15,doc.h-15)
 selected=label(defaultCaption,Math.round(doc.w/2),y,Math.max(12,Math.round(doc.w*.055)))
 // Separate consecutive additions so removing one cannot reveal an identical label beneath it.
 const gap=Math.ceil(selected.size*1.4)
 while(selected.y+gap<doc.h&&doc.texts.some(t=>!t.mask&&t.x===selected.x&&Math.abs(t.y-selected.y)<gap))selected.y+=gap
 doc.texts.push(selected);setDraw(false);commit();closeSides();openProps();$('properties').scrollTop=0;$('words').select()
}
function closeSides(){$('left').classList.remove('open');$('right').classList.remove('open')}
function openProps(){railMode(false);if(innerWidth<=720)$('right').classList.add('open')}
$('showProps').onclick=()=>{$('left').classList.remove('open');$('right').classList.toggle('open')}
$('showList').onclick=()=>{$('right').classList.remove('open');$('left').classList.toggle('open')}
function point(e){
 const b=$('marks').getBoundingClientRect()
 return [clamp(Math.round((e.clientX-b.left)/scale),0,doc.w),clamp(Math.round(originalY((e.clientY-b.top)/scale)),0,doc.h)]
}
$('marks').onpointerdown=e=>{
 if(e.button!==0||moving)return
 closeSides()
 let host=$('marks'),[x,y]=point(e),el=e.target.closest('.zone')
 if(drawing){
  el=document.createElement('div');el.className='zone selected';host.append(el)
  moving={x,y,el,draw:true}
 }else if(el){
  let r=all()[+el.dataset.index],k=e.target.dataset.handle
  if(!r)return
  if(selected!==r){selectLayer(r);el=host.querySelector('.selected')}
  else{scrollList();railMode(false);$('properties').scrollTop=0}
  moving={x,y,el,r,k,orig:{...r},clientX:e.clientX,clientY:e.clientY,fixed:!editing&&!isText(r)&&!placement(r)}
 }else return
 moving.pointerId=e.pointerId
 host.setPointerCapture(e.pointerId)
}
$('marks').onpointermove=e=>{
 if(!moving||moving.pointerId!==e.pointerId||moving.fixed)return
 // Ignore small hand movements when selecting a layer, even at low zoom.
 if(!moving.draw&&!moving.dragging){
  if(Math.hypot(e.clientX-moving.clientX,e.clientY-moving.clientY)<4)return
  moving.dragging=true
 }
 const {x,y,el,r,k,orig:o}=moving,[a,b]=point(e),dx=a-x,dy=b-y
 if(moving.draw){
  moving.box=create('自定义图位',Math.min(a,x),Math.min(b,y),Math.abs(dx),Math.abs(dy))
  position(el,moving.box);return
 }
 if(isText(r)){r.x=clamp(o.x+dx,0,doc.w);r.y=clamp(o.y+dy,0,doc.h)}
 else if(k)resizeCorner(r,o,k,dx,dy)
 else if(editing){
  r.x=clamp(o.x+dx,0,doc.w-r.w);r.y=clamp(o.y+dy,0,doc.h-r.h)
 }else{
  let args=placement(r)
  if(Math.abs(args[7]-r.w)>.1)r.dx=clamp(Math.round(o.dx-dx*100/(args[7]-r.w)),0,100)
  if(Math.abs(args[8]-r.h)>.1)r.dy=clamp(Math.round(o.dy-dy*100/(args[8]-r.h)),0,100)
 }
 position(el,r)
 if(isText(r)||r.pic||r.base)schedulePaint(k?null:r)
}
let raf
function schedulePaint(r){
 if(!raf)raf=requestAnimationFrame(()=>{
  raf=null;if(!doc)return
  if(!r||editing||isText(r)||compare||doc.pagePlan||!doc.slots.includes(r))return paint()
  // Updating a crop only affects strips intersecting the current photo.
  const tiles=$('render').children
  const pad=r.harmony?.edge?Math.ceil(doc.w*.1):0
  for(let i=Math.floor((r.y-pad)/2200);i<Math.ceil((r.y+r.h+pad)/2200);i++){
   const y=i*2200,old=tiles[i];if(!old)continue
   let tile=renderArea(doc,0,y,doc.w,Math.min(2200,doc.h-y),old.width/doc.w)
   tile.style.height=old.style.height;old.replaceWith(tile)
  }
 })
}
function endMove(e){
 if(!moving||moving.pointerId!==e.pointerId)return
 let {draw,box,r,orig}=moving;moving=null
 if(e.type==='pointercancel'){
  if(r)Object.assign(r,orig)
  marks();if(r)paint()
  return
 }
 if(draw){
  if(box&&box.w>=6&&box.h>=6){
   if(drawing==='type')return manualBox(box)
   selected=box;doc.slots.push(box);doc.slots.sort((a,b)=>a.y-b.y||a.x-b.x)
   setDraw(false);commit()
  }else{marks();toast('请拖出一个更大的图位')}
 }else if(JSON.stringify(r)!==JSON.stringify(orig))commit()
 else if(e.type==='pointerup')openProps()
}
$('marks').onpointerup=endMove;$('marks').onpointercancel=endMove
$('marks').ondblclick=e=>{
 // Pointer capture can redirect the double-click to the overlay itself.
 const zone=document.elementFromPoint(e.clientX,e.clientY)?.closest('.zone')
 if(!selected||!zone||all()[+zone.dataset.index]!==selected)return
 openProps()
 if(isText(selected))$('words').select()
 else if(!editing)$('replace').click()
}
function removeLayer(){
 if(!selected||moving||compare||(!editing&&!isText(selected)))return
 const caption=isText(selected),a=caption?doc.texts:doc.slots,i=a.indexOf(selected)
 if(i<0)return
 rememberSelection()
 a.splice(i,1)
 // Never arm the next caption (possibly a template original) for another deletion.
 selected=caption?null:a[i]||a[i-1]
 commit()
 if(caption){closeSides();toast('已删除文字，可撤销')}
}
function range(id,title,val,min,max){
 return '<label for="'+id+'"><div class="row between">'+title+'<span id="'+id+'v">'+val+'%</span></div></label><input id="'+id+'" type="range" value="'+val+'" min="'+min+'" max="'+max+'">'
}
function harmonyPanel(r){
 const pal=harmony.palette(doc)
 const dots=pal?[pal.paper,pal.ink].map(color=>'<i style="background:'+harmony.rgb(color)+'"></i>').join(''):''
 return '</div><div class="padded harmony"><div class="row between"><h3>风格适配</h3><button class="plain" id="checkLook">效果对比</button></div>'+
  '<div class="sub">优先保留商品原色，仅微调明暗。</div>'+
  range('light','智能调色',r.harmony?.light||0,0,100)+range('edge','自然衔接',r.harmony?.edge||0,0,100)+
  '<label class="linkPalette"><input type="checkbox" id="linked" '+(pal?'checked':'')+'>页面配色联动<span class="grow"></span>'+dots+'</label>'+
  '<div class="sub">取首个已换图位的颜色，联动浅色底和深色文字。</div>'+
  '<div class="row"><button class="grow" id="recommendLook">推荐强度</button><button class="grow" id="spreadLook" '+(doc.slots.filter(s=>s.pic).length<2?'disabled':'')+'>应用到全部</button></div>'
}
function bindHarmony(r){
 $('restore').onclick=()=>{
  Object.assign(r,r.homeFrame)
  delete r.pic;delete r.harmony;Object.assign(r,r.prior||{z:100,dx:50,dy:50});delete r.prior
  if(!doc.slots.some(s=>s.pic))doc.linked=false
  commit()
 }
 $('linked').onchange=()=>{doc.linked=$('linked').checked;commit()}
 $('recommendLook').onclick=()=>{r.harmony={...harmony.defaults};commit()}
 $('spreadLook').onclick=()=>{
  for(const s of doc.slots)if(s.pic)s.harmony={light:0,edge:0,...r.harmony}
  commit();toast('已同步调色和衔接强度，保留各图构图')
 }
 $('smartCrop').onclick=()=>{Object.assign(r,harmony.compose(doc,r));commit()}
 $('checkLook').onclick=()=>{
  const before={...doc,linked:false,slots:doc.slots.map(s=>s.pic?{...s,z:100,dx:50,dy:50,harmony:null}:s)}
  const short=doc.h<doc.w*1.8
  const y=short||r.y<doc.w*.75?0:Math.round(r.y-doc.w*.17)
  const h=short?doc.h:Math.min(doc.h-y,r.y+r.h-y+Math.round(doc.w*.17))
  dialog('效果对比','<div class="lookPair"><div id="direct">直接替换</div><div id="styled">当前效果</div></div>','',true)
  for(const [id,d] of [['direct',before],['styled',doc]])$(id).append(renderArea(d,0,y,d.w,h,Math.min(1,800/d.w,4000/h)))
 }
 for(const k of ['light','edge']){
  $(k).oninput=()=>{
   r.harmony??={light:0,edge:0};r.harmony[k]=+$(k).value
   $(k+'v').textContent=r.harmony[k]+'%';schedulePaint(r);syncButtons()
  }
  $(k).onchange=()=>{record();layerList();const c=thumbnail(doc,r,480);c.className='shot';$('shot').replaceChildren(c)}
 }
}
function panel(){
 let r=selected,p=$('properties')
 if(!r){p.innerHTML='<div class="padded">请从左侧选择图层或添加文字</div>';return}
 if(isText(r))return editTypePanel(r)
 let html='<div class="padded"><h3>'+(editing?'图位设置':'替换商品图')+'</h3>'
 if(editing){
  html+='<label>图位名称</label><input id="slotName" maxlength="32" value="'+esc(r.name)+'">'+shapeOptions(r)
  html+='<div class="pair">'+['x','y','w','h'].map((k,i)=>'<div><label>'+['横坐标 X','纵坐标 Y','宽度','高度'][i]+'</label><input id="dim'+k+'" type="number" value="'+r[k]+'"></div>').join('')+'</div><div class="box">拖动选框移动图位，拉动四角调整大小。请检查识别结果，移除误选的说明和参数表。<br>已拆分的文字在换图后仍可编辑。</div>'
 }else{
  html+='<p class="ellipsis">'+num(doc.slots.indexOf(r))+'　'+esc(r.name)+'</p><div class="sub" style="margin:5px 0 14px">'+r.w+' × '+r.h+' px</div><div id="shot"></div><button id="replace" class="full primary">'+icon('upload')+(r.pic?'更换商品图':'上传商品图')+'</button>'
  if(r.pic)html+='<button class="plain full" style="margin-top:6px" id="restore">恢复模板原图</button>'+framePanel(r)
  if(r.pic||r.base)html+='</div><div class="padded"><div class="row between"><h3>图片裁切</h3>'+(r.pic?'<button id="smartCrop" class="plain">构图适配</button>':'')+'</div>'+range('z','框内缩放',r.z,10,500)+range('dx','水平位置',r.dx,0,100)+range('dy','垂直位置',r.dy,0,100)+'<button class="full" id="reset" style="margin-top:16px">重置裁切</button>'
  if(r.pic)html+=harmonyPanel(r)
  html+='<div class="box">上传后自动沿用图框形状。框内缩放低于 100% 时可能会留白，已拆分的文字保留在上方。</div>'
 }
 if(editing)html+='<button id="remove" class="red full">'+icon('trash')+'移除图位</button>'
 p.innerHTML=html+'</div>'
 if($('remove'))$('remove').onclick=removeLayer
 if($('shape'))bindFrame(r)
 if(editing){
  $('slotName').onchange=()=>{r.name=$('slotName').value.trim()||'商品图';record();layerList()}
  for(let k of ['x','y','w','h','rad']){
   let el=$(k==='rad'?k:'dim'+k)
   if(el)el.onchange=()=>{
    let max={x:doc.w-r.w,y:doc.h-r.h,w:doc.w-r.x,h:doc.h-r.y,rad:Math.min(r.h,r.w)/2}[k]
    if(r.shape==='circle'&&['w','h'].includes(k))r.w=r.h=clamp(Math.round(+el.value),1,Math.min(doc.w-r.x,doc.h-r.y))
    else r[k]=clamp(Math.round(+el.value),['w','h'].includes(k)?1:0,Math.floor(max))
    commit()
   }
  }
 }else{
  let thumb=thumbnail(doc,r,480);thumb.className='shot';$('shot').append(thumb)
  $('replace').onclick=()=>choose(false,files=>applyPics(files,[r],false))
  if(r.pic)bindHarmony(r)
  if($('reset')){
   $('reset').onclick=()=>{Object.assign(r,{z:100,dx:50,dy:50});commit()}
   for(let k of ['z','dx','dy']){
    $(k).oninput=()=>{r[k]=+$(k).value;$(k+'v').textContent=r[k]+'%';schedulePaint(r);syncButtons()}
    $(k).onchange=()=>{record();layerList();let c=thumbnail(doc,r,480);c.className='shot';$('shot').replaceChildren(c)}
   }
  }
 }
}
async function applyPics(files,targets,repeat,autoCrop=true,adapt=true,link=doc.slots.some(s=>s.pic)?!!doc.linked:true){
 if(!files.length||!targets.length)return
 loading('正在放入商品图')
 const list=[]
 for(let f of files.slice(0,repeat?1:targets.length)){
  let data=await read(f),im=await decode(data)
  if(im.width*im.height>50000000)throw Error('商品图过大，请缩小后上传。')
  list.push({key:uid(),data,im})
 }
 for(let {key,data,im} of list){doc.assets[key]=data;images.set(key,im)}
 const changed=targets.slice(0,repeat?targets.length:list.length)
 changed.forEach((r,i)=>{
  if(!r.pic)r.prior={z:r.z,dx:r.dx,dy:r.dy}
  Object.assign(r,{pic:list[repeat?0:i].key,z:100,dx:50,dy:50})
  r.harmony=adapt?{...harmony.defaults}:{light:0,edge:0}
 })
 if(autoCrop)for(const r of changed)Object.assign(r,harmony.compose(doc,r))
 doc.linked=link
 selected=targets[0];textMode=false;busy=false;closeDialog();closeSides();railMode(false);commit();jump()
 toast('已替换 '+(repeat?targets.length:list.length)+' 个图位')
}
function batchDialog(original=[]){
 let files=sorted(original)
 const slots=doc.slots.filter(visibleLayer)
 if(!slots.length){toast('保留的页面没有可替换的图位');return}
 function update(){
  let repeat=$('repeat').checked,from=+$('from').value,n=slots.length-from
  $('summary').textContent=files.length?'选中 '+files.length+' 张，将替换 '+(repeat?n:Math.min(n,files.length))+' 个图位。'+(files.length>(repeat?1:n)?'多余图片将跳过。':''):'可选择多张商品图，按文件名顺序放入图位。'
  $('apply').disabled=!files.length
  $('fileNames').innerHTML=files.slice(0,repeat?1:n).map((f,i)=>'<div class="sub ellipsis">'+num(i+from)+'　'+esc(f.name)+'</div>').join('')
 }
 const insert=arr=>{files=sorted(arr);update()}
 dialog('批量替换商品图','<button id="pickBatch" class="dropzone full">'+icon('upload')+'选择或拖放商品图</button><p id="summary"></p><div id="fileNames" style="max-height:120px;overflow:auto"></div><h3>从哪个图位开始</h3><select class="full" id="from">'+slots.map((r,i)=>'<option value="'+i+'">'+num(i)+'　'+esc(r.name)+'</option>').join('')+'</select><label class="choice"><input type="checkbox" id="repeat"><span>用第一张图片填满后续所有图位<small>取消勾选时，每张图片只填入一个图位。</small></span></label><div class="batchOptions"><label><input type="checkbox" id="autoCrop" checked>构图适配 · 按图位自动裁切</label><label><input type="checkbox" id="batchLook" checked>智能调色与自然衔接 · 保留商品色相</label><label><input type="checkbox" id="batchLink">页面配色联动 · 作用于整页</label></div>','<button id="cancel">取消</button><button id="apply" class="primary">确认替换</button>')
 dropAction=insert;$('pickBatch').onclick=()=>choose(true,insert)
 $('from').onchange=$('repeat').onchange=update
 $('batchLink').checked=!doc.slots.some(s=>s.pic)||!!doc.linked
 $('apply').onclick=run(()=>applyPics(files,slots.slice(+$('from').value),$('repeat').checked,$('autoCrop').checked,$('batchLook').checked,$('batchLink').checked));update()
}
$('batch').onclick=()=>{compareSource(false);batchDialog()}
$('preview').onclick=()=>{
 dialog(editing?'模板预览':'作品预览','<div id="previewBody" class="preview"></div>','',true)
 const d=outputDoc()
 for(let y=0;y<d.h;y+=2200)$('previewBody').append(renderArea(d,0,y,d.w,Math.min(2200,d.h-y),Math.min(1,900/d.w)))
}
$('finish').onclick=run(async()=>{
 if(editing)return saveCurrent(true)
 const d=outputDoc(), cuts=[0,...pageRanges.filter(p=>!p.out).map(p=>p.at+p.h)]
 dialog('下载 PDF','<p class="ellipsis">'+esc(doc.name)+'　·　'+d.w+' × '+d.h+' px</p><label class="choice"><input type="radio" name="pdf" id="single" checked><span><b>整张长页</b><small>保留原始比例，适合在手机上连续浏览。</small></span></label><label class="choice"><input type="radio" name="pdf" id="split"><span><b>自动分页 · '+(cuts.length-1)+' 页</b><small>优先在留白处切分，页高随内容变化。连续的长图可能跨页。</small></span></label><div class="box">PDF 以图片形式导出。请确认原图中的商品名称、规格和描述适用于新商品。</div>','<button id="cancel">取消</button><button class="primary" id="export">'+icon('download')+'确认下载</button>')
 $('export').onclick=run(async()=>{
  let split=$('split').checked
  loading('正在生成 PDF')
  let pdf=await exportPDF(d,split?cuts:[0,d.h],v=>$('progress').textContent='已完成 '+v+'%')
  const name=(doc.name.trim()||'商品详情页')+(split?'_分页':'')
  let msg='PDF 已生成'
  if(library.folder){
   try{const file=await library.writePDF(pdf,name);msg='已保存到 导出文件 / '+file}
   catch(e){
    dialog('文件夹写入失败','<p>请检查文件夹权限和磁盘空间。已生成的 PDF 可以另行下载。</p>','<button id="cancel">取消</button><button class="primary" id="fallbackPDF">另行下载</button>')
    $('fallbackPDF').onclick=()=>{download(pdf,name+'.pdf');closeDialog()}
    return
   }
  }else download(pdf,name+'.pdf')
  busy=false;closeDialog();toast(msg+(dirty()?'，记得保存可编辑的作品':''))
 })
})
document.onkeydown=e=>{
 if(!doc)return
 let key=e.key.toLowerCase()
 const modifier=e.ctrlKey||e.metaKey
 if(modifier&&key==='s'){
  e.preventDefault()
  if(modal.open||moving||e.repeat||e.isComposing)return
  // Commit pending field changes just as clicking the save button would.
  e.target.blur();$('save').click();return
 }
 if(modal.open||e.isComposing||e.keyCode===229)return
 const deleting=key==='delete'||key==='backspace'
 const field=e.target
 if(deleting&&!modifier&&!e.altKey&&!e.shiftKey&&!compare&&!moving&&!drawing&&isText(selected)){
  const placeholder=field===$('words')&&!selected.mask&&
   (field.value===''||(field.value===defaultCaption&&field.selectionStart===0&&field.selectionEnd===field.value.length))
  if(placeholder||(!/INPUT|TEXTAREA|SELECT/.test(field.tagName)&&!field.isContentEditable)){
   e.preventDefault()
   if(!e.repeat)removeLayer()
   return
  }
 }
 if(/INPUT|TEXTAREA|SELECT/.test(field.tagName)||field.isContentEditable)return
 if(modifier&&['z','y'].includes(key)){
  e.preventDefault()
  step(key==='z'&&!e.shiftKey?-1:1)
 }else if(key==='escape'){setDraw(false);closeSides()}
 else if(!compare&&!isText(selected)&&key==='delete'&&!e.repeat)removeLayer()
 else if(!compare&&isText(selected)&&key.startsWith('arrow')){
  e.preventDefault();let a=e.shiftKey?10:1
  selected.x=clamp(selected.x+({arrowleft:-a,arrowright:a}[key]||0),0,doc.w)
  selected.y=clamp(selected.y+({arrowup:-a,arrowdown:a}[key]||0),0,doc.h)
  commit()
 }
}
registerTypes();run(boot)()

// Erasures live on the background. A deleted caption must never uncover its old pixels.
const patchCache=new WeakMap()
const styleKey=t=>JSON.stringify([t.t,t.size,t.font,t.ink,!!t.bold,!!t.italic,!!t.vertical,t.tracking||0,t.leading||1.2,t.align||'center',t.maxW||0])
function paddedBox(r,d,p=0){
 const x=clamp(Math.floor(r.x-p),0,d.w-1),y=clamp(Math.floor(r.y-p),0,d.h-1)
 return {x,y,w:clamp(Math.ceil(r.x+r.w+p)-x,1,d.w-x),h:clamp(Math.ceil(r.y+r.h+p)-y,1,d.h-y)}
}
function samplePatch(d,b){
 const a=canvas(b.w,b.h),ctx=a.getContext('2d',{willReadFrequently:true})
 ctx.drawImage(images.get(d.bg),b.x,b.y,b.w,b.h,0,0,b.w,b.h)
 return ctx
}
const tone=(p,i)=>(77*p[i]+150*p[i+1]+29*p[i+2])>>8
function textColor(d,b,opt){
 let c=samplePatch(d,b),p=c.getImageData(0,0,b.w,b.h).data
 let hist=new Uint32Array(256)
 for(let i=0;i<p.length;i+=4)hist[tone(p,i)]++
 function q(f){let n=p.length/4*f;for(let i=0;i<256;i++)if((n-=hist[i])<=0)return i;return 255}
 let lo=q(.025),hi=q(.975),mid=q(.5)
 const light=opt.includes('w')||(!opt.includes('d')&&hi-mid>mid-lo)
 let value=light?hi:lo,rgb=[0,0,0],n=0
 for(let i=0;i<p.length;i+=4)if(Math.abs(tone(p,i)-value)<4){n++;for(let k=0;k<3;k++)rgb[k]+=p[i+k]}
 let hex='#'+rgb.map(v=>Math.round(v/Math.max(n,1)).toString(16).padStart(2,'0')).join('')
 return {ink:opt.includes('w')?'#ffffff':hi-lo<9?(mid>128?'#352f29':'#ffffff'):hex,light}
}
function makeCaption(d,line){
 const {t,confidence,opt=''}=line,b=paddedBox(line,d),{ink,light}=textColor(d,b,opt)
 const vertical=opt.includes('v')||(!opt&&b.h>b.w*2.1)
 const lines=t.split('\n').length
 let size=Math.max(4,Math.round(vertical?Math.min(b.w*.88,b.h/t.length):b.h/lines*.84))
 let font=opt.includes('s')?'hei':/[\u3400-\u9fff]/.test(t)?'song':'en'
 let m={...b,id:uid(),light,ink,kind:opt.includes('w')||(!opt&&d.slots.some(s=>s.w*s.h<d.w*d.h*.9&&overlaps(s,b)&&b.y>=s.y&&b.y+b.h<=s.y+s.h))?'photo':'auto'}
 let layer={...label(t,b.x+b.w/2,b.y+b.h/2,size,ink,font,opt.includes('b'),opt.includes('i')),vertical,
  mask:m.id,maxW:b.w,align:opt.includes('l')?'left':'center',review:opt.includes('?')||confidence<.84,confidence}
 m.style=styleKey(layer)
 d.erasures.push(m);d.texts.push(layer)
 return layer
}
function installText(d,rows){
 d.erasures??=[]
 for(let line of rows)makeCaption(d,line)
 d.scanned=true
}
function patchFor(d,m){
 const key=[m.kind,m.pad,m.flat,m.light,d.bg].join('/')
 let cached=patchCache.get(m)
 if(cached?.key===key)return cached
 const b=paddedBox(m,d,m.pad||0),{w,h}=b
 const ctx=samplePatch(d,b),data=ctx.getImageData(0,0,w,h),p=data.data
 const cut=canvas(w,h),cx=cut.getContext('2d'),out=cx.createImageData(w,h)
 const lum=new Uint8Array(w*h),ink=m.ink.slice(1).match(/../g).map(s=>parseInt(s,16)),fg=tone(ink,0)
 for(let i=0;i<lum.length;i++)lum[i]=tone(p,i*4)
 let source=p.slice(),light=m.light
 const photo=m.kind==='photo',sign=light?1:-1
 // Estimate the paper along both axes. White glyphs over fabric use local neighbours.
 const radius=Math.max(2,Math.min(12,Math.round(Math.min(w,h)*.16)))
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x,j=i*4,tx=(x+.5)/w,ty=(y+.5)/h
  let at=x,ab=(h-1)*w+x,al=y*w,ar=al+w-1
  let base=ty*lum[ab]+(1-ty)*lum[at],across=tx*lum[ar]+(1-tx)*lum[al]
  let useY=w>=h
  if(sign*(base-across)>12)useY=false
  if(sign*(across-base)>12)useY=true
  let v=useY?base:across,k1=useY?at:al,k2=useY?ab:ar,weight=useY?ty:tx
  if(photo){
   let best=0,idx=i
   for(let dy=-radius;dy<=radius;dy+=Math.max(1,Math.floor(radius/2)))for(let dx=-radius;dx<=radius;dx+=Math.max(1,Math.floor(radius/2))){
    let off=clamp(y+dy,0,h-1)*w+clamp(x+dx,0,w-1)
    let score=sign*(lum[i]-lum[off])-.9*Math.hypot(dy,dx)
    if(score>best){best=score;idx=off}
   }
   k1=k2=idx;v=lum[idx]
  }
  let contrast=sign*(lum[i]-v),strength=clamp(contrast/Math.max(5,sign*(fg-v)),0,1)
  if(photo)strength*=clamp((lum[i]-219)/30,0,1)
  if(contrast<3)strength=0
  for(let k=0;k<3;k++){
   let col=(1-weight)*source[4*k1+k]+weight*source[4*k2+k]
   if(m.kind==='flat')col=parseInt(m.flat.slice(1+2*k,3+2*k),16)
   if(!photo||strength>.04)p[j+k]=col
   out.data[j+k]=ink[k]
  }
  out.data[j+3]=strength*255
 }
 if(photo){p.set(source);inpaintPhoto(p,lum,w,h,m.light,fg)}
 else if(m.kind!=='flat')softenFill(p,w,h)
 ctx.putImageData(data,0,0);cx.putImageData(out,0,0)
 cached={key,b,clean:ctx.canvas,cut};patchCache.set(m,cached);return cached
}
const overlaps=(a,b)=>a.x<b.x+b.w&&b.x<a.x+a.w&&a.y<b.y+b.h&&b.y<a.y+a.h
function cleanBase(c,d,area){
 const map=new Map(),layers=new Map(d.texts.map(t=>[t.mask,t]))
 for(let m of d.erasures||[]){
  const t=layers.get(m.id)
  let same=t&&m.style===styleKey(t),intact=same&&t.x===m.x+m.w/2&&t.y===m.y+m.h/2&&!d.slots.some(r=>(r.pic||r.base)&&(overlaps(r,m)||overlaps(r.sourceFrame||r,m)))
  if(t)map.set(t,{m,same,intact})
  if(!intact&&overlaps(paddedBox(m,d,m.pad||0),area)){
   const {clean,b}=patchFor(d,m)
   c.drawImage(clean,b.x,b.y)
  }
 }
 return map
}
function textMetrics(t,d){
 setFont(meter,t)
 let lines=t.vertical?Array.from(t.t.replace(/\n/g,'')):t.t.split('\n')
 if(!lines.length)lines=['']
 let step=t.size*(t.leading||1.2),w=Math.min(d.w,t.maxW||Math.max(t.size,...lines.map(l=>meter.measureText(l).width))+6)
 let h=step*lines.length
 return {x:t.x-w/2,y:t.y-h/2,w,h,step,lines}
}
function textBox(t,d){
 const m=t.mask&&d.erasures?.find(m=>m.id===t.mask)
 if(m&&styleKey(t)===m.style)return {x:t.x-m.w/2,y:t.y-m.h/2,w:m.w,h:m.h}
 return textMetrics(t,d)
}
function printText(c,t,d,link,pal){
 const ink=harmony.linkedInk(t,pal,link)
 if(link?.intact){
  // Preserve original letterforms. Only lift dark strokes on light paper.
  if(ink!==t.ink){
   const {x,y,w,h}=link.m
   c.save();c.globalCompositeOperation='lighten';c.fillStyle=ink;c.fillRect(x,y,w,h);c.restore()
  }
  return
 }
 if(link?.same&&link.m.kind!=='photo'){
  const {cut,b}=patchFor(d,link.m)
  let glyph=cut
  if(ink!==t.ink){
   glyph=canvas(b.w,b.h)
   const g=glyph.getContext('2d');g.drawImage(cut,0,0);g.globalCompositeOperation='source-in'
   g.fillStyle=ink;g.fillRect(0,0,b.w,b.h)
  }
  c.drawImage(glyph,b.x+t.x-link.m.x-link.m.w/2,b.y+t.y-link.m.y-link.m.h/2)
  return
 }
 const box=textMetrics(t,d)
 c.save();setFont(c,t)
 if(link?.m.kind==='photo'){c.shadowColor='rgba(35,25,16,.48)';c.shadowBlur=Math.max(1,t.size*.085);c.shadowOffsetY=Math.max(.5,t.size*.025)}
 c.fillStyle=ink;c.textBaseline='middle';c.textAlign=t.align||'center'
 const origin=t.align==='left'?box.x:t.align==='right'?box.x+box.w:t.x
 box.lines.forEach((l,i)=>c.fillText(l,origin,box.y+(i+.5)*box.step,box.w))
 c.restore()
}

let textMode=false,compare=false
function updateTabs(){
 $('picsTab').textContent='图片 '+doc.slots.filter(visibleLayer).length;$('txtTab').textContent='文字 '+doc.texts.filter(visibleLayer).length
 $('picsTab').classList.toggle('on',!textMode);$('txtTab').classList.toggle('on',textMode)
 $('typeSearch').hidden=!textMode
 $('pendingCount').textContent='仅看待校对 · '+doc.texts.filter(t=>t.review&&visibleLayer(t)).length
 $('extract').hidden=!doc.bg||doc.scanned||doc.erasures?.length
 $('boxText').hidden=$('original').hidden=!doc.bg
 $('batch').hidden=editing||textMode;$('add').hidden=!editing||textMode
 $('count').textContent=doc.scanned?'已拆分文字':''
}
function visibleLayers(){
 if(!textMode)return doc.slots.filter(visibleLayer)
 let s=$('findText').value.trim().toLowerCase()
 return doc.texts.filter(t=>visibleLayer(t)&&(!$('needReview').checked||t.review)&&t.t.toLowerCase().includes(s))
}
function showLayerMode(v){
 textMode=v;setDraw(false);updateTabs()
 const arr=visibleLayers()
 selected=arr.includes(selected)?selected:arr[0];rememberSelection()
 layerList();marks();panel();scrollList()
 railMode(false);$('properties').scrollTop=0
}
function compareSource(on){
 if(compare===on)return
 compare=on;$('original').classList.toggle('tint',on);$('original').textContent=on?'返回编辑':'对照原图'
 $('marks').hidden=on;$('right').inert=on
 paint();marks()
}
function manualBox(box){
 let m=makeCaption(doc,{...box,t:'',confidence:0})
 // A blank manual caption is an erase operation until the user types.
 const patch=doc.erasures.at(-1);patch.style='manual'
 m.review=true;m.t='';m.font='song';m.maxW=box.w
 selected=m;textMode=true;$('needReview').checked=false;$('findText').value=''
 setDraw(false);commit();openProps();$('words').focus()
}
function registerTypes(){
 $('original').onclick=()=>compareSource(!compare)
 $('picsTab').onclick=()=>{compareSource(false);showLayerMode(false)}
 $('txtTab').onclick=()=>{compareSource(false);showLayerMode(true)}
 $('findText').oninput=$('needReview').onchange=()=>{layerList();$('list').scrollTop=0}
 $('boxText').onclick=()=>{
  compareSource(false)
  if(drawing==='type'){setDraw(false);return}
  setDraw('type');closeSides();toast('拖框包住原字，留出少量背景，然后输入文字')
 }
 $('extract').onclick=run(async()=>{
  compareSource(false);await recognizeDoc(doc);busy=false;closeDialog()
  showLayerMode(true);commit()
  toast(doc.texts.length?'已拆分文字，请与原图对照':'未检出文字，请使用框选补字')
 })
}
function editTypePanel(r){
 const m=doc.erasures?.find(b=>b.id===r.mask)
 const field=(id,name,val,min,max,step=1)=>'<div><label>'+name+'</label><input type="number" id="'+id+'" min="'+min+'" max="'+max+'" step="'+step+'" value="'+val+'"></div>'
 const pair=(a,b)=>'<div class="pair">'+a+b+'</div>'
 let html='<div class="padded"><div class="row between"><h3>文字属性</h3>'+(m?'<button class="plain" id="proof">'+(r.review?'标为已校对':r.proofed?'已校对 ✓':'标记待校对')+'</button>':'')+'</div>'
 if(m)html+='<div id="sourceClip"></div><div class="sub">'+(r.review?'请对照原字校正':'原字对照')+(r.confidence!=null&&r.confidence>0?' · 置信度 '+Math.round(r.confidence*100)+'%':'')+'</div>'
 html+='<textarea class="full" id="words" placeholder="请输入原文或新文案" rows="3" maxlength="1500">'+esc(r.t)+'</textarea>'
 const actions='<div class="pair typeActions"><button id="copyText">复制文字</button><button id="remove" class="red">'+icon('trash')+'删除文字</button></div>'
 if(!m)html+=actions
 html+='<div class="pair"><div><label>字体</label><select id="font"><option value="song">宋体</option><option value="hei">黑体</option><option value="en">Georgia</option><option value="kai">楷体</option><option value="arial">Arial</option></select></div>'+field('sizeText','字号',r.size,1,doc.w)+'</div>'
 html+=pair('<div><label>颜色</label><input type="color" id="ink" value="'+r.ink+'"></div>','<div><label>对齐</label><select id="align"><option value="left">左对齐</option><option value="center">居中</option><option value="right">右对齐</option></select></div>')
 html+='<div class="row"><label><input type="checkbox" id="bold"> 加粗</label><label><input type="checkbox" id="italic"> 斜体</label><label><input type="checkbox" id="vertical"> 竖排</label></div>'
 html+=pair(field('tracking','字距',r.tracking||0,-10,100,.5),field('leading','行距倍数',r.leading||1.2,.5,4,.1))
 html+=pair(field('maxW','最大宽度',r.maxW||doc.w,1,doc.w),'<div><label>位置</label><button class="full" id="centerText">水平居中</button></div>')
 html+=pair(field('posX','中心 X',r.x,0,doc.w,.5),field('posY','中心 Y',r.y,0,doc.h,.5))
 if(m)html+='<details class="repair"><summary>原字擦除设置</summary><label>背景修复</label><select id="repair"><option value="auto">周边颜色补全</option><option value="photo">照片纹理修复</option><option value="flat">纯色覆盖</option></select>'+pair(field('pad','扩大范围',m.pad||0,0,40),'<div><label>覆盖色</label><input id="flat" type="color" value="'+(m.flat||'#ffffff')+'"></div>')+'<button class="full" id="revertText">还原到底图</button><small>误识别的图案可以还原。删除文字会保留擦除效果。</small></details>'
 html+=(m?actions:'')+'</div>'
 $('properties').innerHTML=html
 const pal=harmony.palette(doc)
 const linkedColor=harmony.linkedInk({...r,fixedInk:false},pal,{m})
 if(pal&&linkedColor!==r.ink){
  $('ink').value=r.fixedInk?r.ink:linkedColor
  $('ink').parentElement.parentElement.insertAdjacentHTML('afterend','<label><input type="checkbox" id="followInk"> 文字颜色跟随页面配色</label>')
  $('followInk').checked=!r.fixedInk
  $('followInk').onchange=()=>{
   if($('followInk').checked)delete r.fixedInk
   else r.fixedInk=true
   commit()
  }
 }
 if(m){
  $('sourceClip').append(samplePatch(doc,m).canvas)
  $('proof').classList.toggle('tint',!!r.review)
  $('proof').onclick=()=>{r.review=!r.review;r.proofed=!r.review;commit();if($('needReview').checked&&!r.review&&visibleLayers().length){selectLayer(visibleLayers()[0]);jump()}}
  $('repair').value=m.kind
  for(let k of ['repair','pad','flat'])$(k).onchange=()=>{
   m[k==='repair'?'kind':k]=k==='pad'?clamp(+$(k).value,0,40):$(k).value
   if(k==='flat')m.kind=$('repair').value='flat'
   if(m.kind==='flat')m.flat=$('flat').value
   record();paint()
  }
  $('revertText').onclick=()=>{doc.erasures.splice(doc.erasures.indexOf(m),1);removeLayer()}
 }
 $('font').value=r.font;$('align').value=r.align||'center'
 for(let k of ['bold','italic','vertical']){
  $(k).checked=!!r[k];$(k).onchange=()=>{r[k]=$(k).checked;record();marks();paint()}
 }
 for(let id of ['words','font','ink','sizeText','tracking','leading','posX','posY','maxW','align']){
  const key=({words:'t',sizeText:'size',posX:'x',posY:'y'})[id]||id,el=$(id)
  el.oninput=()=>{
   if(el.type==='number'&&!el.value)return
   if(key==='ink'){
    r.fixedInk=true
    if($('followInk'))$('followInk').checked=false
   }
   r[key]=el.type==='number'?clamp(+el.value,+el.min,+el.max):el.value
   schedulePaint(r);marks();syncButtons()
  }
  el.onchange=()=>{if(el.type==='number')el.value=r[key];record();layerList();scrollList()}
 }
 $('remove').onclick=removeLayer
 $('centerText').onclick=()=>{r.x=doc.w/2;commit()}
 $('copyText').onclick=()=>{
  const copy={...r,y:clamp(r.y+r.size*1.4,0,doc.h),review:false};delete copy.mask
  doc.texts.splice(doc.texts.indexOf(r)+1,0,copy);selected=copy;$('needReview').checked=false;commit()
 }
}

// Remove a high-contrast text mask and its anti-aliased rim from a textured photo.
// Fill from the boundary inward in synchronous rings, followed by local relaxation.
function inpaintPhoto(p,lum,w,h,light,fg){
 let n=w*h,bad=new Uint8Array(n),seed=new Uint8Array(n),front=[],touched=[]
 const around=[-1,1,-w,w,-w-1,-w+1,w-1,w+1]
 for(let i=0;i<n;i++){
  let x=i%w,y=(i-x)/w,mean=0,count=0
  for(let dy=-4;dy<=4;dy+=2)for(let dx=-4;dx<=4;dx+=2){
   mean+=lum[clamp(y+dy,0,h-1)*w+clamp(x+dx,0,w-1)];count++
  }
  const contrast=(light?1:-1)*(lum[i]-mean/count)
  if((light?lum[i]>Math.min(242,fg-14):lum[i]<Math.max(36,fg+16))||contrast>36||contrast>14&&(light?lum[i]>200:lum[i]<55))seed[i]=1
 }
 for(let i=0;i<n;i++)if(seed[i]){
  let x=i%w,y=(i-x)/w
  for(let a=Math.max(y-2,0);a<=Math.min(y+2,h-1);a++)
   for(let b=Math.max(x-2,0);b<=Math.min(x+2,w-1);b++)bad[a*w+b]=1
 }
 function avg(i,onlyGood){
  let x=i%w,r=0,g=0,b=0,m=0
  for(let k of around){
   let j=i+k
   if(j<0||j>=n||Math.abs(j%w-x)>1||(onlyGood&&bad[j]))continue
   r+=p[4*j];g+=p[4*j+1];b+=p[4*j+2];m++
  }
  if(m){p[4*i]=r/m;p[4*i+1]=g/m;p[4*i+2]=b/m}
 }
 for(let i=0;i<n;i++)if(bad[i]){
  touched.push(i)
  if(around.some(k=>bad[i+k]===0)){bad[i]=2;front.push(i)}
 }
 while(front.length){
  for(let i of front)avg(i,true)
  let next=[]
  for(let i of front){
   bad[i]=0
   for(let k of around)if(bad[i+k]===1){bad[i+k]=2;next.push(i+k)}
  }
  front=next
 }
 for(let pass=0;pass<5;pass++)for(let i of touched)avg(i,false)
}
function softenFill(p,w,h){
 let tmp=p.slice()
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  const i=y*w+x
  for(let k=0;k<3;k++){
   let sum=0
   for(let a=-3;a<=3;a++)sum+=tmp[4*(clamp(y+(h>w?a:0),0,h-1)*w+clamp(x+(w>=h?a:0),0,w-1))+k]
   p[i*4+k]=sum/7
  }
 }
}

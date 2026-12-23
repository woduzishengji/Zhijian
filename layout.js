"use strict";
const $=id=>document.getElementById(id), clamp=(v,a,b)=>Math.max(a,Math.min(b,v)), num=i=>String(i+1).padStart(2,'0')
const canvas=(width,height)=>Object.assign(document.createElement('canvas'),{width,height})
const uid=()=>Date.now().toString(36)+Math.random().toString(36).slice(2)
const bundled={warm:'assets/warm.jpg',blue:'assets/blue.png',dusk:'assets/dusk.jpg'}
const images=new Map()
async function decode(src){
 const im=new Image()
 im.src=src
 try{await im.decode()}catch{throw Error('图片无法读取，请检查格式和尺寸。')}
 return im
}
async function hydrate(d){
 for(const [k,src] of Object.entries(d.assets||{})) if(!images.has(k)) images.set(k,await decode(src))
}
const fonts={kai:'KaiTi,STKaiti,serif',arial:'Arial,sans-serif',song:'"STSong","Songti SC",SimSun,serif',hei:'"Microsoft YaHei","PingFang SC",sans-serif',en:'Georgia,serif'}
const create=(name,x,y,w,h,shape='rect',rad=0)=>({name,x,y,w,h,shape,rad:Math.round(rad),z:100,dx:50,dy:50})
const slot=(name,x,y,w,h,key,shape,rad,zoom=100,dx=50,dy=50)=>({...create(name,x,y,w,h,shape,rad),base:key,z:zoom,dx,dy})
const label=(t,x,y,size,ink='#44392f',font='song',bold=false,italic=false)=>({t,x,y,size,ink,font,bold,italic})
const warmFrames=[
 ['首屏主图',0,356,658,686],['拱形场景',36,1500,585,744,'arch'],
 ['卧室全景',0,2614,658,876],['印花特写',60,3983,541,620,'round',36],
 ['双面展示',36,7594,586,736,'round',37],['A 面花色',204,8569,223,101,'round',18],
 ['B 面花色',204,8672,223,101,'round',18],['床品近景',0,8836,658,659],
 ['左侧对比',37,9853,275,330,'left',78],['右侧对比',325,9853,276,392],
 ['侧面全景',0,10369,658,759],['铺床效果',36,11626,586,693,'round',37],
 ['正面全景',0,12615,658,707],['床单细节',41,13560,566,420,'round',20],['枕套细节',41,14044,566,442,'round',20]
]
// Percent crop anchors for filling the supplied bedding layout from one full-bed photograph.
const warmCrops=[
 [100,50,57],[116,44,63],[135,39,58],[242,80,68],[122,26,51],
 [197,82,69],[230,13,53],[130,50,64],[186,6,44],[215,75,70],
 [111,85,68],[118,34,42],[102,50,65],[206,96,92],[244,1,38]
]
function warmSlots(w=658,h=15545){
 return warmFrames.map(([n,x,y,a,b,k,r],i)=>({...create(n,Math.round(x*w/658),Math.round(y*h/15545),Math.round(a*w/658),Math.round(b*h/15545),k,(r||0)*w/658),suggested:warmCrops[i]}))
}
const makeDoc=(name,w,h,paper,slots,texts=[],bg=null)=>({name,w,h,paper,slots,texts,bg,kind:'template',assets:{}})
function presets(){
 const blue='#435e7c',brown='#613d2f',cream='#fdf8ec',sage='#3e5649'
 const warm=makeDoc('暖冬磨毛四件套',658,15545,'#fff',warmSlots(),[],'warm')
 warm.slots[0].blend=true
 installText(warm,reviewedWarm(warm))
 let flower=makeDoc('蓝花小调',750,2520,'#fbf7ef',[
  {...slot('首屏整床',0,0,750,938,'blue'),fade:true},slot('拱形近景',78,1160,594,594,'blue','arch',0,147,48,38),
  slot('左侧细节',45,2010,318,342,'blue','rect',0,270,68,74),slot('右侧细节',387,2010,318,342,'blue','rect',0,445,12,39)
 ],[label('T H E   B E D D I N G   C O L L E C T I O N',375,47,16,blue,'en'),label('蓝花小调',375,111,65,blue,'song',true),label('把一小片春天，铺在床上',375,177,24,blue),label('Living space',375,1010,46,blue,'en',false,true),label('碎花与细条纹',375,1075,43),label('翻过被角，露出一抹浅蓝',375,1825,29),label('花色细节',375,1958,42),label('奶白底 · 蓝色小花',204,2398,25),label('雾蓝细条纹',546,2398,25),label('D E T A I L S     /     0 1   +   0 2',375,2468,16,blue,'en')])
 let dusk=makeDoc('暮色花影',750,2730,'#f5efe5',[
  slot('卧室全景',0,0,750,970,'dusk'),slot('枕面纹理',42,1200,325,443,'dusk','rect',0,235,1,32),slot('被套细节',383,1200,325,443,'dusk','rect',0,210,78,78),
  slot('铺床效果',42,1815,666,810,'dusk')
 ],[label('暮 色 花 影',375,1065,50,brown),label('柔和的棕调，安静的夜晚',375,1133,25,brown),label('Textile Details',375,1720,47,brown,'en',false,true),label('暖棕与碎花  /  两面搭配',375,2674,25,brown)])
 dusk.slots[0].shade=true
 dusk.texts.unshift(label('Dusk',185,128,114,cream,'en',false,true),label('暮 色 花 影',166,237,35,cream),label('H O M E    /    0 3',487,95,19,cream,'en'))
 let cotton=makeDoc('自然棉语',750,3020,'#f6f3ea',[
  slot('拱形主图',47,253,656,795,'blue','arch',0,183,24,64),
  slot('面料来源',0,1300,750,693,'warm'),slot('面料肌理',46,2210,658,716,'blue','round',18,215,58,73)
 ],[label('N A T U R A L    C O T T O N',375,62,18,sage,'en'),label('自 然 棉 语',375,144,61,sage,'song',true),label('柔软，来自每一朵棉花',375,218,25,sage),label('Cotton & Comfort',375,1144,54,sage,'en',false,true),label('亲肤柔软  ·  细腻触感',375,1220,30,sage),label('面料细节',375,2120,46,sage),label('F A B R I C    D E T A I L S',375,2972,17,sage,'en')])
 cotton.slots[1].crop=[0,5307,658,663]
 return [warm,flower,dusk,cotton].map((d,i)=>({...d,id:'preset'+i,builtin:true,date:-i}))
}
function round(r){
 const a=r.rad||0
 if(r.shape==='arch'){const q=Math.min(a||r.w/2,r.w/2,r.h);return [q,q,0,0]}
 if(r.shape==='round')return Math.min(a,r.w/2,r.h/2)
 if(r.shape==='left')return [a,0,0,0]
 return 0
}
function placement(r){
 const im=images.get(r.pic||r.base)
 if(!im)return
 const [sx,sy,sw,sh]=(!r.pic&&r.crop)||[0,0,im.width,im.height]
 const k=Math.max(r.w/sw,r.h/sh)*r.z/100,w=sw*k,h=sh*k
 return [im,sx,sy,sw,sh,r.x+(r.w-w)*r.dx/100,r.y+(r.h-h)*r.dy/100,w,h]
}
function drawSlot(c,r,d,area,pal){
 const args=placement(r)
 if(!args)return
 c.save()
 framePath(c,r);c.clip()
 harmony.photo(c,d,r,args,area)
 if(r.harmony&&r.z>=100){
  harmony.transition(c,d,r,pal,false)
  harmony.transition(c,d,r,pal,true)
 }
 if(r.fade||r.shade||(r.blend&&!r.harmony)){
  let color=r.shade?'46,30,21':r.blend?'222,211,193':pal?pal.paper.join(','):'252,249,239'
  let g=c.createLinearGradient(0,r.y,0,r.y+r.h*(r.blend?.12:.39))
  g.addColorStop(0,'rgba('+color+','+(r.shade?.69:r.blend?.95:.87)+')');g.addColorStop(1,'rgba('+color+',0)')
  c.fillStyle=g;c.fillRect(r.x,r.y,r.w,r.h)
 }
 c.restore()
}
function setFont(c,t){c.letterSpacing=(t.tracking||0)+'px';c.font=(t.italic?'italic ':'')+(t.bold?'bold ':'')+t.size+'px '+fonts[t.font]}
const meter=canvas(1,1).getContext('2d')
function bounds(t,d){
 if(t.t===undefined)return t
 return textBox(t,d)
}
function renderArea(d,x,y,w,h,f=1){
 if(d.visibleStrips)return renderStrips(d,x,y,w,h,f)
 let el=canvas(Math.max(1,Math.round(w*f)),Math.max(1,Math.round(h*f))),c=el.getContext('2d')
 c.scale(el.width/w,el.height/h);c.translate(-x,-y);c.fillStyle=d.paper;c.fillRect(x,y,w,h)
 c.imageSmoothingQuality='high'
 if(d.bg)c.drawImage(images.get(d.bg),x,y,w,h,x,y,w,h)
 const area={x,y,w,h},layerLinks=cleanBase(c,d,area),pal=harmony.palette(d)
 erasePhotos(c,d,area)
 harmony.decorate(c,d,pal)
 for(let r of d.slots)if(overlaps(r,area))drawSlot(c,r,d,area,pal)
 for(let t of d.texts){
  let box=bounds(t,d)
  if(box.y>=y+h||box.y+box.h<=y)continue
  printText(c,t,d,layerLinks.get(t),pal)
 }
 return el
}
function cover(d){return renderArea(d,0,0,d.w,Math.min(d.h,Math.round(d.w*1.15)),600/d.w).toDataURL('image/jpeg',.91)}
function thumbnail(d,r,width=96){
 if(!r)return
 let f=Math.min(width/r.w,width*1.3/r.h)
 return renderArea(d,r.x,r.y,r.w,r.h,f)
}
let W,H
function analyze(im,seams=[]){
 W=im.width;H=im.height
 if(Math.abs(H/W-15545/658)<.28){
  function sample(img){
   let c=canvas(38,720).getContext('2d');c.imageSmoothingQuality='high';c.drawImage(img,0,0,38,720)
   return c.getImageData(0,0,38,720).data
  }
  let a=sample(im),b=sample(images.get('warm')),err=0
  for(let i=0;i<a.length;i++)err+=Math.abs(a[i]-b[i])
  if(err/a.length<6){let arr=warmSlots(W,H);arr[0].blend=true;return arr}
 }
 let boxes=photographBoxes(im).filter(r=>r.photo||r.w*r.h>W*W*.1).slice(0,150)
 boxes=detectFrames(im,boxes).boxes
 // Snap adjacent full-width photo bands to real file boundaries. Keep whitespace gaps.
 for(const y of seams){
  const pairs=boxes.filter(r=>r.w>.93*W)
  const before=pairs.find(r=>r.y<y-W*.15&&Math.abs(r.y+r.h-y)<W*.12)
  const after=pairs.find(r=>r.y+r.h>y+W*.15&&Math.abs(r.y-y)<W*.12)
  if(before&&after&&before!==after&&Math.abs(before.y+before.h-after.y)<W*.02){
   before.h=y-before.y;after.h+=after.y-y;after.y=y
  }else{
   const span=pairs.find(r=>r.y<y-W*.23&&r.y+r.h>y+W*.23)
   if(span){
    boxes.splice(boxes.indexOf(span)+1,0,{...span,y,h:span.y+span.h-y})
    span.h=y-span.y
   }
  }
 }
 return boxes.slice(0,150).map((r,i)=>({...r,sourceFrame:frameOf(r),name:'商品图 '+num(i)}))
}

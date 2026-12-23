"use strict"
// Geometry is in source pixels. A frame's original footprint never follows a later resize.
function frameOf({x,y,w,h,shape,rad,outline}){
 return outline?{x,y,w,h,shape,rad,outline}:{x,y,w,h,shape,rad}
}
function intersectionArea(a,b){
 return Math.max(0,Math.min(a.x+a.w,b.x+b.w)-Math.max(a.x,b.x))*
        Math.max(0,Math.min(a.y+a.h,b.y+b.h)-Math.max(a.y,b.y))
}
// Independent proposal pass for inset pictures. Estimate a paper colour and
// noise floor for each row from both margins, including dark and tinted paper.
// Join 4-connected foreground runs, keeping adjacent pictures separate.
function insetProposals(im){
 const f=Math.min(1,420/im.width,24000/im.height),w=Math.round(im.width*f),h=Math.round(im.height*f)
 if(w<40||h<28)return []
 const ctx=canvas(w,h).getContext('2d',{willReadFrequently:true})
 ctx.imageSmoothingQuality='high';ctx.fillStyle='#fff';ctx.fillRect(0,0,w,h);ctx.drawImage(im,0,0,w,h)
 const p=ctx.getImageData(0,0,w,h).data,mask=new Uint8Array(w*h),stack=new Int32Array(w*h)
 const m=Math.max(2,Math.round(w*.012))
 for(let y=0;y<h;y++){
  let noise=0
  const start=y*w
  const left=[0,0,0],right=[0,0,0]
  for(let j=0;j<m;j++){
   for(let k=0;k<3;k++){
    left[k]+=p[(start+j)*4+k]/m
    right[k]+=p[(start+w-1-j)*4+k]/m
   }
  }
  for(let j=0;j<m*2;j++){
   const i=(start+(j<m?j:w-1-(j-m)))*4
   const [a,b,c]=j<m?left:right
   noise+=Math.max(Math.abs(p[i]-a),Math.abs(p[i+1]-b),Math.abs(p[i+2]-c))
  }
  const limit=Math.max(9,noise/(2*m)*2.6+5)
  if(limit>52)continue
  const da=(right[0]-left[0])/(w-1),db=(right[1]-left[1])/(w-1),dc=(right[2]-left[2])/(w-1)
  for(let x=0;x<w;x++){
   const i=(start+x)*4
   if(Math.max(Math.abs(p[i]-left[0]-x*da),Math.abs(p[i+1]-left[1]-x*db),Math.abs(p[i+2]-left[2]-x*dc))>limit)mask[start+x]=1
  }
 }
 const found=[],lo=new Int32Array(h),hi=new Int32Array(h),tags=new Int32Array(h).fill(-1)
 for(let i=0;i<mask.length;i++)if(mask[i]){
  let l=w,r=0,t=Math.floor(i/w),b=t,n=0,size=0
  stack[size++]=i;mask[i]=0
  while(size){
   const j=stack[--size],x=j%w,y=Math.floor(j/w)
   if(tags[y]!==i){tags[y]=i;lo[y]=hi[y]=x}
   else{lo[y]=Math.min(lo[y],x);hi[y]=Math.max(hi[y],x)}
   n++;l=Math.min(l,x);r=Math.max(r,x);b=Math.max(b,y)
   if(x&&mask[j-1]){mask[j-1]=0;stack[size++]=j-1}
   if(x<w-1&&mask[j+1]){mask[j+1]=0;stack[size++]=j+1}
   if(mask[j-w]){mask[j-w]=0;stack[size++]=j-w}
   if(mask[j+w]){mask[j+w]=0;stack[size++]=j+w}
  }
  r++;b++
  const width=r-l,height=b-t
  if(l<1||r>=w||width<w*.1||height<w*.1||n<w*w*.024||n<width*height*.48||height>width*5)continue
  const X=x=>Math.round(x*im.width/w),Y=y=>Math.round(y*im.height/h)
  const candidate={...create('',X(l),Y(t),X(r)-X(l),Y(b)-Y(t)),photo:true}
  // For clean convex silhouettes a polygon is more faithful than forcing
  // e.g. a skewed ellipse or a diamond into an axis-aligned primitive.
  const contour=[]
  function point(x,y){
   while(contour.length>1){
    const [a,b]=contour.at(-2),[u,v]=contour.at(-1)
    if((u-a)*(y-v)-(v-b)*(x-u)<0)break
    contour.pop()
   }
   contour.push([x,y])
  }
  for(let y=t;y<b;y++){point(lo[y],y);point(lo[y],y+1)}
  for(let y=b-1;y>=t;y--){point(hi[y]+1,y+1);point(hi[y]+1,y)}
  let area=0,samples=0,hits=0
  contour.forEach(([x,y],i)=>{
   const [a,b]=contour.at(i-1),length=Math.hypot(x-a,y-b)
   area+=x*b-y*a
   // Reject artificial cuts where a component touches a page margin.
   for(let j=.5;j<length;j+=2){
    const u=a+(x-a)*j/length,v=b+(y-b)*j/length
    const nx=(y-b)*2/length,ny=(a-x)*2/length
    const idx=sign=>4*(clamp(Math.floor(v+ny*sign),0,h-1)*w+clamp(Math.floor(u+nx*sign),0,w-1))
    const q=idx(1),z=idx(-1)
    if(Math.max(Math.abs(p[q]-p[z]),Math.abs(p[q+1]-p[z+1]),Math.abs(p[q+2]-p[z+2]))>12)hits++
    samples++
   }
  })
  if(contour.length>=4&&contour.length<=180&&area>0&&n*2/area>.96&&n<width*height*.94&&hits>samples*.87)
   candidate.outline=contour.map(([x,y])=>[Math.round(10000*(x-l)/width),Math.round(10000*(y-t)/height)])
  found.push(candidate)
 }
 return found.slice(0,150)
}
// Seek changes across each boundary, preferring stable paper outside the
// frame. The same score is used for all candidate shapes and polarities.
function refineFrame(im,r,inset=false){
 const margin=Math.ceil(Math.min(r.w,r.h)*.19)+5
 const x0=Math.max(0,r.x-margin),y0=Math.max(0,r.y-margin)
 const sw=Math.min(im.width,r.x+r.w+margin)-x0,sh=Math.min(im.height,r.y+r.h+margin)-y0
 const scale=Math.min(1,1350/Math.max(sw,sh)),w=Math.round(sw*scale),h=Math.round(sh*scale)
 if(w<16||h<16)return 0
 const c=canvas(w,h).getContext('2d',{willReadFrequently:true})
 c.imageSmoothingQuality='high';c.fillStyle='white';c.fillRect(0,0,w,h);c.drawImage(im,x0,y0,sw,sh,0,0,w,h)
 const p=c.getImageData(0,0,w,h).data
 const diff=(i,j)=>Math.max(Math.abs(p[i]-p[j]),Math.abs(p[i+1]-p[j+1]),Math.abs(p[i+2]-p[j+2]))
 // Edges in order left, right, top, bottom, with exclusive right and bottom.
 const box=[Math.round((r.x-x0)*w/sw),Math.round((r.x+r.w-x0)*w/sw),Math.round((r.y-y0)*h/sh),Math.round((r.y+r.h-y0)*h/sh)]
 function edge(side,u,v){
  const size=side<2?w:h,dir=side%2?-1:1
  if(u<=0||u>=size)return 0
  const i=4*(side<2?v*w+u:u*w+v),step=side<2?4:4*w
  const a=i-(side%2?step:0),b=a-dir*step
  const change=diff(a,b)
  if(u<3||u>size-3)return Math.min(1,change/35)
  const spread=diff(a+dir*step,b-dir*step),noise=diff(b,b-2*dir*step)
  return (.68*Math.min(1,change/32)+.32*Math.min(1,spread/42))/(1+noise/32)
 }
 const seed=box.slice(),min=Math.min(box[1]-box[0],box[3]-box[2])
 for(let s=0;s<4;s++){
  const size=s<2?w:h,base=box[s],start=box[s<2?2:0],end=box[s<2?3:1]
  if(base===0||base===size)continue
  const radius=Math.round(min*(inset?.012:.165))+2
  let peak=.15,at=base
  for(let u=Math.max(1,base-radius);u<=Math.min(size-1,base+radius);u++){
   let sum=0
   for(let k=0;k<41;k++){
    const v=Math.floor(start+(end-start)*(.42+.16*k/40))
    sum+=edge(s,u,v)+.42*(edge(s,u-1,v)+edge(s,u+1,v))
   }
   const score=sum/41/(1+Math.abs(u-base)/radius*.9)
   if(score>peak){peak=score;at=u}
  }
  if(peak<.26&&s%2===0&&base<min*.07&&[x0,y0][s>>1]===0)at=0
  if(peak<.26&&s%2===1&&size-base<min*.07&&(s===1?x0+sw===im.width:y0+sh===im.height))at=size
  box[s]=at
 }
 // Compete whole contours. Sample both axes so a dome with a flat
 // base cannot be confused with an ellipse. Oversample the corners.
 function score(shape,rad=0,coverage=null){
  const [l,b,t,d]=box,W=b-l,H=d-t
  let sum=0,n=0
  for(let s=0;s<4;s++){
   const span=s<2?H:W,base=box[s]
   const cut=base===0||base===(s<2?w:h)
   const left=s===0,top=s===2
   let hits=0
   for(let k=0;k<48;k++){
    const v=Math.floor(span*(.5-.4999*Math.cos((k+.5)*Math.PI/48)))
    const z=v+.5,dist=Math.min(z,span-z)
    let inset=0
    if(shape==='ellipse')inset=(s<2?W:H)*(.5-Math.sqrt(z/span*(1-z/span)))
    else if(shape!=='rect'){
     const corner=shape==='arch'?(s<2?z:top?dist:Infinity):shape==='left'?(left||top?z:Infinity):dist
     if(corner<rad)inset=rad-Math.sqrt(corner*(2*rad-corner))
    }
    const u=Math.round(base+(s%2?-inset:inset)),q=v+(s<2?t:l)
    if(cut&&inset<1)continue
    let value=edge(s,u,q)
    for(let j=1;j<=2;j++)value=Math.max(value,(1-.24*j)*Math.max(edge(s,u-j,q),edge(s,u+j,q)))
    if(value>.19)hits++
    sum+=value;n++
   }
   if(coverage&&!cut)coverage.push(hits/48)
  }
  return sum/Math.max(1,n)
 }
 let shape='rect',rad=0,best=score(shape)
 function test(k,a=0){
  const fit=score(k,a)
  if(fit>best+.002){shape=k;rad=a;best=fit}
 }
 const width=box[1]-box[0],height=box[3]-box[2],small=Math.min(width,height)
 if(small<10)return 0
 if(box[0]!==0||box[1]!==w||best<.65){
  test('ellipse')
  test('arch',Math.min(width/2,height))
  // If the photo meets the canvas, the outermost colour samples may
  // belong to the photo. Also test curves tangent to the canvas.
  if(!inset&&width>w*.82&&sw===im.width){
   const prev=[...box]
   box[0]=0;box[1]=w
   if(y0===0&&box[2]<small*.05)box[2]=0
   if(y0+sh===im.height&&h-box[3]<small*.05)box[3]=h
   const fit=score('ellipse')
   if(fit>best+.08&&fit>.48){shape='ellipse';best=fit;rad=0}
   else box.splice(0,4,...prev)
  }
  for(let i=1;i<=24;i++){
   const a=small*i/48
   test('round',a);test('left',a);test('arch',a)
  }
 }
 if(rad){
  const a=rad
  for(let i=Math.max(1,Math.floor(a-small/40));i<=Math.min(small/2,a+small/40);i++)test(shape,i)
 }
 // Repeating fabric, stripes and borders can produce stronger straight
 // edges inside the image. Keep the segmentation hypothesis in competition
 // independently on each axis, scoring the entire perimeter each time.
 if(inset){
  const snapped=box.slice()
  let winner=snapped
  for(const trial of [seed,[seed[0],seed[1],snapped[2],snapped[3]],[snapped[0],snapped[1],seed[2],seed[3]]]){
   box.splice(0,4,...trial)
   const before=best
   test(shape,rad);test('ellipse');test('rect')
   if(best>before)winner=trial
  }
  box.splice(0,4,...winner)
 }
 if(best<.22)return best
 for(let pass=0;pass<2;pass++)for(let s=0;s<4;s++){
  const base=box[s],size=s<2?w:h
  if(base===0||base===size)continue
  let at=base
  for(let j=-3;j<=3;j++){
   box[s]=clamp(base+j,0,size)
   const fit=score(shape,rad)
   if(fit>best+.0005){best=fit;at=box[s]}
  }
  box[s]=at
 }
 if(inset){
  const coverage=[]
  score(shape,rad,coverage)
  if(coverage.filter(v=>v<.48).length>0&&best<.55)return 0
 }
 const x=x0+Math.round(box[0]*sw/w),y=y0+Math.round(box[2]*sh/h)
 let fw=x0+Math.round(box[1]*sw/w)-x,fh=y0+Math.round(box[3]*sh/h)-y
 if(shape==='ellipse'&&Math.abs(fw-fh)<=Math.max(2,Math.min(fw,fh)*.006)){
  shape='circle';fw=fh=Math.min(Math.max(fw,fh),im.width-x,im.height-y)
 }
 Object.assign(r,{x,y,w:fw,h:fh,shape,rad:Math.round(rad/scale)})
 return best
}

// Reconcile colour components with the texture pass. Keep the original
// detector's index for old documents, where order and manual edits matter.
function detectFrames(im,coarse){
 const components=insetProposals(im).filter(r=>{
  const raw=frameOf(r),fit=refineFrame(im,r,true)
  if(fit<.27&&raw.outline){
   Object.assign(r,raw,{shape:'contour'})
   return true
  }
  delete r.outline
  return fit>.27
 })
 const accepted=[],byIndex=[]
 for(const [i,seed] of coarse.entries()){
  const area=seed.w*seed.h
  const hits=components.filter(r=>{
   const a=intersectionArea(seed,r),b=r.w*r.h
   return a>.62*Math.min(area,b)&&a>.29*Math.max(area,b)
  }).sort((a,b)=>intersectionArea(seed,b)-intersectionArea(seed,a))
  if(hits.length){
   byIndex[i]=hits[0]
   for(const hit of hits)if(!accepted.includes(hit))accepted.push(hit)
  }else{
   const r={...seed}
   refineFrame(im,r)
   byIndex[i]=r;accepted.push(r)
  }
 }
 for(const r of components)if(!accepted.includes(r)&&!accepted.some(a=>intersectionArea(a,r)>.3*Math.min(a.w*a.h,r.w*r.h)))accepted.push(r)
 return {boxes:accepted.sort((a,b)=>a.y-b.y||a.x-b.x),byIndex}
}
const legacyScans=new WeakMap()
function prepareFrames(d,editing){
 const im=images.get(d.bg)
 // Older templates ignored the radius field on arches, even if a
 // previous rounded-rectangle setting left a number in it.
 for(const r of d.slots)if(!r.sourceFrame&&r.shape==='arch'&&!r.homeFrame)r.rad=0
 if(im&&d.slots.some(r=>r.photo!==undefined&&!r.sourceFrame)){
  if(!legacyScans.has(im)){
   W=im.width;H=im.height
   const seeds=photographBoxes(im).filter(r=>r.photo||r.w*r.h>W*W*.1).slice(0,150)
   legacyScans.set(im,{seeds,byIndex:detectFrames(im,seeds).byIndex})
  }
  const {seeds,byIndex}=legacyScans.get(im)
  for(const r of d.slots)if(r.photo!==undefined&&!r.sourceFrame){
   const i=seeds.findIndex(s=>['x','y','w','h','shape','rad'].every(k=>s[k]===r[k]))
   if(i>=0)Object.assign(r,frameOf(byIndex[i]))
   else{
    // A moved or restyled legacy frame keeps its user-selected geometry.
    // Match only a unique nearby original for the separate cleanup pass.
    const same=seeds.map((s,j)=>intersectionArea(s,r)>.86*Math.max(s.w*s.h,r.w*r.h)?j:-1).filter(j=>j>=0)
    if(same.length===1)r.sourceFrame=frameOf(byIndex[same[0]])
   }
  }
 }
 for(const r of d.slots){
  if(!editing||r.photo!==undefined||r.suggested)r.sourceFrame??=frameOf(r)
  if(!editing)r.homeFrame??=frameOf(r)
 }
}
function framePath(c,r){
 c.beginPath()
 if(r.shape==='contour'&&r.outline){
  for(const [x,y] of r.outline)c.lineTo(r.x+r.w*x/10000,r.y+r.h*y/10000)
  c.closePath()
 }else if(r.shape==='circle'||r.shape==='ellipse')c.ellipse(r.x+r.w/2,r.y+r.h/2,r.w/2,r.h/2,0,0,Math.PI*2)
 else c.roundRect(r.x,r.y,r.w,r.h,round(r))
}
// Rebuild paper from samples strictly outside the original footprint. Use
// robust local medians to reject lettering and noise, then interpolate down
// the page. No replacement colour or alpha is needed to hide old pixels.
const paperRepairs=new WeakMap()
function framePaper(d,r,pad){
 const im=images.get(d.bg)
 if(paperRepairs.has(r))return paperRepairs.get(r)
 const side=8,rows=96,ctx=canvas(side*2,rows).getContext('2d',{willReadFrequently:true})
 ctx.imageSmoothingQuality='high'
 const strips=[]
 for(const x of [r.x-pad-side,r.x+r.w+pad]){
  if(x>=0&&x+side<=d.w&&!d.slots.some(s=>{
   const other=s.sourceFrame||s
   return other!==r&&overlaps(other,{x,y:r.y,w:side,h:r.h})
  }))strips.push(x)
 }
 if(!strips.length){
  // With no side margins, sample only uncovered neighbouring paper.
  const bands=[r.y-pad-side,r.y+r.h+pad].filter(y=>y>=0&&y+side<=d.h&&!d.slots.some(s=>overlaps(s.sourceFrame||s,{x:r.x,y,w:r.w,h:side})))
  if(!bands.length){paperRepairs.set(r,null);return null}
  bands.forEach((y,i)=>ctx.drawImage(im,r.x,y,r.w,side,0,i*rows/bands.length,side*2,rows/bands.length))
 }else strips.forEach((x,i)=>ctx.drawImage(im,x,r.y,side,r.h,i*side,0,side,rows))
 const data=ctx.getImageData(0,0,side*2,rows).data,colors=[]
 for(let j=0;j<8;j++)for(let col=0;col<2;col++){
  const start=strips.length===1?0:col*side
  const rgb=[0,1,2].map(k=>{
   const values=[]
   for(let y=j*12;y<(j+1)*12;y++)for(let x=start;x<start+side;x++)values.push(data[(y*side*2+x)*4+k])
   return values.sort((a,b)=>a-b)[values.length>>1]
  })
  colors.push(rgb)
 }
 const paper={colors}
 paperRepairs.set(r,paper);return paper
}
function repairFill(c,d,r,pad,samplingPad){
 const paper=framePaper(d,r,samplingPad)
 if(!paper)return d.paper
 if(!paper.patch){
  const colors=paper.colors.map(harmony.rgb)
  const patch=canvas(32,10),ctx=patch.getContext('2d')
  for(let y=0;y<10;y++){
   const j=clamp(y-1,0,7)*2,g=ctx.createLinearGradient(1,0,31,0)
   g.addColorStop(0,colors[j]);g.addColorStop(1,colors[j+1])
   ctx.fillStyle=g;ctx.fillRect(0,y,32,1)
  }
  paper.patch=patch
 }
 const fill=c.createPattern(paper.patch,'no-repeat')
 const sx=(r.w+pad*2)/30,sy=(r.h+pad*2)/8
 fill.setTransform(new DOMMatrix([sx,0,0,sy,r.x-pad-sx,r.y-pad-sy]))
 return fill
}
function erasePhotos(c,d,area,minPad=0){
 if(!d.bg)return
 for(const slot of d.slots){
  if(!slot.pic)continue
  const r=slot.sourceFrame||slot
  const samplingPad=r.shape==='rect'&&r.w===d.w?0:r.shape==='contour'?Math.ceil(2*Math.max(1,d.w/420,d.h/24000)):Math.max(2,Math.ceil(Math.min(r.w,r.h)*.003))
  const pad=Math.max(minPad,samplingPad)
  if(!overlaps(paddedBox(r,d,pad),area))continue
  const fill=repairFill(c,d,r,pad,samplingPad)
  c.save()
  // Never bleed into a touching neighbouring photo. Rounded edges need
  // a small additional rim to clear antialiasing and JPEG fringes.
  const outer=paddedBox(r,d,pad)
  for(const s of d.slots){
   if(slot===s)continue
   const a=s.sourceFrame||s
   if(!overlaps(outer,a))continue
   if(a.y>=r.y+r.h)outer.h=a.y-outer.y
   if(a.y+a.h<=r.y){const dy=a.y+a.h-outer.y;outer.y+=dy;outer.h-=dy}
   if(a.x>=r.x+r.w)outer.w=a.x-outer.x
   if(a.x+a.w<=r.x){const dx=a.x+a.w-outer.x;outer.x+=dx;outer.w-=dx}
  }
  c.beginPath();c.rect(outer.x,outer.y,outer.w,outer.h);c.clip()
  framePath(c,r);c.fillStyle=c.strokeStyle=fill;c.fill()
  if(pad){c.lineJoin=r.shape==='contour'?'round':'miter';c.lineWidth=pad*2;c.stroke()}
  c.restore()
 }
}

const freeAspect=new WeakSet()
const frameShapes={rect:'矩形',round:'圆角矩形',circle:'圆形',ellipse:'椭圆形',arch:'拱形',left:'左上圆角'}
function shapeOptions(r){
 const shapes=r.outline?{contour:'原图轮廓',...frameShapes}:frameShapes
 return '<label for="shape">图框形状</label><select id="shape">'+Object.entries(shapes).map(([key,name])=>'<option value="'+key+'">'+name+'</option>').join('')+'</select>'+
  (['round','left'].includes(r.shape)?'<label for="rad">圆角半径</label><input id="rad" type="number" min="0" value="'+r.rad+'">':'')
}
function resizeFrame(r,origin,width,height){
 const w=clamp(Math.round(width),1,doc.w),h=clamp(Math.round(height),1,doc.h)
 r.x=clamp(Math.round(origin.x+(origin.w-w)/2),0,doc.w-w)
 r.y=clamp(Math.round(origin.y+(origin.h-h)/2),0,doc.h-h)
 r.w=w;r.h=h
 r.rad=Math.round(origin.rad*Math.min(w/origin.w,h/origin.h))
}
function framePanel(r){
 const base=r.homeFrame
 const percent=Math.round(100*r.w/base.w),max=Math.floor(Math.min(doc.w/base.w,doc.h/base.h)*100)
 return '<div class="frameTools"><div class="row between"><h3>形状与尺寸</h3><button class="plain" id="resetFrame">恢复图框</button></div>'+
 shapeOptions(r)+range('frameSize','整体尺寸',percent,Math.min(5,percent),Math.max(max,percent))+
 '<div class="pair">'+['w','h'].map((k,i)=>'<div><label for="dim'+k+'">'+(i?'高度':'宽度')+'（px）</label><input type="number" min="1" id="dim'+k+'" value="'+r[k]+'"></div>').join('')+'</div>'+
 (r.shape==='circle'?'':'<label class="ratioLock"><input type="checkbox" id="lockRatio" checked> 锁定宽高比</label>')+
 '<div class="sub">拖动四角调整图框，拖动照片调整构图。</div></div>'
}
function bindFrame(r){
 $('shape').value=r.shape
 $('shape').onchange=()=>{
  r.shape=$('shape').value
  r.rad=['round','left'].includes(r.shape)?Math.round(Math.min(r.w,r.h)*.08):0
  if(r.shape==='circle'){
   const size=Math.min(r.w,r.h)
   resizeFrame(r,{...r},size,size)
  }
  commit()
 }
 if(!r.pic||editing)return
 if($('lockRatio')){
  $('lockRatio').checked=!freeAspect.has(r)
  $('lockRatio').onchange=()=>{if($('lockRatio').checked)freeAspect.delete(r);else freeAspect.add(r)}
 }
 $('resetFrame').onclick=()=>{Object.assign(r,r.homeFrame);commit()}
 if($('rad'))$('rad').onchange=()=>{r.rad=clamp(Math.round(+$('rad').value),0,Math.floor(Math.min(r.h,r.w)/2));commit()}
 const origin=frameOf(r)
 const slider=$('frameSize')
 slider.max=Math.max(+slider.value,Math.floor(100*Math.min(doc.w,doc.h*r.w/r.h)/r.homeFrame.w))
 slider.oninput=()=>{
  const w=r.homeFrame.w*slider.value/100
  resizeFrame(r,origin,w,w*origin.h/origin.w)
  $('dimw').value=r.w;$('dimh').value=r.h;$('frameSizev').textContent=slider.value+'%'
  marks();schedulePaint();syncButtons()
 }
 slider.onchange=()=>commit()
 for(const k of ['w','h'])$('dim'+k).onchange=()=>{
  const value=Math.round(+$('dim'+k).value)
  if(value<1){$('dim'+k).value=r[k];return}
  if(r.shape==='circle'||$('lockRatio').checked){
   const f=Math.min(value/r[k],doc.w/r.w,doc.h/r.h)
   resizeFrame(r,origin,r.w*f,r.h*f)
  }else resizeFrame(r,origin,k==='w'?value:r.w,k==='h'?value:r.h)
  commit()
 }
}
function resizeCorner(r,o,k,dx,dy){
 const left=k[0]==='0',up=k[1]==='0',min=Math.min(8,o.w,o.h)
 const maxW=left?o.x+o.w:doc.w-o.x,maxH=up?o.y+o.h:doc.h-o.y
 let w=clamp(o.w+(left?-dx:dx),min,maxW),h=clamp(o.h+(up?-dy:dy),min,maxH)
 if(o.shape==='circle'||(!editing&&$('lockRatio')?.checked)){
  const f=clamp((w*o.w+h*o.h)/(o.w*o.w+o.h*o.h),min/Math.min(o.w,o.h),Math.min(maxW/o.w,maxH/o.h))
  w=Math.round(o.w*f);h=Math.round(o.h*f)
 }
 r.x=left?o.x+o.w-w:o.x;r.y=up?o.y+o.h-h:o.y;r.w=w;r.h=h
 r.rad=Math.round(o.rad*Math.min(w/o.w,h/o.h))
}

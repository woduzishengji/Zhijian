// All analysis uses small reads of the original assets. No derived pixels in saved projects.
const harmony=(()=>{
 const defaults={light:50,edge:55}
 const swatches=new WeakMap(), references=new WeakMap(), analysis=new WeakMap(), papers=new WeakMap()
 const rgb=v=>'rgb('+v.map(Math.round).join(',')+')'
 function sample(im,box,w=48,h=w){
  const c=canvas(w,h).getContext('2d',{willReadFrequently:true})
  c.fillStyle='#fff';c.fillRect(0,0,w,h)
  c.imageSmoothingQuality='high'
  c.drawImage(im,...box,0,0,w,h)
  return c.getImageData(0,0,w,h).data
 }
 function cropBox(r){
  const [,sx,sy,sw,sh,x,y,w,h]=placement(r)
  return [sx+(r.x-x)*sw/w,sy+(r.y-y)*sh/h,r.w*sw/w,r.h*sh/h]
 }
 function profile(p){
  const hist=new Uint32Array(256),grey=new Uint8Array(p.length/4)
  let hot=0
  for(let i=0;i<grey.length;i++){
   const v=grey[i]=tone(p,4*i)
   hist[v]++;if(v>=240)hot++
  }
  function q(f){let n=f*grey.length;for(let i=0;i<256;i++)if((n-=hist[i])<=0)return i;return 255}
  return {grey,low:q(.08),mid:q(.5),high:q(.92),hot:hot/grey.length}
 }
 function ref(d,r){
  const key=[d.bg,r.base,r.x,r.y,r.w,r.h,r.prior?.z,r.prior?.dx,r.prior?.dy].join('/')
  if(references.get(r)?.key===key)return references.get(r).value
  const im=images.get(r.base||d.bg)
  if(!im)return null
  const origin=r.sourceFrame||r
  const box=r.base?cropBox({...r,...r.prior,pic:null}):[origin.x,origin.y,origin.w,origin.h]
  const value=profile(sample(im,box))
  references.set(r,{key,value})
  return value
 }
 // Compare a grid of possible crops to the template's coarse light/dark layout.
 // Prefer intact scenes; only zoom in substantially to exclude an overbright border.
 function compose(d,r){
  const im=images.get(r.pic),target=ref(d,r)
  const pos=(z,dx,dy)=>({z,dx,dy})
  const shared=d.slots.some(s=>s!==r&&s.pic===r.pic)
  if(shared&&r.suggested)return pos(...r.suggested)
  if(shared&&r.base&&r.prior?.z>105)return pos(r.prior.z,r.prior.dx,r.prior.dy)
  if(!target||target.high-target.low<12)return pos(100,50,50)
  const source=sample(im,[0,0,im.width,im.height],96)
  function brightEdge(side){
   let n=0
   for(let y=4;y<47;y++)for(let x=0;x<17;x++)if(tone(source,4*(y*96+(side===1?95-x:x)))>224)n++
   return n
  }
  const contrast=brightEdge(1)-brightEdge(-1)
  const windowSide=Math.abs(contrast)>135&&target.hot<.07?Math.sign(contrast):0
  const inset=r.w<d.w*.88&&r.w>d.w*.4
  const close=inset&&windowSide&&im.width>=r.w*1.3&&im.height>=r.h*1.3
  const zooms=close?[120,135,150]:[100,110,120]
  let best=Infinity,choice
  const get=(a,x,y)=>a[clamp(Math.floor(y*96),0,95)*96+clamp(Math.floor(x*96),0,95)]
  const src=profile(source).grey
  for(const z of zooms){
   const [,,w,h]=cropBox({...r,z})
   const xs=w>=im.width-.5?[50]:[0,15,30,50,70,85,100]
   const ys=h>=im.height-.5?[50]:[0,15,31,50,70,85,100]
   for(const dx of xs)for(const dy of ys){
    const x=(im.width-w)*dx/100,y=(im.height-h)*dy/100
    let loss=0,hot=0,detail=0
    for(let j=1;j<48;j+=3)for(let i=1;i<48;i+=3){
     const a=(x+w*(i+.5)/48)/im.width,b=(y+h*(j+.5)/48)/im.height
     const v=get(src,a,b),u=target.grey[j*48+i]
     loss+=Math.min(95,Math.abs(u-v))
     hot+=v>235?1:0
     if(i>5&&i<42&&j>5&&j<42)detail+=Math.min(32,Math.abs(v-get(src,a+.015,b)))
    }
    const preferred=close?(windowSide>0?0:100):50
    const score=loss/256+Math.max(0,hot/256-target.hot)*155-detail/260+
     Math.abs(z-(close?150:100))*.26+Math.abs(dx-preferred)*(close?.21:.075)+Math.abs(dy-(close?31:50))*(close?.48:.19)
    if(score<best){best=score;choice=pos(z,dx,dy)}
   }
  }
  return choice
 }
 // Chroma from mid-tones, weighted toward the centre of the product photo.
 function palette(d){
  const im=d.linked&&images.get(d.slots.find(r=>r.pic)?.pic)
  if(!im)return null
  if(swatches.has(im))return swatches.get(im)
  const p=sample(im,[0,0,im.width,im.height],64),bias=[0,0,0]
  let total=0
  for(let i=0;i<4096;i++){
   const j=i*4,l=tone(p,j),s=Math.max(p[j],p[j+1],p[j+2])-Math.min(p[j],p[j+1],p[j+2])
   if(l<38||l>232)continue
   const w=(.25+Math.min(s/36,1.5))*(1.2-Math.hypot(i%64-32,(i>>6)-34)/52)
   total+=w
   for(let k=0;k<3;k++)bias[k]+=(p[j+k]-l)*w
  }
  const tint=bias.map(v=>clamp(v/Math.max(1,total),-30,30))
  const paper=tint.map(v=>clamp(245+v*.52,228,253)),ink=tint.map(v=>clamp(55+v*1.1,28,88))
  const value={paper,ink}
  swatches.set(im,value);return value
 }
 function linkedInk(t,pal,link){
  if(!pal||t.fixedInk||link?.m.kind==='photo'||!/^#[a-f0-9]{6}$/i.test(t.ink))return t.ink
  const base=t.ink.slice(1).match(/../g).map(v=>parseInt(v,16))
  const l=tone(base,0)
  if(l>138)return t.ink
  return '#'+base.map((v,k)=>clamp(Math.round(v*.25+(pal.ink[k]+(l-55)*.55)*.75),0,255).toString(16).padStart(2,'0')).join('')
 }
 // Low-resolution coverage mask keeps imported paper grain and untouched photographs.
 function paperLayer(d,pal){
  const im=images.get(d.bg)
  const key=pal.paper.join()+'|'+d.slots.map(s=>{
   const r=s.pic&&s.sourceFrame||s
   return [!!s.pic,r.x,r.y,r.w,r.h,r.shape,r.rad,r.outline].join()
  }).join('|')
  if(papers.get(im)?.key===key)return papers.get(im).layer
  const f=Math.min(1,240/d.w,4096/d.h),w=Math.max(1,Math.round(d.w*f)),h=Math.max(1,Math.round(d.h*f))
  const layer=canvas(w,h),c=layer.getContext('2d',{willReadFrequently:true})
  c.drawImage(im,0,0,w,h)
  // Derive the tint from repaired paper too. Downsampling the original
  // photo here would leave a coloured outline after the new frame shrinks.
  c.save();c.scale(w/d.w,h/d.h)
  erasePhotos(c,d,{x:0,y:0,w:d.w,h:d.h},Math.ceil(1.5/f))
  c.restore()
  const data=c.getImageData(0,0,w,h),p=data.data
  for(let i=0;i<p.length;i+=4){
   const l=tone(p,i),s=Math.max(p[i],p[i+1],p[i+2])-Math.min(p[i],p[i+1],p[i+2])
   const a=clamp((l-184)/48,0,1)*clamp((70-s)/36,0,1)
   for(let k=0;k<3;k++)p[i+k]=clamp(pal.paper[k]+(l-247)*.65,0,255)
   p[i+3]=a*155
  }
  c.putImageData(data,0,0)
  c.scale(w/d.w,h/d.h)
  for(const r of d.slots)if(!r.pic){framePath(c,r);c.save();c.clip();c.clearRect(r.x,r.y,r.w,r.h);c.restore()}
  papers.set(im,{key,layer});return layer
 }
 function decorate(c,d,pal){
  if(!pal)return
  if(d.bg)c.drawImage(paperLayer(d,pal),0,0,d.w,d.h)
  else{
   c.save();c.globalAlpha=.76;c.fillStyle=rgb(pal.paper);c.fillRect(0,0,d.w,d.h);c.restore()
  }
 }
 // A bounded, shared RGB offset preserves channel differences and avoids clipping.
 function curve(d,r){
  const key=[r.pic,r.w,r.h,r.z,r.dx,r.dy,r.harmony.light].join('/')
  if(analysis.get(r)?.key===key)return analysis.get(r).lut
  const a=profile(sample(images.get(r.pic),cropBox(r))),b=ref(d,r)||a
  const amount=clamp(r.harmony.light,0,100)/100,lut=new Int8Array(256)
  const low=clamp((b.low-a.low)*.38,-15,18),mid=clamp((b.mid-a.mid)*.20,-12,12),high=clamp((b.high-a.high)*.35,-16,10)
  for(let l=0;l<256;l++){
   const offset=l<a.mid?mid+(low-mid)*clamp((a.mid-l)/Math.max(32,a.mid-a.low),0,1):
    mid+(high-mid)*clamp((l-a.mid)/Math.max(32,a.high-a.mid),0,1)
   lut[l]=Math.round(amount*offset*Math.min(1,l/28,(255-l)/28))
  }
  analysis.set(r,{key,lut});return lut
 }
 // Bound memory to intersecting strips, including for large PDF exports.
 function photo(c,d,r,args,area){
  if(!r.harmony?.light)return c.drawImage(...args)
  const lut=curve(d,r)
  const x=Math.max(r.x,area.x),y=Math.max(r.y,area.y)
  const w=Math.min(r.x+r.w,area.x+area.w)-x,h=Math.min(r.y+r.h,area.y+area.h)-y
  if(w<=0||h<=0)return
  const t=c.getTransform(),nx=Math.max(1,Math.round(w*t.a)),ny=Math.max(1,Math.round(h*t.d))
  const a=canvas(nx,ny),ctx=a.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.scale(nx/w,ny/h);ctx.translate(-x,-y);ctx.drawImage(...args)
  const data=ctx.getImageData(0,0,nx,ny),p=data.data
  for(let j=0;j<p.length;j+=4){
   const delta=clamp(lut[tone(p,j)],-Math.min(p[j],p[j+1],p[j+2]),255-Math.max(p[j],p[j+1],p[j+2]))
   p[j]+=delta;p[j+1]+=delta;p[j+2]+=delta
  }
  ctx.putImageData(data,0,0)
  c.drawImage(a,x,y,w,h);a.width=0
 }

 // Sample the actual boundary, not the old photo underneath it. Both touching
 // photos see the same transition row, even across preview or PDF strip cuts.
 const seams=new WeakMap()
 function rim(r,bottom){
  const [x,y,w,h]=cropBox(r),height=Math.min(h,Math.max(1,h*.008))
  return sample(images.get(r.pic),[x,y+(bottom?h-height:0),w,height],64,1)
 }
 function transition(c,d,r,pal,bottom){
  const strength=clamp(r.harmony.edge,0,100)/100
  const y=r.y+(bottom?r.h:0),dir=bottom?-1:1
  if(!strength||y<=0||y>=d.h||r.h<24)return
  const original=r.sourceFrame
  if(d.bg&&original&&y>original.y&&y<original.y+original.h)return
  const wide=r.w>=d.w*.96
  const next=wide&&d.slots.find(s=>s!==r&&s.pic&&s.harmony?.edge&&s.x===r.x&&s.w===r.w&&
   (bottom?s.y:s.y+s.h)===y)
  const key=[d.bg,r.x,y,r.w,r.h,r.harmony.edge,pal?.paper,next&&[next.pic,next.z,next.dx,next.dy,next.harmony.edge,r.pic,r.z,r.dx,r.dy]].join('/')
  if(!seams.has(r))seams.set(r,[])
  const cache=seams.get(r)
  if(cache[+bottom]?.key!==key){
   let band,continuous=false
   if(next){
    const a=rim(r,bottom),b=rim(next,!bottom)
    band=a.map((v,i)=>(v+b[i])/2)
   }else if(d.bg){
    const im=images.get(d.bg)
    band=sample(im,[r.x,bottom?y:y-1,r.w,1],64,1)
    const inside=sample(im,[r.x,bottom?y-1:y,r.w,1],64,1)
    let diff=0
    for(let i=0;i<256;i+=4)diff+=Math.abs(tone(band,i)-tone(inside,i))
    continuous=wide&&((r.blend&&!bottom)||diff/64<9)
    if(pal){
     const overlay=sampleOverlay(paperLayer(d,pal),d,r,y,bottom)
     for(let i=0;i<256;i++)if(i%4!==3)band[i]+=(overlay[i]-band[i])*overlay[i-i%4+3]/255
    }
   }else{
    band=new Uint8ClampedArray(256)
    const base=pal?.paper||sampleColor(d.paper)
    for(let i=0;i<256;i+=4)band.set([...base,255],i)
   }
   const amt=next?Math.min(strength,next.harmony.edge/100):strength
   const opacity=next||continuous?Math.min(1,amt*2):amt*(wide?.25:.085)
   const depth=Math.min(r.h,r.w)*(next?.045:continuous?.17:wide?.08:.06)*(.45+amt)
   const layer=canvas(64,64),ctx=layer.getContext('2d'),a=ctx.createImageData(64,64)
   for(let j=0;j<64;j++){
    const t=j/63,off=j*256
    a.data.set(band,off)
    for(let i=3;i<256;i+=4)a.data[off+i]=255*opacity*(1-t*t*(3-2*t))
   }
   ctx.putImageData(a,0,0)
   cache[+bottom]={key,layer,depth}
  }
  const {layer,depth}=cache[+bottom]
  c.save();c.translate(r.x,y);c.scale(1,dir);c.drawImage(layer,0,0,r.w,depth);c.restore()
 }
 function sampleOverlay(layer,d,r,y,bottom){
  const ctx=canvas(64,1).getContext('2d')
  ctx.drawImage(layer,r.x*layer.width/d.w,clamp(Math.floor(y*layer.height/d.h)+(bottom?1:-1),0,layer.height-1),r.w*layer.width/d.w,1,0,0,64,1)
  return ctx.getImageData(0,0,64,1).data
 }
 function sampleColor(color){
  const ctx=canvas(1,1).getContext('2d')
  ctx.fillStyle=color;ctx.fillRect(0,0,1,1)
  return ctx.getImageData(0,0,1,1).data.slice(0,3)
 }
 return {defaults,compose,palette,linkedInk,decorate,photo,transition,rgb}
})()

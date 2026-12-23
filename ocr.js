// PP-OCRv4 in local WASM. No image or model requests go to a server.
let enginePromise
function engineOCR(){
 if(!enginePromise)enginePromise=(async()=>{
  const bytes=k=>Uint8Array.from(atob(ocrFiles[k]),c=>c.charCodeAt(0))
  const path=URL.createObjectURL(new Blob([bytes('wasm')],{type:'application/wasm'}))
  ort.env.wasm.numThreads=1;ort.env.wasm.proxy=false
  ort.env.wasm.wasmPaths={'ort-wasm-simd.wasm':path,'ort-wasm.wasm':path}
  let models=[]
  for(let name of ['det','rec']){
   const session=await ort.InferenceSession.create(bytes(name),{executionProviders:['wasm']})
   models.push(async data=>{
    const outputs=await session.run({[session.inputNames[0]]:data})
    return outputs[session.outputNames[0]]
   })
  }
  URL.revokeObjectURL(path)
  return models
 })().catch(e=>{enginePromise=null;throw e})
 return enginePromise
}
function ocrPixels(im,r,w,h,pitch=w,det=false){
 const c=canvas(w,h).getContext('2d')
 c.fillStyle='white';c.fillRect(0,0,w,h);c.imageSmoothingQuality='high'
 c.drawImage(im,r.x,r.y,r.w,r.h,0,0,w,h)
 let p=c.getImageData(0,0,w,h).data,n=pitch*h,out=new Float32Array(3*n)
 for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let i=4*(y*w+x),j=y*pitch+x
  out[j]=det?(p[i+2]/255-.485)/.229:p[i+2]/127.5-1
  out[j+n]=det?(p[i+1]/255-.456)/.224:p[i+1]/127.5-1
  out[j+2*n]=det?(p[i]/255-.406)/.225:p[i]/127.5-1
 }
 return new ort.Tensor('float32',out,[1,3,h,pitch])
}
function detectLines(tensor,r,W,H){
 let [,,h,w]=tensor.dims,p=tensor.data,n=w*h,seen=new Uint8Array(n),q=new Int32Array(n),boxes=[]
 for(let a=0;a<n;a++){
  if(p[a]<.28||seen[a])continue
  let x1=w,x2=0,y1=h,y2=0,m=1,sum=0
  q[0]=a;seen[a]=1
  for(let j=0;j<m;j++){
   let i=q[j],x=i%w,y=Math.floor(i/w)
   sum+=p[i];x1=Math.min(x1,x);x2=Math.max(x2,x);y1=Math.min(y1,y);y2=Math.max(y2,y)
   for(let b of [i-w,i+w,x?i-1:-1,x<w-1?i+1:-1])if(!seen[b]&&p[b]>=.28){seen[b]=1;q[m++]=b}
  }
  let bw=x2+1-x1,bh=y2+1-y1
  if(m<10||bw<3||bh<3||sum/m<.48||m<bw*bh*.19)continue
  let pad=1.46*bw*bh/(2*(bw+bh))
  let x=clamp(Math.floor((x1-pad)*r.w/w),0,W-1),y=clamp(Math.floor(r.y+(y1-pad)*r.h/h),0,H-1)
  let right=clamp(Math.ceil((x2+1+pad)*r.w/w),x+1,W),bottom=clamp(Math.ceil(r.y+(y2+1+pad)*r.h/h),y+1,H)
  boxes.push({x,y,w:right-x,h:bottom-y})
 }
 return boxes
}
async function readLine(im,b,recognize){
 let w=clamp(Math.ceil(48*b.w/b.h),12,1152)
 let out=await recognize(ocrPixels(im,b,w,48,Math.max(96,Math.ceil(w/32)*32)))
 let [_,steps,n]=out.dims,p=out.data,prev=-1,t='',sum=0,count=0
 for(let i=0;i<steps;i++){
  let index=0,offset=i*n
  for(let j=1;j<n;j++)if(p[j+offset]>p[offset+index])index=j
  if(index&&index!==prev){t+=alphabet[index]||'';sum+=p[index+offset];count++}
  prev=index
 }
 return {t:t.trim(),confidence:sum/Math.max(1,count)}
}
async function autoRead(im,progress=()=>{},cancel=()=>false){
 progress('正在加载本地文字识别模型…');await tick()
 const [detect,recognize]=await engineOCR(),W=im.width,H=im.height
 let w=clamp(Math.round(W/32)*32,672,960),stride=Math.round(1000*W/w),pad=Math.round(95*W/w),boxes=[],lines=[]
 for(let start=0;start<H&&!cancel();start+=stride){
  progress('检测文字区域　'+Math.round(100*start/H)+'%');await tick()
  let y=Math.max(0,start-pad),h=Math.min(H,start+stride+pad)-y,r={x:0,y,w:W,h}
  const result=await detect(ocrPixels(im,r,w,Math.max(32,Math.round(h*w/W/32)*32),w,true))
  for(let b of detectLines(result,r,W,H)){
   let mid=b.y+b.h/2
   if(mid>=start&&mid<start+stride&&b.w>5&&b.h>=5)boxes.push(b)
  }
 }
 boxes.sort((a,b)=>a.y-b.y||a.x-b.x)
 for(let [i,b] of boxes.entries()){
  if(cancel())break
  if(i%4===0){progress('识别文案　'+(i+1)+' / '+boxes.length);await tick()}
  const {t,confidence}=await readLine(im,b,recognize)
  if(t&&confidence>.36)lines.push({...b,t,confidence})
 }
 return lines
}

function isWarmSource(d){
 const im=images.get(d.bg)
 if(!im||Math.abs(im.height/im.width-15545/658)>.08)return false
 if(d.bg==='warm')return true
 // Use the corrected transcription only on images that match the artwork and copy.
 const known=images.get('warm')
 for(let [x,y,w,h] of [[0,0,658,355],[228,3730,340,195],[40,14990,575,410],[0,0,658,15545]]){
  const small=a=>{
   let c=canvas(220,140).getContext('2d');c.imageSmoothingQuality='high'
   c.drawImage(a,x*a.width/658,y*a.height/15545,w*a.width/658,h*a.height/15545,0,0,220,140)
   return c.getImageData(0,0,220,140).data
  }
  let a=small(im),b=small(known),diff=0
  for(let i=0;i<a.length;i+=4)diff+=Math.abs(a[i]-b[i])
  if(diff/(a.length/4)>1.8)return false
 }
 return true
}
async function recognizeDoc(d){
 if(isWarmSource(d)){
  installText(d,reviewedWarm(d));return
 }
 loading('正在拆分文字图层')
 let cancel=false
 $('progress').insertAdjacentHTML('afterend','<button class="full" style="margin-top:18px" id="stopOCR">停止识别，保留当前结果</button>')
 $('stopOCR').onclick=()=>{cancel=true;$('stopOCR').disabled=true}
 try{
  let lines=await autoRead(images.get(d.bg),msg=>$('progress').textContent=msg,()=>cancel)
  // Reconcile overlapping detections at strip boundaries.
  const keep=[]
  for(let b of lines){
   if(keep.some(a=>a.t===b.t&&overlaps(a,b)))continue
   keep.push(b)
  }
  if(keep.length)installText(d,keep)
 }catch(e){
  console.error(e)
  await new Promise(ok=>{
   $('progress').textContent='本地识别模型未能运行。可以继续框选补字，或在 Chrome、Edge 中重新打开。'
   $('stopOCR').disabled=false;$('stopOCR').textContent='继续编辑';$('stopOCR').onclick=ok
  })
 }
}

// Raster strips keep the backing canvas bounded even for very tall pages.
function pageCuts(d){
 const {w,h}=d, stops=[0]
 if(h/w<=2.1)return [0,h]
 // Keep source headings, detail captions and the size chart with their sections.
 if(d.slots.some(r=>r.suggested)&&Math.abs(h/w-15545/658)<.28){
  const dividers=[0,1060,2598,3515,4834,5980,7156,8354,9516,10348,11155,12595,13340,14624,15545].map(y=>Math.round(y*h/15545))
  if(!dividers.some(y=>d.slots.concat(d.texts.map(t=>bounds(t,d))).some(b=>y>b.y&&y<b.y+b.h)))return dividers
 }
 const boxes=d.slots.concat(d.texts.map(t=>bounds(t,d)))
 const pixels=[]
 for(let y=0;y<h;y+=w*18){
  const a=renderArea(d,0,y,w,Math.min(h-y,w*18),128/w),c=a.getContext('2d'),p=c.getImageData(0,0,128,a.height).data
  for(let i=0;i<a.height;i++){
   let diff=0
   for(let x=1;x<128;x++){
    let k=(i*128+x)*4
    diff+=Math.abs(p[k]-p[k-4])+Math.abs(p[k+1]-p[k-3])+Math.abs(p[k+2]-p[k-2])
   }
   pixels.push(diff/384)
  }
 }
 while(h-stops.at(-1)>2.12*w){
  let start=stops.at(-1),best=Infinity,cut
  for(let i=Math.ceil((start/w+.83)*128);i<Math.min(start/w+2.25,h/w-.62)*128;i++){
   let y=Math.round(i*w/128)
   let score=Math.abs((y-start)/w-1.53)*3
   for(let k=-3;k<=3;k++)score+=(pixels[i+k]||0)/(3+Math.abs(k))
   for(let b of boxes)if(y>b.y-w*.015&&y<b.y+b.h+w*.015)score+=b.h>2*w?8:85
   if(score<best){best=score;cut=y}
  }
  if(!cut||cut<=start)break
  stops.push(cut)
 }
 return [...stops,h]
}
const toJPEG=c=>new Promise((resolve,reject)=>c.toBlob(b=>b?resolve(b):reject(Error('无法生成图片，请尝试缩小原图尺寸。')),'image/jpeg',.96))
async function exportPDF(d,cuts,progress){
 const parts=[],offsets=[],kids=[]
 let size=0,next=3
 function add(v){size+=typeof v==='string'?v.length:v.size;parts.push(v)}
 function obj(id,v,stream){
  offsets[id]=size;add(id+' 0 obj\n'+v)
  if(stream){add('\nstream\n');add(stream);add('\nendstream')}
  add('\nendobj\n')
 }
 add('%PDF-1.4\n');add(new Blob([new Uint8Array([37,230,226,230,230,10])]))
 obj(1,'<< /Type /Catalog /Pages 2 0 R >>')
 for(let i=1;i<cuts.length;i++){
  const start=cuts[i-1],end=cuts[i],height=end-start,ratio=Math.min(595.28/d.w,14390/height)
  const pt=n=>(n*ratio).toFixed(5)
  let refs='',ops=''
  for(let y=start;y<end;){
   let h=Math.min(3000,end-y,Math.max(1,Math.floor(8000000/d.w)))
   progress(Math.round(100*y/d.h))
   let tile=renderArea(d,0,y,d.w,h)
   let jpeg=await toJPEG(tile)
   tile.width=tile.height=1
   let id=next++
   obj(id,'<< /Type /XObject /Subtype /Image /Width '+d.w+' /Height '+h+' /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length '+jpeg.size+' >>',jpeg)
   refs+='/I'+id+' '+id+' 0 R '
   ops+='q '+pt(d.w)+' 0 0 '+pt(h)+' 0 '+pt(end-y-h)+' cm /I'+id+' Do Q\n'
   y+=h
  }
  let content=next++,page=next++
  obj(content,'<< /Length '+ops.length+' >>',new Blob([ops]))
  obj(page,'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 '+pt(d.w)+' '+pt(height)+'] /Resources << /XObject << '+refs+'>> >> /Contents '+content+' 0 R >>')
  kids.push(page+' 0 R')
 }
 obj(2,'<< /Type /Pages /Count '+kids.length+' /Kids ['+kids.join(' ')+'] >>')
 let xref=size
 add('xref\n0 '+next+'\n0000000000 65535 f \n')
 for(let i=1;i<next;i++)add(String(offsets[i]).padStart(10,'0')+' 00000 n \n')
 add('trailer\n<< /Root 1 0 R /Size '+next+' >>\nstartxref\n'+xref+'\n%%EOF\n')
 return new Blob(parts,{type:'application/pdf'})
}

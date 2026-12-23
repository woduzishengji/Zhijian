// All coordinates are in the source raster. Only detector input is reduced.
function bands(values,min,gap) {
 let result=[],a=-1,b=-1
 for(let i=0;i<values.length+gap+2;i++){
  if(values[i]){if(a===-1)a=i;b=i}
  if(a!==-1&&i-b>gap){if(b-a+1>=min)result.push([a,b+1]);a=-1}
 }
 return result
}
function photographBoxes(img){
 const w=Math.max(48,Math.min(320,Math.round(26000*W/H),W)),h=Math.max(1,Math.min(26000,Math.round(H*w/W)))
 const ctx=canvas(w,h).getContext('2d',{willReadFrequently:true})
 ctx.imageSmoothingQuality='high';ctx.fillStyle='white';ctx.fillRect(0,0,w,h);ctx.drawImage(img,0,0,w,h)
 const p=ctx.getImageData(0,0,w,h).data,lum=new Uint8Array(w*h),active=new Uint8Array(w*h),rows=[],dense=[],edges=[]
 for(let i=0;i<lum.length;i++)lum[i]=(p[4*i]*77+p[4*i+1]*150+p[4*i+2]*29)>>8
 for(let y=0;y<h;y++){
  const row=y*w
  let count=0,flat=0,change=0,bt=0
  for(let x=0;x<w;x++){
   let i=row+x,k=4*i,g=Math.abs(lum[i]-lum[x?i-1:i]),v=y?Math.abs(lum[i]-lum[i-w]):0
   let sat=Math.max(p[k],p[k+1],p[k+2])-Math.min(p[k],p[k+1],p[k+2])
   if(lum[i]<222||sat>40||(lum[i]<240&&g+v>=5)){active[i]=1;count++}
   if(g<2)flat++
   if(v>15)change++
   if(g+v>=4&&g+v<58)bt++
  }
  dense[y]=count/w;edges[y]=change/w
  rows[y]=(count>w*.34&&flat<w*.985)||(bt>w*.34&&count>w*.24)
 }
 const jump=Math.max(1,Math.round(w*.014)),out=[]
 const groups=bands(rows,Math.max(6,Math.round(w*.078)),jump)
 for(let [s,t] of groups){
  let cuts=[s]
  for(let y=s+1;y<t-1;y++)if(w>150&&edges[y]>.82&&edges[y]>=edges[y+1]&&edges[y]>edges[y-1]&&y-cuts.at(-1)>w*.2&&t-y>w*.2)cuts.push(y)
  cuts.push(t)
  for(let j=0;j+1<cuts.length;j++){
   let top=cuts[j],bot=cuts[j+1]
   if(j===0){for(let y=top-1;y>=Math.max(0,s-Math.round(w*.11));y--){if(edges[y]>.415||dense[y]>.62&&dense[y-1]<.15){top=y;break}if(dense[y]<.23)break}}
   let height=bot-top
   const coverage=new Float32Array(w)
   for(let x=0;x<w;x++){let n=0;for(let y=top;y<bot;y++)n+=active[y*w+x];coverage[x]=n/height}
   let cols=bands(Array.from(coverage,t=>t>.39),Math.max(5,w*.095),Math.max(0,Math.floor(w*.004)))
   if(!cols.length)continue
   for(let [a,b] of cols){
    if(a<w*.019)a=0;if(w-b<w*.019)b=w
    const cw=b-a
    let support=[],fill=0,tones=new Uint32Array(32),n=0,soft=0,hard=0,contours=[]
    for(let y=top;y<bot;y++){
     let sum=0,l=b,r=a
     for(let x=a;x<b;x++){
      let i=y*w+x
      tones[lum[i]>>3]++;n++
      if(active[i]){sum++;l=Math.min(l,x);r=x+1}
      let g=x>a?Math.abs(lum[i]-lum[i-1]):0
      if(g>=2&&g<=32)soft++;if(g>32)hard++
     }
     support.push(sum/cw>.24);fill+=sum;contours.push([l,r])
    }
    if(fill/n<.39||Math.max(...tones)/n>.84||soft/n<.04||cw*height<w*w*.013)continue
    let first=top<s?0:support.indexOf(true),last=support.lastIndexOf(true)
    if(first<0||last-first+1<w*.075)continue
    const y0=top+first,y1=top+last+1
    if((y1-y0)/cw>4.3||cw/(y1-y0)>5.5)continue
    let shape='rect',rad=0
    if(cw<w*.985&&y1-y0>cw*.52){
     const widthAt=dy=>{let [l,r]=contours[Math.min(last,first+Math.round(dy*cw))];return (r-l)/cw}
     if(widthAt(.02)<.59&&widthAt(.11)<.85&&widthAt(.37)>.82)shape='arch'
     else if(widthAt(0)<.95&&widthAt(.09)>.88){shape='round';rad=.047*cw*W/w}
    }
    let r=create('照片 '+num(out.length),Math.round(a*W/w),Math.round(y0*H/h),Math.round(b*W/w)-Math.round(a*W/w),Math.round(y1*H/h)-Math.round(y0*H/h),shape,rad)
    r.photo=cw*height>w*w*.046&&fill/n>.51&&soft>hard*.84&&Math.max(...tones)/n<.67
    out.push(r)
   }
  }
 }
 return out.sort((a,b)=>a.y-b.y||a.x-b.x)
}


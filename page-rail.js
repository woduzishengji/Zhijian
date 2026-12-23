// Original coordinates stay stable across page deletions, saves and undo.
let pageRanges=[], railDirty=true, railTimer, pageSync=0
function validPlan(d){
 const a=d.pagePlan
 return Array.isArray(a)&&a.length>0&&a.at(-1)?.end===d.h&&a.some(p=>p&&!p.out)&&
  a.every((p,i)=>p&&typeof p.out==='boolean'&&Number.isInteger(p.end)&&p.end>(i?a[i-1].end:0))
}
function readPlan(){
 if(validPlan(doc))return doc.pagePlan
 if(editing)return [{end:doc.h,out:false}]
 return pageCuts(doc).slice(1).map(end=>({end,out:false}))
}
function ranges(plan){
 let y=0,at=0
 return plan.map(({end,out},index)=>{
  const part={index,y,h:end-y,at,out}
  y=end
  if(!out)at+=part.h
  return part
 })
}
function outputDoc(){
 if(!doc.pagePlan)return doc
 const visibleStrips=pageRanges.filter(p=>!p.out)
 return {w:doc.w,h:visibleStrips.at(-1).at+visibleStrips.at(-1).h,source:doc,visibleStrips}
}
function renderStrips(view,x,y,w,h,f){
 const pieces=view.visibleStrips.filter(p=>p.at<y+h&&p.at+p.h>y)
 if(pieces.length===1)return renderArea(view.source,x,y+pieces[0].y-pieces[0].at,w,h,f)
 const el=canvas(Math.max(1,Math.round(w*f)),Math.max(1,Math.round(h*f))),ctx=el.getContext('2d')
 for(const p of pieces){
  const a=Math.max(y,p.at),b=Math.min(y+h,p.at+p.h)
  const top=Math.round((a-y)*el.height/h),bottom=Math.round((b-y)*el.height/h)
  if(bottom<=top)continue
  const tile=renderArea(view.source,x,p.y+a-p.at,w,b-a,f)
  ctx.drawImage(tile,0,top,el.width,bottom-top)
 }
 return el
}
function displayY(y){
 if(!doc.pagePlan||compare)return y
 let offset=0
 for(const p of pageRanges)if(p.out)offset+=clamp(y-p.y,0,p.h)
 return y-offset
}
function originalY(y){
 if(!doc.pagePlan||compare)return y
 const p=pageRanges.find(p=>!p.out&&y<p.at+p.h)||pageRanges.findLast(p=>!p.out)
 return clamp(p.y+y-p.at,p.y,p.y+p.h)
}
function shownBox(r){
 const b=bounds(r,doc)
 if(!doc.pagePlan||compare)return b
 const y=displayY(b.y)
 return {...b,y,h:displayY(b.y+b.h)-y}
}
function visibleLayer(r){return !doc.pagePlan||shownBox(r).h>0}
function startRail(){
 if(!validPlan(doc)||editing)doc.pagePlan=null
 pageRanges=ranges(readPlan())
 $('railTabs').hidden=pageRanges.length<2
 $('pageRows').replaceChildren()
 railDirty=true
 railMode(!$('railTabs').hidden)
}
function railMode(show){
 show=!!show&&!$('railTabs').hidden
 $('pageRail').hidden=!show;$('properties').hidden=show
 $('pagesTab').setAttribute('aria-pressed',show)
 $('propsTab').setAttribute('aria-pressed',!show)
 $('showProps').lastChild.textContent=show?'页面':'属性'
 if(show){
  if(railDirty)drawRail()
  syncPage(true)
 }
}
function invalidateRail(){
 railDirty=true
 clearTimeout(railTimer)
 if(!$('pageRail').hidden)railTimer=setTimeout(()=>{if(doc&&railDirty&&!$('pageRail').hidden)drawRail()},140)
}
function drawRail(){
 railDirty=false
 const host=$('pageRows'),scroll=host.scrollTop,frag=document.createDocumentFragment()
 const count=pageRanges.filter(p=>!p.out).length
 $('pageCount').textContent=count
 $('pageStatus').textContent=count===1?'至少保留一页':count===pageRanges.length?'共 '+count+' 页 · 点击缩略图定位':'保留 '+count+' 页 · 已删除 '+(pageRanges.length-count)+' 页'
 for(const p of pageRanges){
  const row=document.createElement('div'),n=p.index+1
  row.className='pageRow'+(p.out?' omitted':'')
  const title='第 '+num(p.index)+' 页'
  if(!p.out){
   const link=document.createElement('button')
   link.className='pageLink';link.title='定位到第 '+n+' 页';link.setAttribute('aria-label',link.title)
   const shot=renderArea(doc,0,p.y,doc.w,p.h,Math.min(232/doc.w,340/p.h,1))
   link.innerHTML='<span class="pageMini"></span><span>'+title+'<small>'+doc.w+' × '+p.h+'</small></span>'
   link.firstChild.append(shot)
   link.onclick=()=>{focusPage(p);if(innerWidth<=720)closeSides()}
   row.append(link)
  }else row.innerHTML='<span>'+title+'　已删除</span>'
  const action=document.createElement('button')
  action.className='pageAction plain'
  action.innerHTML=icon(p.out?'undo':'trash')+(p.out?'恢复':'删除')
  action.title=!p.out&&count===1?'至少保留一页':(p.out?'恢复':'删除')+'第 '+n+' 页'
  action.setAttribute('aria-label',action.title)
  action.disabled=count===1&&!p.out
  action.onclick=()=>togglePage(p.index)
  row.append(action);frag.append(row)
 }
 host.replaceChildren(frag);host.scrollTop=scroll
 syncPage(false)
}
function focusPage(p){
 const v=$('scroll')
 v.scrollTop=25+p.at*scale-Math.max(12,(v.clientHeight-p.h*scale)/2)
 syncPage(false,p)
}
function syncPage(reveal,active){
 if(!doc||compare||$('pageRail').hidden)return
 const v=$('scroll'),list=$('pageRows')
 const y=Math.max(0,(v.scrollTop-25+v.clientHeight*.42)/scale)
 const part=active||pageRanges.find(p=>!p.out&&p.at+p.h>y)||pageRanges.findLast(p=>!p.out)
 const row=list.children[part.index]
 if(!row)return
 const old=list.querySelector('.here')
 if(old!==row){old?.classList.remove('here');row.classList.add('here')}
 if(!reveal)return
 const b=row.getBoundingClientRect(),l=list.getBoundingClientRect()
 if(b.top<l.top)list.scrollTop+=b.top-l.top-8
 else if(b.bottom>l.bottom)list.scrollTop+=b.bottom-l.bottom+8
}
function refreshPages(){
 if(selected&&!visibleLayer(selected))selected=null
 layout();refreshEditor(true);drawRail()
}
function togglePage(index){
 const p=pageRanges[index]
 if(compare||moving||(!p.out&&pageRanges.filter(a=>!a.out).length===1))return
 const plan=pageRanges.map(a=>({end:a.y+a.h,out:a.index===index?!a.out:a.out}))
 doc.pagePlan=plan.some(a=>a.out)?plan:null
 pageRanges=ranges(plan)
 if(drawing)setDraw(false)
 refreshPages();record()
 const v=$('scroll')
 if(p.out)focusPage(pageRanges[index])
 else v.scrollTop=25+p.at*scale-v.clientHeight/2
 syncPage(false)
 toast((p.out?'已恢复':'已删除')+'第 '+(index+1)+' 页'+(p.out?'':'，可在右侧恢复'))
}
$('pagesTab').onclick=()=>railMode(true)
$('propsTab').onclick=()=>railMode(false)
$('scroll').addEventListener('scroll',()=>{
 if(pageSync)return
 pageSync=requestAnimationFrame(()=>{pageSync=0;syncPage(true)})
})

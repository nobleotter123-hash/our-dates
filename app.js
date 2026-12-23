"use strict";
const $=id=>document.getElementById(id),sb=supabase.createClient(APP_CONFIG.url,APP_CONFIG.key),BUCKET="date-photos";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let me=null,email="",subtitle="",members=[],dates=[],photos=[],reviews=[],cat="",pin=null,formCat="",map=null,layer=null,urls={},urlsAt=0,tab="want",open_=null,edit=null,mode="want",rating=0,files=[],channel=null,busy=false,loadSeq=0;
const PIN='<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.800 12 21 12 21z"/><circle cx="12" cy="9.500" r="2.500"/></svg>';

let toastT;function toast(m){const t=$("toast");if(t.matches(":popover-open"))t.hidePopover();t.textContent=m;t.showPopover();clearTimeout(toastT);toastT=setTimeout(()=>t.hidePopover(),3500)}
const nice=e=>!navigator.onLine||/fetch|network|load failed/i.test(e?.message||"")?"No internet connection. Try again in a moment.":"That didn't work. Try again.";
const pad=n=>String(n).padStart(2,"0"),today=()=>{const d=new Date();return `${d.getFullYear()}-${pad(d.getMonth()+1)}-${pad(d.getDate())}`};
function fmt(iso,o){const [y,m,d]=iso.split("-").map(Number);return new Date(y,m-1,d).toLocaleDateString("en-US",o)}
const when=d=>d.month_only?fmt(d.went_on,{month:"long",year:"numeric"}):fmt(d.went_on,{month:"long",day:"numeric",year:"numeric"});
const who=id=>members.find(m=>m.user_id===id);
function badge(id){const i=members.findIndex(m=>m.user_id===id),m=members[i];return `<span class="av ${i<0?"cx":"c"+i}" title="Added by ${esc(m?.name||"someone")}"><span aria-hidden="true">${esc(m?.name[0]||"?")}</span></span>`}
const hearts=n=>n?`<span class="hearts" role="img" aria-label="${n} out of 5">${"♥".repeat(n)}${"♡".repeat(5-n)}</span>`:"";
const pics=id=>photos.filter(p=>p.date_id===id);
function link(p){const m=p.match(/https:\/\/\S+/);if(!m)return null;try{const u=new URL(m[0]);return ["maps.apple.com","maps.apple","maps.app.goo.gl"].includes(u.hostname)?u.href:null}catch{return null}}
const mapUrl=p=>link(p)||"https://maps.apple.com/?q="+encodeURIComponent(p);
const placeText=p=>link(p)?(p.replace(/https:\/\/\S+/,"").trim()||"Saved map link"):p;

const CATS={food:"Food",outdoors:"Outdoors",activity:"Activity",trip:"Trip",home:"At home",other:"Other"};
const catChips=(sel,none)=>`<button type="button" data-c="" aria-pressed="${!sel}">${none}</button>`+Object.entries(CATS).map(([k,v])=>`<button type="button" data-c="${k}" aria-pressed="${sel===k}">${v}</button>`).join("");
const revs=id=>reviews.filter(r=>r.date_id===id),mine=id=>reviews.find(r=>r.date_id===id&&r.user_id===me);
const avg=id=>{const r=revs(id).filter(x=>x.rating);return r.length?r.reduce((a,x)=>a+x.rating,0)/r.length:0};
const daysTo=iso=>{const u=s=>{const [y,m,d]=s.split("-").map(Number);return Date.UTC(y,m-1,d)};return Math.round((u(iso)-u(today()))/864e5)};
const away=n=>n===0?"Today!":n===1?"Tomorrow":n>1?`${n} days`:"Did you go?";
const sub1=d=>[CATS[d.category],d.place?placeText(d.place):""].filter(Boolean).join(", ")||d.notes;
const tell=(action,id)=>sb.functions.invoke("notify",{body:{action,id}}).catch(()=>{});

async function load(){
  const seq=++loadSeq;
  const [m,d,p,st,rv]=await Promise.all([sb.from("members").select("*").order("name",{ascending:false}),sb.from("dates").select("*").order("created_at",{ascending:false}),sb.from("photos").select("*").order("created_at"),sb.from("app_settings").select("subtitle"),sb.from("reviews").select("*")]);
  const bad=m.error||d.error||p.error||rv.error;if(bad)throw bad;
  if(seq!==loadSeq)return;
  if(!st.error)subtitle=st.data[0]?.subtitle||"";members=m.data;dates=d.data;photos=p.data;reviews=rv.data;
  if(Date.now()-urlsAt>45*60e3){urls={};urlsAt=Date.now()}
  const need=photos.map(x=>x.path).filter(x=>!urls[x]);
  for(let i=0;i<need.length;i+=100){const r=await sb.storage.from(BUCKET).createSignedUrls(need.slice(i,i+100),3600);if(r.data)r.data.forEach(x=>{if(x.signedUrl)urls[x.path]=x.signedUrl})}
  if(seq===loadSeq)render();
}
const refresh=()=>load().catch(e=>toast(nice(e)));
let rt;const soon=()=>{clearTimeout(rt);rt=setTimeout(()=>{if(me)refresh()},400)};

const row=(d,extra)=>`<button class="row" data-id="${d.id}">${PIN}<span><b>${esc(d.title)}</b>${extra||sub1(d)?`<span class="sub one">${extra||esc(sub1(d))}</span>`:""}</span>${badge(d.added_by)}</button>`;
function drawMap(){
  if(!window.L){$("nopin").innerHTML='<p class="sub">The map couldn\'t load. Close and reopen the app.</p>';return}
  const first=!map;
  if(first){map=L.map("map",{zoomControl:true}).setView([39,-96],3);
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png",{maxZoom:19,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a>'}).addTo(map);
    map.attributionControl.setPrefix(false);map.on("popupopen",e=>{const b=e.popup.getElement().querySelector("[data-id]");if(b)b.onclick=()=>show(b.dataset.id)});layer=L.layerGroup().addTo(map)}
  map.invalidateSize();const pts=dates.filter(d=>d.lat!=null),sig=pts.map(d=>d.id+d.lat+d.lng).sort().join();
  layer.clearLayers();
  pts.forEach(d=>L.marker([d.lat,d.lng],{title:d.title,alt:d.title,icon:L.divIcon({className:"",html:`<span class="pin ${d.status==="done"?"did":""}"></span>`,iconSize:[26,26],iconAnchor:[13,31],popupAnchor:[0,-30]})}).bindPopup(`<b>${esc(d.title)}</b>${d.status==="done"?when(d):"Want to go"}<br><button data-id="${d.id}">See date</button>`).addTo(layer));
  if(pts.length&&map._sig!==sig)map.fitBounds(pts.map(d=>[d.lat,d.lng]),{padding:[44,44],maxZoom:14,animate:false});map._sig=sig;
  const no=dates.filter(d=>d.lat==null&&d.category!=="home");
  $("nopin").innerHTML=no.length?`<div class="paper"><h2>Not on the map yet</h2>${no.map(d=>row(d,"Tap, then Edit, to find its spot")).join("")}</div>`:pts.length?"":'<div class="empty"><h2>No pins yet</h2><p>Add a date, type the place, and tap Find on map.</p></div>';
}
function stats(){
  const done=dates.filter(d=>d.status==="done"),y=today().slice(0,4),md=today().slice(5,10),rated=done.filter(d=>avg(d.id)).sort((a,b)=>avg(b.id)-avg(a.id)||b.went_on.localeCompare(a.went_on));
  if(!done.length)return '<div class="empty"><h2>No stats yet</h2><p>They fill in once you add dates you\'ve been on.</p></div>';
  const num=(n,t)=>`<div><b>${n}</b><span class="sub">${t}</span></div>`,by=Object.keys(CATS).map(k=>[CATS[k],done.filter(d=>d.category===k).length]).filter(x=>x[1]).sort((a,b)=>b[1]-a[1]),max=Math.max(1,...by.map(x=>x[1]));
  const past=done.filter(d=>d.went_on.slice(0,4)<y&&d.went_on.slice(5,7)===md.slice(0,2)).sort((a,b)=>b.went_on.localeCompare(a.went_on)),onDay=past.filter(d=>!d.month_only&&d.went_on.slice(5)===md),mem=onDay.length?onDay:past;
  const all=rated.length?rated.reduce((a,d)=>a+avg(d.id),0)/rated.length:0,adds=members.map(m=>[m.name,dates.filter(d=>d.added_by===m.user_id).length]);
  return `<div class="nums">${num(done.length,done.length===1?"date together":"dates together")}${num(done.filter(d=>d.went_on.startsWith(y)).length,"in "+y)}${num(dates.length-done.length,"still to do")}${num(all?all.toFixed(1):"–","average hearts")}</div>
  ${mem.length?`<div class="paper"><h2>${onDay.length?"On this day":"This month, years past"}</h2>${mem.slice(0,5).map(d=>row(d,when(d))).join("")}</div>`:""}
  ${rated.length?`<div class="paper"><h2>Top rated</h2>${rated.slice(0,5).map(d=>row(d,avg(d.id).toFixed(1)+" hearts")).join("")}</div>`:""}
  ${by.length?`<div class="paper"><h2>What you do most</h2>${by.map(([n,c])=>`<div class="barrow"><span>${n}</span><span><i style="width:${Math.round(c/max*100)}%"></i></span><span>${c}</span></div>`).join("")}</div>`:""}
  <div class="paper"><h2>Who adds the most</h2>${adds.map(([n,c])=>`<div class="barrow"><span>${esc(n)}</span><span><i style="width:${Math.round(c/Math.max(1,...adds.map(x=>x[1]))*100)}%"></i></span><span>${c}</span></div>`).join("")}</div>`;
}

function render(){
  $("names").textContent=subtitle;$("names").hidden=!subtitle;
  document.querySelectorAll("#tabs button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.t===tab));
  const v=$("view"),lists=tab==="want"||tab==="done",all=dates.filter(d=>d.status===tab),list=all.filter(d=>!cat||d.category===cat);
  $("bar").hidden=!who(me);$("rand").hidden=tab!=="want"||!all.length;
  $("chips").hidden=!lists||!who(me)||!all.some(d=>d.category)&&!cat;$("chips").innerHTML=catChips(cat,"All");
  $("mapbox").hidden=tab!=="map"||!who(me);
  if(!who(me)){v.innerHTML='<div class="empty"><h2>Almost there</h2><p>This login works, but it hasn\'t been approved for this list yet.</p></div>';return}
  if(tab==="map"){v.innerHTML="";drawMap()}
  else if(tab==="stats")v.innerHTML=stats();
  else if(!list.length&&cat)v.innerHTML=`<div class="empty"><h2>Nothing under ${CATS[cat]} yet</h2><p>Try another category, or add one.</p></div>`;
  else if(!list.length){v.innerHTML=tab==="want"?'<div class="empty"><h2>Where to first?</h2><p>Add a place you two want to go.</p></div>':'<div class="empty"><h2>No dates here yet</h2><p>Add ones you\'ve already been on, or mark an idea as done.</p></div>'}
  else if(tab==="want"){
    const pl=list.filter(d=>d.planned_on).sort((a,b)=>a.planned_on.localeCompare(b.planned_on)),rest=list.filter(d=>!d.planned_on);
    v.innerHTML=(pl.length?'<h2 class="mon">Coming up</h2>'+pl.map(d=>`<button class="tick" data-id="${d.id}"><span class="n">${away(daysTo(d.planned_on))}</span><span class="t"><b>${esc(d.title)}</b><span class="sub">${fmt(d.planned_on,{weekday:"short",month:"short",day:"numeric"})}${d.place?`, ${esc(placeText(d.place))}`:""}</span></span>${badge(d.added_by)}</button>`).join(""):"")+(rest.length?'<ul class="list">'+rest.map(d=>`<li>${row(d)}</li>`).join("")+"</ul>":"");
  }
  else{
    list.sort((a,b)=>b.went_on.localeCompare(a.went_on)||b.created_at.localeCompare(a.created_at));
    const g={};list.forEach(d=>(g[d.went_on.slice(0,7)]??=[]).push(d));
    v.innerHTML=Object.keys(g).sort().reverse().map(k=>`<h2 class="mon">${fmt(k+"-01",{month:"long",year:"numeric"})}</h2><div class="pols">`+g[k].map((d,i)=>{
      const p=pics(d.id),big=g[k].length%2&&i===0,u=p[0]&&urls[p[0].path];
      return `<button class="pol ${big?"big":""} ${p.length?"":"nopic"}" data-id="${d.id}">${p.length?`<span class="pic">${u?`<img src="${esc(u)}" alt="" loading="lazy">`:"Photo"}</span>`:""}<span class="cap">${esc(d.title)}</span><span class="meta"><span class="sub">${d.month_only?fmt(d.went_on,{month:"short"}):fmt(d.went_on,{month:"short",day:"numeric"})}${p.length>1?`, ${p.length} photos`:""}</span>${badge(d.added_by)}</span></button>`}).join("")+"</div>").join("");
  }
  if(open_&&$("detail").open){if(dates.some(d=>d.id===open_))detail();else $("detail").close()}
}

function detail(){
  const d=dates.find(x=>x.id===open_);if(!d)return;const p=pics(d.id),done=d.status==="done";
  $("dbody").innerHTML=`<div class="top"><h2 id="dtitle" style="flex:1">${esc(d.title)}</h2><button class="icon" data-close aria-label="Close">✕</button></div>
  <div class="meta">${badge(d.added_by)}<span class="sub">Added by ${esc(who(d.added_by)?.name||"someone")}</span></div>
  ${done?`<div class="block"><p>${when(d)}</p></div>`:d.planned_on?`<div class="block"><p class="lab">Planned for</p><p>${fmt(d.planned_on,{weekday:"long",month:"long",day:"numeric"})}</p></div>`:""}
  ${d.category?`<div class="block"><p class="lab">Category</p><p>${CATS[d.category]}</p></div>`:""}
  ${d.place?`<div class="block"><p class="lab">Place</p><p>${esc(placeText(d.place))}</p></div>`:""}
  ${d.notes?`<div class="block"><p class="lab">Notes</p><p>${esc(d.notes)}</p></div>`:""}
  ${done?members.map(m=>revs(d.id).find(r=>r.user_id===m.user_id)).filter(Boolean).map(r=>`<div class="rev">${badge(r.user_id)}<div>${hearts(r.rating)}${r.memory?`<p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(r.memory)}</p>`:""}</div></div>`).join(""):""}
  ${p.length?`<div class="grid">${p.map((x,i)=>`<button data-ph="${i}" aria-label="Open photo ${i+1}">${urls[x.path]?`<img src="${esc(urls[x.path])}" alt="">`:""}</button>`).join("")}</div>`:""}
  <div class="stack">${d.place?`<a class="maps ${done?"alt":"main"}" href="${esc(mapUrl(d.place))}" target="_blank" rel="noopener">Open in Apple Maps</a>`:""}
  ${done?`<button class="${d.place?"alt":"main"}" data-a="photos">Add photos</button>${mine(d.id)?"":'<button class="alt" data-a="edit">Add your rating</button>'}`:`<button class="${d.place?"alt":"main"}" data-a="done">Mark done</button>`}
  <div class="acts" style="width:100%"><button class="alt" style="flex:1" data-a="edit">Edit</button><button class="alt" style="flex:1" data-a="del">Delete</button></div></div>`;
}

function setMode(m){mode=m;document.querySelectorAll("#mode button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===m));$("donef").hidden=m!=="done";$("planf").hidden=m==="done"}
function setPin(p,msg){pin=p;$("hits").innerHTML="";$("pinst").textContent=msg??(p?"Pinned on the map":"")}
function setCat(c){formCat=c;$("cats").innerHTML=catChips(c,"None")}
function setRate(n){rating=n;$("rate").innerHTML=[1,2,3,4,5].map(i=>`<button type="button" data-r="${i}" aria-label="${i} out of 5" aria-pressed="${i===n}">${i<=n?"♥":"♡"}</button>`).join("")}
function setMonth(on){$("mc").checked=on;$("dt").hidden=on;$("mo").hidden=!on}
function clearFiles(){files=[];$("ph").value="";$("phn").textContent=""}
function openForm(d,m){
  edit=d;setMode(m);$("ftitle").textContent=!d?"Add a date":m==="done"&&d.status==="want"?"How was it?":"Edit date";
  $("ti").value=d?.title||"";$("pl").value=d?.place||"";$("no").value=d?.notes||"";const rv=d&&mine(d.id);$("me").value=rv?.memory||"";setPin(d?.lat!=null?{lat:d.lat,lng:d.lng}:null);setCat(d?d.category:cat);$("pd").value=d?.planned_on||"";
  const w=d?.went_on||(d?.planned_on&&d.planned_on<=today()?d.planned_on:today());$("dt").value=w;$("mo").value=w.slice(0,7);setMonth(!!d?.month_only);setRate(rv?.rating||0);clearFiles();
  $("ferr").textContent="";$("again").hidden=!!d;$("form").showModal();$("form").scrollTop=0;
}
async function shrink(f){
  const u=URL.createObjectURL(f);
  try{const im=new Image();im.src=u;await im.decode();
    const k=Math.min(1,1600/Math.max(im.naturalWidth,im.naturalHeight)),c=document.createElement("canvas");
    c.width=Math.max(1,Math.round(im.naturalWidth*k));c.height=Math.max(1,Math.round(im.naturalHeight*k));c.getContext("2d").drawImage(im,0,0,c.width,c.height);
    const b=await new Promise(r=>c.toBlob(r,"image/jpeg",.82));c.width=c.height=0;if(!b)throw Error("image");return b;
  }finally{URL.revokeObjectURL(u)}
}
async function upload(id,fs,say){
  let bad=0;
  for(let i=0;i<fs.length;i++){say(`Adding photo ${i+1} of ${fs.length}…`);
    try{const b=await shrink(fs[i]),path=`${id}/${crypto.randomUUID()}.jpg`;
      const r=await sb.storage.from(BUCKET).upload(path,b,{contentType:"image/jpeg"});if(r.error)throw r.error;
      const q=await sb.from("photos").insert({date_id:id,path});if(q.error){await sb.storage.from(BUCKET).remove([path]);throw q.error}
    }catch{bad++}}
  return bad;
}
const badPh=n=>n===1?"1 photo didn't upload. Open the date to try it again.":`${n} photos didn't upload. Open the date to try them again.`;
async function save(more){
  if(busy)return;const title=$("ti").value.trim(),err=m=>{$("ferr").textContent=m};err("");
  if(!title){err("Give it a name first.");$("ti").focus();return}
  const planned=mode==="want"?$("pd").value||null:null,rv={rating:rating||null,memory:$("me").value.trim()};
  const row={title,category:formCat,planned_on:planned,lat:pin?.lat??null,lng:pin?.lng??null,place:$("pl").value.trim(),notes:$("no").value.trim(),status:mode};
  if(planned&&planned!==edit?.planned_on&&planned<today()){err("Pick a day that hasn't passed yet.");return}
  if(mode==="done"){const mo=$("mc").checked,w=mo?$("mo").value:$("dt").value;
    if(!/^\d{4}-\d{2}(-\d{2})?$/.test(w)){err(mo?"Pick the month, like 2026-10.":"Pick the day you went.");return}
    if((mo?w:w)>(mo?today().slice(0,7):today())){err("That day hasn't happened yet.");return}
    Object.assign(row,{went_on:mo?w+"-01":w,month_only:mo})}
  let rvBad=false;busy=true;const btns=[$("save"),$("again")];btns.forEach(b=>b.disabled=true);$("save").textContent="Saving…";
  try{
    const r=edit?await sb.from("dates").update(row).eq("id",edit.id).select().single():await sb.from("dates").insert(row).select().single();
    if(r.error)throw r.error;
    const isNew=!edit,was=edit?.planned_on;edit=edit||(more?null:r.data);
    if(mode==="done"){const old=mine(r.data.id),q=rv.rating||rv.memory?await sb.from("reviews").upsert({date_id:r.data.id,user_id:me,...rv,updated_at:new Date().toISOString()}):old?await sb.from("reviews").delete().eq("date_id",r.data.id).eq("user_id",me):{};if(q.error)rvBad=true}
    if(planned&&planned!==was)tell("planned",r.data.id);else if(isNew)tell("added",r.data.id);
    const bad=mode==="done"&&files.length?await upload(r.data.id,files,t=>$("save").textContent=t):0;
    tab=mode;if(cat&&cat!==formCat)cat="";
    if(more){["ti","pl","no","me"].forEach(i=>$(i).value="");setRate(0);setPin(null);$("pd").value="";clearFiles();$("form").scrollTop=0;$("ti").focus()}
    else $("form").close();
    toast(rvBad?"The date saved, but your rating didn't. Open it to try again.":bad?badPh(bad):"Saved");await refresh();
  }catch(e){err(nice(e))}
  finally{busy=false;btns.forEach(b=>b.disabled=false);$("save").textContent="Save"}
}
async function del(d,b){
  if(b.dataset.sure!=="1"){b.dataset.sure="1";b.textContent="Tap again to delete";setTimeout(()=>{if(b.isConnected){b.dataset.sure="";b.textContent="Delete"}},4000);return}
  b.disabled=true;const paths=pics(d.id).map(p=>p.path),r=await sb.from("dates").delete().eq("id",d.id);
  if(r.error){b.disabled=false;toast(nice(r.error));return}
  if(paths.length)await sb.storage.from(BUCKET).remove(paths);
  $("detail").close();toast("Deleted");await refresh();
}
function pick(prev){
  const l=dates.filter(d=>d.status==="want"&&(!cat||d.category===cat)),pool=l.length>1?l.filter(d=>d.id!==prev):l;const d=pool[Math.floor(Math.random()*pool.length)],has=dates.some(x=>x.status==="want"&&x.category);
  $("pbody").innerHTML=`<div class="top"><span style="flex:1"></span><button class="icon" data-close aria-label="Close">✕</button></div>${has?`<div class="chips wrapc">${catChips(cat,"Anything")}</div>`:""}<div class="pick" aria-live="polite">${d?`<p class="sub">You're going to</p><p class="cap">${esc(d.title)}</p><p class="sub">${esc(sub1(d))}</p>`:`<p class="sub">Nothing saved under ${CATS[cat]||"this"} yet.</p>`}</div>${d?`<div class="stack"><button class="main" data-go="${d.id}">Let's do it</button>${l.length>1?`<button class="alt" data-re="${d.id}">Pick again</button>`:""}</div>`:""}`;
  if(!$("picker").open)$("picker").showModal();
}
const show=id=>{open_=id;detail();$("detail").showModal();$("detail").scrollTop=0};

$("tabs").onclick=e=>{const t=e.target.dataset.t;if(t){tab=t;render();scrollTo(0,0)}};
$("view").onclick=e=>{const b=e.target.closest("[data-id]");if(b)show(b.dataset.id)};
$("mapbox").onclick=$("view").onclick;$("chips").onclick=e=>{if("c" in e.target.dataset){cat=e.target.dataset.c;render()}};$("cats").onclick=e=>{if("c" in e.target.dataset)setCat(e.target.dataset.c)};$("pdx").onclick=()=>$("pd").value="";
$("add").onclick=()=>openForm(null,tab==="done"?"done":"want");$("rand").onclick=()=>pick();
$("pbody").onclick=e=>{const g=e.target.dataset;if("c" in g){cat=g.c;pick();render()}else if(g.go){$("picker").close();show(g.go)}else if(g.re)pick(g.re)};
$("mode").onclick=e=>{if(e.target.dataset.m)setMode(e.target.dataset.m)};
$("rate").onclick=e=>{const r=+e.target.dataset.r;if(r){setRate(r===rating?0:r);$("rate").children[r-1].focus()}};
$("mc").onchange=e=>{if(e.target.checked){if($("dt").value)$("mo").value=$("dt").value.slice(0,7)}setMonth(e.target.checked)};
$("ph").onchange=e=>{files=[...e.target.files];$("phn").textContent=files.length?`${files.length} ready to add`:""};
$("form").firstElementChild.onsubmit=e=>{e.preventDefault();save(false)};$("again").onclick=()=>save(true);
$("form").addEventListener("cancel",e=>{if(busy)e.preventDefault()});
document.addEventListener("click",e=>{if(e.target.closest("[data-close]")&&!busy)e.target.closest("dialog").close()});
$("detail").onclick=e=>{
  const d=dates.find(x=>x.id===open_),a=e.target.closest("[data-a]"),ph=e.target.closest("[data-ph]");if(!d)return;
  if(ph)return view(+ph.dataset.ph);if(!a)return;
  if(a.dataset.a==="del")del(d,a).catch(x=>toast(nice(x)));
  if(a.dataset.a==="edit"){$("detail").close();openForm(d,d.status)}
  if(a.dataset.a==="done"){$("detail").close();openForm(d,"done")}
  if(a.dataset.a==="photos"){const i=document.createElement("input");i.type="file";i.accept="image/*";i.multiple=true;i.hidden=true;document.querySelectorAll("body>input").forEach(x=>x.remove());document.body.append(i);i.onchange=async()=>{if(busy||!i.files.length)return;busy=true;a.disabled=true;const bad=await upload(d.id,[...i.files],t=>a.textContent=t);busy=false;toast(bad?badPh(bad):"Photos added");await refresh();if(open_===d.id&&$("detail").open)detail()};i.click()}
};
function view(i){$("strip").innerHTML=pics(open_).map(p=>`<img src="${esc(urls[p.path]||"")}" alt="Photo from this date" data-p="${p.id}">`).join("");$("viewer").showModal();$("strip").scrollLeft=i*$("strip").clientWidth}
$("vdel").onclick=async e=>{
  const b=e.target,s=$("strip"),im=s.children[Math.round(s.scrollLeft/s.clientWidth)],p=photos.find(x=>x.id===im?.dataset.p);if(!p)return;
  if(b.dataset.sure!==p.id){b.dataset.sure=p.id;b.textContent="Tap again to delete";setTimeout(()=>{b.dataset.sure="";b.textContent="Delete photo"},4000);return}
  const r=await sb.from("photos").delete().eq("id",p.id);if(r.error)return toast(nice(r.error));
  await sb.storage.from(BUCKET).remove([p.path]);$("viewer").close();toast("Photo deleted");await refresh();
};
$("pl").oninput=()=>{if(pin)setPin(null,"Place changed. Find it again to pin it.");else $("hits").innerHTML=""};
let findAt=0;
$("find").onclick=async()=>{
  const q=$("pl").value.trim();if(!q){$("pinst").textContent="Type a place first.";return}
  const c=q.match(/(?:ll|coordinate|q)=(-?\d+(?:\.\d+)?)(?:,|%2C)(-?\d+(?:\.\d+)?)/i);
  if(c&&Math.abs(c[1])<=90&&Math.abs(c[2])<=180)return setPin({lat:+c[1],lng:+c[2]});
  if(/^https:/.test(q)){$("pinst").textContent="Type the name and city to pin it.";return}
  const b=$("find");b.disabled=true;$("pinst").textContent="Looking…";$("hits").innerHTML="";
  try{
    await new Promise(r=>setTimeout(r,Math.max(0,findAt+1100-Date.now())));findAt=Date.now();
    const u=new URL("https://nominatim.openstreetmap.org/search");u.search=new URLSearchParams({q,format:"jsonv2",limit:"4","accept-language":"en"});
    const near=dates.filter(d=>d.lat!=null);if(near.length){const s=k=>near.map(d=>d[k]).sort((a,b)=>a-b)[near.length>>1],y=s("lat"),x=s("lng");u.searchParams.set("viewbox",[x-1,y+1,x+1,y-1].join())}
    const r=await fetch(u);if(!r.ok)throw Error("network");const l=await r.json();if($("pl").value.trim()!==q)return;
    $("pinst").textContent=l.length?"Tap the right one:":"Not found. Try the street address.";
    $("hits").innerHTML=l.map(x=>`<button type="button" data-lat="${+x.lat}" data-lng="${+x.lon}">${esc(x.display_name)}</button>`).join("");
  }catch{$("pinst").textContent="Couldn't search right now. Try again."}finally{b.disabled=false}
};
$("hits").onclick=e=>{const b=e.target.closest("button");if(b)setPin({lat:+b.dataset.lat,lng:+b.dataset.lng})};

const other=()=>members.find(m=>m.user_id!==me)?.name||"your partner",canPush=()=>"PushManager" in window&&"Notification" in window&&"serviceWorker" in navigator;
let pushKey=null;const bytes=s=>Uint8Array.from(atob((s+"===".slice((s.length+3)%4)).replace(/-/g,"+").replace(/_/g,"/")),c=>c.charCodeAt(0));
async function pushState(){
  const b=$("nbtn"),say=t=>$("nst").textContent=t;b.hidden=true;b.disabled=false;
  if(!canPush())return say("To use notifications, open the app from its Home Screen icon.");
  if(Notification.permission==="denied")return say("Notifications are blocked. Turn them on for this app in your iPhone's Settings.");
  say("Checking…");
  try{
    const reg=await navigator.serviceWorker.ready,s=await reg.pushManager.getSubscription();
    let on=false;if(s){const q=await sb.from("push_subscriptions").select("id").eq("endpoint",s.endpoint);if(q.error)throw q.error;on=q.data.length>0}
    if(!on&&!pushKey){const r=await sb.functions.invoke("notify",{body:{action:"key"}});if(r.error)throw r.error;pushKey=r.data.key}
    say(on?`On for this phone. You'll hear when ${other()} adds or plans a date.`:`Get an alert when ${other()} adds or plans a date.`);
    b.textContent=on?"Turn off":"Turn on notifications";b.dataset.on=on?"1":"";b.hidden=false;
  }catch{say("Couldn't check notifications. Close this and try again.")}
}
$("nbtn").onclick=async()=>{
  const b=$("nbtn");b.disabled=true;
  try{
    if(b.dataset.on){await pushOff()}
    else{
      if(await Notification.requestPermission()!=="granted")return pushState();
      const reg=await navigator.serviceWorker.ready;await (await reg.pushManager.getSubscription())?.unsubscribe();
      const s=(await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes(pushKey)})).toJSON();
      const q=await sb.from("push_subscriptions").insert({endpoint:s.endpoint,p256dh:s.keys.p256dh,auth:s.keys.auth});if(q.error)throw q.error;
      const t=await sb.functions.invoke("notify",{body:{action:"test"}});toast(t.data?.sent?"On. A test alert is on its way.":"Turned on, but the test alert didn't send.");
    }
    await pushState();
  }catch(e){toast(nice(e));b.disabled=false}
};
async function pushOff(){if(!canPush())return;const reg=await navigator.serviceWorker.getRegistration(),s=await reg?.pushManager.getSubscription();if(!s)return;const q=await sb.from("push_subscriptions").delete().eq("endpoint",s.endpoint);if(q.error)throw q.error;await s.unsubscribe()}
$("gear").onclick=()=>{["p0","p1","p2"].forEach(i=>$(i).value="");$("pwu").value=email;$("perr").textContent="";$("settings").showModal();$("settings").scrollTop=0;pushState()};
$("pwf").onsubmit=async e=>{
  e.preventDefault();const er=t=>$("perr").textContent=t,b=$("pwf").querySelector("button"),cur=$("p0").value,n=$("p1").value;er("");
  if(n!==$("p2").value)return er("The new passwords don't match.");if(n===cur)return er("Pick a password that's different from your current one.");
  b.disabled=true;
  try{const s=await sb.auth.signInWithPassword({email,password:cur});if(s.error)return er(/invalid/i.test(s.error.message)?"Your current password isn't right.":nice(s.error));
    const r=await sb.auth.updateUser({password:n,currentPassword:cur});if(r.error)return er(r.error.code==="weak_password"?"That password is too easy to guess. Try a longer one.":nice(r.error));
    $("settings").close();toast("Password changed")}
  catch(x){er(nice(x))}finally{b.disabled=false}
};
$("out").onclick=e=>{const b=e.currentTarget;if(b.dataset.sure){b.dataset.sure="";b.textContent="Sign out";pushOff().catch(()=>{}).finally(()=>sb.auth.signOut({scope:"local"}))}else{b.dataset.sure="1";b.textContent="Tap again to sign out";setTimeout(()=>{b.dataset.sure="";b.textContent="Sign out"},3500)}};
$("login").onsubmit=async e=>{
  e.preventDefault();const b=e.submitter||$("login").querySelector("button");b.disabled=true;$("lerr").textContent="";
  try{const r=await sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});
    if(r.error)$("lerr").textContent=/invalid/i.test(r.error.message)?"That email or password isn't right.":nice(r.error);else $("pw").value=""}
  catch(x){$("lerr").textContent=nice(x)}b.disabled=false;
};
function session(s){
  const id=s?.user?.id||null;$("boot").hidden=true;$("login").hidden=!!id;$("app").hidden=!id;
  email=s?.user?.email||"";if(id===me)return;me=id;cat="";loadSeq++;
  if(channel){sb.removeChannel(channel);channel=null}
  subtitle="";$("names").hidden=true;members=[];dates=[];photos=[];reviews=[];urls={};urlsAt=0;$("bar").hidden=true;
  document.querySelectorAll("dialog[open]").forEach(d=>d.close());
  if(!id){$("view").innerHTML="";return}
  $("view").innerHTML='<p class="empty">Loading…</p>';
  load().catch(e=>{$("view").innerHTML=`<div class="empty"><p>${nice(e)}</p><button class="alt" style="margin-top:14px" id="retry">Try again</button></div>`;$("retry").onclick=ev=>{ev.stopPropagation();refresh()}});
  channel=sb.channel("dates").on("postgres_changes",{event:"*",schema:"public",table:"dates"},soon).on("postgres_changes",{event:"*",schema:"public",table:"photos"},soon).on("postgres_changes",{event:"*",schema:"public",table:"reviews"},soon).subscribe();
}
sb.auth.onAuthStateChange((_,s)=>setTimeout(()=>session(s),0));
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&me&&!busy)soon()});
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});

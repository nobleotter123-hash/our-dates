"use strict";
const $=id=>document.getElementById(id),sb=supabase.createClient(APP_CONFIG.url,APP_CONFIG.key),BUCKET="date-photos";
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let me=null,subtitle="",members=[],dates=[],photos=[],urls={},urlsAt=0,tab="want",open_=null,edit=null,mode="want",rating=0,files=[],channel=null,busy=false,loadSeq=0;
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

async function load(){
  const seq=++loadSeq;
  const [m,d,p,st]=await Promise.all([sb.from("members").select("*").order("name",{ascending:false}),sb.from("dates").select("*").order("created_at",{ascending:false}),sb.from("photos").select("*").order("created_at"),sb.from("app_settings").select("subtitle")]);
  const bad=m.error||d.error||p.error;if(bad)throw bad;
  if(seq!==loadSeq)return;
  if(!st.error)subtitle=st.data[0]?.subtitle||"";members=m.data;dates=d.data;photos=p.data;
  if(Date.now()-urlsAt>45*60e3){urls={};urlsAt=Date.now()}
  const need=photos.map(x=>x.path).filter(x=>!urls[x]);
  for(let i=0;i<need.length;i+=100){const r=await sb.storage.from(BUCKET).createSignedUrls(need.slice(i,i+100),3600);if(r.data)r.data.forEach(x=>{if(x.signedUrl)urls[x.path]=x.signedUrl})}
  if(seq===loadSeq)render();
}
const refresh=()=>load().catch(e=>toast(nice(e)));
let rt;const soon=()=>{clearTimeout(rt);rt=setTimeout(()=>{if(me)refresh()},400)};

function render(){
  $("names").textContent=subtitle;$("names").hidden=!subtitle;
  document.querySelectorAll("#tabs button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.t===tab));
  const v=$("view"),list=dates.filter(d=>d.status===tab);
  $("bar").hidden=!who(me);$("rand").hidden=tab!=="want"||!list.length;
  if(!who(me)){v.innerHTML='<div class="empty"><h2>Almost there</h2><p>This login works, but it hasn\'t been approved for this list yet.</p></div>';return}
  if(!list.length){v.innerHTML=tab==="want"?'<div class="empty"><h2>Where to first?</h2><p>Add a place you two want to go.</p></div>':'<div class="empty"><h2>No dates here yet</h2><p>Add ones you\'ve already been on, or mark an idea as done.</p></div>'}
  else if(tab==="want")v.innerHTML='<ul class="list">'+list.map(d=>`<li><button class="row" data-id="${d.id}">${PIN}<span><b>${esc(d.title)}</b>${d.place||d.notes?`<span class="sub one">${esc(d.place?placeText(d.place):d.notes)}</span>`:""}</span>${badge(d.added_by)}</button></li>`).join("")+"</ul>";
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
  ${done?`<div class="block"><p>${when(d)}</p>${hearts(d.rating)}</div>`:""}
  ${d.place?`<div class="block"><p class="lab">Place</p><p>${esc(placeText(d.place))}</p></div>`:""}
  ${d.notes?`<div class="block"><p class="lab">Notes</p><p>${esc(d.notes)}</p></div>`:""}
  ${d.memory?`<div class="block"><p class="lab">Memory</p><p>${esc(d.memory)}</p></div>`:""}
  ${p.length?`<div class="grid">${p.map((x,i)=>`<button data-ph="${i}" aria-label="Open photo ${i+1}">${urls[x.path]?`<img src="${esc(urls[x.path])}" alt="">`:""}</button>`).join("")}</div>`:""}
  <div class="stack">${d.place?`<a class="maps ${done?"alt":"main"}" href="${esc(mapUrl(d.place))}" target="_blank" rel="noopener">Open in Apple Maps</a>`:""}
  ${done?`<button class="${d.place?"alt":"main"}" data-a="photos">Add photos</button>`:`<button class="${d.place?"alt":"main"}" data-a="done">Mark done</button>`}
  <div class="acts" style="width:100%"><button class="alt" style="flex:1" data-a="edit">Edit</button><button class="alt" style="flex:1" data-a="del">Delete</button></div></div>`;
}

function setMode(m){mode=m;document.querySelectorAll("#mode button").forEach(b=>b.setAttribute("aria-pressed",b.dataset.m===m));$("donef").hidden=m!=="done"}
function setRate(n){rating=n;$("rate").innerHTML=[1,2,3,4,5].map(i=>`<button type="button" data-r="${i}" aria-label="${i} out of 5" aria-pressed="${i===n}">${i<=n?"♥":"♡"}</button>`).join("")}
function setMonth(on){$("mc").checked=on;$("dt").hidden=on;$("mo").hidden=!on}
function clearFiles(){files=[];$("ph").value="";$("phn").textContent=""}
function openForm(d,m){
  edit=d;setMode(m);$("ftitle").textContent=!d?"Add a date":m==="done"&&d.status==="want"?"How was it?":"Edit date";
  $("ti").value=d?.title||"";$("pl").value=d?.place||"";$("no").value=d?.notes||"";$("me").value=d?.memory||"";
  const w=d?.went_on||today();$("dt").value=w;$("mo").value=w.slice(0,7);setMonth(!!d?.month_only);setRate(d?.rating||0);clearFiles();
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
  const row={title,place:$("pl").value.trim(),notes:$("no").value.trim(),status:mode};
  if(mode==="done"){const mo=$("mc").checked,w=mo?$("mo").value:$("dt").value;
    if(!/^\d{4}-\d{2}(-\d{2})?$/.test(w)){err(mo?"Pick the month, like 2026-10.":"Pick the day you went.");return}
    if((mo?w:w)>(mo?today().slice(0,7):today())){err("That day hasn't happened yet.");return}
    Object.assign(row,{went_on:mo?w+"-01":w,month_only:mo,rating:rating||null,memory:$("me").value.trim()})}
  busy=true;const btns=[$("save"),$("again")];btns.forEach(b=>b.disabled=true);$("save").textContent="Saving…";
  try{
    const r=edit?await sb.from("dates").update(row).eq("id",edit.id).select().single():await sb.from("dates").insert(row).select().single();
    if(r.error)throw r.error;
    const bad=mode==="done"&&files.length?await upload(r.data.id,files,t=>$("save").textContent=t):0;
    tab=mode;
    if(more){["ti","pl","no","me"].forEach(i=>$(i).value="");setRate(0);clearFiles();$("form").scrollTop=0;$("ti").focus()}
    else $("form").close();
    toast(bad?badPh(bad):"Saved");await refresh();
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
  const l=dates.filter(d=>d.status==="want"),pool=l.length>1?l.filter(d=>d.id!==prev):l;if(!pool.length)return;
  const d=pool[Math.floor(Math.random()*pool.length)];
  $("pbody").innerHTML=`<div class="top"><span style="flex:1"></span><button class="icon" data-close aria-label="Close">✕</button></div><div class="pick"><p class="sub">You're going to</p><p class="cap" aria-live="polite">${esc(d.title)}</p>${d.place?`<p class="sub">${esc(placeText(d.place))}</p>`:""}</div><div class="stack"><button class="main" data-go="${d.id}">Let's do it</button>${l.length>1?`<button class="alt" data-re="${d.id}">Pick again</button>`:""}</div>`;
  if(!$("picker").open)$("picker").showModal();
}
const show=id=>{open_=id;detail();$("detail").showModal();$("detail").scrollTop=0};

$("tabs").onclick=e=>{const t=e.target.dataset.t;if(t){tab=t;render();scrollTo(0,0)}};
$("view").onclick=e=>{const b=e.target.closest("[data-id]");if(b)show(b.dataset.id)};
$("add").onclick=()=>openForm(null,tab);$("rand").onclick=()=>pick();
$("pbody").onclick=e=>{const g=e.target.dataset;if(g.go){$("picker").close();show(g.go)}else if(g.re)pick(g.re)};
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
$("out").onclick=e=>{const b=e.currentTarget;if(b.dataset.sure){sb.auth.signOut({scope:"local"});b.dataset.sure=""}else{b.dataset.sure="1";toast("Tap again to sign out");setTimeout(()=>b.dataset.sure="",3500)}};
$("login").onsubmit=async e=>{
  e.preventDefault();const b=e.submitter||$("login").querySelector("button");b.disabled=true;$("lerr").textContent="";
  try{const r=await sb.auth.signInWithPassword({email:$("em").value.trim(),password:$("pw").value});
    if(r.error)$("lerr").textContent=/invalid/i.test(r.error.message)?"That email or password isn't right.":nice(r.error);else $("pw").value=""}
  catch(x){$("lerr").textContent=nice(x)}b.disabled=false;
};
function session(s){
  const id=s?.user?.id||null;$("boot").hidden=true;$("login").hidden=!!id;$("app").hidden=!id;
  if(id===me)return;me=id;loadSeq++;
  if(channel){sb.removeChannel(channel);channel=null}
  subtitle="";$("names").hidden=true;members=[];dates=[];photos=[];urls={};urlsAt=0;$("bar").hidden=true;
  document.querySelectorAll("dialog[open]").forEach(d=>d.close());
  if(!id){$("view").innerHTML="";return}
  $("view").innerHTML='<p class="empty">Loading…</p>';
  load().catch(e=>{$("view").innerHTML=`<div class="empty"><p>${nice(e)}</p><button class="alt" style="margin-top:14px" id="retry">Try again</button></div>`;$("retry").onclick=ev=>{ev.stopPropagation();refresh()}});
  channel=sb.channel("dates").on("postgres_changes",{event:"*",schema:"public",table:"dates"},soon).on("postgres_changes",{event:"*",schema:"public",table:"photos"},soon).subscribe();
}
sb.auth.onAuthStateChange((_,s)=>setTimeout(()=>session(s),0));
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&me&&!busy)soon()});
if("serviceWorker" in navigator)navigator.serviceWorker.register("sw.js").catch(()=>{});

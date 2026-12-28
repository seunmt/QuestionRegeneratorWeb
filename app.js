/* Question Regenerator Pro Web — desktop-parity client */

function tertiaryPersonaBoost(level){
  const s=(level||"").toLowerCase();
  if(/pg \(mphil|mphil/.test(s)) return " PERSONA BOOST (MPhil): senior research examiner; methodological justification; critical synthesis; defence-ready depth.";
  if(/pg \(msc|pg \(ma|pg \(pgd|pgd/.test(s)) return " PERSONA BOOST (PGD/Master's): advanced concepts, research-methods literacy, critical literature use; no secondary-school tone.";
  if(/university ug|undergraduate/.test(s)) return " PERSONA BOOST (University UG): university module examiner; application and structured argument above SS/WAEC style.";
  return "";
}

const PERSONA = "You are an erudite professor with decades of teaching experience. Highest academic quality. Do not use markdown # * **. Use === SECTION === headers.";
const PROVIDERS = {
  "DeepSeek":{models:["deepseek-chat","deepseek-flash","deepseek-reasoner"],default:"deepseek-chat",base:"https://api.deepseek.com/v1"},
  "Grok":{models:["grok-3","grok-2","grok-4"],default:"grok-3",base:"https://api.x.ai/v1"},
  "OpenAI":{models:["gpt-4o-mini","gpt-4o","gpt-4.1-mini"],default:"gpt-4o-mini",base:"https://api.openai.com/v1"},
  "Groq":{models:["llama-3.3-70b-versatile","llama-3.1-8b-instant"],default:"llama-3.3-70b-versatile",base:"https://api.groq.com/openai/v1"},
  "OpenRouter":{models:["openai/gpt-4o-mini","deepseek/deepseek-chat"],default:"openai/gpt-4o-mini",base:"https://openrouter.ai/api/v1"},
  "Ollama":{models:["llama3.2","mistral"],default:"llama3.2",base:"http://localhost:11434/v1"},
  "Custom":{models:["custom-model"],default:"custom-model",base:""}
};

const $ = (id) => document.getElementById(id);
const store = { university:{}, level:{}, past:{}, lecture:"", assignment:{}, practice:{}, batchCsv:"", sources:{past:"",notes:""} };
let settings = {};
try { settings = JSON.parse(localStorage.getItem("qr_settings")||"{}"); } catch(e) { settings = {}; }
let cbt = { items:[], i:0, answers:{}, timer:null, left:0, mode:"exam" };
let progress = {};
try { progress = JSON.parse(localStorage.getItem("qr_progress")||"{}"); } catch(e) { progress = {}; }
if (!progress.xp) progress = { xp:0, level:1, streak:0, history:[], attempts:0, correct:0 };

/* ---- Trial / credits (browser fallback) ---- */
const WEB_TRIAL_DAYS = 5, TRIAL_DAILY_CREDITS = 5, LICENSED_DAILY_CREDITS = 5;
function loadLicenseWeb(){ try{return JSON.parse(localStorage.getItem("qr_license")||"{}");}catch(e){return{};} }
function saveLicenseWeb(o){ localStorage.setItem("qr_license", JSON.stringify(o||{})); }
function isLicensedWeb(){ const L=loadLicenseWeb(); return !!(L.activated && (L.key||"").toUpperCase().startsWith("QRPRO")); }
function effectiveDailyLimit(){ return isLicensedWeb()?LICENSED_DAILY_CREDITS:TRIAL_DAILY_CREDITS; }
function todayStr(){ return new Date().toISOString().slice(0,10); }
function ensureTrialStarted(){ let t={}; try{t=JSON.parse(localStorage.getItem("qr_trial")||"{}");}catch(e){} if(!t.started){t.started=Date.now();localStorage.setItem("qr_trial",JSON.stringify(t));} return t; }
function trialDaysLeftWeb(){ const t=ensureTrialStarted(); return Math.max(0, Math.ceil(WEB_TRIAL_DAYS-(Date.now()-Number(t.started))/86400000)); }
function trialBlockedWeb(){ return !isLicensedWeb() && trialDaysLeftWeb()<=0; }
function trialStatusText(){ if(isLicensedWeb()) return "Licensed — full access"; const d=trialDaysLeftWeb(); return d<=0?"Trial ended (5 days). Upgrade in Settings.":`Free trial: ${d} day(s) left of 5`; }
function loadCredits(){ let c={date:todayStr(),used:0}; try{c=Object.assign(c,JSON.parse(localStorage.getItem("qr_credits")||"{}"));}catch(e){} if(c.date!==todayStr()) c={date:todayStr(),used:0}; c.limit=effectiveDailyLimit(); return c; }
function saveCredits(c){ localStorage.setItem("qr_credits", JSON.stringify(c)); }
function creditsStatusText(){ const c=loadCredits(); const left=Math.max(0,(c.limit||0)-(c.used||0)); return `API credits today: ${left} / ${c.limit} remaining · ${isLicensedWeb()?"Licensed (5/day)":"Trial (5/day)"}`; }
function checkCreditOrThrow(){ const c=loadCredits(); if((c.used||0)>=(c.limit||0)) throw new Error("Daily API limit reached. Upgrade or wait until midnight."); }
function consumeCredit(){ const c=loadCredits(); c.used=(c.used||0)+1; c.limit=effectiveDailyLimit(); saveCredits(c); refreshCreditsUI(); }

/* ---- Account ---- */
function getToken(){ return localStorage.getItem("qr_token")||""; }
function setToken(t){ if(t) localStorage.setItem("qr_token",t); else localStorage.removeItem("qr_token"); }
async function apiAuth(path, body){
  const opts={method:body?"POST":"GET", headers:{"Content-Type":"application/json"}};
  if(body) opts.body=JSON.stringify(body);
  const tok=getToken(); if(tok) opts.headers["Authorization"]="Bearer "+tok;
  const res=await fetch(path, opts);
  const data=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error||res.statusText);
  return data;
}
async function refreshAccountUI(){
  const out=$("acct-logged-out"), inn=$("acct-logged-in");
  if(!getToken()){ if(out) out.style.display=""; if(inn) inn.style.display="none"; if($("hdr-acct")) $("hdr-acct").textContent=trialStatusText(); return; }
  try{
    const data=await apiAuth("/api/auth/me");
    if(out) out.style.display="none"; if(inn) inn.style.display="";
    if($("acct-who")) $("acct-who").textContent=(data.user.name?data.user.name+" · ":"")+data.user.email;
    if($("acct-plan")) $("acct-plan").textContent="Plan: "+(data.user.plan||"trial")+(data.user.licensed?" (licensed)":"");
    if(data.credits && $("set-credits")) $("set-credits").textContent=`API credits today: ${data.credits.remaining} / ${data.credits.limit} remaining (account)`;
    if($("set-trial-status")) $("set-trial-status").textContent=data.user.licensed?"Licensed — full access":`Free trial: ${data.trial_days_left} day(s) left of 5`;
    if($("hdr-acct")) $("hdr-acct").textContent=(data.user.email||"")+" · "+(data.user.plan||"trial");
  }catch(e){ setToken(""); if(out) out.style.display=""; if(inn) inn.style.display="none"; }
}
function refreshCreditsUI(){
  if($("set-credits") && !getToken()) $("set-credits").textContent=creditsStatusText();
  if($("set-trial-status") && !getToken()) $("set-trial-status").textContent=trialStatusText();
  if($("set-credit-tier")) $("set-credit-tier").textContent=isLicensedWeb()?"Licensed · fixed 5 credits/day":"Trial · fixed 5 credits/day";
  if($("hdr-acct") && !getToken()) $("hdr-acct").textContent=trialStatusText();
}
async function loadPaywall(){
  try{
    const p=await fetch("/api/paywall").then(r=>r.json());
    if($("paywall-headline")&&p.copy) $("paywall-headline").textContent=p.copy.headline;
    if($("paywall-body")&&p.copy) $("paywall-body").textContent=p.copy.body;
    if($("paywall-steps")&&p.copy?.steps) $("paywall-steps").innerHTML=p.copy.steps.map(s=>"<li>"+s+"</li>").join("");
    if($("paywall-email")) $("paywall-email").textContent=p.email||"";
    if(p.bank_transfer){
      const b=p.bank_transfer;
      let el=$("paywall-bank");
      if(!el){ el=document.createElement("div"); el.id="paywall-bank"; el.className="card"; el.style.marginTop="8px";
        const plans=$("paywall-plans"); if(plans&&plans.parentNode) plans.parentNode.insertBefore(el, plans);
        else if($("paywall-body")) $("paywall-body").parentNode.appendChild(el);
      }
      el.innerHTML="<b>Bank transfer</b><br/>Bank: "+(b.bank||"Lotus Bank")+
        "<br/>Account name: "+(b.account_name||"Barkingwood Integrated Ltd")+
        "<br/>Account number: <b>"+(b.account_number||"1011066887")+"</b>"+
        "<br/><span class=\"muted\">After payment, WhatsApp us your name, school and evidence.</span>";
    }

    if($("paywall-phones")) $("paywall-phones").textContent=p.phones||"";
    const wa=p.whatsapp||"https://wa.me/2347086394285";
    if($("paywall-wa")) $("paywall-wa").href=wa+(p.whatsapp_message?("?text="+p.whatsapp_message):"");
    if($("paywall-plans")&&p.plans){
      $("paywall-plans").innerHTML=p.plans.map(pl=>`<div style="border:1px solid #334155;border-radius:10px;padding:12px;margin:8px 0;background:#0f172a">
        <b>${pl.name}</b><div style="color:#2dd4bf">${pl.price_label}</div>
        <div class="muted">${pl.includes}</div>
        <a class="btn" style="margin-top:8px" href="${pl.paystack_url}" target="_blank">Pay with Paystack</a></div>`).join("");
    }
  }catch(e){ if($("paywall-body")) $("paywall-body").textContent="Use WhatsApp to subscribe."; }
}

function setStatus(id, msg, ok){ const el=$(id); if(!el) return; el.textContent=msg; el.className="status "+(ok===true?"ok":ok===false?"err":""); }
function downloadText(name, text){ const a=document.createElement("a"); a.href=URL.createObjectURL(new Blob([text||""],{type:"text/plain"})); a.download=name; a.click(); }
function go(page){
  document.querySelectorAll(".page").forEach(p=>p.classList.remove("active"));
  document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active", b.dataset.page===page));
  const el=$("page-"+page); if(el) el.classList.add("active");
}
function bindTabs(rootSel){
  document.querySelectorAll(rootSel+" .tabs, .tabs").forEach(tabbar=>{
    tabbar.querySelectorAll(".tab").forEach(t=>{
      t.onclick=()=>{
        const group=tabbar.getAttribute("data-tabs");
        tabbar.querySelectorAll(".tab").forEach(x=>x.classList.remove("active"));
        t.classList.add("active");
        const id=t.dataset.tab;
        tabbar.parentElement.querySelectorAll(".out").forEach(o=>{
          if(!o.id) return;
          // show matching id
        });
        // generic: hide siblings .out under same card
        const card=tabbar.closest(".card")||tabbar.parentElement;
        card.querySelectorAll(".out").forEach(o=>{ o.style.display = (o.id===id) ? "" : "none"; });
      };
    });
  });
}
function fillSelect(id, arr, val){ const s=$(id); if(!s) return; s.innerHTML=(arr||[]).map(m=>`<option>${m}</option>`).join(""); if(val) s.value=val; }
function splitSections(raw){
  const text=raw||"";
  const grab=(...labels)=>{
    for(const lab of labels){
      const re=new RegExp("===\\s*"+lab+"\\s*===([\\s\\S]*?)(?====\\s*|$)","i");
      const m=text.match(re); if(m) return m[1].trim();
    }
    return "";
  };
  return {
    q: grab("QUESTIONS","QUESTION PAPER")||text,
    scheme: grab("MARKING GUIDE","MARKING SCHEME","SCHEME"),
    ans: grab("MODEL ANSWERS","ANSWERS TO OBJECTIVES","ANSWER KEY","ANSWERS"),
    obj: grab("OBJECTIVE QUESTIONS","OBJECTIVES","OBJECTIVE"),
    th: grab("THEORY QUESTIONS","THEORY"),
    theoryAns: grab("DETAILED THEORY ANSWERS","THEORY ANSWERS"),
    coach: grab("STUDY COACH","COACH"),
  };
}
function apiCfg(){
  const provider=$("set-provider")?.value||settings.provider||"DeepSeek";
  const p=PROVIDERS[provider]||PROVIDERS.DeepSeek;
  const manual=($("set-model-custom")?.value||settings.custom_model||"").trim();
  const listed=$("set-model")?.value||settings.model||p.default;
  return { api_key:$("set-key")?.value||settings.key||"", model:manual||listed, base_url:(($("set-base")?.value||settings.base||p.base||"").trim()||p.base) };
}
async function chat(system, user, max_tokens=10000){
  if(trialBlockedWeb() && !getToken()) throw new Error(trialStatusText()+" Activate in Settings.");
  if(!getToken()) checkCreditOrThrow();
  const cfg=apiCfg();
  if(!cfg.api_key) throw new Error("Set API key in Settings first.");
  const headers={"Content-Type":"application/json"};
  const tok=getToken(); if(tok) headers["Authorization"]="Bearer "+tok;
  const res=await fetch("/api/chat",{method:"POST",headers,body:JSON.stringify({...cfg,system,user,max_tokens,temperature:0.35})});
  const data=await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error||res.statusText);
  if(!data.content) throw new Error("Model returned blank content.");
  if(!getToken()) consumeCredit();
  return data.content;
}
function xpForLevel(L){ return 100*L*L; }
function levelFromXp(xp){ let L=1; while(xpForLevel(L+1)<=xp && L<99) L++; return L; }
function saveProgress(){ localStorage.setItem("qr_progress", JSON.stringify(progress)); renderProgress(); }
function renderProgress(){
  progress.level=levelFromXp(progress.xp||0);
  const need=xpForLevel(progress.level+1), prev=xpForLevel(progress.level);
  const pct=Math.min(100, Math.round(100*((progress.xp||0)-prev)/Math.max(1,need-prev)));
  if($("cbt-progress")) $("cbt-progress").textContent =
    `Level ${progress.level} · ${progress.xp||0} XP (${pct}% to next)\n`+
    `Streak: ${progress.streak||0} · Attempts: ${progress.attempts||0} · Correct: ${progress.correct||0}\n`+
    `History: ${(progress.history||[]).slice(-5).map(h=>`${h.when}: ${h.percent}%`).join(" | ")||"(none)"}`;
}
function parseMCQs(text){
  const items=[];
  const blocks=(text||"").split(/\n(?=\s*\d+[\).])/);
  for(const b of blocks){
    const m=b.match(/^\s*(\d+)[\).]\s*([\s\S]*?)(?=\n\s*[A-D][\).]|\n\s*[A-D]\s)/);
    if(!m) continue;
    const opts={}; let stem=m[2].trim();
    const om=[...b.matchAll(/^\s*([A-D])[\).]\s*(.+)$/gm)];
    om.forEach(x=>{ opts[x[1]]=x[2].trim(); });
    if(Object.keys(opts).length>=2) items.push({num:m[1], stem:stem.split(/\n/)[0], opts});
  }
  return items;
}
function parseAnswerKey(text){
  const key={};
  (text||"").split(/\n/).forEach(line=>{
    let m=line.match(/^\s*(\d+)\s*[).:\-]\s*([A-D])/i);
    if(m) key[m[1]]=m[2].toUpperCase();
  });
  return key;
}


function buildAdvisory(){
  const hist=progress.history||[];
  const att=progress.attempts||0, cor=progress.correct||0;
  const pct=att?Math.round(100*cor/att):0;
  const recent=hist.slice(-8).map(h=>h.percent).filter(x=>x!=null);
  const avg=recent.length?Math.round(recent.reduce((a,b)=>a+b,0)/recent.length):0;
  let trend="stable";
  if(recent.length>=3){ if(recent[recent.length-1]>recent[0]+5) trend="improving"; else if(recent[recent.length-1]<recent[0]-5) trend="declining"; }
  let nxt="Foundation";
  if(avg>=85) nxt="Exam-stretch"; else if(avg>=70) nxt="Advanced"; else if(avg>=50) nxt="Intermediate";
  let advice=[];
  if(!att) advice.push("Complete a CBT session first.");
  else if(avg<50) advice.push("Use Foundation packs daily 15–20 min.","Log 3 errors after each session.");
  else if(avg<70) advice.push("Stay Intermediate; mix Foundation on weak items.","Use Practice mode before Exam mode.");
  else if(avg<85) advice.push("Move to Advanced progressive packs.","Teach one weak topic to a peer.");
  else advice.push("Exam-stretch packs + speed drills.","Keep spaced review before the real exam.");
  advice.push("Suggested next difficulty: "+nxt);
  const histLines=hist.slice(-8).map(h=>`- ${h.when}: ${h.percent}%`).join("\n")||"(none)";
  return `=== STUDENT PERFORMANCE ADVISORY REPORT ===\nOverall: ${cor}/${att} (${pct}%)\nRecent avg: ${avg}% · Trend: ${trend}\nXP: ${progress.xp||0} · Level: ${progress.level||1} · Streak: ${progress.streak||0}\n\n=== ADVICE ===\n• ${advice.join("\n• ")}\n\n=== RECENT HISTORY ===\n${histLines}\n\nPractice coach summary — official marks still come from teachers.`;
}
function drawPerfChart(){
  const c=$("cbt-chart"); if(!c||!c.getContext) return;
  const ctx=c.getContext("2d");
  const W=c.width, H=c.height;
  ctx.fillStyle="#0f172a"; ctx.fillRect(0,0,W,H);
  const hist=(progress.history||[]).slice(-10);
  if(!hist.length){ ctx.fillStyle="#94a3b8"; ctx.fillText("No sessions yet", 20, 30); return; }
  const vals=hist.map(h=>Number(h.percent)||0);
  const maxV=100;
  const pad=30, gw=W-pad*2, gh=H-pad*2;
  ctx.strokeStyle="#334155"; ctx.beginPath(); ctx.moveTo(pad,pad); ctx.lineTo(pad,H-pad); ctx.lineTo(W-pad,H-pad); ctx.stroke();
  ctx.strokeStyle="#2dd4bf"; ctx.beginPath();
  vals.forEach((v,i)=>{
    const x=pad+(i/(Math.max(1,vals.length-1)))*gw;
    const y=H-pad-(v/maxV)*gh;
    if(i===0) ctx.moveTo(x,y); else ctx.lineTo(x,y);
  });
  ctx.stroke();
  vals.forEach((v,i)=>{
    const x=pad+(i/(Math.max(1,vals.length-1)))*gw;
    const y=H-pad-(v/maxV)*gh;
    ctx.fillStyle="#6366f1"; ctx.beginPath(); ctx.arc(x,y,4,0,Math.PI*2); ctx.fill();
  });
  ctx.fillStyle="#94a3b8"; ctx.fillText("Score % over recent CBT sessions", pad, 16);
}
function renderPerformance(){
  progress.level=levelFromXp(progress.xp||0);
  const att=progress.attempts||0, cor=progress.correct||0;
  const pct=att?Math.round(100*cor/att):0;
  const recent=(progress.history||[]).slice(-5).map(h=>h.percent).filter(x=>x!=null);
  const avg=recent.length?Math.round(recent.reduce((a,b)=>a+b,0)/recent.length):0;
  if($("cbt-metrics")) $("cbt-metrics").textContent=
    `Attempts: ${att} · Correct: ${cor} · Overall: ${pct}% · Recent avg: ${avg}% · Streak: ${progress.streak||0} · XP: ${progress.xp||0} · Level: ${progress.level}`;
  if($("cbt-advisory")) $("cbt-advisory").textContent=buildAdvisory();
  drawPerfChart();
  renderProgress();
}

function wire(){
  document.querySelectorAll(".nav-btn").forEach(b=>b.onclick=()=>go(b.dataset.page));
  bindTabs("main");

  // Home tiles
  const tiles=[
    ["uni_sources","📂","Sources","Past papers & notes"],
    ["university","✨","Generate","Exam paper + scheme"],
    ["uni_outputs","📄","Outputs","Questions & marks"],
    ["level","🏫","Level gen","SS, WAEC, UTME…"],
    ["pastweb","🌐","Past Q + Web","Board-style practice"],
    ["lecture","📚","Lectures","Full notes"],
    ["assignment","📝","Assignments","Model + scheme"],
    ["studio","🎯","Practice","Student packs"],
    ["session","🔥","CBT","Timed session"],
    ["settings","⚙️","Settings","API · Upgrade"],
  ];
  if($("home-tiles")) $("home-tiles").innerHTML=tiles.map(([k,i,t,d])=>
    `<div class="tile" data-go="${k}"><b>${i} ${t}</b><span class="muted">${d}</span></div>`).join("");
  document.querySelectorAll(".tile").forEach(t=>t.onclick=()=>go(t.dataset.go));

  // Settings providers
  const sp=$("set-provider");
  if(sp){
    sp.innerHTML=Object.keys(PROVIDERS).map(k=>`<option>${k}</option>`).join("");
    sp.value=settings.provider||"DeepSeek";
    const updateModels=()=>{ const p=PROVIDERS[sp.value]||PROVIDERS.DeepSeek; fillSelect("set-model",p.models,settings.model||p.default); };
    sp.onchange=updateModels; updateModels();
    const sm=$("set-model");
    if(sm) sm.onchange=()=>{ if($("set-model-custom")) $("set-model-custom").value=sm.value||""; };
    if($("set-key")) $("set-key").value=settings.key||"";
    if($("set-base")) $("set-base").value=settings.base||"";
    if($("set-model-custom")) $("set-model-custom").value=settings.custom_model||settings.model||"";
  }
  if($("set-save")) $("set-save").onclick=()=>{
    settings={provider:$("set-provider").value, model:$("set-model").value, custom_model:($("set-model-custom")?.value||"").trim(), key:$("set-remember").checked?$("set-key").value:"", base:$("set-base").value};
    localStorage.setItem("qr_settings", JSON.stringify(settings));
    setStatus("set-status","Saved.",true);
  };
  if($("set-clear")) $("set-clear").onclick=()=>{ settings.key=""; if($("set-key")) $("set-key").value=""; localStorage.setItem("qr_settings",JSON.stringify(settings)); setStatus("set-status","Cleared.",true); };
  if($("set-test")) $("set-test").onclick=async()=>{ setStatus("set-status","Testing…"); try{ const r=await chat("Reply with exactly: OK","Ping",40); setStatus("set-status","OK: "+r.slice(0,80),true);}catch(e){ setStatus("set-status",String(e.message||e),false);} };
  if($("set-credits-refresh")) $("set-credits-refresh").onclick=()=>{ refreshCreditsUI(); refreshAccountUI(); };
  if($("set-lic-activate")) $("set-lic-activate").onclick=()=>{
    const key=($("set-lic-key")?.value||"").trim();
    if(!key.toUpperCase().startsWith("QRPRO")){ setStatus("set-status","Key must start with QRPRO",false); return; }
    saveLicenseWeb({activated:true,key,when:new Date().toISOString()}); refreshCreditsUI(); setStatus("set-status","Licence activated (5 credits/day).",true);
  };
  if($("set-lic-deactivate")) $("set-lic-deactivate").onclick=()=>{ saveLicenseWeb({}); if($("set-lic-key")) $("set-lic-key").value=""; refreshCreditsUI(); setStatus("set-status","Licence cleared.",true); };

  // Account
  if($("acct-register")) $("acct-register").onclick=async()=>{
    try{ setStatus("acct-status","Creating…"); const d=await apiAuth("/api/auth/register",{name:$("acct-name")?.value,email:$("acct-email")?.value,password:$("acct-pass")?.value}); setToken(d.token); setStatus("acct-status","Account created.",true); await refreshAccountUI(); }
    catch(e){ setStatus("acct-status",String(e.message||e),false); }
  };
  if($("acct-login")) $("acct-login").onclick=async()=>{
    try{ const d=await apiAuth("/api/auth/login",{email:$("acct-email")?.value,password:$("acct-pass")?.value}); setToken(d.token); setStatus("acct-status","Logged in.",true); await refreshAccountUI(); }
    catch(e){ setStatus("acct-status",String(e.message||e),false); }
  };
  if($("acct-logout")) $("acct-logout").onclick=async()=>{ try{await apiAuth("/api/auth/logout",{token:getToken()});}catch(e){} setToken(""); await refreshAccountUI(); setStatus("acct-status","Logged out.",true); };
  if($("paywall-refresh")) $("paywall-refresh").onclick=()=>refreshAccountUI();

  // Sources
  if($("src-save")) $("src-save").onclick=()=>{
    store.sources.past=$("src-past")?.value||""; store.sources.notes=$("src-notes")?.value||"";
    setStatus("src-status","Sources saved for this browser session.",true);
  };
  if($("src-files")) $("src-files").onchange=async(ev)=>{
    const files=[...ev.target.files]; let t="";
    for(const f of files){ t+="\n--- "+f.name+" ---\n"+await f.text(); }
    if($("src-past")) $("src-past").value=($("src-past").value||"")+t;
    setStatus("src-status","Loaded "+files.length+" file(s).",true);
  };

  // University
  if($("uni-run")) $("uni-run").onclick=async()=>{
    setStatus("uni-status","Generating…"); $("uni-run").disabled=true;
    try{
      const system=`${PERSONA}\nExact headers:\n=== QUESTIONS ===\n=== MARKING GUIDE ===\n=== MODEL ANSWERS ===\nInclude objectives and theory with marks.`;
      const user=`Level: ${$("uni-level").value}\nCourse: ${$("uni-subject").value}\nObjectives: ${$("uni-nobj").value}\nTheory: ${$("uni-nth").value}\nLength: ${$("uni-len").value}\nBrief:\n${$("uni-notes").value||""}\nPast paper context:\n${store.sources.past||"(none)"}\nLecture notes:\n${store.sources.notes||"(none)"}`;
      const raw=await chat(system,user,14000); const sec=splitSections(raw);
      store.university={q:sec.q||raw, m:sec.scheme||"(see questions)", a:(sec.ans+"\n"+sec.theoryAns).trim()};
      if($("uni-q")) $("uni-q").textContent=store.university.q;
      if($("uni-m")) $("uni-m").textContent=store.university.m;
      if($("uni-a")) $("uni-a").textContent=store.university.a;
      setStatus("uni-status","Done. Open Exam Outputs.",true);
    }catch(e){ setStatus("uni-status",String(e.message||e),false); }
    $("uni-run").disabled=false;
  };

  // Level
  if($("lv-run")) $("lv-run").onclick=async()=>{
    setStatus("lv-status","Generating…"); $("lv-run").disabled=true;
    try{
      const system=`${PERSONA}${tertiaryPersonaBoost($("lv-exam")?.value)}\nExact headers:\n=== OBJECTIVE QUESTIONS ===\n=== THEORY QUESTIONS ===\n=== ANSWERS TO OBJECTIVES ===\n=== DETAILED THEORY ANSWERS ===\nMCQs with A-D only under objectives.`;
      const user=`Exam: ${$("lv-exam").value}\nSubject: ${$("lv-subject").value}\nObjectives: ${$("lv-nobj").value}\nTheory: ${$("lv-nth").value}\nTopics: ${$("lv-topics").value||"(syllabus)"}`;
      const raw=await chat(system,user,12000); const sec=splitSections(raw);
      store.level={obj:sec.obj||raw, th:sec.th, ans:(sec.ans+"\n"+sec.theoryAns).trim()};
      if($("lv-obj")) $("lv-obj").textContent=store.level.obj;
      if($("lv-th")) $("lv-th").textContent=store.level.th||"";
      if($("lv-ans")) $("lv-ans").textContent=store.level.ans||"";
      setStatus("lv-status","Done. Open Level Outputs.",true);
    }catch(e){ setStatus("lv-status",String(e.message||e),false); }
    $("lv-run").disabled=false;
  };

  // Past web
  if($("pw-run")) $("pw-run").onclick=async()=>{
    setStatus("pw-status","Generating…"); $("pw-run").disabled=true;
    try{
      const system=`${PERSONA}\nCreate ORIGINAL practice in the style of ${$("pw-exam").value} past questions (do not copy copyrighted items). Headers:\n=== OBJECTIVE QUESTIONS ===\n=== THEORY QUESTIONS ===\n=== ANSWERS TO OBJECTIVES ===\n=== DETAILED THEORY ANSWERS ===`;
      const user=`Exam: ${$("pw-exam").value}\nSubject: ${$("pw-subject").value}\nFocus: ${$("pw-focus").value||"core syllabus"}\nObjectives: 12\nTheory: 3`;
      const raw=await chat(system,user,12000); const sec=splitSections(raw);
      if($("pw-obj")) $("pw-obj").textContent=sec.obj||raw;
      if($("pw-th")) $("pw-th").textContent=sec.th||"";
      if($("pw-ans")) $("pw-ans").textContent=(sec.ans+"\n"+sec.theoryAns).trim();
      setStatus("pw-status","Done.",true);
    }catch(e){ setStatus("pw-status",String(e.message||e),false); }
    $("pw-run").disabled=false;
  };

  // Lecture
  if($("ln-run")) $("ln-run").onclick=async()=>{
    setStatus("ln-status","Preparing notes…"); $("ln-run").disabled=true;
    try{
      const system=`${PERSONA}\nWrite comprehensive lecture notes with definitions, examples, tables described in text, and FIGURE markers where diagrams help.`;
      const user=`Level: ${$("ln-level").value}\nCourse: ${$("ln-course").value}\nTopic: ${$("ln-topic").value}\nSource notes:\n${$("ln-notes").value||"(general)"}`;
      const raw=await chat(system,user,14000);
      store.lecture=raw; if($("ln-out")) $("ln-out").textContent=raw; setStatus("ln-status","Done.",true);
    }catch(e){ setStatus("ln-status",String(e.message||e),false); }
    $("ln-run").disabled=false;
  };
  if($("ppt-run")) $("ppt-run").onclick=async()=>{
    setStatus("ppt-status","Generating…"); try{
      const raw=await chat(PERSONA,`Create a detailed PowerPoint slide outline for level ${$("ppt-level").value}, topic: ${$("ppt-topic").value}. Number slides, title, bullets, speaker notes.`,8000);
      if($("ppt-out")) $("ppt-out").textContent=raw; setStatus("ppt-status","Done.",true);
    }catch(e){ setStatus("ppt-status",String(e.message||e),false); }
  };
  if($("vid-run")) $("vid-run").onclick=async()=>{
    setStatus("vid-status","Generating…"); try{
      const raw=await chat(PERSONA,`Write a ${$("vid-mins").value}-minute lecture VIDEO SCRIPT for topic "${$("vid-topic").value}" for a Nigerian female narrator. Include scene cues, spoken lines, and figure moments. Not just PPT conversion.`,8000);
      if($("vid-out")) $("vid-out").textContent=raw; setStatus("vid-status","Done.",true);
    }catch(e){ setStatus("vid-status",String(e.message||e),false); }
  };

  // Assignment
  if($("asg-run")) $("asg-run").onclick=async()=>{
    setStatus("asg-status","Generating…"); $("asg-run").disabled=true;
    try{
      const system=`${PERSONA}\nHeaders:\n=== MODEL ANSWERS ===\n=== MARKING GUIDE ===`;
      const user=`Level: ${$("asg-level").value}\nAssignment:\n${$("asg-q").value}`;
      const raw=await chat(system,user,10000); const sec=splitSections(raw);
      store.assignment={a:sec.ans||raw, m:sec.scheme||""};
      if($("asg-a")) $("asg-a").textContent=store.assignment.a;
      if($("asg-m")) $("asg-m").textContent=store.assignment.m||"(see model answer for marks)";
      if($("asg-g-scheme")) $("asg-g-scheme").value=store.assignment.m+"\n"+store.assignment.a;
      setStatus("asg-status","Done.",true);
    }catch(e){ setStatus("asg-status",String(e.message||e),false); }
    $("asg-run").disabled=false;
  };
  if($("asg-g-run")) $("asg-g-run").onclick=async()=>{
    setStatus("asg-g-status","Grading…"); try{
      const raw=await chat(PERSONA,`Grade the student submission using the scheme. Give total marks, point-by-point feedback, and a short audit trail.\nSCHEME:\n${$("asg-g-scheme").value}\nSUBMISSION:\n${$("asg-g-script").value}`,6000);
      if($("asg-g-out")) $("asg-g-out").textContent=raw; setStatus("asg-g-status","Done.",true);
    }catch(e){ setStatus("asg-g-status",String(e.message||e),false); }
  };

  // Practice studio
  if($("st-run")) $("st-run").onclick=async()=>{
    setStatus("st-status","Generating pack…"); $("st-run").disabled=true;
    try{
            let diff=($("st-diff")?.value||"Adaptive (progressive)");
      if(String(diff).includes("Adaptive")){
        const recent=(progress.history||[]).slice(-5).map(h=>h.percent).filter(x=>x!=null);
        if(recent.length){
          const avg=recent.reduce((a,b)=>a+b,0)/recent.length;
          if(avg>=85) diff="Exam-stretch"; else if(avg>=70) diff="Advanced"; else if(avg>=50) diff="Intermediate"; else diff="Foundation";
        }
      }
      const user=`Level: ${$("st-level").value}\nSubject: ${$("st-subject").value}\nMCQs: ${$("st-nobj").value}\nTheory: ${$("st-nth").value}\nDifficulty (progressive): ${diff}\nNotes:\n${$("st-notes").value||"(syllabus)"}`;
      const system=`${PERSONA}${tertiaryPersonaBoost($("st-level")?.value)}\nHeaders:\n=== OBJECTIVE QUESTIONS ===\n=== THEORY QUESTIONS ===\n=== ANSWERS TO OBJECTIVES ===\n=== DETAILED THEORY ANSWERS ===\n=== STUDY COACH ===\nApply difficulty ladder: Foundation / Intermediate / Advanced / Exam-stretch. Requested: ${diff}.`;
      const raw=await chat(system,user,12000); const sec=splitSections(raw);
      store.practice={obj:sec.obj||raw, th:sec.th, ans:(sec.ans+"\n"+sec.theoryAns).trim(), coach:sec.coach||"Review weak items; space practice over days."};
      if($("st-obj")) $("st-obj").textContent=store.practice.obj;
      if($("st-th")) $("st-th").textContent=store.practice.th||"";
      if($("st-ans")) $("st-ans").textContent=store.practice.ans||"";
      if($("st-coach")) $("st-coach").textContent=store.practice.coach||"";
      setStatus("st-status","Pack ready — open Active Session.",true);
    }catch(e){ setStatus("st-status",String(e.message||e),false); }
    $("st-run").disabled=false;
  };

  // CBT
  function showCbtQ(){
    const it=cbt.items[cbt.i]; if(!it) return;
    $("cbt-stem").textContent=`Q${it.num}. ${it.stem}`;
    $("cbt-opts").innerHTML=Object.keys(it.opts).sort().map(k=>
      `<label><input type="radio" name="cbt" value="${k}" ${cbt.answers[it.num]===k?"checked":""}/> ${k}. ${it.opts[k]}</label>`).join("");
    $("cbt-opts").querySelectorAll("input").forEach(inp=>{
      inp.onchange=()=>{ cbt.answers[it.num]=inp.value;
        if(cbt.mode==="practice" && store.practice?.ans){
          const key=parseAnswerKey(store.practice.ans)[it.num];
          setStatus("cbt-status", key?(inp.value===key?"Correct":"Incorrect (key "+key+")"):"Answered", true);
        }
      };
    });
  }
  function tick(){
    cbt.left--; const m=Math.floor(Math.max(0,cbt.left)/60), s=Math.max(0,cbt.left)%60;
    if($("cbt-timer")) $("cbt-timer").textContent=`${String(m).padStart(2,"0")}:${String(s).padStart(2,"0")}`;
    if(cbt.left<=0){ clearInterval(cbt.timer); cbt.timer=null; markCbt(true); }
  }
  function markCbt(auto){
    const key=parseAnswerKey(store.practice?.ans||"");
    let correct=0, total=cbt.items.length;
    const lines=[];
    cbt.items.forEach(it=>{
      const a=cbt.answers[it.num]||"—"; const k=key[it.num]||"?";
      const ok=a===k; if(ok) correct++;
      lines.push(`Q${it.num}: you ${a} · key ${k} · ${ok?"OK":"X"}`);
    });
    const percent=total?Math.round(100*correct/total):0;
    progress.attempts=(progress.attempts||0)+total;
    progress.correct=(progress.correct||0)+correct;
    progress.xp=(progress.xp||0)+correct*10+(percent>=80?40:0)+5;
    progress.history=progress.history||[];
    progress.history.push({when:new Date().toISOString().slice(0,16), percent, correct, total});
    progress.history=progress.history.slice(-50);
    saveProgress(); try{renderPerformance();}catch(e){}
    if($("cbt-result")){ $("cbt-result").style.display=""; $("cbt-result").textContent=`Score ${correct}/${total} (${percent}%)\n`+lines.join("\n"); }
    setStatus("cbt-status", auto?"TIME UP — marked":"Submitted", true);
  }
  if($("cbt-start")) $("cbt-start").onclick=()=>{
    const items=parseMCQs(store.practice?.obj||store.level?.obj||"");
    if(!items.length){ setStatus("cbt-status","No MCQs found. Generate a pack first.",false); return; }
    cbt={items, i:0, answers:{}, timer:null, left:Math.max(1,Number($("cbt-mins")?.value||20))*60, mode:$("cbt-mode")?.value||"exam"};
    if(cbt.timer) clearInterval(cbt.timer);
    cbt.timer=setInterval(tick,1000); tick(); showCbtQ();
    setStatus("cbt-status",`Started · ${items.length} questions`,true);
  };
  if($("cbt-submit")) $("cbt-submit").onclick=()=>{ if(cbt.timer){clearInterval(cbt.timer);cbt.timer=null;} markCbt(false); };
  // next/prev via keyboard optional
  document.addEventListener("keydown", (e)=>{
    if(!$("page-session")?.classList.contains("active")||!cbt.items.length) return;
    if(e.key==="ArrowRight" && cbt.i<cbt.items.length-1){ cbt.i++; showCbtQ(); }
    if(e.key==="ArrowLeft" && cbt.i>0){ cbt.i--; showCbtQ(); }
  });

  // Grading
  if($("gr-run")) $("gr-run").onclick=async()=>{
    setStatus("gr-status","Grading…"); try{
      const raw=await chat(PERSONA,`Grade using the scheme. Structured marks + brief audit trail.\nSCHEME:\n${$("gr-scheme").value}\nSCRIPT:\n${$("gr-script").value}`,6000);
      if($("gr-out")) $("gr-out").textContent=raw; setStatus("gr-status","Done.",true);
    }catch(e){ setStatus("gr-status",String(e.message||e),false); }
  };

  // Batch / results
  if($("batch-run")) $("batch-run").onclick=()=>{
    const lines=($("batch-in").value||"").trim().split(/\n/).filter(Boolean);
    const rows=[["Matric","CA","Exam","Total","Grade"]];
    lines.forEach(line=>{
      const p=line.split(/[,\t]/).map(x=>x.trim());
      let matric=p[0], ca=0, ex=0;
      if(p.length>=3){ ca=+p[1]||0; ex=+p[2]||0; } else if(p.length===2){ ex=+p[1]||0; }
      const total=ca+ex; const grade=total>=70?"A":total>=60?"B":total>=50?"C":total>=45?"D":total>=40?"E":"F";
      rows.push([matric, ca, ex, total, grade]);
    });
    store.batchCsv=rows.map(r=>r.join(",")).join("\n");
    if($("batch-out")) $("batch-out").textContent=store.batchCsv;
  };
  if($("res-run")) $("res-run").onclick=()=>{
    const caW=(+$("res-ca-w").value||30)/100, exW=(+$("res-ex-w").value||70)/100;
    const lines=($("res-in").value||"").trim().split(/\n/).filter(Boolean);
    const out=["Matric,CA,Exam,WeightedTotal,Grade"];
    lines.forEach(line=>{
      const p=line.split(/[,\t]/).map(x=>x.trim());
      const matric=p[0], ca=+p[1]||0, ex=+p[2]||0;
      const total=Math.round(ca*caW+ex*exW);
      const grade=total>=70?"A":total>=60?"B":total>=50?"C":total>=45?"D":total>=40?"E":"F";
      out.push([matric,ca,ex,total,grade].join(","));
    });
    if($("res-out")) $("res-out").textContent=out.join("\n");
  };

  // Help text
  if($("help-box")) $("help-box").textContent = `QUESTION REGENERATOR PRO WEB — HELP

This web app mirrors the desktop module map:
• Sources → Generate → Exam Outputs
• Level Generator → Level Outputs
• Past Questions + Web style practice
• Lectures, PPT outline, Video script
• Assignments + grading
• Student Practice Studio + CBT (timer, mark, XP)
• Batch scoresheet & Final results
• Settings: Account, Paystack/WhatsApp upgrade, API (manual model name), trial & credits

Trial: 5 days · 5 credits/day. Licensed: 5 credits/day (fixed).
1 credit = 1 generation.

Desktop-only differences:
• Native OCR for scanned PDF scripts
• Embedded figure drawing engine & PPTX/MP4 file export
• Offline QRPRO machine-locked licence crypto

For full offline exam production with figures and OCR, use the Windows desktop build.
Support: barkingwoodintegratedltd@gmail.com · 07086394285 · WhatsApp +2347086394285
© Barkingwood Integrated Ltd`;

  ensureTrialStarted();
  refreshCreditsUI();
  loadPaywall();
  refreshAccountUI();
  renderProgress();
}

if(typeof wire==="function"){ /* patched below */ }
document.addEventListener("DOMContentLoaded", ()=>{
  wire();
  try{ renderPerformance(); }catch(e){}
  if($("cbt-refresh-perf")) $("cbt-refresh-perf").onclick=()=>renderPerformance();
});

/* QRegen Pro Web v4.0 — desktop-parity client */
const LEVELS=["Pre-Nursery","Nursery","Basic 1","Basic 2","Basic 3","Basic 4","Basic 5","Basic 6","JSS1","JSS2","JSS3","SS1","SS2","SS3","WAEC","NECO","UTME","JUPEB","SAT I","SAT II","TOEFL","IELTS","GMAT","GRE","College","University","100 Level","200 Level","300 Level","400 Level","Postgraduate"];
const SUBJECTS=["Mathematics","English Language","Physics","Chemistry","Biology","Economics","Government","Geography","Further Mathematics","Agricultural Science","Computer Studies","Literature","Civic Education","Commerce","Accounting","CRS","IRS","History","French","Yoruba","Igbo","Hausa"];
const PROVIDERS={
  "DeepSeek":{models:["deepseek-chat","deepseek-reasoner","deepseek-flash"],default:"deepseek-chat",base:"https://api.deepseek.com/v1"},
  "Grok (xAI)":{models:["grok-4","grok-4.7","grok-4.6","grok-4-mini","grok-3","grok-3-mini"],default:"grok-4",base:"https://api.x.ai/v1"},
  "OpenAI":{models:["gpt-4o-mini","gpt-4o","gpt-4.1-mini"],default:"gpt-4o-mini",base:"https://api.openai.com/v1"},
  "Groq":{models:["llama-3.3-70b-versatile","llama-3.1-8b-instant"],default:"llama-3.3-70b-versatile",base:"https://api.groq.com/openai/v1"},
  "OpenRouter":{models:["openai/gpt-4o-mini","anthropic/claude-3.5-sonnet"],default:"openai/gpt-4o-mini",base:"https://openrouter.ai/api/v1"},
  "Ollama":{models:["llama3.2","mistral"],default:"llama3.2",base:"http://localhost:11434/v1"},
  "Custom":{models:["custom-model"],default:"custom-model",base:""}
};
const PERSONA="You are an erudite professor with decades of teaching experience across academic fields. Highest academic quality. No markdown # * ** symbols. Use === SECTION === headers.";

let settings=JSON.parse(localStorage.getItem("qr_settings")||"{}");
let store={
  university:{q:"",m:"",a:""},
  level:{obj:"",th:"",ans:""},
  pastweb:{q:"",a:""},
  lecture:"",ppt:"",video:"",asg:"",
  practice:{obj:"",th:"",ans:"",coach:""},
  grade:"",
  cbt:{list:[],key:{},answers:{},index:0,locked:false,score:null},
  progress:JSON.parse(localStorage.getItem("qr_stu_progress")||'{"history":[],"spaced":[],"weak":[]}')
};
let timer={remain:0,job:null,running:false};

const $=id=>document.getElementById(id);
function fillSelect(id,items,val){const el=$(id);if(!el)return;el.innerHTML=items.map(i=>`<option value="${i}">${i}</option>`).join("");if(val)el.value=val;}
function go(page){document.querySelectorAll(".nav-btn").forEach(b=>b.classList.toggle("active",b.dataset.page===page));document.querySelectorAll(".page").forEach(p=>p.classList.toggle("active",p.id==="page-"+page));}

/* ---- Daily API credits (fixed): Trial=5, Licensed=10 ---- */

/* ---- 5-day free trial (web) ---- */
const WEB_TRIAL_DAYS = 5;
function loadTrialWeb(){
  try{ return JSON.parse(localStorage.getItem("qr_trial")||"{}")||{}; }catch(e){ return {}; }
}
function ensureTrialStarted(){
  const t = loadTrialWeb();
  if(!t.started){
    t.started = Date.now();
    localStorage.setItem("qr_trial", JSON.stringify(t));
  }
  return t;
}
function trialDaysLeftWeb(){
  const t = ensureTrialStarted();
  const elapsed = (Date.now() - Number(t.started||Date.now())) / 86400000;
  return Math.max(0, Math.ceil(WEB_TRIAL_DAYS - elapsed));
}
function trialBlockedWeb(){
  if(isLicensedWeb()) return false;
  return trialDaysLeftWeb() <= 0;
}
function trialStatusText(){
  if(isLicensedWeb()) return "Licensed — full access";
  const d = trialDaysLeftWeb();
  if(d <= 0) return "Trial ended (5 days). Activate a QRPRO key in Settings.";
  return `Free trial: ${d} day(s) left of 5`;
}


/* ---- User account (server) ---- */
function getToken(){ return localStorage.getItem("qr_token") || ""; }
function setToken(t){ if(t) localStorage.setItem("qr_token", t); else localStorage.removeItem("qr_token"); }
async function apiAuth(path, body){
  const opts = { method: body ? "POST" : "GET", headers: { "Content-Type": "application/json" } };
  if(body) opts.body = JSON.stringify(body);
  const tok = getToken();
  if(tok) opts.headers["Authorization"] = "Bearer " + tok;
  const res = await fetch(path, opts);
  const data = await res.json().catch(()=>({}));
  if(!res.ok) throw new Error(data.error || res.statusText);
  return data;
}
async function refreshAccountUI(){
  const out = $("acct-logged-out"), inn = $("acct-logged-in");
  if(!getToken()){
    if(out) out.style.display = "";
    if(inn) inn.style.display = "none";
    return;
  }
  try{
    const data = await apiAuth("/api/auth/me");
    if(out) out.style.display = "none";
    if(inn) inn.style.display = "";
    if($("acct-who")) $("acct-who").textContent = (data.user.name ? data.user.name + " · " : "") + data.user.email;
    if($("acct-plan")) $("acct-plan").textContent = "Plan: " + (data.user.plan || "trial") + (data.user.licensed ? " (licensed)" : "");
    if(data.credits && $("set-credits")){
      $("set-credits").textContent = `API credits today: ${data.credits.remaining} / ${data.credits.limit} remaining (server account)`;
    }
    if($("set-trial-status")){
      if(data.user.licensed) $("set-trial-status").textContent = "Licensed — full access";
      else if(data.trial_days_left != null) $("set-trial-status").textContent = `Free trial: ${data.trial_days_left} day(s) left of 5`;
    }
    if($("set-credit-tier")) $("set-credit-tier").textContent = data.user.licensed ? "Licensed · fixed 10 credits/day" : "Trial · fixed 5 credits/day";
  }catch(e){
    setToken("");
    if(out) out.style.display = "";
    if(inn) inn.style.display = "none";
  }
}
async function loadPaywall(){
  try{
    const p = await fetch("/api/paywall").then(r=>r.json());
    if($("paywall-headline") && p.copy) $("paywall-headline").textContent = p.copy.headline || "Upgrade";
    if($("paywall-body") && p.copy) $("paywall-body").textContent = p.copy.body || "";
    if($("paywall-steps") && p.copy && p.copy.steps){
      $("paywall-steps").innerHTML = p.copy.steps.map(s=>"<li>"+s+"</li>").join("");
    }
    if($("paywall-email")) $("paywall-email").textContent = p.email || "";
    if($("paywall-phones")) $("paywall-phones").textContent = p.phones || "";
    const wa = p.whatsapp || "https://wa.me/2347086394285";
    const msg = p.whatsapp_message || "";
    if($("paywall-wa")) $("paywall-wa").href = wa + (msg ? ("?text=" + msg) : "");
    const box = $("paywall-plans");
    if(box && p.plans){
      box.innerHTML = p.plans.map(pl => (
        `<div style="border:1px solid #334155;border-radius:10px;padding:12px;background:#1e293b">
          <div style="font-weight:700">${pl.name}</div>
          <div style="color:#2dd4bf;margin:4px 0">${pl.price_label}</div>
          <div class="muted" style="font-size:.9rem">${pl.includes}</div>
          <a class="btn" style="display:inline-block;margin-top:8px" href="${pl.paystack_url}" target="_blank" rel="noopener">Pay with Paystack</a>
        </div>`
      )).join("");
    }
  }catch(e){
    if($("paywall-body")) $("paywall-body").textContent = "Could not load plans. Use WhatsApp to subscribe.";
  }
}
function wireAccountHandlers(){
  if($("acct-register")) $("acct-register").onclick = async ()=>{
    try{
      setStatus("acct-status","Creating account…");
      const data = await apiAuth("/api/auth/register", {
        name: $("acct-name")?.value || "",
        email: $("acct-email")?.value || "",
        password: $("acct-pass")?.value || "",
      });
      setToken(data.token);
      setStatus("acct-status","Account created. You are logged in.", true);
      await refreshAccountUI();
    }catch(e){ setStatus("acct-status", String(e.message||e), false); }
  };
  if($("acct-login")) $("acct-login").onclick = async ()=>{
    try{
      setStatus("acct-status","Logging in…");
      const data = await apiAuth("/api/auth/login", {
        email: $("acct-email")?.value || "",
        password: $("acct-pass")?.value || "",
      });
      setToken(data.token);
      setStatus("acct-status","Logged in.", true);
      await refreshAccountUI();
    }catch(e){ setStatus("acct-status", String(e.message||e), false); }
  };
  if($("acct-logout")) $("acct-logout").onclick = async ()=>{
    try{ await apiAuth("/api/auth/logout", { token: getToken() }); }catch(e){}
    setToken("");
    setStatus("acct-status","Logged out.", true);
    await refreshAccountUI();
  };
  if($("paywall-refresh")) $("paywall-refresh").onclick = async ()=>{
    await refreshAccountUI();
    setStatus("acct-status", "Status refreshed.", true);
  };
  loadPaywall();
  refreshAccountUI();
}


const TRIAL_DAILY_CREDITS = 5;
const LICENSED_DAILY_CREDITS = 10;

function loadLicenseWeb(){
  try{ return JSON.parse(localStorage.getItem("qr_license")||"{}")||{}; }catch(e){ return {}; }
}
function saveLicenseWeb(o){ localStorage.setItem("qr_license", JSON.stringify(o||{})); }
function isLicensedWeb(){
  const L = loadLicenseWeb();
  return !!(L.activated && (L.key||"").toUpperCase().startsWith("QRPRO"));
}
function effectiveDailyLimit(){ return isLicensedWeb() ? LICENSED_DAILY_CREDITS : TRIAL_DAILY_CREDITS; }
function todayStr(){ const d=new Date(); return d.toISOString().slice(0,10); }
function loadCredits(){
  let c={date:todayStr(), used:0};
  try{ c = Object.assign(c, JSON.parse(localStorage.getItem("qr_credits")||"{}")); }catch(e){}
  if(c.date !== todayStr()){ c={date:todayStr(), used:0}; }
  c.limit = effectiveDailyLimit();
  return c;
}
function saveCredits(c){ localStorage.setItem("qr_credits", JSON.stringify(c)); }
function creditsStatusText(){
  const c=loadCredits();
  const left=Math.max(0,(c.limit||0)-(c.used||0));
  const tier=isLicensedWeb()?"Licensed (10/day)":"Trial (5/day)";
  return `API credits today: ${left} / ${c.limit} remaining · ${tier} · resets at midnight · limit fixed`;
}
function checkCreditOrThrow(){
  const c=loadCredits();
  if((c.used||0) >= (c.limit||0)){
    const extra = isLicensedWeb()?"":" Activate a QRPRO licence key in Settings to unlock 10 credits/day.";
    throw new Error(`Daily API limit reached (${c.used}/${c.limit}). Each generation uses 1 credit. Resets at midnight. Limits are fixed.${extra}`);
  }
}
function consumeCredit(reason){
  const c=loadCredits();
  c.used = (c.used||0)+1;
  c.limit = effectiveDailyLimit();
  saveCredits(c);
  try{ ensureTrialStarted(); refreshCreditsUI(); }catch(e){}
  return c;
}
function refreshCreditsUI(){
  try{
    const ts=$("set-trial-status");
    if(ts) ts.textContent = trialStatusText();
  }catch(e){}

  const el=$("set-credits");
  if(el) el.textContent = creditsStatusText();
  const tier=$("set-credit-tier");
  if(tier) tier.textContent = isLicensedWeb()
    ? "Licensed · fixed 10 credits/day"
    : "Trial · fixed 5 credits/day (activate QRPRO key for 10)";
}


function apiCfg(){const provider=$("set-provider")?.value||settings.provider||"DeepSeek";const p=PROVIDERS[provider]||PROVIDERS.DeepSeek;const manual=($("set-model-custom")?.value||settings.custom_model||"").trim();const listed=$("set-model")?.value||settings.model||p.default;return{api_key:$("set-key")?.value||settings.key||"",model:manual||listed,base_url:($("set-base")?.value||settings.base||p.base||"").trim()||p.base};}
async function chat(system,user,max_tokens=10000){if(trialBlockedWeb())throw new Error(trialStatusText()+" Activate QRPRO key in Settings.");checkCreditOrThrow();const cfg=apiCfg();if(!cfg.api_key)throw new Error("Set API key in Settings first.");const _hdrs={"Content-Type":"application/json"};const _tok=getToken();if(_tok)_hdrs["Authorization"]="Bearer "+_tok;const res=await fetch("/api/chat",{method:"POST",headers:_hdrs,body:JSON.stringify({...cfg,system,user,max_tokens,temperature:0.35})});const data=await res.json();if(!res.ok)throw new Error(data.error||res.statusText);if(!data.content)throw new Error("Model returned blank content.");consumeCredit("chat");return data.content;}
function setStatus(id,msg,ok){const el=$(id);if(!el)return;el.textContent=msg||"";el.className="status "+(ok===true?"ok":ok===false?"err":"");}
function bindTabs(sel){document.querySelectorAll(sel+" .tabs button").forEach(btn=>{btn.onclick=()=>{const card=btn.closest(".card");card.querySelectorAll(".tabs button").forEach(b=>b.classList.remove("active"));btn.classList.add("active");card.querySelectorAll(".out").forEach(o=>o.style.display="none");const t=$(btn.dataset.tab);if(t)t.style.display="block";};});}
function splitSections(text){const get=names=>{for(const n of names){const re=new RegExp(`===\\s*${n}\\s*===([\\s\\S]*?)(?====|$)`,"i");const m=text.match(re);if(m)return m[1].trim();}return"";};return{obj:get(["OBJECTIVE QUESTIONS","OBJECTIVES","PRACTICE OBJECTIVES","QUESTIONS","EXAM QUESTIONS"])||text,th:get(["THEORY QUESTIONS","THEORY","PRACTICE THEORY"]),ans:get(["ANSWERS TO OBJECTIVES","ANSWER KEY","ANSWERS","OBJECTIVE ANSWERS"]),coach:get(["STUDY COACH","COACH"]),theoryAns:get(["DETAILED ANSWERS","THEORY ANSWERS","DETAILED THEORY ANSWERS","MODEL ANSWERS"]),scheme:get(["MARKING GUIDE","MARKING SCHEME","SCHEME"]),q:get(["QUESTIONS","EXAM QUESTIONS","PRACTICE QUESTIONS"])};}

function parseMcqs(text){const items=[];const chunks=(text||"").split(/(?=^\s*\d+\s*[\.\)\-]\s+)/m);for(const ch of chunks){const m=ch.trim().match(/^(\d+)\s*[\.\)\-]\s*([\s\S]*)$/);if(!m)continue;const num=m[1];let body=m[2];const opts={};const re=/^\s*([A-Da-d])[\.\)\-:\s]\s*(.+)$/gm;const positions=[];let om;while((om=re.exec(body)))positions.push({letter:om[1].toUpperCase(),start:om.index,full:om});if(positions.length){const stem=body.slice(0,positions[0].start).trim();for(let i=0;i<positions.length;i++){const end=i+1<positions.length?positions[i+1].start:body.length;const letter=positions[i].letter;if("ABCD".includes(letter))opts[letter]=body.slice(positions[i].full.index+positions[i].full[0].indexOf(positions[i].full[2]),end).replace(/^\s*[A-Da-d][\.\)\-:\s]\s*/,"").trim().replace(/\s+/g," ");}items.push({num,stem:stem.replace(/\s+/g," ").slice(0,900),options:opts});}else items.push({num,stem:body.replace(/\s+/g," ").slice(0,900),options:{}});}return items;}
function parseKey(text){const key={};let m;const re=/^\s*(\d+)\s*[\.\)\-:\s]\s*(?:Answer\s*[:=]?\s*)?([A-Da-d])\b(?:\s*[\-\—:]\s*|\s+)(.*)?$/gm;while((m=re.exec(text||"")))key[m[1]]={letter:m[2].toUpperCase(),reason:(m[3]||"").trim().slice(0,300)};if(!Object.keys(key).length){const re2=/^\s*(\d+)\s*[\.\)\-:\s]\s*([A-Da-d])\b/gm;while((m=re2.exec(text||"")))key[m[1]]={letter:m[2].toUpperCase(),reason:""};}return key;}
function scoreMcq(list,key,answers){let correct=0,attempted=0;const results=[];for(const q of list){const chosen=(answers[q.num]||"").toUpperCase();const right=(key[q.num]?.letter||"").toUpperCase();if(chosen)attempted++;const ok=chosen&&right&&chosen===right;if(ok)correct++;results.push({num:q.num,chosen,correct_letter:right,is_correct:ok,status:!chosen?"blank":ok?"correct":right?"wrong":"ungraded",reason:key[q.num]?.reason||"",stem:(q.stem||"").slice(0,160)});}const total=list.length;return{correct,attempted,total,percent:total?Math.round(1000*correct/total)/10:0,results};}
function saveProgress(){localStorage.setItem("qr_stu_progress",JSON.stringify(store.progress));}
function fmtTime(s){s=Math.max(0,s|0);return String(Math.floor(s/60)).padStart(2,"0")+":"+String(s%60).padStart(2,"0");}
function tick(){if(!timer.running)return;if(timer.remain<=0){timer.running=false;store.cbt.locked=true;$("cbt-timer").textContent="00:00";setStatus("cbt-status","TIME UP — auto-marking…",false);doSubmit(true);return;}timer.remain--;$("cbt-timer").textContent=fmtTime(timer.remain);timer.job=setTimeout(tick,1000);}
function showCbt(){const list=store.cbt.list;if(!list.length)return;const i=Math.max(0,Math.min(store.cbt.index,list.length-1));store.cbt.index=i;const q=list[i];$("cbt-nav").textContent=`Question ${i+1} / ${list.length} (Q${q.num})`;$("cbt-stem").textContent=`${q.num}. ${q.stem}`;const box=$("cbt-options");box.innerHTML="";for(const L of"ABCD"){const div=document.createElement("div");div.className="cbt-opt"+(store.cbt.answers[q.num]===L?" selected":"");div.textContent=`${L}. ${q.options[L]||"(option)"}`;div.onclick=()=>{if(store.cbt.locked)return;store.cbt.answers[q.num]=L;showCbt();if($("cbt-mode").value==="practice"){const k=store.cbt.key[q.num];if(k){const ok=L===k.letter;$("cbt-feedback").textContent=ok?`Correct (${L}). ${k.reason||""}`:`Incorrect. You chose ${L}; correct is ${k.letter}. ${k.reason||""}`;$("cbt-feedback").className="status "+(ok?"ok":"err");}}else $("cbt-feedback").textContent="";};box.appendChild(div);}}
function doSubmit(auto){const score=scoreMcq(store.cbt.list,store.cbt.key,store.cbt.answers);store.cbt.score=score;store.cbt.locked=true;timer.running=false;if(timer.job)clearTimeout(timer.job);$("cbt-score").textContent=`Score: ${score.correct}/${score.total} (${score.percent}%) · Attempted: ${score.attempted}`;const ordered=[...score.results].sort((a,b)=>{const rank=s=>(s==="wrong"?0:s==="blank"?1:2);return rank(a.status)-rank(b.status);});const lines=["REVIEW (wrong / blank first)",""];for(const r of ordered){lines.push(`Q${r.num}: ${r.status.toUpperCase()} chose=${r.chosen||"—"} key=${r.correct_letter||"—"} ${r.reason.slice(0,80)}`);if(r.stem)lines.push("   "+r.stem);}$("cbt-review").textContent=lines.join("\n");const today=new Date();for(const r of score.results){if(r.status==="wrong"||r.status==="blank"){store.progress.weak.push({num:r.num,stem:r.stem,when:today.toISOString()});for(const d of[1,3,7,14]){const due=new Date(today);due.setDate(due.getDate()+d);store.progress.spaced.push({num:r.num,stem:r.stem,due:due.toISOString().slice(0,10)});}}}store.progress.weak=store.progress.weak.slice(-100);store.progress.spaced=store.progress.spaced.slice(-500);store.progress.history.push({when:today.toISOString(),correct:score.correct,total:score.total,percent:score.percent,timed_out:!!auto});store.progress.history=store.progress.history.slice(-50);saveProgress();setStatus("cbt-status",auto?"TIME UP — marked":"Submitted & marked",true);}

async function dl(kind,fmt){let title="QRegen",content="";
if(kind==="university"){title="University Exam";content=`=== QUESTIONS ===\n${store.university.q}\n\n=== MARKING GUIDE ===\n${store.university.m}\n\n=== ANSWERS ===\n${store.university.a}`;}
else if(kind==="level"){title="Level Paper";content=`=== OBJECTIVES ===\n${store.level.obj}\n\n=== THEORY ===\n${store.level.th}\n\n=== ANSWERS ===\n${store.level.ans}`;}
else if(kind==="pastweb"){title="Past Style Practice";content=`=== QUESTIONS ===\n${store.pastweb.q}\n\n=== ANSWERS ===\n${store.pastweb.a}`;}
else if(kind==="lecture"){title="Lecture Notes";content=store.lecture;}
else if(kind==="ppt"){title="PPT Outline";content=store.ppt;}
else if(kind==="video"){title="Video Script";content=store.video;}
else if(kind==="asg"){title="Assignment";content=store.asg;}
else if(kind==="grade"){title="Grading Report";content=store.grade;}
else{title="Practice Pack";content=`=== OBJECTIVES ===\n${store.practice.obj}\n\n=== THEORY ===\n${store.practice.th}\n\n=== ANSWERS ===\n${store.practice.ans}\n\n=== COACH ===\n${store.practice.coach}`;}
if((content||"").trim().length<20){alert("Nothing to download yet.");return;}
const res=await fetch("/api/download",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({title,content,format:fmt||"txt"})});
if(!res.ok){const e=await res.json().catch(()=>({}));alert(e.error||"Download failed");return;}
const blob=await res.blob();const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download=title.replace(/\s+/g,"_")+(fmt==="docx"?".docx":".txt");a.click();}

function letterGrade(p){if(p>=70)return"A";if(p>=60)return"B";if(p>=50)return"C";if(p>=45)return"D";if(p>=40)return"E";return"F";}

function init(){
  ["uni-level","lv-exam","pw-level","ln-level","ppt-level","vid-level","asg-level","st-level"].forEach(id=>fillSelect(id,LEVELS,id.includes("uni")?"University":"SS2"));
  ["lv-subject","pw-subject","st-subject"].forEach(id=>fillSelect(id,SUBJECTS,"Mathematics"));
  const sp=$("set-provider");sp.innerHTML=Object.keys(PROVIDERS).map(k=>`<option>${k}</option>`).join("");sp.value=settings.provider||"DeepSeek";
  const updateModels=()=>{const p=PROVIDERS[sp.value]||PROVIDERS.DeepSeek;fillSelect("set-model",p.models,settings.model||p.default);};sp.onchange=updateModels;updateModels();
  const sm=$("set-model");
  if(sm){sm.onchange=()=>{const c=$("set-model-custom"); if(c) c.value=sm.value||"";};}
  if($("set-model-custom") && !$("set-model-custom").value) $("set-model-custom").value=settings.custom_model||settings.model||"";

  $("set-key").value=settings.key||"";$("set-base").value=settings.base||"";if($("set-model-custom"))$("set-model-custom").value=settings.custom_model||settings.model||"";
  document.querySelectorAll(".nav-btn").forEach(b=>b.onclick=()=>go(b.dataset.page));
  ["#page-university","#page-level","#page-pastweb","#page-studio"].forEach(bindTabs);

  $("set-save").onclick=()=>{settings={provider:$("set-provider").value,model:$("set-model").value,custom_model:($("set-model-custom")?.value||"").trim(),key:$("set-remember").checked?$("set-key").value:"",base:$("set-base").value};localStorage.setItem("qr_settings",JSON.stringify(settings));setStatus("set-status","Saved.",true);};
  $("set-clear").onclick=()=>{settings.key="";$("set-key").value="";localStorage.setItem("qr_settings",JSON.stringify(settings));setStatus("set-status","Cleared.",true);};
  $("set-test").onclick=async()=>{setStatus("set-status","Testing…");try{const r=await chat("Reply with exactly: OK","Ping",40);setStatus("set-status","OK: "+r.slice(0,60),true);}catch(e){setStatus("set-status",String(e.message||e),false);}};

  // Credits + licence tier
  try{ refreshCreditsUI(); }catch(e){}
  const lic = loadLicenseWeb();
  if($("set-lic-key") && lic.key) $("set-lic-key").value = lic.key||"";
  if($("set-lic-activate")) $("set-lic-activate").onclick=()=>{
    const key=($("set-lic-key")?.value||"").trim();
    if(!key){ setStatus("set-status","Paste a QRPRO- licence key first.",false); return; }
    if(!key.toUpperCase().startsWith("QRPRO")){
      setStatus("set-status","Key must start with QRPRO",false); return;
    }
    saveLicenseWeb({activated:true, key:key, when:new Date().toISOString()});
    refreshCreditsUI();
    setStatus("set-status","Licence activated — daily limit is now fixed at 10 credits.",true);
  };
  if($("set-lic-deactivate")) $("set-lic-deactivate").onclick=()=>{
    saveLicenseWeb({activated:false, key:""});
    if($("set-lic-key")) $("set-lic-key").value="";
    refreshCreditsUI();
    setStatus("set-status","Licence cleared — trial limit is fixed at 5 credits/day.",true);
  };
  if($("set-credits-refresh")) $("set-credits-refresh").onclick=()=>{ refreshCreditsUI(); setStatus("set-status", creditsStatusText(), true); };


  // University
  $("uni-run").onclick=async()=>{setStatus("uni-status","Generating extended paper…");$("uni-run").disabled=true;try{const system=`${PERSONA}\nProduce robust university/college exam. Exact headers:\n=== QUESTIONS ===\n=== MARKING GUIDE ===\n=== MODEL ANSWERS ===\nInclude objectives and theory with marks. Marking guide as structured points with mark totals. Length: ${$("uni-len").value}.`;const user=`Level: ${$("uni-level").value}\nCourse: ${$("uni-subject").value}\nObjectives: ${$("uni-nobj").value}\nTheory: ${$("uni-nth").value}\nNotes:\n${$("uni-notes").value||"(core module)"}`;const raw=await chat(system,user,14000);const sec=splitSections(raw);store.university={q:sec.q||sec.obj||raw,m:sec.scheme||"(see questions for embedded marks)",a:(sec.ans+"\n\n"+(sec.theoryAns||"")).trim()||"(see model in questions)"};$("uni-q").textContent=store.university.q;$("uni-m").textContent=store.university.m;$("uni-a").textContent=store.university.a;setStatus("uni-status","Done.",true);}catch(e){setStatus("uni-status",String(e.message||e),false);}$("uni-run").disabled=false;};

  // Level
  $("lv-run").onclick=async()=>{setStatus("lv-status","Generating…");$("lv-run").disabled=true;try{const system=`${PERSONA}\nExact headers:\n=== OBJECTIVE QUESTIONS ===\n=== THEORY QUESTIONS ===\n=== ANSWERS TO OBJECTIVES ===\n=== DETAILED THEORY ANSWERS ===\nOriginal MCQs A-D. Theory with marks.`;const user=`Exam: ${$("lv-exam").value}\nSubject: ${$("lv-subject").value}\nObjectives: ${$("lv-nobj").value}\nTheory: ${$("lv-nth").value}\nTopics: ${$("lv-topics").value||"(syllabus)"}`;const raw=await chat(system,user,12000);const sec=splitSections(raw);store.level={obj:sec.obj,th:sec.th,ans:(sec.ans+"\n\n"+(sec.theoryAns||"")).trim()};$("lv-obj").textContent=store.level.obj||raw;$("lv-th").textContent=store.level.th||"(none)";$("lv-ans").textContent=store.level.ans||"(none)";setStatus("lv-status","Done.",true);}catch(e){setStatus("lv-status",String(e.message||e),false);}$("lv-run").disabled=false;};

  // Past + web style
  $("pw-run").onclick=async()=>{setStatus("pw-status","Synthesizing past-style practice…");$("pw-run").disabled=true;try{const system=`${PERSONA}\nCreate ORIGINAL practice questions in the STYLE of public ${$("pw-level").value} past questions for the last 10-15 years patterns. Do not copy copyrighted papers. Headers:\n=== PRACTICE QUESTIONS ===\n=== ANSWER KEY ===`;const user=`Level: ${$("pw-level").value}\nSubject: ${$("pw-subject").value}\nYears focus: ${$("pw-years").value}\nCount: ${$("pw-n").value}\nCues:\n${$("pw-notes").value}`;const raw=await chat(system,user,12000);const sec=splitSections(raw);store.pastweb={q:sec.q||sec.obj||raw,a:sec.ans||"(see key in output)"};$("pw-q").textContent=store.pastweb.q;$("pw-a").textContent=store.pastweb.a;setStatus("pw-status","Done.",true);}catch(e){setStatus("pw-status",String(e.message||e),false);}$("pw-run").disabled=false;};

  // Lecture
  $("ln-run").onclick=async()=>{setStatus("ln-status","Writing notes…");$("ln-run").disabled=true;try{const system=`${PERSONA}\nComprehensive lecture notes: objectives, explanations, worked examples, tables where useful, common mistakes, summary, practice prompts.`;const user=`Level: ${$("ln-level").value}\nSubject: ${$("ln-subject").value}\nTopic: ${$("ln-topic").value}\nNotes:\n${$("ln-notes").value}`;store.lecture=await chat(system,user,12000);$("ln-out").textContent=store.lecture;setStatus("ln-status","Done.",true);}catch(e){setStatus("ln-status",String(e.message||e),false);}$("ln-run").disabled=false;};

  // PPT
  $("ppt-run").onclick=async()=>{setStatus("ppt-status","Building outline…");$("ppt-run").disabled=true;try{const system=`${PERSONA}\nProduce a detailed PowerPoint slide outline. Number each slide. Include title, bullet points, suggested figures/diagrams, and speaker notes.`;const user=`Level: ${$("ppt-level").value}\nTopic: ${$("ppt-topic").value}\nNotes:\n${$("ppt-notes").value}`;store.ppt=await chat(system,user,10000);$("ppt-out").textContent=store.ppt;setStatus("ppt-status","Done.",true);}catch(e){setStatus("ppt-status",String(e.message||e),false);}$("ppt-run").disabled=false;};

  // Video
  $("vid-run").onclick=async()=>{setStatus("vid-status","Writing script…");$("vid-run").disabled=true;try{const system=`${PERSONA}\nProduce a full lecture VIDEO SCRIPT for animated teaching (not just PPT reading). Nigerian female narrator style cues. Scene-by-scene: visual, narration, duration hints, diagrams to animate.`;const user=`Level: ${$("vid-level").value}\nTopic: ${$("vid-topic").value}\nNotes:\n${$("vid-notes").value}`;store.video=await chat(system,user,10000);$("vid-out").textContent=store.video;setStatus("vid-status","Done.",true);}catch(e){setStatus("vid-status",String(e.message||e),false);}$("vid-run").disabled=false;};

  // Assignment
  $("asg-run").onclick=async()=>{setStatus("asg-status","Solving…");$("asg-run").disabled=true;try{const system=`${PERSONA}\nHeaders:\n=== MODEL ANSWERS ===\n=== MARKING GUIDE ===\nRobust, mark-bearing.`;const user=`Level: ${$("asg-level").value}\nSubject: ${$("asg-subject").value}\nAssignment:\n${$("asg-text").value}`;store.asg=await chat(system,user,10000);$("asg-out").textContent=store.asg;setStatus("asg-status","Done.",true);}catch(e){setStatus("asg-status",String(e.message||e),false);}$("asg-run").disabled=false;};

  // Studio
  $("st-preset").onchange=()=>{const v=$("st-preset").value;if(v.includes("10 Q")){$("st-nobj").value=10;$("st-nth").value=1;$("st-mins").value=15;}else if(v.includes("50 Q")){$("st-nobj").value=50;$("st-nth").value=0;$("st-mins").value=60;}else if(v.includes("40 Q")){$("st-nobj").value=40;$("st-nth").value=0;$("st-mins").value=60;}else if(v.includes("Theory")){$("st-nobj").value=5;$("st-nth").value=5;$("st-mins").value=40;}else if(v.includes("Weak")){$("st-nobj").value=12;$("st-nth").value=2;$("st-mins").value=20;}else{$("st-nobj").value=15;$("st-nth").value=3;$("st-mins").value=25;}};
  $("st-run").onclick=async()=>{setStatus("st-status","Building pack…");$("st-run").disabled=true;try{const system=`${PERSONA}\nStudent PRACTICE pack. Headers:\n=== PRACTICE OBJECTIVES ===\n=== PRACTICE THEORY ===\n=== ANSWER KEY ===\n=== STUDY COACH ===`;const user=`Level: ${$("st-level").value}\nSubject: ${$("st-subject").value}\nObjectives: ${$("st-nobj").value}\nTheory: ${$("st-nth").value}\nNotes:\n${$("st-notes").value||"(syllabus)"}`;const raw=await chat(system,user,10000);const sec=splitSections(raw);store.practice={obj:sec.obj||raw,th:sec.th||"(none)",ans:sec.ans||"(key)",coach:sec.coach||"1. Timed attempt\n2. Self-mark\n3. Log misses\n4. Weak rebuild\n5. Spaced review"};$("st-obj").textContent=store.practice.obj;$("st-th").textContent=store.practice.th;$("st-ans").textContent=store.practice.ans;$("st-coach").textContent=store.practice.coach;$("cbt-mins").value=$("st-mins").value;setStatus("st-status","Pack ready.",true);}catch(e){setStatus("st-status",String(e.message||e),false);}$("st-run").disabled=false;};

  // CBT
  $("cbt-start").onclick=()=>{const list=parseMcqs(store.practice.obj);const key=parseKey(store.practice.ans);if(!list.length){alert("Generate a practice pack first.");return;}store.cbt={list,key,answers:{},index:0,locked:false,score:null};timer.remain=Math.round((parseFloat($("cbt-mins").value)||25)*60);timer.running=true;if(timer.job)clearTimeout(timer.job);$("cbt-timer").textContent=fmtTime(timer.remain);showCbt();setStatus("cbt-status",`Started — ${list.length} questions`,true);tick();};
  $("cbt-stop").onclick=()=>{timer.running=false;if(timer.job)clearTimeout(timer.job);setStatus("cbt-status","Timer stopped",true);};
  $("cbt-submit").onclick=()=>doSubmit(false);
  $("cbt-prev").onclick=()=>{store.cbt.index=Math.max(0,store.cbt.index-1);showCbt();};
  $("cbt-next").onclick=()=>{store.cbt.index=Math.min(store.cbt.list.length-1,store.cbt.index+1);showCbt();};
  $("cbt-weak").onclick=()=>{const weak=store.progress.weak.slice(-12).map(w=>w.stem).filter(Boolean);go("studio");$("st-notes").value="WEAK ITEMS:\n"+weak.map(s=>"- "+s).join("\n");$("st-preset").value="Weak-topic rebuild (12 Q · 20 min)";$("st-preset").onchange();setStatus("st-status","Weak topics loaded.",true);};
  $("cbt-spaced").onclick=()=>{const today=new Date().toISOString().slice(0,10);const due=(store.progress.spaced||[]).filter(x=>(x.due||"")<=today);if(!due.length){alert("No spaced items due today.");return;}$("cbt-review").textContent="SPACED DUE\n\n"+due.slice(0,25).map(d=>`Q${d.num} due ${d.due}: ${d.stem||""}`).join("\n");};
  $("cbt-export").onclick=()=>{if(!store.cbt.score){alert("Submit first.");return;}const lines=["num,chosen,correct,status"];for(const r of store.cbt.score.results)lines.push(`${r.num},${r.chosen||""},${r.correct_letter||""},${r.status}`);const blob=new Blob([lines.join("\n")],{type:"text/csv"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="cbt_session.csv";a.click();};

  // Grading
  $("gr-run").onclick=async()=>{setStatus("gr-status","Grading…");$("gr-run").disabled=true;try{const system=`${PERSONA}\nGrade the student against the scheme. Output:\n=== SCORE SUMMARY ===\n=== POINT-BY-POINT AUDIT ===\n(script excerpt → scheme point → mark)\n=== TOTAL ===\n=== FEEDBACK ===\nBe fair and defensible.`;const user=`Student: ${$("gr-name").value}\nExpected total: ${$("gr-total").value}\nSCHEME:\n${$("gr-scheme").value}\n\nSTUDENT ANSWERS:\n${$("gr-answers").value}`;store.grade=await chat(system,user,8000);$("gr-out").textContent=store.grade;setStatus("gr-status","Done.",true);}catch(e){setStatus("gr-status",String(e.message||e),false);}$("gr-run").disabled=false;};

  // Batch
  $("batch-build").onclick=()=>{const lines=($("batch-in").value||"").trim().split(/\n+/).filter(Boolean);if(!lines.length){setStatus("batch-status","Paste rows first.",false);return;}let html="<table class='simple'><tr><th>#</th><th>Name</th><th>Matric</th><th>Score</th></tr>";lines.forEach((ln,i)=>{const p=ln.split(/[,;\t]/).map(s=>s.trim());html+=`<tr><td>${i+1}</td><td>${p[0]||""}</td><td>${p[1]||""}</td><td>${p[2]||""}</td></tr>`;});html+="</table>";$("batch-table").innerHTML=html;setStatus("batch-status",`${lines.length} rows`,true);};
  $("batch-csv").onclick=()=>{const t=$("batch-in").value||"";if(!t.trim()){alert("Nothing to export");return;}const blob=new Blob(["Name,Matric,Score\n"+t],{type:"text/csv"});const a=document.createElement("a");a.href=URL.createObjectURL(blob);a.download="batch_scores.csv";a.click();};

  // Final results
  $("fr-run").onclick=()=>{const caW=parseFloat($("fr-ca-w").value)||40,exW=parseFloat($("fr-ex-w").value)||60;const lines=($("fr-in").value||"").trim().split(/\n+/).filter(Boolean);if(!lines.length){setStatus("fr-status","Paste rows.",false);return;}let html=`<table class='simple'><tr><th>Matric</th><th>CA</th><th>Exam</th><th>Total</th><th>Grade</th></tr>`;const csv=["Matric,CA,Exam,Total,Grade"];for(const ln of lines){const p=ln.split(/[,;\t]/).map(s=>s.trim());const matric=p[0]||"";const ca=parseFloat(p[1])||0;const ex=parseFloat(p[2])||0;const total=Math.round((ca*caW+ex*exW)/100*10)/10;const g=letterGrade(total);html+=`<tr><td>${matric}</td><td>${ca}</td><td>${ex}</td><td>${total}</td><td>${g}</td></tr>`;csv.push(`${matric},${ca},${ex},${total},${g}`);}html+="</table>";$("fr-table").innerHTML=html;$("fr-table").dataset.csv=csv.join("\n");setStatus("fr-status",`${lines.length} students computed`,true);};
  $("fr-csv").onclick=()=>{const csv=$("fr-table").dataset.csv;if(!csv){alert("Compute first");return;}const a=document.createElement("a");a.href=URL.createObjectURL(new Blob([csv],{type:"text/csv"}));a.download="final_results.csv";a.click();};

  $("help-box").textContent=`QUESTION REGENERATOR PRO — WEB HELP (v4.0 Desktop-parity)

SIDEBAR MODULES (match Windows map)
• Dashboard
• University / Exams — long papers + marking guide + model answers
• Level Generator — Pre-Nursery→University + boards; Objectives/Theory/Answers
• Past Questions + Web — curriculum-faithful practice in past-question style
• Lecture Notes — comprehensive notes
• Lecture PPT Outline — slide-by-slide for PowerPoint
• Lecture Video Brief — scene script (desktop renders video offline)
• Assignments — model answers + marking guide
• Practice Studio — packs, presets, notes-based
• Active Session (CBT) — timer, auto-mark, weak/spaced, CSV export
• Grading — scheme + student text → audit trail report
• Batch Scoresheet — multi-student table + CSV
• Final Results — CA + Exam weights → Total & Grade CSV
• Settings / API — multi-provider keys in browser storage
• Help · Support (BIL contacts)

DESKTOP-ONLY (closest web equivalent noted)
• Local OCR of scanned PDF scripts → paste/transcribe text on web
• ffmpeg animated lecture video file → Video Brief script on web
• Offline licence Key Manager → not in web client
• Native matplotlib figure PNGs in PDF → figure markers + text diagrams

SUPPORT
Barkingwood Integrated Ltd (BIL)
barkingwoodintegratedltd@gmail.com
07086394285 | 07080978517 | WhatsApp +234 708 639 4285`;

  fetch("/api/version").then(r=>r.json()).then(d=>{$("ver-pill").textContent="v"+(d.version||"4.0");}).catch(()=>{$("ver-pill").textContent="v4.0-web";});
}
document.addEventListener("DOMContentLoaded",init);

document.addEventListener('DOMContentLoaded', function(){ try{ wireAccountHandlers(); }catch(e){ console.warn(e); } });

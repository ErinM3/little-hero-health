/* The Hero Shift accounts: grown-ups sign in with email, parents add their heroes,
   and set time and play rules like Google Family Link.
   OFF until a grown-up switches on the accounts service (see accounts/HOW-TO-TURN-ON-ACCOUNTS.txt
   in the repo) and puts its address below. While it's off, nothing changes on the site. */
(()=>{
const ACCOUNTS_URL=""; // e.g. "https://ths-accounts.YOUR-ACCOUNT.workers.dev"
let url=ACCOUNTS_URL;
if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)){const q=new URLSearchParams(location.search).get("accountsTest");try{if(q)sessionStorage.setItem("ths-acct-test",q);url=sessionStorage.getItem("ths-acct-test")||url;}catch(e){if(q)url=q;}}
url=url.replace(/\/$/,"");
const KEY={adult:"ths-acct-adult",kid:"ths-acct-kid"};
const get=k=>{try{return JSON.parse(localStorage.getItem(KEY[k])||"null")}catch(e){return null}};
const set=(k,v)=>{try{v?localStorage.setItem(KEY[k],JSON.stringify(v)):localStorage.removeItem(KEY[k])}catch(e){}};
async function api(path,o={}){
 const who=o.who||"adult",s=get(who),h={"content-type":"application/json"};if(s&&s.session)h.authorization="Bearer "+s.session;
 let r;try{r=await fetch(url+path,{method:o.method||(o.body?"POST":"GET"),headers:h,body:o.body?JSON.stringify(o.body):undefined});}catch(e){throw new Error("Can't reach The Hero Shift right now. Check your internet and try again.");}
 const j=await r.json().catch(()=>({}));if(r.status===401&&s){set(who,null);}
 if(!r.ok)throw Object.assign(new Error(j.error||"Something went wrong. Please try again."),{status:r.status});return j;}
window.THSAccounts={on:()=>!!url,api,get,set};

/* ---- Play guard: on game pages, a signed-in hero follows their parent's rules ---- */
const me=document.currentScript,area=me&&me.dataset.area;
if(!area||!url||!get("kid"))return;
const esc=s=>String(s??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const css=`#thsg-chip{position:fixed;left:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);z-index:9998;background:#0A2A6B;color:#fff;border:3px solid #FFD21F;border-radius:999px;padding:6px 14px;font:700 15px "Baloo 2",system-ui,sans-serif;text-decoration:none;box-shadow:0 6px 18px rgba(0,0,0,.3)}
#thsg{position:fixed;inset:0;z-index:9999;background:rgba(6,22,55,.94);display:grid;place-items:center;padding:20px;font-family:"Atkinson Hyperlegible",system-ui,sans-serif;color:#fff}
#thsg>div{background:#11449F;border:4px solid #FFD21F;border-radius:26px;padding:26px;max-width:440px;width:100%;display:grid;gap:12px;text-align:center}
#thsg .b{font-size:3.4rem;line-height:1}#thsg h2{font:800 1.8rem/1.1 "Baloo 2",system-ui,sans-serif;color:#FFD21F;margin:0}#thsg p{margin:0;font-size:1.05rem}
#thsg button,#thsg a{border:0;border-radius:999px;padding:11px 18px;font:800 1rem "Baloo 2",system-ui,sans-serif;cursor:pointer;text-decoration:none;background:#FFD21F;color:#0A2A6B}
#thsg a{background:#1756C2;color:#fff}#thsg .ok{color:#FFD21F;font-weight:700}`;
const st=document.createElement("style");st.textContent=css;document.head.appendChild(st);
const MSG={paused:["⏸️","Play is paused","Your parent paused play for now.","unpause","Ask to unpause"],
 bedtime:["🌙","It's bedtime","Heroes need sleep to heal others tomorrow! Play opens again in the morning.",null,null],
 timeup:["⏰","Time's up for today","Great shift, hero! You used all your play time today.","time","Ask for 15 more minutes"],
 blocked:["🔒","Not turned on","Your parent hasn't turned this part of The Hero Shift on for you.","area","Ask my parent"]};
let asked=false;
function show(s){
 let chip=document.getElementById("thsg-chip");if(!chip){chip=document.createElement("a");chip.id="thsg-chip";chip.href="account.html";document.body.appendChild(chip);}
 chip.textContent=`${s.avatar||"🦸"} ${s.nickname}${s.left!=null&&s.state==="ok"?` · ${s.left} min left`:""}`;
 let o=document.getElementById("thsg");const m=MSG[s.state];
 if(!m){if(o)o.remove();return;}
 if(!o){o=document.createElement("div");o.id="thsg";o.setAttribute("role","dialog");o.setAttribute("aria-modal","true");document.body.appendChild(o);}
 o.innerHTML=`<div><div class="b">${m[0]}</div><h2>${m[1]}</h2><p>${esc(m[2])}</p>${m[3]?(asked?`<p class="ok">✓ We asked your parent. They'll see it on their phone.</p>`:`<button type="button" id="thsg-ask">${m[4]}</button>`):""}<a href="account.html">My hero page</a></div>`;
 const b=document.getElementById("thsg-ask");if(b)b.onclick=async()=>{b.disabled=true;try{await api("/api/kid/ask",{who:"kid",body:{what:m[3],area}});}catch(e){}asked=true;show(s);};}
async function ping(){try{const s=await api("/api/kid/ping",{who:"kid",body:{area,playing:document.visibilityState==="visible"}});if(s.state==="ok")asked=false;show(s);}catch(e){if(e.status===401){const c=document.getElementById("thsg-chip");if(c)c.remove();const o=document.getElementById("thsg");if(o)o.remove();}}}
const start=()=>{ping();setInterval(ping,60000);document.addEventListener("visibilitychange",()=>{if(document.visibilityState==="visible")ping();});};
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",start):start();
})();

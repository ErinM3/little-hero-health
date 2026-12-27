/* The Hero Shift beta switches: turn parts of the site on or off.

   THE SETTINGS (this is the only part to change)
   true  = everyone can use that part.
   false = it disappears from the menu, and its page shows a friendly "Coming soon" screen.
   Changing this file changes the live site for everyone, so it goes in as a
   "[Needs Antony]" pull request, like every other change (see CLAUDE.md).

   How the three ways fit together:
   1. This file is what everyone sees.
   2. The Beta switches tab in the admin console lets an admin PREVIEW the site with parts
      off. A preview only changes the device it's made on.
   3. When the accounts service is switched on (THS_ACCOUNTS_URL in js/accounts-config.js),
      admins can save switches there, and they change the site for everyone straight away.
      Saved switches win over this file. */
window.THS_FEATURES_FILE = {
  games: true,        // Puzzle Lab
  biscuit: true,      // Talk to Biscuit
  heroes: true,       // Hero groups
  join: true,         // Join a squad
  teen: true,         // Teen Heroes HQ
  workstation: true,  // Hospital Workstation and My Hospital
  shop: true,         // Get the Hero Box (section on the home page)
  parent: true,       // Parent Portal
  events: true,       // Events & tickets
  camp: true,         // Camp HQ
  pitch: true,        // About The Hero Shift
  community: true     // Discord community
};

/* ---------- How the switches work (no need to change below here) ---------- */
(()=>{
const LIST=[
 ["games","Puzzle Lab","Hospital problem-solving games",["games"]],
 ["biscuit","Talk to Biscuit","Biscuit the Bear",["biscuit"]],
 ["heroes","Hero groups","Groups for ages 5 to 18",["heroes"]],
 ["join","Join a squad","Squad sign-up page",["join"]],
 ["teen","Teen Heroes HQ","Hospital shifts for ages 12 to 18",["teen"]],
 ["workstation","Hospital Workstation","Workstation and My Hospital & keys",["workstation","hospital"]],
 ["shop","Get the Hero Box","Hero Box section on the home page",["shop"],"#shop"],
 ["parent","Parent Portal","Play rules for parents",["parent"]],
 ["events","Events & tickets","Events, tickets and QR check-in",["events"]],
 ["camp","Camp HQ","For camps, schools and teachers",["camp"]],
 ["pitch","About The Hero Shift","The about and investor page",["pitch"]],
 ["community","Discord community","Community page and Discord link",["community"]]
];
const KEYS=LIST.map(f=>f[0]);
/* Pages that can never be switched off, so nobody gets locked out. */
const ALWAYS=["index","admin","account","members","terms","privacy"];
const P_KEY="ths-feat-preview",S_KEY="ths-feat-server";
const rd=k=>{try{return JSON.parse(localStorage.getItem(k)||"null")}catch(e){return null}};
const wr=(k,v)=>{try{v?localStorage.setItem(k,JSON.stringify(v)):localStorage.removeItem(k)}catch(e){}};
const tidy=o=>{const r={};if(o&&typeof o==="object")for(const k of KEYS)if(typeof o[k]==="boolean")r[k]=o[k];return r;};
const fileOn=Object.assign(Object.fromEntries(KEYS.map(k=>[k,true])),tidy(window.THS_FEATURES_FILE));
const serverUrl=()=>(window.THS_ACCOUNTS_URL||"").replace(/\/$/,"");
const server=()=>{const c=rd(S_KEY);return serverUrl()&&c&&c.features?tidy(c.features):null;};
/* What everyone sees: the file, or the saved server switches when accounts are on. */
const live=()=>Object.assign({},fileOn,server()||{});
const preview=()=>{const p=tidy(rd(P_KEY));return Object.keys(p).length?p:null;};
const now=()=>Object.assign(live(),preview()||{});
const page=((location.pathname.split("/").pop()||"index").replace(/\.html$/,"")||"index").toLowerCase();
const pageKey=()=>{const f=LIST.find(f=>f[3][0]===page&&!f[4]);return f&&!ALWAYS.includes(page)?f[0]:null;};

/* Hide the page before it draws, if its part is off, so nothing flashes. */
const css=document.createElement("style");css.id="ths-feat-css";
css.textContent=`html.ths-off body>*:not(#lhbar):not(#ths-soon):not(#ths-prev):not(#ths-legal):not(#ths-cbox):not(script):not(style){display:none!important}
#ths-soon{max-width:560px;margin:8vh auto 40px;padding:30px 26px;background:#11449F;color:#fff;border:4px solid #FFD21F;border-radius:26px;text-align:center;display:grid;gap:12px;font-family:"Atkinson Hyperlegible",system-ui,sans-serif;box-sizing:border-box;width:calc(100% - 32px)}
#ths-soon .b{font-size:3.4rem;line-height:1}#ths-soon h1{font:800 2rem/1.1 "Baloo 2",system-ui,sans-serif;color:#FFD21F;margin:0}#ths-soon p{margin:0;font-size:1.08rem}
#ths-soon a{justify-self:center;border-radius:999px;padding:11px 20px;font:800 1rem "Baloo 2",system-ui,sans-serif;text-decoration:none;background:#FFD21F;color:#0A2A6B}
#ths-prev{position:fixed;right:12px;bottom:calc(env(safe-area-inset-bottom,0px) + 12px);z-index:9997;background:#0A2A6B;color:#fff;border:3px solid #FFD21F;border-radius:14px;padding:8px 12px;font:700 14px "Atkinson Hyperlegible",system-ui,sans-serif;display:flex;gap:10px;align-items:center;box-shadow:0 6px 18px rgba(0,0,0,.35);max-width:calc(100% - 24px)}
#ths-prev button{border:0;border-radius:999px;background:#FFD21F;color:#0A2A6B;font:800 13px "Baloo 2",system-ui,sans-serif;padding:5px 12px;cursor:pointer}`;
document.head.appendChild(css);
const markPage=()=>{const k=pageKey();document.documentElement.classList.toggle("ths-off",!!k&&now()[k]===false);};
markPage();

function apply(){
 markPage();const on=now(),off=new Set(KEYS.filter(k=>on[k]===false));
 const bar=document.getElementById("lhbar");
 if(bar){
  for(const f of LIST)for(const p of f[3])bar.querySelectorAll(`.pn a[data-p="${p}"]`).forEach(a=>{a.hidden=off.has(f[0]);});
  bar.querySelectorAll(".grp").forEach(g=>{g.hidden=![...g.querySelectorAll(".pn a")].some(a=>!a.hidden);});
 }
 for(const f of LIST){if(f[4])document.querySelectorAll(f[4]).forEach(el=>{el.hidden=off.has(f[0]);});
  document.querySelectorAll(`[data-feature="${f[0]}"]`).forEach(el=>{el.hidden=off.has(f[0]);});}
 /* Buttons and links elsewhere on the page that lead to a part that's off */
 hideLinks(off);
 /* Coming soon screen */
 const k=pageKey();let s=document.getElementById("ths-soon");
 if(k&&off.has(k)){if(!s){s=document.createElement("main");s.id="ths-soon";(bar?bar.after(s):document.body.prepend(s));}
  const name=LIST.find(f=>f[0]===k)[1];
  s.innerHTML=`<div class="b">🚧</div><h1>Coming soon!</h1><p>Our heroes are still building <b></b>. Check back soon.</p><a href="index.html">Back to the game</a>`;
  s.querySelector("b").textContent=name;document.title="Coming soon · The Hero Shift";}
 else if(s)s.remove();
 /* Preview note, so an admin always knows they're looking at a preview */
 const pv=preview(),diff=pv?Object.keys(pv).filter(k=>pv[k]!==live()[k]):[];let n=document.getElementById("ths-prev");
 if(diff.length&&page!=="admin"){if(!n){n=document.createElement("div");n.id="ths-prev";n.setAttribute("role","status");document.body.appendChild(n);}
  n.innerHTML=`<span>👀 Preview on this device only · ${diff.length} change${diff.length>1?"s":""}</span><button type="button">Stop preview</button>`;
  n.querySelector("button").onclick=()=>{wr(P_KEY,null);apply();};}
 else if(n)n.remove();
}
function hideLinks(off){
 const pages=new Map();for(const f of LIST)if(!f[4])pages.set(f[3][0]+".html",f[0]);
 document.querySelectorAll("a[href]").forEach(a=>{if(a.closest("#lhbar,#ths-soon,#ths-prev"))return;
  let k=null;try{const u=new URL(a.getAttribute("href"),location.href);if(u.origin!==location.origin)return;
   const file=(u.pathname.split("/").pop()||"index.html").toLowerCase();
   if(u.hash==="#shop"&&(file==="index.html"||file===page+".html"))k="shop";else k=pages.get(file)||null;}catch(e){return;}
  const hide=!!k&&off.has(k);
  if(hide&&!a.hidden){a.hidden=true;a.dataset.thsHid="1";}
  else if(!hide&&a.dataset.thsHid){a.hidden=false;delete a.dataset.thsHid;}});}
let mo=null,moT=0;
const go=()=>{apply();refresh();
 /* Some pages draw buttons later (like the Hero Box links in the game), so check again when the page changes. */
 if(!mo&&window.MutationObserver){mo=new MutationObserver(()=>{clearTimeout(moT);moT=setTimeout(()=>{const on=now();const off=new Set(KEYS.filter(k=>on[k]===false));if(off.size)hideLinks(off);},60);});mo.observe(document.body,{childList:true,subtree:true});}};
async function refresh(){const u=serverUrl();if(!u)return;
 try{const r=await fetch(u+"/api/features",{cache:"no-store"});if(!r.ok)return;const j=await r.json();
  const before=JSON.stringify(server());wr(S_KEY,{features:tidy(j.features),at:Date.now()});if(JSON.stringify(server())!==before)apply();}catch(e){}}
window.THSFeatures={list:LIST.map(f=>({key:f[0],name:f[1],about:f[2]})),file:()=>({...fileOn}),live,preview,now,
 serverOn:()=>!!serverUrl(),
 setPreview(p){const t=tidy(p),l=live();const d={};for(const k of KEYS)if(k in t&&t[k]!==l[k])d[k]=t[k];wr(P_KEY,Object.keys(d).length?d:null);apply();},
 clearPreview(){wr(P_KEY,null);apply();},
 async save(on,session){const u=serverUrl();if(!u)throw new Error("The accounts service is switched off.");
  const r=await fetch(u+"/api/admin/features",{method:"POST",headers:{"content-type":"application/json",authorization:"Bearer "+(session||"")},body:JSON.stringify({features:tidy(on)})});
  const j=await r.json().catch(()=>({}));if(!r.ok)throw new Error(j.error||"Couldn't save the switches.");
  wr(S_KEY,{features:tidy(j.features),at:Date.now()});wr(P_KEY,null);apply();return j;},
 fileText(on){const t=tidy(on);return LIST.map((f,i)=>`  ${f[0]}: ${t[f[0]]!==false}${i<LIST.length-1?",":""}${" ".repeat(Math.max(1,13-f[0].length-String(t[f[0]]!==false).length))}// ${f[1]}`).join("\n");},
 apply};
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",go):go();
addEventListener("storage",e=>{if(e.key===P_KEY||e.key===S_KEY)apply();});
})();

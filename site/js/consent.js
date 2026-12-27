/* The Hero Shift: beta terms notice + data collection choice.
   The first time someone visits, a box asks a grown-up two things:
   1. Beta terms: just so they know. It's only a beta and doesn't change how anyone plays right now.
   2. Data collection: Yes or No. "No" means no account: account buttons go grey on this device.
   The choice is saved on this device only (nothing is sent anywhere). Anyone can change it from
   "Data choices" at the bottom of every page. */
(()=>{
const KEY="ths-consent",TERMS="beta-1";
const page=((location.pathname.split("/").pop()||"index").replace(/\.html$/,"")||"index").toLowerCase();
const SKIP=["admin","members","account","terms","privacy"]; /* no welcome box on grown-up tools, or on the pages it links to (they have the choice on them) */
const rd=()=>{try{const v=JSON.parse(localStorage.getItem(KEY)||"null");return v&&typeof v==="object"?v:null}catch(e){return null}};
const wr=v=>{try{localStorage.setItem(KEY,JSON.stringify(v))}catch(e){}};
const data=()=>{const v=rd();return v&&(v.data==="yes"||v.data==="no")?v.data:null;};
const mark=()=>document.documentElement.classList.toggle("ths-nodata",data()==="no");
mark();

const css=document.createElement("style");css.id="ths-consent-css";
css.textContent=`#ths-cbox{position:fixed;inset:0;z-index:2147483600;background:rgba(4,14,40,.72);display:grid;place-items:center;padding:16px;font-family:"Atkinson Hyperlegible",system-ui,sans-serif}
#ths-cbox .bx{background:#11449F;color:#fff;border:4px solid #FFD21F;border-radius:24px;max-width:560px;width:100%;max-height:calc(100vh - 32px);overflow:auto;padding:22px;display:grid;gap:14px;box-shadow:0 14px 40px rgba(0,0,0,.45)}
#ths-cbox h2{font:800 1.7rem/1.1 "Baloo 2",system-ui,sans-serif;color:#FFD21F;margin:0}
#ths-cbox h3{font:800 1.15rem/1.2 "Baloo 2",system-ui,sans-serif;margin:0;color:#FFD21F}
#ths-cbox p{margin:0;line-height:1.5}#ths-cbox .part{background:#0A2A6B;border:2px solid #2F72DD;border-radius:16px;padding:12px 14px;display:grid;gap:6px}
#ths-cbox a{color:#FFD21F;font-weight:700}#ths-cbox .tag{display:inline-block;background:#FFD21F;color:#0A2A6B;border-radius:999px;padding:1px 10px;font-weight:800;font-size:.8rem;margin-left:6px;vertical-align:middle}
#ths-cbox .row{display:flex;gap:10px;flex-wrap:wrap}#ths-cbox button{border:0;border-radius:999px;padding:11px 20px;font:800 1rem "Baloo 2",system-ui,sans-serif;cursor:pointer;background:#FFD21F;color:#0A2A6B}
#ths-cbox button.no{background:transparent;color:#fff;border:3px solid #FFD21F}#ths-cbox button:focus-visible{outline:3px solid #fff;outline-offset:2px}
#ths-cbox .small{font-size:.9rem;color:#BCD6FF}
#ths-legal{text-align:center;padding:26px 16px calc(env(safe-area-inset-bottom,0px) + 70px);font:400 .9rem "Atkinson Hyperlegible",system-ui,sans-serif;color:#BCD6FF;opacity:.9}
#ths-legal a,#ths-legal button{color:inherit;font:inherit;font-weight:700;background:none;border:0;padding:0;cursor:pointer;text-decoration:underline}
:root[data-bg="white"] #ths-legal{color:#5A6B7E}
html.ths-nodata .ths-acct,html.ths-nodata #thsg-chip{opacity:.4;filter:grayscale(1);cursor:not-allowed}
html.ths-nodata #app.ths-acctapp{opacity:.4;filter:grayscale(1);pointer-events:none;user-select:none}
#ths-datanote{border-width:4px}#ths-datanote .ch{font-weight:800}#ths-datanote ul{margin:0;padding-left:20px;display:grid;gap:4px}`;
document.head.appendChild(css);

const NOTE_LIST=`<li>Grown-ups (18 and older) who make an account: email, first and last name and mailing address. Phone and how you heard about us only if you add them.</li>
<li>Kids added by a parent: a nickname, a picture, a scrambled 4-number PIN, the play rules and minutes played each day. No kid email, real name, school, address or photos.</li>
<li>When people sign in, kept for 180 days to keep accounts safe.</li>
<li>We never sell it or share it, and there are no ads. You can delete an account any time.</li>`;

let lastFocus=null;
function open(){if(document.getElementById("ths-cbox"))return;lastFocus=document.activeElement;
 const v=rd()||{},cur=data();
 const w=document.createElement("div");w.id="ths-cbox";w.setAttribute("role","dialog");w.setAttribute("aria-modal","true");w.setAttribute("aria-labelledby","ths-ct");
 w.innerHTML=`<div class="bx"><h2 id="ths-ct">${cur?"Your data choices":"Welcome to The Hero Shift beta!"}</h2>
 <div class="part"><h3>📜 Beta terms <span class="tag">ONLY A BETA</span></h3>
 <p>The Hero Shift is in beta. Our beta terms are simple: it's pretend play, not medical advice, be kind, and things may change while we build. They won't change how you play right now.</p>
 <p><a href="terms.html">Read the beta terms</a></p></div>
 <div class="part"><h3>🔐 Data collection</h3>
 <p><b>A grown-up should choose this.</b> To have an account, The Hero Shift needs to keep some information: a grown-up's email, name and mailing address, and each hero's nickname and minutes played. We never sell it, and there are no ads.</p>
 <p><b>If you choose No, you can still play.</b> You just can't have an account, so the account buttons go grey.</p>
 <p><a href="account.html#ths-datanote">Read the data collection note</a></p>
 ${cur?`<p class="small">Right now you've chosen: <b>${cur==="yes"?"Yes":"No"}</b>.</p>`:""}</div>
 <div class="row"><button type="button" data-c="yes">Yes, that's OK</button><button type="button" class="no" data-c="no">No thanks</button></div>
 <p class="small">Saved on this device only. Change it any time from "Data choices" at the bottom of every page.</p></div>`;
 document.body.appendChild(w);
 w.addEventListener("click",e=>{const b=e.target.closest("[data-c]");if(!b)return;wr({terms:TERMS,data:b.dataset.c,at:new Date().toISOString()});close();apply();dispatchEvent(new Event("ths-consent"));});
 w.addEventListener("keydown",e=>{if(e.key==="Escape"&&data()){close();return;}
  if(e.key==="Tab"){const f=[...w.querySelectorAll("a,button")];const i=f.indexOf(document.activeElement);
   if(e.shiftKey&&i<=0){e.preventDefault();f[f.length-1].focus();}else if(!e.shiftKey&&i===f.length-1){e.preventDefault();f[0].focus();}}});
 setTimeout(()=>{const b=w.querySelector("button");if(b)b.focus();},0);}
function close(){const w=document.getElementById("ths-cbox");if(w)w.remove();if(lastFocus&&lastFocus.focus)try{lastFocus.focus()}catch(e){}}

function apply(){mark();const no=data()==="no";
 /* Account button in the menu bar */
 const bar=document.getElementById("lhbar"),lock=bar&&bar.querySelector(".lock");
 if(lock&&!bar.querySelector(".ths-acct")){const a=document.createElement("a");a.className="lock ths-acct";a.href="account.html";a.textContent="👤";lock.before(a);}
 document.querySelectorAll('.ths-acct,#thsg-chip,a[href^="account.html"]:not([href*="#ths-datanote"])').forEach(a=>{
  if(a.closest("#ths-cbox,#ths-legal,#ths-datanote"))return;
  if(a.classList.contains("ths-acct")||a.id==="thsg-chip"){a.title=no?"Accounts are off: you chose No to data collection":"Family accounts";a.setAttribute("aria-label",a.title);}
  if(no)a.setAttribute("aria-disabled","true");else a.removeAttribute("aria-disabled");});
 /* The sign-up page */
 if(page==="account"){const app=document.getElementById("app");if(app)app.classList.add("ths-acctapp");
  let n=document.getElementById("ths-datanote");if(!n&&app){n=document.createElement("section");n.id="ths-datanote";n.className="checker";app.before(n);}
  if(n){n.innerHTML=`<span class="eyebrow">Data collection note</span><h2>What an account keeps</h2><ul>${NOTE_LIST}</ul>
   <p>Your choice on this device: <span class="ch">${data()==="yes"?"✅ Yes":data()==="no"?"🚫 No: accounts are off, so you can't sign up or sign in here":"Not chosen yet"}</span></p>
   <div class="row"><button class="btn${data()==="no"?"":" s"}" type="button" data-cc="yes">Yes, that's OK</button><button class="btn${data()==="no"?" s":""}" type="button" data-cc="no">No thanks</button><a href="terms.html">Beta terms</a></div>`;
   n.querySelectorAll("[data-cc]").forEach(b=>b.onclick=()=>{wr({terms:TERMS,data:b.dataset.cc,at:new Date().toISOString()});close();apply();dispatchEvent(new Event("ths-consent"));});}}
 /* Small footer on every page */
 if(!document.getElementById("ths-legal")){const f=document.createElement("footer");f.id="ths-legal";
  f.innerHTML=`© 2026 The Hero Shift. All rights reserved. · <b>Beta</b> · <a href="terms.html">Terms</a> · <a href="privacy.html">Privacy</a> · <button type="button">Data choices</button>`;
  f.querySelector("button").onclick=open;document.body.appendChild(f);}
}
/* A grey account button explains itself instead of opening */
document.addEventListener("click",e=>{if(data()!=="no")return;const a=e.target.closest&&e.target.closest('[aria-disabled="true"]');
 if(a&&(a.matches(".ths-acct,#thsg-chip")||/^account\.html/.test(a.getAttribute("href")||""))){e.preventDefault();e.stopPropagation();open();}},true);

window.THSConsent={get:rd,data,open,reset(){try{localStorage.removeItem(KEY)}catch(e){}apply();}};
const go=()=>{apply();if(!data()&&!SKIP.includes(page))open();};
document.readyState==="loading"?document.addEventListener("DOMContentLoaded",go):go();
addEventListener("storage",e=>{if(e.key===KEY)apply();});
})();

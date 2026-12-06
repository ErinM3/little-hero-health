/* The Hero Shift accounts switch + sign-in wall.
   OFF while THS_ACCOUNTS_URL is "". When a grown-up puts the accounts service address here
   (see accounts/HOW-TO-TURN-ON-ACCOUNTS.txt), every page asks people to sign in or sign up first.
   This file loads at the top of every page so nothing shows before sign-in. */
window.THS_ACCOUNTS_URL=""; // e.g. "https://ths-accounts.YOUR-ACCOUNT.workers.dev"
(()=>{
 if(/^(localhost|127\.0\.0\.1)$/.test(location.hostname)){const q=new URLSearchParams(location.search).get("accountsTest");try{if(q)sessionStorage.setItem("ths-acct-test",q);const t=sessionStorage.getItem("ths-acct-test");if(t)window.THS_ACCOUNTS_URL=t;}catch(e){if(q)window.THS_ACCOUNTS_URL=q;}}
 if(!window.THS_ACCOUNTS_URL)return;
 /* Pages anyone can open: the sign-in page itself, and the investor page (it has its own lock). */
 const page=(location.pathname.split("/").pop()||"index.html").toLowerCase();
 if(["account.html","pitch.html"].includes(page))return;
 let ok=false;try{const a=JSON.parse(localStorage.getItem("ths-acct-adult")||"null"),k=localStorage.getItem("ths-acct-kid");ok=!!(k||(a&&a.session&&a.done));}catch(e){}
 if(!ok){document.documentElement.style.visibility="hidden";location.replace("account.html?next="+encodeURIComponent(page+location.search.replace(/[?&]accountsTest=[^&]*/,"").replace(/^&/,"?")+location.hash));}
})();

/* ---- A page on trial, for testers only (docs/accounts-and-push.md, "Page on trial") ----
   data/trial.bin is the whole page, encrypted (AES-GCM, the first 12 bytes are the iv). trial_key() in supabase/trial.sql gives the key to testers only, so nobody
   else can open or read it. Both are kept on a tester's phone for no signal; signing out or leaving the tester list drops them. Loaded when it is opened. */
async function trialKey() {
  try { const k = await sbRpc("trial_key"); if (k) localStorage.setItem(K.trial, k); else trialDrop(); return k; }
  catch (e) { if (!sbSession()) { trialDrop(); return null; } if (!e.status) return localStorage.getItem(K.trial); throw e; }
}
function trialDrop() { try { localStorage.removeItem(K.trial); if (window.caches) caches.delete("trial"); } catch (e) {} }
async function trialFile() {
  const box = window.caches ? await caches.open("trial") : null;
  try { const r = await fetch("data/trial.bin", { cache: "no-cache" }); if (!r.ok) throw new Error("no file"); if (box) await box.put("page", r.clone()); return await r.arrayBuffer(); }
  catch (e) { const r = box && await box.match("page"); if (r) return r.arrayBuffer(); throw e; }
}
async function trialRead(key, buf) {
  const k = await crypto.subtle.importKey("raw", Uint8Array.from(atob(key), c => c.charCodeAt(0)), "AES-GCM", false, ["decrypt"]);
  return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv: buf.slice(0, 12) }, k, buf.slice(12))));
}
async function trialOpen() {
  try {
    const key = await trialKey(); if (!key) { toast("This is only for testers."); return; }
    const p = await trialRead(key, await trialFile()), box = document.getElementById("trial");
    box.innerHTML = ""; window.trialBack = null; new Function("data", "root", p.js)(p.data, box); showScreen("trial");
  } catch (e) { toast("Could not open it. Try again with a signal."); }
}
/* the page's own step back first, then Settings */
function trialLeave() { if (window.trialBack && window.trialBack()) return; pageBack("trial", "settings"); }

// These hooks run in the original, fingerprinted Host closures. Keep the
// match, command history, per-press receipts and screen checks in one place.
function seatBridge() {
  function suspend() {
    if (control === "finished" || control === "stopped") return;
    preview = candidate = null;
    count = 0;
    control = "observing";
    if (snapshot) snapshot.revision = ++revision;
    // An outstanding delivery remains outstanding. Never send it again.
  }
  function receive(scene, gauge) {
    if (control !== "observing" || flight || !snapshot || snapshot.active === ai ||
        scene.stage !== "turn" || scene.units.find(u=>u.slot===scene.actor)?.side !== ai) return false;
    // No action claims are made for moves played directly in the guest.
    // Discard uncertain identities across an unobserved summon or removal.
    for (const old of current.units) {
      const now = scene.units.find(u=>u.slot===old.slot);
      if (old.slot >= 2 && (!now || old.side !== now.side ||
          old.number !== now.number || (old.side !== ai && !equal(old.pos, now.pos)))) lives.delete(old.slot);
    }
    for (const u of scene.units) {
      if (u.slot >= 2 && !lives.has(u.slot)) {
        lives.set(u.slot,{id:"u"+ ++lifetime, name:"Unknown Natial",type:"natial.unknown"});
      }
    }
    retire();
    inspected = gauge;
    publish(scene);
    return true;
  }
  return {suspend, receive, matches:scene=>!!current && same(scene,current)};
}

function turnRelay() {
  const local = agentSeat === "blue" ? "red" : "blue";
  const status = node("strong","");
  status.id = "turn38";
  status.setAttribute("role","status");
  byId("stop").before(status);
  let direct=false, paused=false, heldButton=null, handback=false;
  const agentLabel=() => handback ? "Agent turn · "+agentSeat+" · Return control" : "Agent · "+agentSeat;
  let stableKey="", frames=0, seenGauge=null;
  let missSince=null, misses=0;
  const problem=e=>/^[a-z_]{2,28}$/.test(e?.message)?e.message:"read error";
  function resetFrames() { stableKey=""; frames=0; seenGauge=null; }
  function stable({scene,gauge}) {
    if (!scene) { resetFrames(); return false; }
    const key=JSON.stringify(scene,(k,v)=>k==="details"?undefined:v);
    if (key!==stableKey) { stableKey=key; frames=0; seenGauge=gauge; }
    if (JSON.stringify(gauge)!==JSON.stringify(seenGauge)) seenGauge=null;
    return ++frames>=4;
  }
  function revoke() {
    ticket=point=hovered=offered=null;
    spot.hidden=true;
    lastRender=null;
    byId("actions").replaceChildren();
  }
  function setSide(manual) {
    direct=manual;
    handback=!manual;
    heldButton=null;
    resetFrames();
    revoke();
    panel.hidden=manual;
    document.body.classList.toggle("human38",manual);
    status.textContent=manual ? "Your turn · "+local+" · Click directly on the map" : agentLabel();
  }
  function hold() {
    if (!playing || terminal(game.read().control)) return;
    resetFrames();
    previousSample=null;
    // A resize or a handoff can swallow a release outside the viewport.
    heldButton=null;
    if (direct || paused) return;
    paused=true;
    game.suspend();
    revoke();
    byId("mode").textContent="Checking the current position…";
    status.textContent="Rechecking board";
  }
  for (const event of ["blur","resize","pagehide","pageshow"]) window.addEventListener(event,hold);
  document.addEventListener("visibilitychange",hold);

  // Only a real press on the display may reach the local seat. Check the
  // acting unit again at press time, including while a menu covers the map.
  function ownsMouse(event) {
    if (!direct || !event.isTrusted || event.target!==gameCanvas || !focused() ||
        (event.button!==0 && event.button!==2) || heldButton!==null) return false;
    try {
      const state=guest.inspect(Module.HEAPU32,table,layout);
      if (state.phase===0 || state.units.find(u=>u.slot===state.actor)?.side!==local) return false;
      heldButton=event.button;
      return true;
    } catch { return false; }
  }
  function releaseMouse(event) {
    if (heldButton===null || !event.isTrusted || event.button!==heldButton) return false;
    heldButton=null;
    return true;
  }
  // The local seat may use menus, move off the original tested row, cancel,
  // play consecutive turns or summon without a corresponding agent request.
  // Only an independently verified new turn can restore agent controls.
  function tick() {
    if (!focused()) { hold(); return; }
    const now=performance.now();
    if (previousSample!=null && now-previousSample>1000) hold();
    if (previousSample==null && deadline) deadline=now+45000;
    previousSample=now;
    if (!direct && deadline && now>deadline) return stopPlay("No verified outcome");
    // On human turns check ownership without synchronously reading 3 MiB
    // of pixels. This query never enables agent input. A real transition
    // still requires four agreeing observations and the usual re-arm.
    if (direct) {
      try {
        const state=guest.inspect(Module.HEAPU32,table,layout);
        if (heldButton!==null || state.phase===0 ||
            state.units.find(u=>u.slot===state.actor)?.side!==agentSeat) {
          resetFrames();
          return;
        }
      } catch { resetFrames(); return; }
    }
    let sample;
    try {
      sample=measure();
      missSince=null;
      misses=0;
    } catch (error) {
      resetFrames();
      if (direct) return;
      // The game may be partway through updating the roster while the
      // camera moves. Only a pending receipt permits another read. No
      // action is sent here, and a missed read clears the stability count.
      const state=game.read();
      if (deadline && state.control==="resolving" && !state.snapshot.actor &&
          state.last?.status==="resolving" && now<=deadline) {
        missSince??=now;
        if (++misses<=30 && now-missSince<3000) {
          game.observe({});
          byId("mode").textContent="Verifying the transition…";
          lastRender=null;
          return;
        }
      }
      return stopPlay("Observation failed · "+problem(error));
    }
    const scene=sample.scene;
    try {
      if (direct) {
        if (heldButton!==null || scene?.stage!=="turn" ||
            scene.units.find(u=>u.slot===scene.actor)?.side!==agentSeat) {
          resetFrames();
          return;
        }
        if (!stable(sample) || !game.receive(scene,seenGauge)) return;
        setSide(false);
      } else {
        if (paused && game.read().snapshot.actor) {
          if (!game.matches(scene)) { resetFrames(); return; }
          if (!stable(sample)) return;
        }
        if (paused) {
          paused=false;
          resetFrames();
          status.textContent=agentLabel();
          lastRender=null;
        }
        game.observe(sample);
      }
      const {control,snapshot}=game.read();
      if (terminal(control)) {
        clearInterval(timer);
        status.textContent="Control stopped";
      }
      if (snapshot.actor) {
        deadline=null;
        if (snapshot.active===local && snapshot.phase==="turn" && !terminal(control)) {
          draw();
          setSide(true);
          return;
        }
        if (handback && control==="enabled") {
          handback=false;
          status.textContent=agentLabel();
        }
        offered=scene;
      }
      draw();
    } catch (error) {
      if (direct) setSide(false);
      stopPlay("Turn verification failed · "+problem(error));
    }
  }
  return {tick,ownsMouse,releaseMouse,hold,get direct(){return direct;},get paused(){return paused;}};
}

export const turnStyle = `
#perf38{color:#bcd3df;flex:0 0 16ch;text-align:right;font:600 13px/1.2 ui-monospace,monospace;font-variant-numeric:tabular-nums}
.human38 #perf38{margin-left:auto;margin-right:12px}
@media(max-width:560px){.human38 #perf38{display:none}}
#turn38{color:#9ef3d5;font-size:15px;font-weight:600}
#turn38:empty{display:none}
.human38 header{padding:4px 12px;justify-content:space-between;gap:4px}
.human38 header > :not(#turn38):not(#perf38):not(#stop),.human38 #battle,.human38 footer{display:none!important}
.human38 #app{display:flex;flex-direction:column}
.human38 #dropzone{flex:1 1 auto;height:100%;width:100%}
.human38 #turn38{font-size:clamp(14px,1.7vw,18px);color:#ffdb92}
.human38 #stop{padding:2px 12px}
#battle .bar{z-index:4}
#battle button{font-size:14px}
`;

function swap(text,from,to) {
  if (!text.includes(from) || text.indexOf(from)!==text.lastIndexOf(from))
    throw new Error("Unsupported Host control version.");
  return text.replace(from,()=>to);
}
function replaceBlock(text,start,end,to) {
  const a=text.indexOf(start), b=text.indexOf(end,a);
  if(a<0 || b<a) throw new Error("Unsupported Host control block.");
  return swap(text,text.slice(a,b),to+"\n");
}

// Keep the verified Host immutable. Change only the two seat boundaries
// and how the existing event filters dispatch trusted mouse events.
// After the press, draw() clears the hover. While Boxedwine is still
// displaying the old range, this can remove the highlighted tile from
// the readout. A changed list of destinations is not proof of a new stage.
// Hold only this pre-action scene. The original outcome checks still apply.
export function rangePending(before,scene) {
  if (!scene || (before.stage!=="move" && before.stage!=="placement") ||
      before.stage!==scene.stage) return false;
  const omit=(k,v)=>k==="options"||k==="details"?undefined:v;
  return JSON.stringify(before,omit)===JSON.stringify(scene,omit);
}
export function adaptBattle(text) {
  text=swap(text,"if (same(scene, flight.before)) return;",
    "if (same(scene, flight.before) || ("+rangePending.toString()+")(flight.before,scene)) return;");
  text=swap(text,"return { read, observe, enable, stop,",
    "return { ...("+seatBridge.toString()+")(), read, observe, enable, stop,");
  return swap(text,'!snapshot || seat !== snapshot.active','!snapshot || seat !== ai || seat !== snapshot.active');
}
export function adaptControl(text) {
  text=swap(text,"deadline = performance.now() + 20000;", "deadline = performance.now() + 45000;");
  text=replaceBlock(text,"function tick()", "// The setup listener",
    "function tick() { relay.tick(); }");
  text=swap(text,"deadline = previousSample + 30000;", "deadline = previousSample + 60000;");
  text=replaceBlock(text,'for (const name of ["resize"',  'function measure()',
    "const relay=("+turnRelay.toString()+")();");
  text=swap(text,"if (event.target !== spot || !ticket || event.button",
    "if (relay.direct) { if (!relay.ownsMouse(event)) block(event); return; }\n  if (relay.paused || event.target !== spot || !ticket || event.button");
  text=swap(text,"if (!playing && !release) return;",
    "if (relay.releaseMouse(event)) return;\n  if (!playing && !release) return;");
  text=swap(text,"if (event.target !== spot || !ticket || !event.isTrusted)",
    "if (relay.direct && event.isTrusted && focused() && event.target === gameCanvas) return;\n  if (event.target !== spot || !ticket || !event.isTrusted)");
  text=swap(text,'if (!event.isTrusted || !focused()) return stopPlay("Focus lost");',
    'if (!event.isTrusted || relay.direct || relay.paused || !focused()) return;');
  return text;
}

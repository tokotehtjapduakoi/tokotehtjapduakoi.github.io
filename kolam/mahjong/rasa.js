/* Rasa main Mahjong Koi: bunyi kecil (WebAudio, tanpa file) + getar.
   Android: navigator.vibrate. iPhone (Safari tidak punya vibrate): iOS 18 memberi getar halus saat
   <input type="checkbox" switch> diklik, jadi sakelar tersembunyi itu diklik dari dalam ketukan pemain.
   Bisu disimpan di HP (localStorage "mj-bisu"). Bisu hanya mematikan bunyi, getar tetap. */
(function(g){
"use strict";
const KUNCI="mj-bisu";
let ctx=null,bisu=false;
try{bisu=localStorage.getItem(KUNCI)==="1"}catch(e){}

function audio(){
  if(bisu)return null;
  const AC=g.AudioContext||g.webkitAudioContext;if(!AC)return null;
  if(!ctx){try{ctx=new AC()}catch(e){return null}}
  if(ctx.state==="suspended")ctx.resume().catch(()=>{});
  return ctx;
}
// Satu nada pendek: frekuensi turun sedikit, volume naik cepat lalu meredup (tidak "klik" kasar).
function nada(f,mulai,lama,o){const a=audio();if(!a)return;o=o||{};
  const t=a.currentTime+(mulai||0),osc=a.createOscillator(),v=a.createGain();
  osc.type=o.tipe||"triangle";osc.frequency.setValueAtTime(f,t);if(o.turun)osc.frequency.exponentialRampToValueAtTime(f*o.turun,t+lama);
  v.gain.setValueAtTime(0.0001,t);v.gain.exponentialRampToValueAtTime(o.vol||0.05,t+0.008);v.gain.exponentialRampToValueAtTime(0.0001,t+lama);
  osc.connect(v).connect(a.destination);osc.start(t);osc.stop(t+lama+0.02)}

// getar iPhone: sakelar tersembunyi (dibuat sekali)
let saklar=null;
const iOS=/iP(hone|ad|od)/.test(navigator.userAgent)||(navigator.platform==="MacIntel"&&navigator.maxTouchPoints>1);
function haptikIOS(){if(!iOS)return;
  if(!saklar){saklar=document.createElement("label");saklar.setAttribute("aria-hidden","true");
    saklar.style.cssText="position:fixed;left:-9999px;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none";
    saklar.innerHTML='<input type="checkbox" switch tabindex="-1">';document.body.appendChild(saklar)}
  try{saklar.click()}catch(e){}}
function getar(p){
  if(navigator.vibrate){const G=g.Gerak;if(G&&G.getar)G.getar(p);else try{navigator.vibrate(p)}catch(e){}}
  else haptikIOS();
}

g.MjRasa={
  tik(){nada(1500,0,0.05,{turun:.6,vol:.04});getar(12)},                       // ubin dipilih
  cocok(){nada(880,0,0.09,{vol:.05});nada(1320,0.07,0.14,{vol:.045});getar(18)},  // pasangan diambil
  salah(){nada(220,0,0.16,{tipe:"sine",turun:.7,vol:.06});getar([40,40,40])},    // ubin terkunci
  urung(){nada(990,0,0.07,{turun:.7,vol:.035});getar(10)},
  menang(){[523,659,784,1047].forEach((f,i)=>nada(f,i*0.09,0.22,{vol:.05}));nada(1568,0.38,0.4,{tipe:"sine",vol:.03});getar([20,50,20,50,60,80,120])},
  get bisu(){return bisu},
  setBisu(v){bisu=!!v;try{localStorage.setItem(KUNCI,bisu?"1":"0")}catch(e){}if(!bisu)nada(1200,0,0.06,{vol:.04})},
};
})(window);

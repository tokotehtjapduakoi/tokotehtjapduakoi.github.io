// Turntable: spin with inertia (Web Animations, compositor-driven), tonearm that drops / tracks / scrubs, stationary sheen.
// Geometry is a 122×100 box: platter centre C=(50,50), record radius ≈40, label ≈14, tonearm pivot P=(104,16).
const C = [50, 50], P = [104, 16], NEEDLE = [-5, 60.6]; // needle offset from pivot when the arm hangs straight down
const RPM_MS = 1800; // 33⅓ rpm = one turn per 1.8 s
const kurangiGerak = matchMedia('(prefers-reduced-motion: reduce)');

// Arm angle (deg, clockwise) that puts the needle at radius r from the platter centre. Solved numerically once.
function sudutUntuk(r) {
  let best = 0, err = Infinity;
  for (let a = 0; a <= 60; a += 0.05) {
    const t = (a * Math.PI) / 180;
    const x = P[0] + NEEDLE[0] * Math.cos(t) - NEEDLE[1] * Math.sin(t), y = P[1] + NEEDLE[0] * Math.sin(t) + NEEDLE[1] * Math.cos(t);
    const e = Math.abs(Math.hypot(x - C[0], y - C[1]) - r);
    if (e < err) { err = e; best = a; }
  }
  return best;
}
const A_MASUK = sudutUntuk(38.5), A_KELUAR = sudutUntuk(16), A_ISTIRAHAT = 0;
const fmt = (ms) => { const s = Math.max(0, Math.round(ms / 1000)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

const ARM_SVG = `<svg class="tt-arm" viewBox="0 0 122 100" aria-hidden="false">
  <circle class="rest" cx="110" cy="66" r="2.2"/>
  <g class="arm">
    <rect class="metal-dark" x="100.6" y="1.5" width="6.8" height="9" rx="1.6"/>
    <circle class="metal" cx="104" cy="16" r="5.2"/>
    <circle class="metal-dark" cx="104" cy="16" r="2.2"/>
    <path class="tube-shade" d="M104.5 17 L104.5 63 Q104.5 69 99.5 72" fill="none" stroke-width="1.9" stroke-linecap="round"/>
    <path class="tube" d="M104 16 L104 63 Q104 68.5 99 71.5" fill="none" stroke-width="1.5" stroke-linecap="round"/>
    <rect class="metal" x="95.2" y="70.4" width="7" height="5" rx=".9" transform="rotate(-30 98.7 72.9)"/>
    <rect class="metal-dark" x="98.5" y="74.6" width="1" height="2.2"/>
    <g class="grip" tabindex="0" role="slider" aria-label="Posisi jarum">
      <circle cx="98.5" cy="73" r="13" fill="transparent"/>
    </g>
  </g>
</svg>`;

export class Turntable {
  constructor(el, { style = 'acara', onToggle, onSeek } = {}) {
    this.el = el; this.onToggle = onToggle; this.onSeek = onSeek;
    el.classList.add('tt'); el.dataset.tt = style;
    el.innerHTML = `<div class="tt-plinth"></div>
      <div class="tt-platter"><div class="tt-disc" role="button" tabindex="0" aria-label="Putar atau jeda"><div class="tt-grooves"></div><div class="tt-groove-gap"></div>
        <div class="tt-label"><span class="tt-label-text"></span><span class="tt-hole"></span><span class="tt-label-sub">33⅓</span></div></div>
        <div class="tt-sheen"></div><div class="tt-spindle"></div></div>
      <span class="tt-led" aria-hidden="true"></span><span class="tt-deco speed" aria-hidden="true">33⅓</span>
      ${ARM_SVG}<span class="tt-scrub" aria-hidden="true"></span>`;
    this.disc = el.querySelector('.tt-disc'); this.label = el.querySelector('.tt-label'); this.arm = el.querySelector('.arm');
    this.grip = el.querySelector('.grip'); this.tip = el.querySelector('.tt-scrub');
    this.spin = this.disc.animate([{ transform: 'rotate(0deg)' }, { transform: 'rotate(360deg)' }], { duration: RPM_MS, iterations: Infinity });
    this.spin.pause(); this.rate = 0; this.target = 0; this.tau = 0.6;
    this.armState = 'rest'; this.progress = 0; this.duration = 0; this.dragging = false;
    this.setArm(A_ISTIRAHAT, true);
    this.disc.addEventListener('click', () => this.onToggle?.());
    this.disc.addEventListener('keydown', (e) => { if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); this.onToggle?.(); } });
    this.pasangGeser();
  }

  setStyle(s) { this.el.dataset.tt = s; }
  setHemat(on) { this.el.classList.toggle('hemat', !!on); }
  setLabel({ title = '', sub = '', cover = null } = {}) {
    this.el.querySelector('.tt-label-text').textContent = title;
    this.el.querySelector('.tt-label-sub').textContent = sub || '33⅓';
    this.label.style.backgroundImage = cover ? `url("${cover}")` : '';
    this.label.classList.toggle('has-cover', !!cover);
  }

  // Inertia: exponential approach to the target rate; spin-up τ 0.6 s, spin-down τ 1.2 s (belt-drive feel).
  setPlaying(on) {
    this.target = on ? 1 : 0; this.tau = on ? 0.6 : 1.2;
    this.el.classList.toggle('is-on', on);
    if (kurangiGerak.matches) { this.target = 0; this.rate = 0; this.spin.pause(); return; }
    if (on && this.spin.playState !== 'running') { this.spin.playbackRate = Math.max(this.rate, 0.01); this.spin.play(); }
    if (!this.loop) { let last = performance.now(); const step = (t) => {
      const dt = Math.min(0.25, (t - last) / 1000); last = t;
      this.rate += (this.target - this.rate) * (1 - Math.exp(-dt / this.tau));
      if (this.target === 0 && this.rate < 0.012) { this.rate = 0; this.spin.pause(); this.loop = null; return; }
      if (this.target === 1 && this.rate > 0.995) this.rate = 1;
      this.spin.updatePlaybackRate(this.rate);
      if (this.rate === 1 && this.target === 1) { this.loop = null; return; }
      this.loop = requestAnimationFrame(step);
    }; this.loop = requestAnimationFrame(step); }
  }

  setArm(deg, instant = false) {
    this.arm.classList.toggle('no-tween', instant || kurangiGerak.matches);
    this.arm.style.transform = `rotate(${deg}deg)`;
  }
  // Drop the needle onto the record (resolves when it lands), or lift it back to the rest.
  turunkan() {
    if (this.armState === 'on') return Promise.resolve();
    this.armState = 'on';
    this.setArm(A_MASUK + (A_KELUAR - A_MASUK) * this.progress);
    return new Promise((r) => setTimeout(r, kurangiGerak.matches ? 0 : 720));
  }
  angkat() { this.armState = 'rest'; this.setArm(A_ISTIRAHAT); }
  setProgress(p, durationMs) {
    this.progress = Math.min(1, Math.max(0, p || 0)); if (durationMs) this.duration = durationMs;
    if (this.armState === 'on' && !this.dragging) this.setArm(A_MASUK + (A_KELUAR - A_MASUK) * this.progress, true);
    this.grip.setAttribute('aria-valuemin', '0'); this.grip.setAttribute('aria-valuemax', '100');
    this.grip.setAttribute('aria-valuenow', String(Math.round(this.progress * 100)));
    this.grip.setAttribute('aria-valuetext', `${fmt(this.progress * this.duration)} dari ${fmt(this.duration)}`);
  }

  pasangGeser() {
    const sudutDari = (ev) => {
      const r = this.el.getBoundingClientRect(), s = r.width / 122;
      const x = (ev.clientX - r.left) / s - P[0], y = (ev.clientY - r.top) / s - P[1];
      // angle of pointer around the pivot relative to "straight down", corrected for the needle offset
      return (Math.atan2(-x, y) * 180) / Math.PI - (Math.atan2(-NEEDLE[0], NEEDLE[1]) * 180) / Math.PI;
    };
    const keP = (a) => Math.min(1, Math.max(0, (a - A_MASUK) / (A_KELUAR - A_MASUK)));
    let p = 0;
    this.grip.addEventListener('pointerdown', (e) => {
      if (this.armState !== 'on' || !this.onSeek) return;
      this.dragging = true; p = this.progress; this.grip.setPointerCapture(e.pointerId); e.preventDefault();
    });
    this.grip.addEventListener('pointermove', (e) => {
      if (!this.dragging) return;
      p = keP(sudutDari(e)); this.setArm(A_MASUK + (A_KELUAR - A_MASUK) * p, true);
      const r = this.el.getBoundingClientRect();
      this.tip.style.left = `${e.clientX - r.left}px`; this.tip.style.top = `${e.clientY - r.top}px`;
      this.tip.textContent = fmt(p * this.duration); this.tip.classList.add('on');
    });
    const lepas = () => { if (!this.dragging) return; this.dragging = false; this.tip.classList.remove('on'); this.progress = p; this.onSeek?.(p * this.duration); };
    this.grip.addEventListener('pointerup', lepas); this.grip.addEventListener('pointercancel', lepas);
    this.grip.addEventListener('keydown', (e) => {
      if (!this.onSeek || !this.duration) return;
      const d = { ArrowRight: 5000, ArrowUp: 5000, ArrowLeft: -5000, ArrowDown: -5000 }[e.key];
      if (d) { e.preventDefault(); this.onSeek(Math.min(this.duration, Math.max(0, this.progress * this.duration + d))); }
    });
  }
}
export { fmt };

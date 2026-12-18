// CSS for the starter template. One base sheet plus extras per tier.

export function css(v, tier) {
  const vars = `:root{--primary:${v.primary};--on-primary:${v.onPrimary};--accent:${v.accent};--on-accent:${v.onAccent};--bg:#ffffff;--text:#15181c;--muted:#5b6470;--alt:#f4f5f7;--radius:${tier === 'simple' ? '6px' : '14px'};}`;
  return [vars, BASE, tier !== 'simple' ? MEDIUM : '', tier === 'wow' ? WOW : ''].join('\n');
}

const BASE = `*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--text);background:var(--bg);line-height:1.55}
img{max-width:100%;height:auto;display:block}
a{color:inherit}
.wrap{max-width:1100px;margin:0 auto;padding:0 20px}.narrow{max-width:720px}
.row{display:flex;align-items:center;gap:16px;justify-content:space-between}
.site-header{position:sticky;top:0;z-index:20;background:var(--accent);color:var(--on-accent);padding:10px 0}
.brand{display:flex;align-items:center;gap:10px;text-decoration:none;font-weight:700}
.logo{height:40px;width:auto;max-width:160px;object-fit:contain;background:#fff;border-radius:6px;padding:2px}
.wordmark{display:inline-grid;place-items:center;width:40px;height:40px;border-radius:50%;background:var(--primary);color:var(--on-primary);font-weight:800}
.btn{display:inline-block;background:var(--primary);color:var(--on-primary);padding:14px 26px;border-radius:var(--radius);font-weight:700;text-decoration:none;margin-top:12px}
.btn:hover{filter:brightness(1.05)}.btn:focus-visible{outline:3px solid var(--accent);outline-offset:3px}
.btn-small{padding:8px 16px;margin:0;font-size:.95rem}
.hero{padding:48px 0;background:var(--alt)}
.hero-grid{display:grid;gap:28px;align-items:center}
@media(min-width:800px){.hero-grid{grid-template-columns:1fr 1fr}}
.eyebrow{text-transform:uppercase;letter-spacing:.08em;font-size:.8rem;color:var(--muted);margin:0}
h1{font-size:clamp(2rem,5vw,3.2rem);line-height:1.1;margin:.2em 0}
h2{font-size:clamp(1.5rem,3vw,2rem);margin:0 0 .6em}
.lead{font-size:1.15rem;color:var(--muted);max-width:40ch}
.hero-media img{border-radius:var(--radius);aspect-ratio:4/3;object-fit:cover;width:100%}
figure{margin:0;position:relative}
.credit{display:block;font-size:.72rem;color:var(--muted);margin-top:4px}
.credit a{color:inherit}
.section{padding:56px 0}.alt{background:var(--alt)}
.cards{list-style:none;padding:0;margin:0;display:grid;gap:14px;grid-template-columns:repeat(auto-fit,minmax(200px,1fr))}
.card{background:#fff;border:1px solid #e3e6ea;border-radius:var(--radius);padding:18px}
.card h3{margin:0;font-size:1.1rem}.card p{margin:.4em 0 0;color:var(--muted)}.price{font-weight:700;color:var(--text)!important}
.hours{border-collapse:collapse;width:100%}.hours th,.hours td{text-align:left;padding:8px 0;border-bottom:1px solid #e3e6ea}.hours th{font-weight:600;width:40%}
.muted{color:var(--muted)}
.contact-list{list-style:none;padding:0;margin:0 0 8px}.contact-list li{padding:8px 0;border-bottom:1px solid #e3e6ea;display:grid;grid-template-columns:110px 1fr;gap:10px;word-break:break-word}
.contact-list span{color:var(--muted)}
.site-footer{padding:28px 0;background:var(--accent);color:var(--on-accent);font-size:.9rem}
@media(max-width:640px){.brand-name{display:none}}`;

const MEDIUM = `.nav{display:none;gap:18px}.nav a{text-decoration:none;opacity:.85}.nav a:hover{opacity:1}
@media(min-width:900px){.nav{display:flex}}
.stats{background:var(--accent);color:var(--on-accent);padding:26px 0}
.stats-row{display:flex;flex-wrap:wrap;justify-content:space-around;gap:20px;text-align:center}
.stat-n{display:block;font-size:2.2rem;font-weight:800;color:var(--primary)}.stat-l{opacity:.85}
.gallery{display:grid;gap:12px;grid-template-columns:repeat(auto-fit,minmax(240px,1fr))}
.gallery img{border-radius:var(--radius);aspect-ratio:4/3;object-fit:cover;width:100%}
.reviews{list-style:none;padding:0;margin:0;display:grid;gap:16px;grid-template-columns:repeat(auto-fit,minmax(280px,1fr))}
.review{background:#fff;border-radius:var(--radius);padding:20px;box-shadow:0 1px 3px rgba(0,0,0,.06)}
.review blockquote{margin:.4em 0;font-size:1rem}.stars{color:#e8a400;margin:0;letter-spacing:2px}.who{color:var(--muted);font-size:.85rem;margin:0}
.contact-grid{display:grid;gap:28px}@media(min-width:800px){.contact-grid{grid-template-columns:1fr 1fr}}
.map{width:100%;min-height:320px;border:0;border-radius:var(--radius)}`;

const WOW = `.hero-full{position:relative;min-height:min(88vh,780px);display:flex;align-items:flex-end;color:#fff;overflow:hidden}
.hero-bg{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;transform:scale(1.06);animation:zoom 14s ease-out forwards}
.hero-shade{position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.15) 0%,rgba(0,0,0,.78) 85%)}
.hero-copy{position:relative;padding-bottom:72px}.hero-copy .lead{color:#e9ecef}.hero-copy .eyebrow{color:var(--primary)}
.hero-full>.credit{position:absolute;right:12px;bottom:8px;color:#ddd}
.hero-rating{margin-top:18px;opacity:.9}
@keyframes zoom{to{transform:scale(1)}}
.reveal{opacity:0;transform:translateY(24px);transition:opacity .7s ease,transform .7s ease}
.reveal.in{opacity:1;transform:none}
.card{transition:transform .25s ease,box-shadow .25s ease}.card:hover{transform:translateY(-4px);box-shadow:0 10px 24px rgba(0,0,0,.08)}
.gallery img{transition:transform .4s ease}.gallery figure{overflow:hidden;border-radius:var(--radius)}.gallery figure:hover img{transform:scale(1.04)}
.sticky-bar{position:fixed;left:0;right:0;bottom:0;padding:10px 16px;background:rgba(17,20,24,.92);z-index:30;display:none}
.btn-block{display:block;text-align:center;margin:0}
@media(max-width:800px){.sticky-bar{display:block}body{padding-bottom:72px}}
@media(prefers-reduced-motion:reduce){.hero-bg{animation:none;transform:none}.reveal{opacity:1;transform:none;transition:none}}`;

/** Wow tier script: reveal on scroll and count-up numbers. Respects reduced motion. */
export const WOW_JS = `(()=>{const reduce=matchMedia('(prefers-reduced-motion: reduce)').matches;
const els=document.querySelectorAll('.reveal');
if(reduce||!('IntersectionObserver'in window)){els.forEach(e=>e.classList.add('in'));return;}
const count=el=>{const end=parseFloat(el.dataset.count),dec=+el.dataset.dec||0,t0=performance.now(),d=1200;
const step=t=>{const k=Math.min(1,(t-t0)/d);el.textContent=(end*(1-Math.pow(1-k,3))).toFixed(dec);if(k<1)requestAnimationFrame(step)};requestAnimationFrame(step)};
const io=new IntersectionObserver(es=>es.forEach(e=>{if(!e.isIntersecting)return;e.target.classList.add('in');e.target.querySelectorAll('[data-count]').forEach(count);io.unobserve(e.target)}),{threshold:.15});
els.forEach(e=>io.observe(e));})();`;

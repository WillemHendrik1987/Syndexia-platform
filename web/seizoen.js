// =============================================================================
// Portiek - sfeer van het seizoen.
//
// Het programma leeft mee met de kalender. Bij het opstarten dwarrelt er een paar seconden iets
// over het scherm (sneeuw in de winter, bloesem in de lente, paaseitjes rond Pasen, blaadjes in de
// herfst, zonnevonkjes in de zomer, confetti met Nieuwjaar) en het startscherm toont een rij
// gevels in de kleuren van het moment. Het blijft decor: het vangt geen klikken, het speelt één keer
// per sessie, en wie "minder beweging" heeft ingesteld op zijn toestel krijgt alleen het stilstaande beeld.
// Uitzetten kan met de knop "Sfeer" op het startscherm. Voorvertonen: ?sfeer=herfst achter het adres.
// =============================================================================
const MERK = 'Portiek';
// Het logo: een portiek, de gemeenschappelijke ingang van het gebouw. Buitenboog, binnenboog en dorpel.
const MERK_LOGO = `<svg class="merk" viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="15" fill="#8B1A4A"/><path d="M17 51V29a15 15 0 0 1 30 0v22" fill="none" stroke="#D9A441" stroke-width="6" stroke-linecap="round"/><path d="M27 51V32a5 5 0 0 1 10 0v19" fill="#F6E9EF" opacity=".95"/><path d="M11 52h42" stroke="#D9A441" stroke-width="5" stroke-linecap="round"/></svg>`;

// Paaszondag (Meeus/Jones/Butcher), nodig om te weten wanneer de eitjes mogen rollen.
function paasdag(jaar) {
  const a = jaar % 19, b = Math.floor(jaar / 100), c = jaar % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25), g = Math.floor((b - f + 1) / 3),
    h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4, l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451);
  return new Date(jaar, Math.floor((h + l - 7 * m + 114) / 31) - 1, ((h + l - 7 * m + 114) % 31) + 1);
}
function seizoenOp(datum) {
  const m = datum.getMonth() + 1, d = datum.getDate(), dagen = (datum - paasdag(datum.getFullYear())) / 864e5;
  if (m === 1 && d <= 6) return 'nieuwjaar';
  if (dagen >= -14 && dagen < 2) return 'pasen';
  if (m === 12 && d >= 10) return 'kerst';
  return m === 12 || m <= 2 ? 'winter' : m <= 5 ? 'lente' : m <= 8 ? 'zomer' : 'herfst';
}
const SFEREN = {
  winter: { naam: 'Winter', zin: 'Het is winter. Denk aan de dakgoten en de verwarming van de gemene delen.', lucht: ['#DCE6F2', '#F3F0F5'], gevel: ['#5E1132', '#7A2147', '#49213A'], n: 34 },
  kerst: { naam: 'Kerst', zin: 'Fijne feestdagen. Het kantoor mag even op adem komen.', lucht: ['#1E2A4A', '#49304F'], gevel: ['#2B1622', '#3C1C2E', '#22121C'], donker: true, n: 38 },
  nieuwjaar: { naam: 'Nieuwjaar', zin: 'Gelukkig nieuwjaar. Een nieuw boekjaar, een schone lei.', lucht: ['#231A3A', '#5E1132'], gevel: ['#2B1622', '#3C1C2E', '#22121C'], donker: true, n: 44 },
  lente: { naam: 'Lente', zin: 'Het is lente. Tijd voor de tuin, de gevel en de algemene vergaderingen.', lucht: ['#E6F1E4', '#F7EEF2'], gevel: ['#8B1A4A', '#A3305F', '#6E1A40'], n: 26 },
  pasen: { naam: 'Pasen', zin: 'Vrolijk Pasen. Er liggen eitjes verstopt tussen de gevels.', lucht: ['#E8F2DF', '#FBF1DA'], gevel: ['#8B1A4A', '#A3305F', '#6E1A40'], n: 22 },
  zomer: { naam: 'Zomer', zin: 'Het is zomer. Rustige weken: ideaal voor onderhoud en werken.', lucht: ['#CFE8F7', '#FBF1DA'], gevel: ['#8B1A4A', '#9C2A57', '#742049'], n: 20 },
  herfst: { naam: 'Herfst', zin: 'Het is herfst. Dakgoten vrijmaken, en de begrotingen komen eraan.', lucht: ['#F6E3C8', '#F3E6EA'], gevel: ['#6E1A40', '#8B1A4A', '#5A2A1E'], n: 28 },
};
const sfeerLees = (k) => { try { return localStorage.getItem(k); } catch (e) { return null; } };
const sfeerUit = () => sfeerLees('portiek.sfeer') === 'uit';
function sfeerNu() {
  const proef = new URLSearchParams(location.search).get('sfeer');
  return SFEREN[proef] ? proef : seizoenOp(new Date());
}

// ---- wat er dwarrelt ---------------------------------------------------------------------------
const R = (a, b) => a + Math.random() * (b - a);
const kiesEen = (lijst) => lijst[Math.floor(Math.random() * lijst.length)];
const VLOK = (k = '#fff') => `<svg viewBox="-12 -12 24 24"><g stroke="${k}" stroke-width="2" stroke-linecap="round">${[0, 60, 120].map((h) => `<path transform="rotate(${h})" d="M0-10V10M0-10l-3 3M0-10l3 3M0 10l-3-3M0 10l3-3"/>`).join('')}</g></svg>`;
const BLAD = (k) => `<svg viewBox="0 0 24 24"><path d="M12 2C6 6 3 11 5 17c2 4 8 5 11 2 4-4 3-11-4-17z" fill="${k}"/><path d="M12 3c0 7-1 12-5 17" stroke="rgba(0,0,0,.25)" stroke-width="1.2" fill="none"/></svg>`;
const BLOESEM = (k) => `<svg viewBox="0 0 24 24"><path d="M12 3c5 3 7 9 3 15-2 2-5 2-7 0C4 12 7 6 12 3z" fill="${k}"/></svg>`;
const EI = (k, s) => `<svg viewBox="0 0 24 30"><path d="M12 1c6 0 10 10 10 17a10 10 0 0 1-20 0C2 11 6 1 12 1z" fill="${k}"/><path d="M3 15c3-3 6 3 9 0s6 3 9 0M3 21c3-3 6 3 9 0s6 3 9 0" stroke="${s}" stroke-width="2" fill="none"/></svg>`;
const VONK = (k) => `<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="5" fill="${k}"/><g stroke="${k}" stroke-width="2" stroke-linecap="round" opacity=".7"><path d="M12 1v4M12 19v4M1 12h4M19 12h4M4 4l3 3M17 17l3 3M20 4l-3 3M7 17l-3 3"/></g></svg>`;
const STER = (k) => `<svg viewBox="0 0 24 24"><path d="M12 2l2.6 6.4 6.9.5-5.3 4.5 1.7 6.7L12 16.5 6.1 20.1l1.7-6.7L2.5 8.9l6.9-.5z" fill="${k}"/></svg>`;
const SNIPPER = (k) => `<svg viewBox="0 0 12 20"><rect width="12" height="20" rx="2" fill="${k}"/></svg>`;
const DEELTJE = {
  winter: () => [VLOK('#fff'), R(10, 22)], kerst: () => (Math.random() < .2 ? [STER('#D9A441'), R(10, 16)] : [VLOK('#fff'), R(10, 22)]),
  nieuwjaar: () => [SNIPPER(kiesEen(['#D9A441', '#8B1A4A', '#F6E9EF', '#17734A', '#3B6FB6'])), R(7, 12)],
  lente: () => [BLOESEM(kiesEen(['#F4B6CB', '#F9D2DE', '#fff', '#F2A0BC'])), R(10, 18)],
  pasen: () => [EI(...kiesEen([['#F4B6CB', '#fff'], ['#D9A441', '#fff'], ['#9CC7E8', '#fff'], ['#B7DDA8', '#8B1A4A'], ['#C9B2E6', '#fff']])), R(14, 22)],
  zomer: () => [VONK(kiesEen(['#D9A441', '#F2C14E', '#F6D98A'])), R(10, 20)],
  herfst: () => [BLAD(kiesEen(['#C8641B', '#D9A441', '#8B1A4A', '#A8451F', '#B98A2F'])), R(14, 26)],
};
function sfeerSpeel(sfeer = sfeerNu()) {
  document.getElementById('sfeerlaag')?.remove();
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return false;
  const laag = document.createElement('div'), s = SFEREN[sfeer], omhoog = sfeer === 'zomer';
  laag.id = 'sfeerlaag'; laag.setAttribute('aria-hidden', 'true'); laag.className = omhoog ? 'omhoog' : '';
  laag.innerHTML = Array.from({ length: s.n }, () => { const [svg, maat] = DEELTJE[sfeer]();
    return `<i style="left:${R(0, 100).toFixed(1)}%;width:${maat.toFixed(0)}px;--duur:${R(5, 9).toFixed(1)}s;--wacht:${R(0, 3.5).toFixed(1)}s;--zwier:${R(-70, 70).toFixed(0)}px;--draai:${R(-360, 360).toFixed(0)}deg">${svg}</i>`; }).join('');
  document.body.append(laag);
  setTimeout(() => laag.remove(), 13500);
  return true;
}

// ---- de gevels op het startscherm ------------------------------------------------------------
// Een rij huizen, getekend uit een vaste lijst zodat het beeld elke keer hetzelfde is. Een trapgevel
// is een stapel treden; daartussen staat één modern appartementsgebouw, want daar gaat het programma over.
const HUIZEN = [[46, 62, 'trap'], [38, 48, 'punt'], [54, 84, 'trap'], [70, 70, 'blok'], [40, 56, 'punt'], [50, 76, 'trap'], [44, 52, 'trap'], [62, 64, 'blok'], [40, 58, 'punt'], [52, 80, 'trap'], [46, 50, 'punt'], [58, 68, 'trap']];
function gevels(sfeer, avond) {
  const s = SFEREN[sfeer], B = 130, licht = s.donker || avond || sfeer === 'winter', wit = sfeer === 'winter' || sfeer === 'kerst', uit = [];
  let x = 0, hoogste = { h: 0 };
  [...HUIZEN, ...HUIZEN.slice(5), ...HUIZEN.slice(0, 5)].forEach(([w, h, soort], n) => {
    const top = B - h, k = s.gevel[n % s.gevel.length]; let vorm, sneeuw = '';
    if (soort === 'trap') { const t = 4, tw = w / (2 * t + 1), th = 7; let d = `M${x} ${B}V${top}`;
      for (let i = 0; i < t; i++) d += `h${tw}v${-th}`; d += `h${tw}`; for (let i = 0; i < t; i++) d += `v${th}h${tw}`; vorm = `${d}V${B}z`;
      if (wit) for (let i = 0; i <= 2 * t; i++) sneeuw += `<rect x="${x + i * tw + .6}" y="${top - th * (t - Math.abs(i - t)) - 2.2}" width="${tw - 1.2}" height="3.4" rx="1.7" fill="#fff"/>`;
      if (h > hoogste.h) hoogste = { h, x: x + w / 2, y: top - th * t };
    } else if (soort === 'punt') { vorm = `M${x} ${B}V${top}l${w / 2} ${-20}l${w / 2} 20V${B}z`; if (wit) sneeuw = `<path d="M${x} ${top}l${w / 2} ${-20}l${w / 2} 20" stroke="#fff" stroke-width="3.4" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`; }
    else { vorm = `M${x} ${B}V${top}h${w}V${B}z`; if (wit) sneeuw = `<rect x="${x}" y="${top - 2.2}" width="${w}" height="3.6" rx="1.8" fill="#fff"/>`; }
    let ramen = ''; const kol = soort === 'blok' ? 4 : 2, rij = Math.max(2, Math.floor((h - 20) / 15));
    for (let r = 0; r < rij; r++) for (let c = 0; c < kol; c++) { const aan = licht && (n * 7 + r * 3 + c * 5) % 3 !== 0;
      ramen += `<rect x="${(x + (w / (kol + 1)) * (c + 1) - 3).toFixed(1)}" y="${top + 12 + r * 15}" width="6" height="8" rx="1.2" fill="${aan ? '#F2C14E' : 'rgba(255,255,255,.28)'}"/>`; }
    // de portiek van het blok: een boogdeur, het logo in het klein
    const deur = soort === 'blok' ? `<path d="M${x + w / 2 - 6} ${B}v-12a6 6 0 0 1 12 0v12z" fill="#D9A441"/>` : `<rect x="${x + w / 2 - 3.5}" y="${B - 12}" width="7" height="12" rx="1.5" fill="rgba(0,0,0,.28)"/>`;
    uit.push(`<path d="${vorm}" fill="${k}"/>${ramen}${deur}${sneeuw}`); x += w + 2;
  });
  const W = x - 2, extra = [];
  const boom = (bx, kleuren) => `<rect x="${bx - 1.5}" y="${B - 22}" width="3" height="22" fill="#5A3A2A"/>${[[0, -30, 11], [-8, -24, 8], [8, -24, 8], [0, -20, 9]].map(([dx, dy, r], i) => `<circle cx="${bx + dx}" cy="${B + dy}" r="${r}" fill="${kleuren[i % kleuren.length]}"/>`).join('')}`;
  if (sfeer === 'zomer') extra.push(`<circle cx="${W / 2 + 170}" cy="24" r="13" fill="#F2C14E"/><circle cx="${W / 2 + 170}" cy="24" r="20" fill="#F2C14E" opacity=".25"/>`, ...[[W / 2 - 150, 30], [W / 2 - 110, 22], [W / 2 + 40, 34]].map(([vx, vy]) => `<path d="M${vx} ${vy}q5-6 10 0q5-6 10 0" stroke="#49213A" stroke-width="1.6" fill="none" stroke-linecap="round"/>`), boom(W / 2 - 96, ['#3E8E5A', '#57A773', '#2F7A4B']));
  if (sfeer === 'lente' || sfeer === 'pasen') extra.push(boom(W / 2 - 96, ['#F4B6CB', '#F9D2DE', '#F2A0BC']), boom(W / 2 + 152, ['#F9D2DE', '#F4B6CB', '#fff']));
  if (sfeer === 'pasen') extra.push(...[[-200, '#F4B6CB'], [-120, '#D9A441'], [-30, '#9CC7E8'], [70, '#B7DDA8'], [190, '#C9B2E6'], [-420, '#D9A441'], [430, '#F4B6CB']].map(([dx, k]) => [W / 2 + dx, k]).map(([ex, k]) => `<ellipse cx="${ex}" cy="${B - 4}" rx="3.6" ry="4.8" fill="${k}" stroke="#fff" stroke-width=".8"/>`));
  if (sfeer === 'herfst') extra.push(boom(W / 2 - 96, ['#C8641B', '#D9A441', '#A8451F']), boom(W / 2 + 152, ['#D9A441', '#C8641B', '#8B1A4A']), ...[-460, -330, -210, -130, -40, 60, 150, 230, 340, 470].map((dx) => W / 2 + dx).map((lx, i) => `<path d="M${lx} ${B - 2}q4-5 8 0q-4 3-8 0z" fill="${['#C8641B', '#D9A441', '#8B1A4A'][i % 3]}"/>`));
  if (sfeer === 'kerst') { extra.push(`<path d="M0 34 Q ${W / 4} 52 ${W / 2} 34 T ${W} 34" stroke="rgba(255,255,255,.35)" stroke-width="1" fill="none"/>`, ...Array.from({ length: 36 }, (_, i) => { const t = (i + .5) / 36, lx = t * W, ly = 34 + Math.sin(t * Math.PI * 2) * 9; return `<circle cx="${lx.toFixed(0)}" cy="${ly.toFixed(1)}" r="2.6" fill="${['#D9A441', '#E0565B', '#57A773', '#9CC7E8'][i % 4]}"/>`; }));
    if (hoogste.x) extra.push(`<path transform="translate(${hoogste.x - 7} ${hoogste.y - 15}) scale(.6)" d="M12 2l2.6 6.4 6.9.5-5.3 4.5 1.7 6.7L12 16.5 6.1 20.1l1.7-6.7L2.5 8.9l6.9-.5z" fill="#F2C14E"/>`); }
  if (sfeer === 'nieuwjaar') extra.push(...[[W / 2 - 170, 26, '#D9A441'], [W / 2 + 20, 20, '#F6E9EF'], [W / 2 + 190, 30, '#F2A0BC'], [150, 28, '#F2A0BC'], [W - 150, 24, '#D9A441']].map(([vx, vy, k]) => `<g stroke="${k}" stroke-width="1.6" stroke-linecap="round">${Array.from({ length: 10 }, (_, i) => `<path transform="rotate(${i * 36} ${vx} ${vy})" d="M${vx} ${vy - 6}v-9"/>`).join('')}</g>`));
  if (s.donker) extra.unshift(...Array.from({ length: 22 }, (_, i) => [(i + .5) * W / 22, 6 + (i * 37) % 22]).map(([sx, sy]) => `<circle cx="${sx}" cy="${sy}" r="1.2" fill="#fff" opacity=".8"/>`));
  const grond = wit ? `<path d="M0 ${B - 3}q${W / 4} -5 ${W / 2} 0t${W / 2} 0V${B + 6}H0z" fill="#fff"/>` : '';
  return `<svg class="gevels" viewBox="0 0 ${W} ${B + 4}" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${extra.join('')}${uit.join('')}${grond}</svg>`;
}

// De kop van het startscherm: de begroeting boven de gevels van het seizoen.
function seizoenKop(groet, tekst) {
  if (sfeerUit()) return `<div class="groet"><h2>${groet}</h2><p>${tekst}</p><p><button type="button" class="stil sfeerknop" data-sfeer="aan">Sfeer aan</button></p></div>`;
  const sfeer = sfeerNu(), s = SFEREN[sfeer], uur = new Date().getHours();
  return `<div class="groet metsfeer${s.donker ? ' donker' : ''}" data-seizoen="${sfeer}" style="background:linear-gradient(${s.lucht[0]},${s.lucht[1]})">${gevels(sfeer, uur >= 17 || uur < 8)}
    <div class="groettekst"><h2>${groet}</h2><p>${tekst}</p><p class="sfeerzin">${s.zin}</p></div>
    <div class="sfeerknoppen"><button type="button" class="sfeerknop" data-sfeer="speel" title="Nog eens laten dwarrelen">${s.naam}</button><button type="button" class="sfeerknop" data-sfeer="uit" title="Seizoenssfeer uitzetten">Sfeer uit</button></div></div>`;
}
document.addEventListener('click', (ev) => {
  const k = ev.target.closest?.('[data-sfeer]'); if (!k) return;
  if (k.dataset.sfeer === 'speel') return void sfeerSpeel();
  try { if (k.dataset.sfeer === 'uit') localStorage.setItem('portiek.sfeer', 'uit'); else localStorage.removeItem('portiek.sfeer'); } catch (e) { /* dan alleen voor nu */ }
  document.getElementById('sfeerlaag')?.remove(); window.dispatchEvent(new HashChangeEvent('hashchange'));
});
// Eén keer per sessie, bij het eerste startscherm na het aanmelden.
function sfeerBijStart() {
  if (sfeerUit()) return;
  try { if (sessionStorage.getItem('portiek.gespeeld')) return; sessionStorage.setItem('portiek.gespeeld', '1'); } catch (e) { /* dan elke keer */ }
  sfeerSpeel();
}

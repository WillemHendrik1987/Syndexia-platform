// =============================================================================
// Portiek - de kern: aanmelden, navigatie en de leesschermen. Geen bouwstap.
//
// Hoe het werkt: de browser praat rechtstreeks met Supabase. De sleutel
// hieronder is de publieke sleutel; die mag zichtbaar zijn, want ze geeft op
// zichzelf geen enkel recht. Wat je mag zien en doen beslist de databank zelf
// (RLS: enkel de gegevens van je eigen kantoor) op basis van je login.
// Alle rekenwerk (verdelen, boeken, afrekenen) gebeurt in de databank, niet hier.
// =============================================================================
const SB_URL = 'https://wwimycuukwszaugeorkz.supabase.co';
const SB_KEY = 'sb_publishable_iztW9Mj48wCpDpSUN5YUqQ_V6vOt3Ys';
const sb = supabase.createClient(SB_URL, SB_KEY);

const $app = document.getElementById('app');
const S = { sessie: null, kantoor: null, vme: null, bj: null, tab: 'overzicht', d: {}, basis: {}, bericht: null };

// ---- kleine hulpjes ---------------------------------------------------------
const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const eur = (v) => Number(v ?? 0).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const dat = (v) => (v ? String(v).slice(0, 10).split('-').reverse().join('/') : '');
const getal = (v) => { const n = parseFloat(String(v ?? '').replace(/\s/g, '').replace(',', '.')); return Number.isFinite(n) ? n : null; };
const som = (rijen, f) => rijen.reduce((s, r) => s + Number(f(r) ?? 0), 0);
const vandaag = () => new Date().toLocaleDateString('sv-SE');   // jjjj-mm-dd in lokale tijd
// Elke vraag aan Supabase geeft { data, error } terug; hier maken we er "data of een fout" van.
// Meldingen van de databank over dubbele of ongeldige gegevens, in gewone taal.
const UITLEG = [
  [/ondernemingsnummer_key/, 'Er bestaat al een VME met dit ondernemingsnummer.'], [/ondernemingsnummer_check/, 'Dit ondernemingsnummer is niet geldig (controlegetal klopt niet).'],
  [/iban_key/, 'Deze bankrekening is al aan een VME gekoppeld.'], [/iban.*_check|ibans_check/, 'Dit IBAN is niet geldig.'],
  [/kavel_nummer_uniek/, 'Er bestaat al een kavel met dit nummer.'], [/verdeelsleutel_vme_id_code_key/, 'Er bestaat al een verdeelsleutel met deze code.'],
  [/grootboekrekening_vme_id_nummer_key/, 'Deze rekening bestaat al.'], [/nummer_check/, 'Een rekeningnummer bestaat uit 2 tot 8 cijfers.'],
  [/boekjaar.*excl/, 'Dit boekjaar overlapt met een bestaand boekjaar.'], [/boekjaar_check/, 'De einddatum moet na de begindatum liggen.'],
  [/kavel_relatie.*excl/, 'Dit contact is in die periode al eigenaar van deze kavel.'],
  [/update or delete on table .* violates foreign key/, 'Dit kan niet gewist worden: er hangen nog kosten, boekingen of vergaderingen aan.'],
  [/agendapunt_vergadering_id_volgnummer_key/, 'Dit volgnummer bestaat al in de agenda.'],
];
const uitleg = (tekst) => (UITLEG.find(([patroon]) => patroon.test(tekst)) ?? [0, tekst])[1];
async function q(vraag) { const { data, error } = await vraag; if (error) throw new Error(uitleg(error.message)); return data; }
const tabel = (koppen, rijen, voet = '') => `<div class="schuif"><table><thead><tr>${koppen.map((k) => `<th${k.startsWith('#') ? ' class="n"' : ''}>${esc(k.replace('#', ''))}</th>`).join('')}</tr></thead><tbody>${rijen.join('') || `<tr><td colspan="${koppen.length}" class="leeg">Niets te tonen.</td></tr>`}${voet}</tbody></table></div>`;
const cel = (v) => `<td>${esc(v)}</td>`, celN = (v) => `<td class="n">${eur(v)}</td>`;
function toon(html) { const b = S.bericht; S.bericht = null; $app.innerHTML = (b ? `<div class="melding ${b.soort}">${esc(b.tekst)}</div>` : '') + html; if (UIT.synToon) UIT.synToon(); }
function fout(e) { S.bericht = { soort: 'fout', tekst: e.message || String(e) }; }

// ---- aanmelden --------------------------------------------------------------
function schermLogin(modus = 'in') {
  document.getElementById('wie').innerHTML = '';
  if (modus === 'vergeten') return schermVergeten();
  toon(`<div class="kaart" style="max-width:420px;margin:30px auto">
    <div class="loginmerk">${MERK_LOGO}<div><b>${MERK}</b><span>beheer van mede-eigendom</span></div></div>
    <h2>${modus === 'in' ? 'Aanmelden' : 'Account maken'}</h2>
    ${modus === 'nieuw' ? '<p class="klein">Eigenaar? Gebruik het e-mailadres dat uw syndicus van u kent. U ziet dan alleen de gegevens van uw eigen kavel.</p>' : ''}
    <p class="klein">${modus === 'in' ? 'Meld je aan met je e-mailadres en wachtwoord.' : 'Kies zelf een wachtwoord (minstens 8 tekens). Je krijgt een mail om je adres te bevestigen.'}</p>
    <form id="f"><p><label>E-mailadres</label><input name="email" type="email" required autocomplete="email"></p>
    <p><label>Wachtwoord</label><span style="display:flex;gap:6px"><input name="ww" type="password" required minlength="8" autocomplete="${modus === 'in' ? 'current-password' : 'new-password'}"><button type="button" class="stil" data-oog title="Wachtwoord tonen of verbergen" aria-label="Wachtwoord tonen of verbergen">👁</button></span></p>
    <button>${modus === 'in' ? 'Aanmelden' : 'Account maken'}</button>
    <button type="button" class="stil" id="wissel">${modus === 'in' ? 'Nog geen account?' : 'Ik heb al een account'}</button>
    ${modus === 'in' ? '<button type="button" class="stil" id="vergeten">Wachtwoord vergeten?</button>' : ''}</form></div>`);
  document.getElementById('wissel').onclick = () => schermLogin(modus === 'in' ? 'nieuw' : 'in');
  if (modus === 'in') document.getElementById('vergeten').onclick = () => schermLogin('vergeten');
  document.getElementById('f').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target), email = f.get('email').trim(), password = f.get('ww');
    const { data, error } = modus === 'in'
      ? await sb.auth.signInWithPassword({ email, password })
      : await sb.auth.signUp({ email, password, options: { emailRedirectTo: location.origin } });
    if (error) { fout(error.message === 'Invalid login credentials' ? { message: 'E-mailadres of wachtwoord klopt niet.' } : error.message === 'Email not confirmed' ? { message: 'Je adres is nog niet bevestigd. Klik eerst op de link in de mail.' } : error); return schermLogin(modus); }
    if (modus === 'nieuw' && !data.session) { S.bericht = { soort: 'ok', tekst: 'Account gemaakt. Klik op de link in de bevestigingsmail en meld je daarna hier aan.' }; schermLogin('in'); }
  };
}

// Wachtwoord vergeten: Supabase mailt een link. Wie op die link klikt komt aangemeld terug
// op deze pagina met de melding PASSWORD_RECOVERY, en kiest dan een nieuw wachtwoord.
function schermVergeten() {
  toon(`<div class="kaart" style="max-width:420px;margin:30px auto"><h2>Wachtwoord vergeten</h2>
    <p class="klein">Geef je e-mailadres. Je krijgt een mail met een link om een nieuw wachtwoord te kiezen.</p>
    <form id="f"><p><label>E-mailadres</label><input name="email" type="email" required autocomplete="email"></p>
    <button>Stuur de link</button> <button type="button" class="stil" id="wissel">Terug naar aanmelden</button></form></div>`);
  document.getElementById('wissel').onclick = () => schermLogin('in');
  document.getElementById('f').onsubmit = async (ev) => {
    ev.preventDefault();
    const { error } = await sb.auth.resetPasswordForEmail(new FormData(ev.target).get('email').trim(), { redirectTo: location.origin });
    if (error) { fout(error); return schermLogin('vergeten'); }
    S.bericht = { soort: 'ok', tekst: 'Als dit adres een account heeft, is er een mail met een link onderweg.' }; schermLogin('in');
  };
}
function schermNieuwWachtwoord() {
  toon(`<div class="kaart" style="max-width:420px;margin:30px auto"><h2>Nieuw wachtwoord kiezen</h2>
    <form id="f"><p><label>Nieuw wachtwoord (minstens 8 tekens)</label><span style="display:flex;gap:6px"><input name="ww" type="password" required minlength="8" autocomplete="new-password"><button type="button" class="stil" data-oog title="Wachtwoord tonen of verbergen" aria-label="Wachtwoord tonen of verbergen">👁</button></span></p>
    <p><label>Nog een keer</label><span style="display:flex;gap:6px"><input name="ww2" type="password" required minlength="8" autocomplete="new-password"><button type="button" class="stil" data-oog title="Wachtwoord tonen of verbergen" aria-label="Wachtwoord tonen of verbergen">👁</button></span></p>
    <button>Wachtwoord opslaan</button></form></div>`);
  document.getElementById('f').onsubmit = async (ev) => {
    ev.preventDefault();
    const f = new FormData(ev.target);
    if (f.get('ww') !== f.get('ww2')) { fout({ message: 'De twee wachtwoorden zijn niet gelijk.' }); return schermNieuwWachtwoord(); }
    const { error } = await sb.auth.updateUser({ password: f.get('ww') });
    if (error) { fout(error); return schermNieuwWachtwoord(); }
    S.herstel = false; S.bericht = { soort: 'ok', tekst: 'Je wachtwoord is gewijzigd.' }; start();
  };
}

// Na het aanmelden: uitnodigingen aanvaarden (maakt je lid van je kantoor) en het kantoor ophalen.
async function start() {
  if (UIT.openbaar && UIT.openbaar()) return;   // pagina's zonder login, bv. het meldformulier achter de QR-code
  const { data: { session } } = await sb.auth.getSession();
  S.sessie = session;
  if (!session) return schermLogin();
  document.getElementById('wie').innerHTML = `<small>${esc(session.user.email)}</small> <button class="stil" style="color:#fff" id="uit">Afmelden</button>`;
  document.getElementById('uit').onclick = () => sb.auth.signOut();
  if (S.herstel) return schermNieuwWachtwoord();
  // Tweestapsverificatie: de databank zegt of er na het wachtwoord nog een code nodig is, of dat het
  // kantoor ze verplicht en ze nog ingesteld moet worden. Tot dan geeft de databank toch geen gegevens.
  if (!S.herstel && typeof schermTweestapCode === 'function') {
    const { data: t } = await sb.rpc('tweestap');
    if (t?.factor && t.niveau !== 'aal2') return schermTweestapCode(t.factor);
    if (t?.verplicht && !t.factor) { await sb.rpc('aanvaard_uitnodigingen'); return schermTweestapInstellen(true); }
  }
  try {
    await sb.rpc('aanvaard_uitnodigingen');
    const kantoren = await q(sb.from('kantoor').select('id, naam').order('naam'));
    S.kantoor = kantoren[0] ?? null;
  } catch (e) { fout(e); }
  // Een herstel-link meldt zich soms terwijl deze functie al bezig was: dan gaat het wachtwoordscherm voor.
  if (S.herstel) { if (!document.querySelector('[name=ww2]')) schermNieuwWachtwoord(); return; }
  if (!S.kantoor) {
    // Geen lid van een kantoor: misschien een eigenaar. Het portaal geeft alleen terug wat bij dit adres hoort.
    let p = null;
    try { p = await q(sb.rpc('portaal')); } catch (e) { fout(e); }
    if (p?.kavels?.length) return schermPortaal(p);
    return toon(`<div class="kaart"><h2>Nog geen toegang</h2><p>U bent aangemeld als <b>${esc(session.user.email)}</b>, maar dit adres is nog niet gekend.</p>
      <p><b>Eigenaar?</b> Uw syndicus moet dit e-mailadres bij uw gegevens zetten. Vraag het na en meld u daarna opnieuw aan.</p>
      <p><b>Medewerker van een kantoor?</b> Vraag de beheerder om u uit te nodigen.</p></div>`);
  }
  route();
}

// ---- navigatie: #/ = alle VME's, #/vme/<id>/<tab> = één VME --------------------
async function route() {
  if (!S.sessie || !S.kantoor || S.herstel) return;
  const [, deel, id, tab] = location.hash.split('/');
  try {
    if (UIT.routes[deel]) await UIT.routes[deel](id, tab);   // extra pagina's uit beheer.js
    else if (deel === 'vme' && id) { S.tab = tab || 'overzicht'; if (S.vme?.id !== id) await laadVme(id); schermVme(); }
    else await schermVandaag();
  } catch (e) { fout(e); toon('<p class="leeg">Er liep iets mis bij het laden.</p>'); }
}

// ---- scherm: Vandaag ----------------------------------------------------------
async function schermVandaag() {
  const [vmes, kavels, jaren, kosten, open, zonder] = await Promise.all([
    q(sb.from('vme').select('id, naam, adres_straat, postcode, gemeente, bevestigd_op').is('gedeactiveerd_op', null).order('naam')),
    q(sb.from('kavel').select('vme_id')),
    q(sb.from('boekjaar').select('id, vme_id, omschrijving, afgesloten').eq('afgesloten', false)),
    q(sb.from('v_afrekening_sleutel').select('vme_id, boekjaar_id, bedrag')),
    q(sb.from('v_provisie_open').select('vme_id, openstaand').gt('openstaand', 0)),
    q(sb.from('v_kost_zonder_verdeling').select('vme_id')),
  ]);
  const openJaar = new Set(jaren.map((j) => j.id));
  const kaart = (v) => {
    const nZonder = zonder.filter((z) => z.vme_id === v.id).length;
    return `<a class="kaart" href="#/vme/${v.id}"><h2>${esc(v.naam)}</h2><span class="klein">${esc([v.adres_straat, [v.postcode, v.gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', '))}</span>
      <div class="cijfers"><div><b>${kavels.filter((k) => k.vme_id === v.id).length}</b><span>kavels</span></div>
      <div><b>${eur(som(kosten.filter((k) => k.vme_id === v.id && openJaar.has(k.boekjaar_id)), (k) => k.bedrag))}</b><span>kosten open boekjaar</span></div>
      <div><b>${eur(som(open.filter((o) => o.vme_id === v.id), (o) => o.openstaand))}</b><span>provisies openstaand</span></div>
      ${nZonder ? `<div><b>${nZonder}</b><span class="pil fout">kost zonder verdeling</span></div>` : ''}</div></a>`;
  };
  const uur = new Date().getHours(), groet = uur < 12 ? 'Goeiemorgen' : uur < 18 ? 'Goeiemiddag' : 'Goeienavond';
  toon(`${seizoenKop(groet, `${esc(S.kantoor.naam)} beheert ${vmes.length} ${vmes.length === 1 ? 'gebouw' : 'gebouwen'}.`)}
    <div class="acties">${UIT.vandaag.filter((h) => h.startsWith('<p')).join('')}</div>
    <div class="blokken">${UIT.vandaag.filter((h) => h && !h.startsWith('<p')).join('')}</div>
    <div class="vmes">${vmes.map(kaart).join('')}</div>${vmes.length ? '' : '<div class="kaart"><p class="leeg">Nog geen gebouw. Begin met "Nieuwe VME" of neem een gebouw over van een vorige syndicus.</p></div>'}`);
  (UIT.naVandaag ?? []).forEach((f) => f());   // extra blokken op het startscherm, bv. de open taken
  sfeerBijStart();   // één keer per sessie dwarrelt het seizoen over het scherm
}

// ---- gegevens van één VME -------------------------------------------------------
async function laadVme(id) {
  const [vme, kavels, eigenaars, sleutels, aandelen, sleutelCtl, controle, jaren, rekeningen, leveranciers] = await Promise.all([
    q(sb.from('vme').select('*').eq('id', id).single()),
    q(sb.from('kavel').select('id, kavelnummer, soort, verdieping').eq('vme_id', id).order('kavelnummer')),
    q(sb.from('v_kavel_eigenaar_vandaag').select('kavel_id, naam, zakelijk_recht, aandeel_teller, aandeel_noemer, is_lasthebber').eq('vme_id', id)),
    q(sb.from('verdeelsleutel').select('id, code, naam, is_basisakte, totaal_aandelen').eq('vme_id', id).order('code')),
    q(sb.from('sleutel_aandeel').select('verdeelsleutel_id, kavel_id, aandeel').eq('vme_id', id)),
    q(sb.from('v_sleutel_controle').select('verdeelsleutel_id, som_aandelen, sluitend').eq('vme_id', id)),
    q(sb.rpc('vme_controle', { p_vme: id })),
    q(sb.from('boekjaar').select('id, omschrijving, start_datum, eind_datum, afgesloten').eq('vme_id', id).order('start_datum', { ascending: false })),
    q(sb.from('grootboekrekening').select('id, nummer, naam').eq('vme_id', id).order('nummer')),
    q(sb.from('leverancier').select('id, naam').order('naam')),
  ]);
  S.vme = vme;
  S.d = { kavels, eigenaars, sleutels, aandelen, sleutelCtl, controle, jaren, rekeningen, leveranciers };
  S.bj = jaren.find((j) => !j.afgesloten) ?? jaren[0] ?? null;
  await laadBoekjaar();
}
async function laadBoekjaar() {
  if (!S.bj) return Object.assign(S.d, { kosten: [], afrKavel: [], afrSleutel: [], perEigenaar: [], balans: [], provisies: [], levOpen: [] });
  const bj = S.bj.id;
  const [kosten, afrKavel, afrSleutel, perEigenaar, balans, provisies, levOpen] = await Promise.all([
    q(sb.from('kost').select('id, datum, bedrag, btw_bedrag, rekening_id, verdeelsleutel_id, kavel_id, leverancier, omschrijving, dagboek, documentnummer, afrondingsverschil, document_id, ingevoerd_via').eq('boekjaar_id', bj).order('datum', { ascending: false })),
    q(sb.from('v_afrekening_kavel').select('kavel_id, kavelnummer, verdeelsleutel_id, sleutel_code, bedrag').eq('boekjaar_id', bj)),
    q(sb.from('v_afrekening_sleutel').select('sleutel_code, sleutel_naam, bedrag, btw_bedrag, afrondingsverschil, aantal_lijnen').eq('boekjaar_id', bj).order('sleutel_code')),
    q(sb.rpc('afrekening_per_eigenaar', { p_boekjaar: bj })),
    q(sb.from('v_balans').select('nummer, naam, groep, debet, credit, saldo').eq('boekjaar_id', bj).order('nummer')),
    q(sb.from('v_provisie_open').select('kavelnummer, datum, vervaldatum, ogm, omschrijving, bedrag, betaald, openstaand').eq('vme_id', S.vme.id).order('datum')),
    q(sb.from('v_openstaand_leverancier').select('naam, gefactureerd, betaald, openstaand').eq('boekjaar_id', bj).order('naam')),
  ]);
  Object.assign(S.d, { kosten, afrKavel, afrSleutel, perEigenaar, balans, provisies, levOpen });
}

// ---- scherm: één VME --------------------------------------------------------------
const TABS = [['overzicht', 'Overzicht'], ['kosten', 'Kosten'], ['provisies', 'Provisies'], ['afrekening', 'Afrekening'], ['balans', 'Balans']];
TABS.push(...UIT.tabs);   // extra tabbladen uit beheer.js
// De tabbladen staan in drie groepen; een tabblad dat in geen groep staat, komt bij Opvolging.
const GROEPEN = [['Gebouw', ['overzicht', 'beheer', 'contacten', 'doc', 'attesten', 'radar', 'meters']], ['Boekhouding', ['kosten', 'provisies', 'afrekening', 'balans', 'bank', 'jaar', 'controle', 'rapporten', 'ai']], ['Opvolging', ['dossiers', 'offertes', 'rondgang', 'sleutels', 'av', 'notulen', 'tekenen', 'mail', 'verkoop', 'overdracht']]];
const groepVan = (tab) => (GROEPEN.find(([, t]) => t.includes(tab)) ?? GROEPEN[2])[0];
function schermVme() {
  const v = S.vme, d = S.d, alle = TABS.filter(([k]) => { const f = { overzicht: 1, kosten: 1, provisies: 1, afrekening: 1, balans: 1, ...UIT.fn }; return f[k]; });
  if (!alle.some(([k]) => k === S.tab)) S.tab = 'overzicht';
  const groep = groepVan(S.tab), volgorde = GROEPEN.find(([g]) => g === groep)[1];
  const inGroep = alle.filter(([k]) => groepVan(k) === groep).sort((a, b) => (volgorde.indexOf(a[0]) + 99) % 99 - (volgorde.indexOf(b[0]) + 99) % 99);
  const kop = `<p><a href="#/" style="color:var(--b)">← alle VME's</a></p>
    <div class="rij" style="align-items:center"><div style="flex:3 1 260px"><h2>${esc(v.naam)}</h2><span class="klein">${esc(v.ondernemingsnummer ?? '')}</span></div>
    <div><label>Boekjaar</label><select id="bj">${d.jaren.map((j) => `<option value="${j.id}"${j.id === S.bj?.id ? ' selected' : ''}>${esc(j.omschrijving)}${j.afgesloten ? ' (afgesloten)' : ''}</option>`).join('') || '<option>geen boekjaar</option>'}</select></div></div>
    <div class="groepen">${GROEPEN.map(([g]) => `<button data-groep="${g}" class="${g === groep ? 'aan' : ''}">${g}</button>`).join('')}</div>
    <div class="tabs">${inGroep.map(([k, n]) => `<button data-tab="${k}" class="${k === S.tab ? 'aan' : ''}">${n}</button>`).join('')}</div>`;
  toon(kop + ({ overzicht: tabOverzicht, kosten: tabKosten, provisies: tabProvisies, afrekening: tabAfrekening, balans: tabBalans, ...UIT.fn }[S.tab] ?? tabOverzicht)());
  document.getElementById('bj').onchange = async (ev) => { S.bj = d.jaren.find((j) => j.id === ev.target.value); try { await laadBoekjaar(); } catch (e) { fout(e); } schermVme(); };
  document.querySelectorAll('[data-tab]').forEach((b) => { b.onclick = () => { location.hash = `#/vme/${v.id}/${b.dataset.tab}`; }; });
  document.querySelectorAll('[data-groep]').forEach((b) => { b.onclick = () => { const eerste = GROEPEN.find(([g]) => g === b.dataset.groep)[1].find((k) => alle.some(([a]) => a === k)); if (eerste) location.hash = `#/vme/${v.id}/${eerste}`; }; });
  ({ kosten: bindKosten, provisies: bindProvisies, ...UIT.bind }[S.tab] ?? (() => {}))();
}

function tabOverzicht() {
  const d = S.d;
  const meldingen = d.controle.length
    ? d.controle.map((c) => `<p><span class="pil ${c.ernst === 'fout' ? 'fout' : 'warn'}">${esc(c.ernst)}</span> ${esc(c.melding)}</p>`).join('')
    : '<p><span class="pil ok">in orde</span> De controle van de stamgegevens geeft geen opmerkingen.</p>';
  const rijen = d.kavels.map((k) => {
    const eig = d.eigenaars.filter((e) => e.kavel_id === k.id).map((e) => e.naam + (e.aandeel_noemer && e.aandeel_noemer !== e.aandeel_teller ? ` (${e.aandeel_teller}/${e.aandeel_noemer})` : '')).join(', ');
    return `<tr>${cel(k.kavelnummer)}${cel(eig || '— geen eigenaar —')}${d.sleutels.map((s) => `<td class="n">${esc(Number(d.aandelen.find((a) => a.kavel_id === k.id && a.verdeelsleutel_id === s.id)?.aandeel ?? 0).toLocaleString('nl-BE'))}</td>`).join('')}</tr>`;
  });
  const voet = `<tr class="tot"><td colspan="2">Totaal (akte: ${d.sleutels.map((s) => Number(s.totaal_aandelen).toLocaleString('nl-BE')).join(' / ')})</td>${d.sleutels.map((s) => { const c = d.sleutelCtl.find((x) => x.verdeelsleutel_id === s.id); return `<td class="n">${esc(Number(c?.som_aandelen ?? 0).toLocaleString('nl-BE'))} ${c?.sluitend ? '✓' : '✗'}</td>`; }).join('')}</tr>`;
  return `<div class="kaart"><h3 style="margin-top:0">Controle</h3>${meldingen}</div>
    <div class="kaart"><h3 style="margin-top:0">Kavels, eigenaars en aandelen</h3>${tabel(['Kavel', 'Eigenaar vandaag', ...d.sleutels.map((s) => `#${s.code} ${s.naam}`)], rijen, voet)}</div>`;
}

// Keuzelijst "waarover verdelen": een verdeelsleutel (gemeenschappelijk) of één kavel (privatief).
const optiesVerdeling = () => `<optgroup label="Verdeelsleutel">${S.d.sleutels.map((s) => `<option value="s:${esc(s.code)}">${esc(s.code)} ${esc(s.naam)}</option>`).join('')}</optgroup><optgroup label="Eén kavel (privatief)">${S.d.kavels.map((k) => `<option value="k:${esc(k.kavelnummer)}">${esc(k.kavelnummer)}</option>`).join('')}</optgroup>`;
const lijnHtml = () => `<div class="rij lijn" style="margin-top:8px">
  <div style="flex:2 1 200px"><label>Kostenrekening</label><select name="rekening" required>${S.d.rekeningen.filter((r) => r.nummer.startsWith('6')).map((r) => `<option value="${esc(r.nummer)}">${esc(r.nummer)} ${esc(r.naam)}</option>`).join('')}</select></div>
  <div><label>Verdelen over</label><select name="verdeling" required>${optiesVerdeling()}</select></div>
  <div><label>Bedrag incl. btw</label><input name="bedrag" inputmode="decimal" required placeholder="0,00"></div>
  <div><label>Waarvan btw</label><input name="btw" inputmode="decimal" placeholder="0,00"></div>
  <div><label>Periode</label><input name="oms" placeholder="bv. 11/2026"></div></div>`;

function tabKosten() {
  const d = S.d, rek = Object.fromEntries(d.rekeningen.map((r) => [r.id, r])), sl = Object.fromEntries(d.sleutels.map((s) => [s.id, s])), kv = Object.fromEntries(d.kavels.map((k) => [k.id, k]));
  // Een rij met een factuur is aanklikbaar: de factuur opent in een nieuw tabblad. Zonder factuur staat er een knop om ze toe te voegen.
  const stuk = (k) => (k.document_id ? `<td><button type="button" class="stil" data-kf="${k.id}">Bekijken</button></td>` : `<td><button type="button" class="stil kplus" data-kplus="${k.id}">Toevoegen</button></td>`);
  const rijen = d.kosten.map((k) => `<tr${k.document_id ? ` class="klikrij" data-kf="${k.id}" title="Factuur bekijken"` : ''}>${cel(dat(k.datum))}${cel([k.dagboek, k.documentnummer].filter(Boolean).join(' '))}${cel(`${rek[k.rekening_id]?.nummer ?? ''} ${rek[k.rekening_id]?.naam ?? ''}`)}${cel(k.leverancier)}<td>${esc(k.omschrijving ?? '')}${k.ingevoerd_via ? ` <span class="pil warn" title="${esc(k.ingevoerd_via)}">via connector</span>` : ''}</td>${cel(k.verdeelsleutel_id ? sl[k.verdeelsleutel_id]?.code : `kavel ${kv[k.kavel_id]?.kavelnummer ?? ''}`)}${celN(k.bedrag)}${celN(k.btw_bedrag)}${stuk(k)}</tr>`);
  const voet = `<tr class="tot"><td colspan="6">${d.kosten.length} lijnen</td>${celN(som(d.kosten, (k) => k.bedrag))}${celN(som(d.kosten, (k) => k.btw_bedrag))}<td></td></tr>`;
  const formulier = !S.bj ? '' : S.bj.afgesloten ? '<p class="leeg">Dit boekjaar is afgesloten; er kan niet meer in geboekt worden.</p>' : `<details class="kaart"><summary><b>Aankoopfactuur boeken</b></summary>
    <p class="klein">Boekt de factuur op de leverancier (440000) en verdeelt elke lijn meteen over de kavels. Een geboekte factuur kan niet meer gewijzigd of gewist worden. Rappels en aanmaningen horen hier niet.</p>
    <form id="ff"><div class="rij">
      <div style="flex:2 1 200px"><label>Leverancier</label><select name="lev"><option value="">— nieuwe leverancier —</option>${d.leveranciers.map((l) => `<option value="${l.id}">${esc(l.naam)}</option>`).join('')}</select></div>
      <div style="flex:2 1 200px"><label>Naam nieuwe leverancier</label><input name="levnaam"></div>
      <div><label>Factuurdatum</label><input name="datum" type="date" required value="${vandaag()}" min="${S.bj.start_datum}" max="${S.bj.eind_datum}"></div>
      <div><label>Factuurnummer</label><input name="ref"></div>
      <div><label>De factuur zelf (pdf of foto)</label><input name="stuk" type="file" accept=".pdf,image/*"></div></div>
      <div id="lijnen">${lijnHtml()}</div>
      <p><button type="button" class="stil" id="pluslijn">+ lijn toevoegen</button> <button>Factuur boeken</button></p></form></details>`;
  return `${formulier}<div class="kaart"><h3 style="margin-top:0">Kosten ${esc(S.bj?.omschrijving ?? '')}</h3>${tabel(['Datum', 'Stuk', 'Rekening', 'Leverancier', 'Omschrijving', 'Verdeling', '#Bedrag', '#Btw', 'Factuur'], rijen, voet)}<input type="file" id="kfbestand" accept=".pdf,image/*" hidden>
    <p class="klein">Klik op een kost om de factuur te bekijken. Eigenaars zien deze kosten en facturen ook in hun portaal; een kost op één kavel alleen de eigenaar van die kavel.</p></div>
    ${d.kosten.some((k) => !k.document_id) && !S.bj?.afgesloten ? `<div class="kaart" id="kfauto"><h3 style="margin-top:0">Facturen automatisch koppelen</h3>
      <p class="klein">${d.kosten.filter((k) => !k.document_id).length} kost(en) hebben nog geen factuur. Staan de facturen als pdf of foto bij Documenten (laad daar eerst je map in), dan leest de AI ze en hangt elke factuur aan de kost met hetzelfde bedrag en dezelfde datum. Bij twijfel kies jij. Er wordt niets geboekt of gewijzigd behalve de koppeling.</p>
      <div class="rij"><div style="flex:2 1 220px"><label>Welke map met facturen?</label><select id="kfmap"><option value="">Alle mappen</option></select></div><div style="flex:0 0 auto"><button type="button" id="kfstart">Koppelen starten</button></div></div>
      <div id="kfuit"></div></div>` : ''}
    ${!S.bj?.afgesloten ? `<div class="kaart" id="kkaart"><h3 style="margin-top:0">Gedeelde facturenmap (alle gebouwen)</h3>
      <p class="klein">Komen de facturen van alle gebouwen in één map terecht? Laad die map hier in. De AI leest elk document, ook voor welk gebouw het is, en hangt elke factuur aan de juiste kost van het juiste gebouw. Staat het gebouw er niet duidelijk op, dan kies jij. Opnieuw inladen voegt alleen nieuwe bestanden toe.</p>
      <p class="klein" id="kkstand">Even tellen…</p>
      <input type="file" id="kkmap" webkitdirectory multiple hidden><input type="file" id="kklos" accept=".pdf,image/*" multiple hidden>
      <p><button type="button" class="stil" id="kkmapknop">Map inladen</button> <button type="button" class="stil" id="kklosknop">Losse bestanden</button> <button type="button" id="kkstart">Lezen en koppelen</button></p>
      <div id="kkuit"></div></div>` : ''}`;
}

// De standaardrekeningen (leveranciers, mede-eigenaars, bank…) en dagboeken moeten bestaan voor je kan boeken.
// zet_basisrekeningen maakt ze aan als ze ontbreken en doet niets als ze er al zijn.
async function zorgBasis() { if (!S.basis[S.vme.id]) { await q(sb.rpc('zet_basisrekeningen', { p_vme: S.vme.id })); S.basis[S.vme.id] = true; } }
async function naBoeking(tekst) { S.bericht = { soort: 'ok', tekst }; const id = S.vme.id, bj = S.bj.id; await laadVme(id); S.bj = S.d.jaren.find((j) => j.id === bj) ?? S.bj; await laadBoekjaar(); schermVme(); }

// ---- de factuur bij een kost ------------------------------------------------------------------
// Laadt het bestand op in de documenten van het gebouw (map Boekhouding) en koppelt het aan de kost of de boeking.
// De databank zet het op alle lijnen van dezelfde factuur. Geeft de id van het document terug.
async function factuurOpladen(bestand, doel) {
  if (bestand.size > 25 * 1024 * 1024) throw new Error('De factuur is groter dan 25 MB.');
  const v = S.vme, ext = (bestand.name.match(/\.([A-Za-z0-9]{1,8})$/) ?? [])[1], pad = `${S.kantoor.id}/${v.id}/${crypto.randomUUID()}${ext ? '.' + ext.toLowerCase() : ''}`;
  const { error } = await sb.storage.from('documenten').upload(pad, bestand, { contentType: bestand.type || 'application/octet-stream', upsert: false });
  if (error) throw new Error(error.message);
  try {
    const doc = await q(sb.from('document').insert({ kantoor_id: S.kantoor.id, vme_id: v.id, map: '3. BOEKHOUDING', naam: bestand.name, pad, grootte: bestand.size, soort: bestand.type || null }).select('id').single());
    await q(sb.rpc('koppel_factuur', { p_document: doc.id, ...doel }));
    return doc.id;
  } catch (e) { await sb.storage.from('documenten').remove([pad]); await sb.from('document').delete().eq('pad', pad); throw e; }   // niets half achterlaten
}
// Na een boeking: de factuur erbij zetten als er een bestand is. Mislukt dat, dan blijft de boeking staan en zegt de melding het.
async function factuurErbij(bestand, doel) {
  if (!bestand) return '';
  try { await factuurOpladen(bestand, doel); return ' De factuur zit erbij.'; }
  catch (e) { return ` De factuur zelf kon niet bewaard worden (${e.message}): voeg ze toe in de lijst hieronder.`; }
}
// Toont een bestand uit de opslag in een venster over het scherm: een pdf in een kader, een foto als beeld.
// Kan de browser het niet tonen (bv. sommige gsm's met een pdf), dan staat bovenaan de knop "Nieuw tabblad".
async function toonBestand(pad, naam) {
  document.getElementById('voorbeeld')?.remove();
  const laag = document.createElement('div'); laag.id = 'voorbeeld'; laag.setAttribute('role', 'dialog'); laag.setAttribute('aria-modal', 'true'); laag.setAttribute('aria-label', naam || 'Document');
  laag.innerHTML = `<div class="vbkader"><div class="vbkop"><b>${esc(naam || 'Document')}</b><span><a class="knop stil" id="vbnieuw" target="_blank" rel="noopener" hidden>Nieuw tabblad</a><button type="button" class="stil" id="vbdicht" aria-label="Sluiten">Sluiten</button></span></div><div class="vbinhoud"><p class="leeg">Even laden…</p></div></div>`;
  const dicht = () => { laag.remove(); document.removeEventListener('keydown', toets); }, toets = (ev) => { if (ev.key === 'Escape') dicht(); };
  laag.onclick = (ev) => { if (ev.target === laag) dicht(); }; document.addEventListener('keydown', toets); document.body.append(laag);
  laag.querySelector('#vbdicht').onclick = dicht; laag.querySelector('#vbdicht').focus();
  const { data, error } = await sb.storage.from('documenten').createSignedUrl(pad, 600), vak = laag.querySelector('.vbinhoud');
  if (error || !data?.signedUrl) { vak.innerHTML = '<p class="melding fout">Dit bestand kan niet geopend worden.</p>'; return false; }
  const link = laag.querySelector('#vbnieuw'); link.href = data.signedUrl; link.hidden = false;
  const ext = (String(pad).toLowerCase().match(/\.([a-z0-9]{1,5})$/) ?? [])[1];
  if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(ext)) vak.innerHTML = `<img src="${esc(data.signedUrl)}" alt="${esc(naam || '')}">`;
  else if (ext === 'pdf') vak.innerHTML = `<iframe src="${esc(data.signedUrl)}" title="${esc(naam || 'Document')}"></iframe>`;
  else vak.innerHTML = '<p class="leeg">Van dit soort bestand is er geen voorbeeld. Open het met "Nieuw tabblad".</p>';
  return true;
}
async function factuurOpenen(documentId) {
  try { const doc = await q(sb.from('document').select('pad, naam').eq('id', documentId).single()); await toonBestand(doc.pad, doc.naam); }
  catch (e) { fout({ message: 'De factuur kan niet geopend worden.' }); schermVme(); }
}

// Facturen automatisch koppelen: roept de functie "koppel-facturen" aan tot alle documenten gelezen zijn.
// Elke ronde leest hoogstens 5 documenten; wat eenduidig past is dan al gekoppeld. Het scherm toont de voortgang
// en op het einde wat gekoppeld is, waar jij moet kiezen en welke documenten bij geen enkele kost passen.
async function koppelFacturenAuto() {
  const uit = document.getElementById('kfuit'), knop = document.getElementById('kfstart'), map = document.getElementById('kfmap').value;
  const { data: { session } } = await sb.auth.getSession(), totaal = { gelezen: 0, gekoppeld: [] }; let laatste = null;
  knop.disabled = true; uit.innerHTML = '<p class="klein">De AI leest de documenten. Dit kan enkele minuten duren; laat dit scherm open.</p><p id="kfstand" class="klein"></p>';
  try {
    for (let ronde = 0; ronde < 200; ronde++) {
      const r = await fetch(`${SB_URL}/functions/v1/koppel-facturen`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ vme_id: S.vme.id, map }) });
      const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d?.fout ?? `De functie antwoordt niet (${r.status}).`);
      totaal.gelezen += d.gelezen; totaal.gekoppeld.push(...d.gekoppeld); laatste = d;
      const stand = document.getElementById('kfstand'); if (stand) stand.textContent = `${totaal.gelezen} document(en) gelezen, ${totaal.gekoppeld.length} gekoppeld, nog ${d.resterend} te lezen…`;
      if (!d.resterend || (!d.gelezen && !d.gekoppeld.length)) break;
    }
  } catch (e) { knop.disabled = false; uit.innerHTML = `<p class="melding fout">${esc(e.message)}</p>${totaal.gekoppeld.length ? `<p class="klein">Wat al gekoppeld was (${totaal.gekoppeld.length}) blijft staan. Start opnieuw om verder te gaan.</p>` : ''}`; return; }
  S.kfauto = { ...laatste, gekoppeld: totaal.gekoppeld, gelezen: totaal.gelezen, vme: S.vme.id };
  await naBoeking(`${totaal.gekoppeld.length} factu(u)r(en) gekoppeld.`);
}
// Het resultaat van de laatste ronde, onder de knop.
function toonKoppelResultaat() {
  const u = S.kfauto, uit = document.getElementById('kfuit'); if (!u || !uit || u.vme !== S.vme.id) return;
  const kort = (l) => [l.datum ? dat(l.datum) : null, l.bedrag != null ? eur(l.bedrag) : null, l.leverancier].filter(Boolean).map(esc).join(' · ');
  uit.innerHTML = `<p class="melding ok">${u.gekoppeld.length} factu(u)r(en) gekoppeld${u.gelezen ? `, ${u.gelezen} document(en) gelezen` : ''}. ${u.kosten_zonder_factuur} kost(en) hebben nog geen factuur.</p>
    ${u.waarschuwing ? `<p class="melding fout">${esc(u.waarschuwing)}</p>` : ''}
    ${u.twijfel.length ? `<h4>Kies zelf (${u.twijfel.length})</h4>${u.twijfel.map((t) => `<div class="kftwijfel"><p><b>${esc(t.naam)}</b> <button type="button" class="stil" data-kfzie="${esc(t.document_id)}">Bekijken</button><br><span class="klein">${kort(t)} — ${esc(t.reden)}</span></p>
      ${(t.kandidaten ?? []).map((k) => `<p><button type="button" class="stil" data-kfkies="${esc(t.document_id)}" data-kost="${esc(k.kost_id)}">Koppel aan ${esc(dat(k.datum))} · ${esc(eur(k.bedrag))} · ${esc(k.leverancier ?? k.omschrijving ?? 'kost')}</button></p>`).join('')}</div>`).join('')}` : ''}
    ${u.geen.length ? `<details><summary>Facturen waar geen kost bij past (${u.geen.length})</summary><p class="klein">Mogelijk is de kost nog niet geboekt, of met een ander bedrag.</p><ul>${u.geen.map((g) => `<li>${esc(g.naam)} <span class="klein">${kort(g)}</span></li>`).join('')}</ul></details>` : ''}
    ${u.overgeslagen.length ? `<details><summary>Overgeslagen (${u.overgeslagen.length})</summary><ul>${u.overgeslagen.map((g) => `<li>${esc(g.naam)} <span class="klein">${esc(g.reden)}</span></li>`).join('')}</ul></details>` : ''}`;
  uit.querySelectorAll('[data-kfzie]').forEach((b) => { b.onclick = () => factuurOpenen(b.dataset.kfzie); });
  uit.querySelectorAll('[data-kfkies]').forEach((b) => { b.onclick = async () => {
    try { await q(sb.rpc('koppel_factuur', { p_document: b.dataset.kfkies, p_kost: b.dataset.kost })); S.kfauto.twijfel = S.kfauto.twijfel.filter((t) => t.document_id !== b.dataset.kfkies); S.kfauto.gekoppeld.push({}); S.kfauto.kosten_zonder_factuur -= 1; await naBoeking('De factuur is gekoppeld.'); }
    catch (e) { fout(e); }
  }; });
}

// ---- de gedeelde facturenmap van het kantoor ----------------------------------------------------
// Facturen van alle gebouwen door elkaar. Inladen zet de bestanden in de opslag onder <kantoor>/_facturen/ met een rij
// in de tabel facturenmap; wat er al staat (zelfde map, naam en grootte) wordt overgeslagen. Er wordt nog niets gelezen.
async function kantoorStand() {
  const vak = document.getElementById('kkstand'); if (!vak) return;
  const tel = async (f) => { const { count, error } = await f(sb.from('facturenmap').select('id', { count: 'exact', head: true }).eq('kantoor_id', S.kantoor.id)); if (error) throw error; return count ?? 0; };
  try { const [alle, nieuw, klaar] = await Promise.all([tel((x) => x), tel((x) => x.is('soort', null)), tel((x) => x.not('document_id', 'is', null))]);
    vak.textContent = alle ? `${alle} document(en) in de gedeelde map: ${nieuw} nog te lezen, ${klaar} aan een kost gekoppeld.` : 'Er is nog niets ingeladen.'; }
  catch (e) { vak.textContent = 'De gedeelde map kan niet geteld worden.'; }
}
async function facturenmapInladen(lijst) {
  const uit = document.getElementById('kkuit'), alle = [...lijst], mapVan = (b) => (b.webkitRelativePath || '').split('/').slice(0, -1).join('/').slice(0, 300);
  // Peppol-facturen (xml) gaan niet langs de AI: de functie "aanvoer" leest ze exact en zet ze meteen gelezen in de map "Peppol".
  const xml = alle.filter((b) => /\.xml$/i.test(b.name) && b.size > 0 && b.size <= 12000000), peppol = { nieuw: 0, al: 0, geen: 0, zonder: 0 };
  if (xml.length) {
    uit.innerHTML = `<p class="klein">Peppol-facturen lezen: 0 van ${xml.length}…</p>`; const { data: { session } } = await sb.auth.getSession(); let n = 0;
    for (const b of xml) {
      try { const r = await fetch(`${SB_URL}/functions/v1/aanvoer?soort=ubl&kantoor=${S.kantoor.id}&naam=${encodeURIComponent(b.name)}`, { method: 'POST', headers: { 'Content-Type': 'application/xml', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: b });
        const d = await r.json().catch(() => ({})); if (!r.ok) peppol.geen += 1; else if (d.status === 'bestond al') peppol.al += 1; else { peppol.nieuw += 1; if (!d.vme_id) peppol.zonder += 1; } } catch (e) { peppol.geen += 1; }
      uit.innerHTML = `<p class="klein">Peppol-facturen lezen: ${++n} van ${xml.length}…</p>`;
    }
  }
  const peppolTekst = xml.length ? ` Peppol: ${peppol.nieuw} factuur/facturen gelezen${peppol.zonder ? ` (${peppol.zonder} zonder herkend gebouw)` : ''}${peppol.al ? `, ${peppol.al} stonden er al` : ''}${peppol.geen ? `, ${peppol.geen} geen geldige Peppol-factuur` : ''}.` : '';
  const goed = alle.filter((b) => /\.(pdf|jpe?g|png|webp)$/i.test(b.name) && b.size > 0 && b.size <= 6000000);
  uit.innerHTML = '<p class="klein">Even kijken wat er al staat…</p>';
  try {
    const staat = new Set();
    for (let van = 0; van < 100000; van += 1000) { const d = await q(sb.from('facturenmap').select('map, naam, grootte').eq('kantoor_id', S.kantoor.id).order('id').range(van, van + 999)); d.forEach((x) => staat.add(`${x.map}|${x.naam}|${x.grootte}`)); if (d.length < 1000) break; }
    const nieuw = goed.filter((b) => { const s = `${mapVan(b)}|${b.name}|${b.size}`; if (staat.has(s)) return false; staat.add(s); return true; }); let klaar = 0, mislukt = 0, volgende = 0;
    const stand = () => { uit.innerHTML = `<p class="klein">Bezig met inladen: ${klaar + mislukt} van ${nieuw.length}… Laat dit scherm open.</p>`; }; stand();
    const werk = async () => { while (volgende < nieuw.length) { const b = nieuw[volgende++], ext = (b.name.match(/\.([A-Za-z0-9]{1,8})$/) ?? [])[1].toLowerCase(), pad = `${S.kantoor.id}/_facturen/${crypto.randomUUID()}.${ext}`;
      const op = await sb.storage.from('documenten').upload(pad, b, { contentType: b.type || (ext === 'pdf' ? 'application/pdf' : 'application/octet-stream'), upsert: false });
      if (op.error) { mislukt += 1; stand(); continue; }
      const rij = await sb.from('facturenmap').insert({ kantoor_id: S.kantoor.id, map: mapVan(b), naam: b.name, pad, grootte: b.size });
      if (rij.error) { await sb.storage.from('documenten').remove([pad]); mislukt += 1; } else klaar += 1; stand(); } };
    await Promise.all([werk(), werk(), werk()]);
    uit.innerHTML = `<p class="melding ${mislukt ? 'fout' : 'ok'}">${klaar} document(en) ingeladen${goed.length - nieuw.length ? `, ${goed.length - nieuw.length} stonden er al` : ''}${alle.length - goed.length - xml.length ? `, ${alle.length - goed.length - xml.length} overgeslagen (geen pdf, foto of xml, of te groot)` : ''}${mislukt ? `, ${mislukt} mislukt: laad de map opnieuw in om die alsnog toe te voegen` : ''}.${esc(peppolTekst)} Klik nu op "Lezen en koppelen".</p>`;
  } catch (e) { uit.innerHTML = `<p class="melding fout">${esc(e.message)}</p>`; }
  kantoorStand();
}
const roepKoppel = async (inhoud) => { const { data: { session } } = await sb.auth.getSession();
  const r = await fetch(`${SB_URL}/functions/v1/koppel-facturen`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify(inhoud) });
  const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d?.fout ?? `De functie antwoordt niet (${r.status}).`); return d; };
// Lezen en koppelen: per ronde hoogstens 5 documenten, tot alles gelezen is. Wat eenduidig past is dan al gekoppeld.
async function kantoorKoppel() {
  const uit = document.getElementById('kkuit'), knop = document.getElementById('kkstart'), totaal = { gelezen: 0, gekoppeld: [] }; let laatste = null;
  knop.disabled = true; uit.innerHTML = '<p class="klein">De AI leest de documenten, vijf per keer. Bij een grote map duurt dit lang; laat dit scherm open. Stoppen mag: wat gelezen is blijft bewaard.</p><p id="kkloop" class="klein"></p>';
  try {
    for (let ronde = 0; ronde < 1000; ronde++) {
      const d = await roepKoppel({ kantoor_id: S.kantoor.id }); totaal.gelezen += d.gelezen; totaal.gekoppeld.push(...d.gekoppeld); laatste = d;
      const stand = document.getElementById('kkloop'); if (!stand) return;   // het scherm is verlaten
      stand.textContent = `${totaal.gelezen} document(en) gelezen, ${totaal.gekoppeld.length} gekoppeld, nog ${d.resterend} te lezen…`;
      if (!d.resterend || (!d.gelezen && !d.gekoppeld.length)) break;
    }
  } catch (e) { knop.disabled = false; uit.innerHTML = `<p class="melding fout">${esc(e.message)}</p>${totaal.gekoppeld.length ? `<p class="klein">Wat al gekoppeld was (${totaal.gekoppeld.length}) blijft staan. Start opnieuw om verder te gaan.</p>` : ''}`; kantoorStand(); return; }
  S.kfkantoor = { ...laatste, gekoppeld: totaal.gekoppeld, gelezen: totaal.gelezen, kantoor: S.kantoor.id };
  await naBoeking(`${totaal.gekoppeld.length} factu(u)r(en) uit de gedeelde map gekoppeld.`);
}
function toonKantoorResultaat() {
  const u = S.kfkantoor, uit = document.getElementById('kkuit'); if (!u || !uit || u.kantoor !== S.kantoor.id) return;
  const kort = (l) => [l.vme_naam, l.datum ? dat(l.datum) : null, l.bedrag != null ? eur(l.bedrag) : null, l.leverancier].filter(Boolean).map(esc).join(' · ');
  const over = Object.entries(u.overgeslagen ?? {});
  uit.innerHTML = `<p class="melding ok">${u.gekoppeld.length} factu(u)r(en) gekoppeld${u.gelezen ? `, ${u.gelezen} document(en) gelezen` : ''}. Over alle ${u.gebouwen} gebouwen hebben ${u.kosten_zonder_factuur} kost(en) nog geen factuur.</p>
    ${u.waarschuwing ? `<p class="melding fout">${esc(u.waarschuwing)}</p>` : ''}
    ${u.gekoppeld.length ? `<details><summary>Gekoppeld (${u.gekoppeld.length})</summary><ul>${u.gekoppeld.map((g) => `<li>${esc(g.naam)} <span class="klein">${kort(g)}</span></li>`).join('')}</ul></details>` : ''}
    ${u.twijfel.length ? `<h4>Kies zelf (${u.twijfel_aantal})</h4>${u.twijfel.map((t, i) => `<div class="kftwijfel"><p><b>${esc(t.naam)}</b> ${t.pad ? `<button type="button" class="stil" data-kkzie="${i}">Bekijken</button>` : ''}<br><span class="klein">${kort(t)} — ${esc(t.reden)}</span></p>
      ${(t.kandidaten ?? []).map((k) => `<p><button type="button" class="stil" data-kkkies="${esc(t.document_id)}" data-kost="${esc(k.kost_id)}">Koppel aan ${esc(k.vme_naam ?? '')} · ${esc(dat(k.datum))} · ${esc(eur(k.bedrag))} · ${esc(k.leverancier ?? k.omschrijving ?? 'kost')}</button></p>`).join('')}</div>`).join('')}` : ''}
    ${u.geen_aantal ? `<details><summary>Facturen voor een gebouw in Portiek waar geen kost bij past (${u.geen_aantal})</summary><p class="klein">Mogelijk is de kost nog niet geboekt, of met een ander bedrag.</p><ul>${u.geen.map((g) => `<li>${esc(g.naam)} <span class="klein">${kort(g)}</span></li>`).join('')}</ul></details>` : ''}
    ${u.ander_aantal ? `<p class="klein">${u.ander_aantal} document(en) zijn voor een gebouw dat niet in Portiek staat, of het gebouw is niet te herkennen.</p>` : ''}
    ${over.length ? `<p class="klein">Overgeslagen: ${over.map(([reden, n]) => `${n} × ${esc(reden)}`).join(' ')}</p>` : ''}`;
  uit.querySelectorAll('[data-kkzie]').forEach((b) => { b.onclick = () => { const t = u.twijfel[Number(b.dataset.kkzie)]; toonBestand(t.pad, t.naam); }; });
  uit.querySelectorAll('[data-kkkies]').forEach((b) => { b.onclick = async () => {
    try { b.disabled = true; await roepKoppel({ actie: 'koppel', factuur_id: b.dataset.kkkies, kost_id: b.dataset.kost }); u.twijfel = u.twijfel.filter((t) => t.document_id !== b.dataset.kkkies); u.twijfel_aantal -= 1; u.gekoppeld.push({ naam: 'zelf gekozen' }); u.kosten_zonder_factuur -= 1; await naBoeking('De factuur is gekoppeld.'); }
    catch (e) { b.disabled = false; fout(e); schermVme(); }
  }; });
}

function bindKosten() {
  const kkstart = document.getElementById('kkstart');
  if (kkstart) {
    kkstart.onclick = kantoorKoppel; kantoorStand(); toonKantoorResultaat();
    for (const [knop, vak] of [['kkmapknop', 'kkmap'], ['kklosknop', 'kklos']]) { const v = document.getElementById(vak); document.getElementById(knop).onclick = () => v.click(); v.onchange = () => { if (v.files.length) facturenmapInladen(v.files); v.value = ''; }; }
  }
  const kfstart = document.getElementById('kfstart');
  if (kfstart) {
    kfstart.onclick = koppelFacturenAuto; toonKoppelResultaat();
    // de mappen bij Documenten, zodat je alleen de map met facturen kan laten lezen
    sb.from('document').select('map').eq('vme_id', S.vme.id).limit(5000).then(({ data }) => { const keuze = document.getElementById('kfmap'); if (!keuze || !data) return;
      const mappen = [...new Set(data.map((x) => x.map).filter(Boolean))].sort(); keuze.innerHTML = `<option value="">Alle mappen (${data.length} documenten)</option>${mappen.map((m) => `<option value="${esc(m)}">${esc(m)} (${data.filter((x) => x.map === m).length})</option>`).join('')}`;
      const gok = mappen.find((m) => /factu/i.test(m)) ?? mappen.find((m) => /boekhoud|aankoop/i.test(m)); if (gok) keuze.value = gok; });
  }
  const kosten = Object.fromEntries(S.d.kosten.map((k) => [k.id, k])), vak = document.getElementById('kfbestand');
  document.querySelectorAll('[data-kf]').forEach((e) => { e.onclick = (ev) => { ev.stopPropagation(); factuurOpenen(kosten[e.dataset.kf].document_id); }; });
  document.querySelectorAll('[data-kplus]').forEach((b) => { b.onclick = () => { vak.dataset.kost = b.dataset.kplus; vak.value = ''; vak.click(); }; });
  if (vak) vak.onchange = async () => {
    const bestand = vak.files[0]; if (!bestand) return;
    try { await factuurOpladen(bestand, { p_kost: vak.dataset.kost }); await naBoeking('De factuur is toegevoegd.'); } catch (e) { fout(e); schermVme(); }
  };
  const f = document.getElementById('ff'); if (!f) return;
  document.getElementById('pluslijn').onclick = () => document.getElementById('lijnen').insertAdjacentHTML('beforeend', lijnHtml());
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    const knop = f.querySelector('button:not([type])'); knop.disabled = true;
    try {
      const lijnen = [...f.querySelectorAll('.lijn')].map((l, i) => {
        const w = (n) => l.querySelector(`[name=${n}]`).value, bedrag = getal(w('bedrag')), [soort, code] = [w('verdeling').slice(0, 1), w('verdeling').slice(2)];
        if (bedrag === null || bedrag === 0) throw new Error(`Lijn ${i + 1}: vul een bedrag in.`);
        return { rekening: w('rekening'), bedrag, btw: getal(w('btw')) ?? 0, omschrijving: w('oms') || null, sleutel: soort === 's' ? code : null, kostkavel: soort === 'k' ? code : null };
      });
      let lev = f.lev.value;
      if (!lev) {
        const naam = f.levnaam.value.trim(); if (!naam) throw new Error('Kies een leverancier of vul de naam van een nieuwe in.');
        lev = (await q(sb.from('leverancier').insert({ kantoor_id: S.kantoor.id, naam }).select('id').single())).id;
      }
      await zorgBasis();
      const bestand = f.stuk.files[0];
      const boeking = await q(sb.rpc('boek_aankoopfactuur', { p_boekjaar: S.bj.id, p_dagboek: 'A1', p_leverancier: lev, p_datum: f.datum.value, p_lijnen: lijnen, p_document_ref: f.ref.value || null }));
      const erbij = await factuurErbij(bestand, { p_boeking: boeking });
      await naBoeking(`Factuur geboekt: ${eur(som(lijnen, (l) => l.bedrag))} over ${lijnen.length} lijn(en).${erbij}`);
    } catch (e) { fout(e); schermVme(); }
  };
}

function tabProvisies() {
  const d = S.d;
  const rijen = d.provisies.map((p) => `<tr>${cel(p.kavelnummer)}${cel(dat(p.datum))}${cel(dat(p.vervaldatum))}${cel(p.omschrijving)}${cel(p.ogm ? `+++${p.ogm.slice(0, 3)}/${p.ogm.slice(3, 7)}/${p.ogm.slice(7)}+++` : '')}${celN(p.bedrag)}${celN(p.betaald)}${celN(p.openstaand)}</tr>`);
  const voet = `<tr class="tot"><td colspan="5">Totaal</td>${celN(som(d.provisies, (p) => p.bedrag))}${celN(som(d.provisies, (p) => p.betaald))}${celN(som(d.provisies, (p) => p.openstaand))}</tr>`;
  const formulier = !S.bj || S.bj.afgesloten ? '' : `<details class="kaart"><summary><b>Provisie opvragen</b></summary>
    <p class="klein">Verdeelt het bedrag over de kavels volgens de gekozen sleutel en maakt per kavel een eigen gestructureerde mededeling aan. In deze testversie wordt nog niets verstuurd.</p>
    <form id="fp"><div class="rij">
      <div><label>Verdeelsleutel</label><select name="sleutel">${d.sleutels.map((s) => `<option value="${s.id}">${esc(s.code)} ${esc(s.naam)}</option>`).join('')}</select></div>
      <div><label>Totaalbedrag</label><input name="bedrag" inputmode="decimal" required placeholder="0,00"></div>
      <div><label>Datum</label><input name="datum" type="date" required value="${vandaag()}" min="${S.bj.start_datum}" max="${S.bj.eind_datum}"></div>
      <div><label>Vervaldatum</label><input name="verval" type="date"></div>
      <div style="flex:2 1 200px"><label>Omschrijving</label><input name="oms" placeholder="bv. Provisie werkkapitaal Q4 2026"></div></div>
      <p><button>Provisie opvragen</button></p></form></details>`;
  return `${formulier}<div class="kaart"><h3 style="margin-top:0">Opgevraagde provisies</h3>${tabel(['Kavel', 'Datum', 'Vervalt', 'Omschrijving', 'Mededeling', '#Bedrag', '#Betaald', '#Open'], rijen, voet)}</div>`;
}
function bindProvisies() {
  const f = document.getElementById('fp'); if (!f) return;
  f.onsubmit = async (ev) => {
    ev.preventDefault(); f.querySelector('button').disabled = true;
    try {
      const bedrag = getal(f.bedrag.value); if (!bedrag || bedrag <= 0) throw new Error('Vul een bedrag groter dan nul in.');
      await zorgBasis();
      await q(sb.rpc('boek_provisie_oproep', { p_boekjaar: S.bj.id, p_dagboek: 'V1', p_datum: f.datum.value, p_sleutel: f.sleutel.value, p_bedrag: bedrag, p_omschrijving: f.oms.value || null, p_vervaldatum: f.verval.value || null }));
      await naBoeking(`Provisie van ${eur(bedrag)} opgevraagd.`);
    } catch (e) { fout(e); schermVme(); }
  };
}

function tabAfrekening() {
  const d = S.d, codes = [...new Set(d.afrKavel.map((a) => a.sleutel_code ?? 'privatief'))].sort();
  const bedrag = (kavel, code) => som(d.afrKavel.filter((a) => a.kavel_id === kavel && (a.sleutel_code ?? 'privatief') === code), (a) => a.bedrag);
  const rijen = d.kavels.map((k) => `<tr>${cel(k.kavelnummer)}${codes.map((c) => celN(bedrag(k.id, c))).join('')}${celN(som(d.afrKavel.filter((a) => a.kavel_id === k.id), (a) => a.bedrag))}</tr>`);
  const voet = `<tr class="tot"><td>Totaal verdeeld</td>${codes.map((c) => celN(som(d.afrKavel.filter((a) => (a.sleutel_code ?? 'privatief') === c), (a) => a.bedrag))).join('')}${celN(som(d.afrKavel, (a) => a.bedrag))}</tr>`;
  const sleutelRijen = d.afrSleutel.map((s) => `<tr>${cel(`${s.sleutel_code ?? 'privatief'} ${s.sleutel_naam ?? ''}`)}<td class="n">${s.aantal_lijnen}</td>${celN(s.bedrag)}${celN(s.btw_bedrag)}${celN(s.afrondingsverschil)}</tr>`);
  const sleutelVoet = `<tr class="tot"><td>Totaal</td><td class="n">${som(d.afrSleutel, (s) => s.aantal_lijnen)}</td>${celN(som(d.afrSleutel, (s) => s.bedrag))}${celN(som(d.afrSleutel, (s) => s.btw_bedrag))}${celN(som(d.afrSleutel, (s) => s.afrondingsverschil))}</tr>`;
  const eigRijen = d.perEigenaar.map((e) => `<tr>${cel(e.kavelnummer)}${cel(e.eigenaars ?? '— geen eigenaar in die periode —')}${cel(e.periode_van ? `${dat(e.periode_van)} – ${e.periode_tot ? dat(e.periode_tot) : 'heden'}` : '')}${cel(e.sleutel_code ?? 'privatief')}${celN(e.bedrag)}</tr>`);
  return `<div class="kaart"><h3 style="margin-top:0">Per kavel en sleutel</h3><p class="klein">Elke kostenlijn wordt apart verdeeld en per kavel op de cent afgerond. Het verschil tussen geboekt en verdeeld staat hieronder als afrondingsverschil.</p>${tabel(['Kavel', ...codes.map((c) => `#${c}`), '#Totaal'], rijen, voet)}</div>
    <div class="kaart"><h3 style="margin-top:0">Per sleutel</h3>${tabel(['Sleutel', '#Lijnen', '#Geboekt', '#Waarvan btw', '#Afrondingsverschil'], sleutelRijen, sleutelVoet)}</div>
    <div class="kaart"><h3 style="margin-top:0">Per eigenaar</h3><p class="klein">Bij een eigenaarswissel in het boekjaar wordt een kost toegewezen volgens haar datum, of per dag als ze een periode heeft.</p>${tabel(['Kavel', 'Eigenaar(s)', 'Periode', 'Sleutel', '#Bedrag'], eigRijen)}</div>`;
}

function tabBalans() {
  const d = S.d, groepen = [['actief', 'Actief'], ['passief', 'Passief'], ['kosten', 'Kosten'], ['opbrengsten', 'Opbrengsten']];
  if (!d.balans.length) return `<div class="kaart"><p class="leeg">Nog geen boekingen in het grootboek van dit boekjaar. Kosten die enkel als kostenlijn zijn ingeladen (zoals de demo-gegevens) staan wel in de afrekening, maar niet hier. Boek een factuur of vraag een provisie op om de balans te zien bewegen.</p></div>`;
  const blok = ([g, titel]) => { const r = d.balans.filter((b) => b.groep === g); return r.length ? `<h3>${titel}</h3>${tabel(['Rekening', 'Naam', '#Debet', '#Credit', '#Saldo'], r.map((b) => `<tr>${cel(b.nummer)}${cel(b.naam)}${celN(b.debet)}${celN(b.credit)}${celN(b.saldo)}</tr>`))}` : ''; };
  const lev = d.levOpen.length ? `<div class="kaart"><h3 style="margin-top:0">Leveranciers</h3>${tabel(['Leverancier', '#Gefactureerd', '#Betaald', '#Open'], d.levOpen.map((l) => `<tr>${cel(l.naam)}${celN(l.gefactureerd)}${celN(l.betaald)}${celN(l.openstaand)}</tr>`))}</div>` : '';
  return `<div class="kaart"><p class="klein" style="margin:0">Totaal debet ${eur(som(d.balans, (b) => b.debet))} · totaal credit ${eur(som(d.balans, (b) => b.credit))}</p>${groepen.map(blok).join('')}</div>${lev}`;
}

// Het oogje naast een wachtwoordveld: toont of verbergt wat je typt.
document.addEventListener('click', (ev) => {
  const knop = ev.target.closest('[data-oog]'); if (!knop) return;
  const veldje = knop.parentElement.querySelector('input'); veldje.type = veldje.type === 'password' ? 'text' : 'password';
});

// ---- opstarten --------------------------------------------------------------------
window.addEventListener('hashchange', () => { if (UIT.openbaar && UIT.openbaar()) return; route(); });
// Supabase meldt elke wijziging van de login (aanmelden, afmelden). We herstarten dan,
// via setTimeout omdat je binnen deze melding zelf geen Supabase-vragen mag stellen.
sb.auth.onAuthStateChange((gebeurtenis, sessie) => {
  // Bij het laden komt er altijd één INITIAL_SESSION; daarna herstarten we enkel als er een andere
  // gebruiker is (aan- of afmelden), zodat een ingevuld formulier niet verdwijnt als je van tabblad wisselt.
  const zelfde = (sessie?.user?.id ?? null) === (S.sessie?.user?.id ?? null);
  if (gebeurtenis === 'PASSWORD_RECOVERY') S.herstel = true;
  if (gebeurtenis === 'INITIAL_SESSION' || gebeurtenis === 'PASSWORD_RECOVERY' || !zelfde) setTimeout(() => { S.vme = null; S.kantoor = null; start(); }, 0);
});
start();

// =============================================================================
// Portiek - vier functies die in december 2026 bijkwamen:
//   1. één mailing naar meerdere of alle gebouwen tegelijk            (#/mailing)
//   2. dubbele contacten samenvoegen                                  (bij Contacten)
//   3. twee rapporten: gemeenschappelijke kosten zonder privatieve kosten, btw en
//      leverancier, en betalingen die op de verkeerde rekening binnenkwamen (tabblad Rapporten)
// Het label "Nieuw" op het portaal zit in portaal.js zelf.
// Er vertrekt geen enkele mail en er verdwijnt geen enkel contact zonder een uitdrukkelijk vinkje.
// =============================================================================

// ---- 1. mailing naar meerdere gebouwen --------------------------------------------------------
// Waarom per gebouw een aparte oproep? De functie "verstuur-mail" controleert per VME wie eigenaar is en
// zoekt zelf de adressen op. Door ze per gebouw aan te roepen blijft die controle gelden en staat elke
// mailing ook gewoon in het logboek van dat gebouw.
UIT.vandaag.push('<p><a class="knop licht" href="#/mailing">Mailing naar meerdere gebouwen</a></p>');
UIT.routes.mailing = async () => {
  const st = (S.kmail ??= { vmes: null, onderwerp: '', tekst: 'Beste {naam},\n\n' + MAIL_VOET, uit: null });
  let vmes, eig, contacten, info;
  try {
    [vmes, eig, contacten, info] = await Promise.all([
      q(sb.from('vme').select('id, naam').is('gedeactiveerd_op', null).order('naam')),
      q(sb.from('v_kavel_eigenaar_vandaag').select('vme_id, kavel_id, kavelnummer, contact_id, naam, is_lasthebber')),
      q(sb.from('contact').select('id, emails')),
      sb.functions.invoke('verstuur-mail', { method: 'GET' }).then(({ data }) => data ?? {}, () => ({})),
    ]);
  } catch (e) { toon(`${terug}<div class="melding fout">${esc(e.message)}</div>`); return; }
  const adres = Object.fromEntries(contacten.map((c) => [c.id, (c.emails ?? []).filter((a) => MAIL_ADRES.test(a))]));
  // Zelfde regel als bij een mailing in één gebouw: per kavel de lasthebber als die er is, anders alle eigenaars;
  // wie meerdere kavels heeft in een gebouw krijgt daar één mail.
  const ontvangers = (vmeId) => {
    const hier = eig.filter((e) => e.vme_id === vmeId), per = new Map();
    for (const kavelId of [...new Set(hier.map((e) => e.kavel_id))]) {
      const e = hier.filter((x) => x.kavel_id === kavelId), l = e.filter((x) => x.is_lasthebber);
      for (const x of (l.length ? l : e)) { const r = per.get(x.contact_id) ?? { contact_id: x.contact_id, naam: x.naam, kavels: [] }; r.kavels.push(x.kavelnummer); per.set(x.contact_id, r); }
    }
    return [...per.values()];
  };
  const per = Object.fromEntries(vmes.map((v) => [v.id, ontvangers(v.id)]));
  const metAdres = (id) => per[id].filter((r) => adres[r.contact_id]?.length);
  st.vmes ??= new Set(vmes.filter((v) => metAdres(v.id).length).map((v) => v.id));
  const afzender = (info.van ?? '').replace(/^.*<|>.*$/g, '');
  const velden = (v, r) => ({ naam: r.naam, kavel: r.kavels.join(', '), vme: v.naam, kantoor: S.kantoor.naam, afzender, portaal: location.origin });

  toon(`${terug}${info.mail_sleutel ? '' : '<div class="melding fout">Versturen is nog niet mogelijk: de Resend-sleutel staat niet in Supabase of de functie verstuur-mail is niet bereikbaar.</div>'}
    <div class="kaart"><h2>Mailing naar meerdere gebouwen</h2>
      <p class="klein">Eén bericht voor de eigenaars van alle gebouwen die je aanvinkt. De mails vertrekken van <b>${esc(afzender || 'onbekend')}</b> en komen per gebouw in het logboek van het tabblad Mailings. Wie in meerdere gebouwen eigenaar is, krijgt per gebouw één mail. Velden: {naam} {kavel} {vme} {kantoor} {afzender} {portaal}.</p>
      <form id="fkm">
        <p><button type="button" class="stil" id="kmalle">Alles aanvinken</button> <button type="button" class="stil" id="kmgeen">Niets aanvinken</button></p>
        ${tabel(['', 'Gebouw', '#Ontvangers', '#Zonder e-mailadres'], vmes.map((v) => { const n = metAdres(v.id).length; return `<tr><td><input type="checkbox" class="kmv" value="${v.id}" style="width:auto"${st.vmes.has(v.id) && n ? ' checked' : ''}${n ? '' : ' disabled'}></td>${cel(v.naam)}<td class="n">${n}</td><td class="n">${per[v.id].length - n}</td></tr>`; }))}
        <label>Onderwerp</label><input name="onderwerp" maxlength="200" value="${esc(st.onderwerp)}" placeholder="bv. Sluiting kantoor tijdens de feestdagen">
        <label>Tekst</label><textarea name="tekst" rows="12" style="width:100%;padding:9px 10px;border:1px solid var(--l);border-radius:8px;font:inherit">${esc(st.tekst)}</textarea>
        <p><button type="button" class="stil" id="kmvoor">Voorbeeld tonen</button> <button type="button" class="stil" id="kmproef"${info.mail_sleutel ? '' : ' disabled'}>Proef naar mezelf sturen</button></p>
        <div id="kmvb"></div>
        <p><label style="display:inline"><input type="checkbox" id="kmzeker" style="width:auto"> Ik heb de tekst nagekeken; verstuur echt naar alle eigenaars van de aangevinkte gebouwen.</label></p>
        <p><button id="kmstuur"${info.mail_sleutel ? '' : ' disabled'}>Versturen</button> <span class="klein" id="kmtel"></span></p>
      </form>
      ${st.uit ? `<h3>Resultaat van de laatste mailing</h3>${tabel(['Gebouw', '#Verzonden', '#Mislukt', 'Opmerking'], st.uit.map((u) => `<tr>${cel(u.naam)}<td class="n">${u.ok}</td><td class="n">${u.mis}</td>${cel(u.fout ?? '')}</tr>`))}` : ''}
    </div>`);

  const f = document.getElementById('fkm'), vb = document.getElementById('kmvb');
  const gekozen = () => vmes.filter((v) => st.vmes.has(v.id) && metAdres(v.id).length);
  const tel = () => { const g = gekozen(); document.getElementById('kmtel').textContent = `${g.length} gebouw(en), ${g.reduce((s, v) => s + metAdres(v.id).length, 0)} mail(s)`; };
  document.querySelectorAll('.kmv').forEach((k) => { k.onchange = () => { if (k.checked) st.vmes.add(k.value); else st.vmes.delete(k.value); tel(); }; }); tel();
  const zetAlle = (aan) => { document.querySelectorAll('.kmv:not(:disabled)').forEach((k) => { k.checked = aan; if (aan) st.vmes.add(k.value); else st.vmes.delete(k.value); }); tel(); };
  document.getElementById('kmalle').onclick = () => zetAlle(true);
  document.getElementById('kmgeen').onclick = () => zetAlle(false);
  f.onderwerp.oninput = () => { st.onderwerp = f.onderwerp.value; };
  f.tekst.oninput = () => { st.tekst = f.tekst.value; };
  const mis = (t) => { vb.innerHTML = `<div class="melding fout">${esc(t)}</div>`; };
  // De berichten van één gebouw, met de velden ingevuld. Blijft er een veld open, dan vertrekt er niets.
  function berichten(v) {
    if (!f.onderwerp.value.trim() || !f.tekst.value.trim()) throw new Error('Vul een onderwerp en een tekst in.');
    const uit = metAdres(v.id).map((r) => ({ contact_id: r.contact_id, kavel_id: null, herinnering_id: null, naam: r.naam, onderwerp: mailVul(f.onderwerp.value.trim(), velden(v, r)), tekst: mailVul(f.tekst.value.trim(), velden(v, r)) }));
    const over = uit.map((b) => (b.onderwerp + b.tekst).match(/\{[a-z_]+\}/)?.[0]).find(Boolean);
    if (over) throw new Error(`Het veld ${over} bestaat niet in een mailing naar meerdere gebouwen. Haal het uit de tekst.`);
    return uit;
  }
  async function roep(v, body) {
    const { data, error } = await sb.functions.invoke('verstuur-mail', { body: { vme_id: v.id, soort: 'vrij', onderwerp: mailVul(f.onderwerp.value.trim(), { vme: v.naam, kantoor: S.kantoor.naam }).replace(/\s*[-–·]?\s*\{[a-z_]+\}/g, '').trim(), ...body } });
    if (error) { let t = error.message; try { t = (await error.context.json()).fout ?? t; } catch (e) { /* geen uitleg */ } throw new Error(t); }
    return data;
  }
  const eerste = () => { const g = gekozen(); if (!g.length) throw new Error('Vink minstens één gebouw aan.'); return g[0]; };
  document.getElementById('kmvoor').onclick = () => {
    try { const v = eerste(), [b] = berichten(v); vb.innerHTML = `<div class="melding">Voorbeeld voor <b>${esc(b.naam)}</b> (${esc(v.naam)}) · onderwerp: <b>${esc(b.onderwerp)}</b></div><pre style="white-space:pre-wrap;font:inherit;border:1px solid var(--l);border-radius:8px;padding:12px">${esc(b.tekst)}</pre>`; } catch (e) { mis(e.message); }
  };
  document.getElementById('kmproef').onclick = async (ev) => {
    ev.target.disabled = true;
    try { const v = eerste(), uit = await roep(v, { proef: true, berichten: berichten(v).slice(0, 1) });
      if (uit.resultaat?.[0]?.status === 'verzonden') vb.innerHTML = `<div class="melding ok">Proef verstuurd naar ${esc(uit.proef_naar)}. Dit is de mail zoals de eerste ontvanger van ${esc(v.naam)} ze krijgt.</div>`; else mis(uit.resultaat?.[0]?.fout ?? 'De proef is niet vertrokken.');
    } catch (e) { mis(e.message); }
    ev.target.disabled = false;
  };
  f.onsubmit = async (ev) => {
    ev.preventDefault();
    if (!document.getElementById('kmzeker').checked) return mis('Vink eerst aan dat je de tekst nagekeken hebt.');
    let g, alle;
    try { g = gekozen(); if (!g.length) throw new Error('Vink minstens één gebouw aan.'); alle = g.map((v) => [v, berichten(v)]); } catch (e) { return mis(e.message); }
    const knop = document.getElementById('kmstuur'); knop.disabled = true; st.uit = [];
    for (const [v, lijst] of alle) {   // gebouw na gebouw: valt er één uit, dan gaan de andere gewoon door en zie je welk
      knop.textContent = `Bezig: ${v.naam}…`;
      try { const uit = await roep(v, { berichten: lijst }), r = uit.resultaat ?? []; st.uit.push({ naam: v.naam, ok: r.filter((x) => x.status === 'verzonden').length, mis: r.filter((x) => x.status !== 'verzonden').length, fout: r.find((x) => x.fout)?.fout ?? null }); }
      catch (e) { st.uit.push({ naam: v.naam, ok: 0, mis: lijst.length, fout: e.message }); }
    }
    const tot = st.uit.reduce((s, u) => s + u.ok, 0), fouten = st.uit.reduce((s, u) => s + u.mis, 0);
    S.bericht = { soort: fouten ? 'fout' : 'ok', tekst: `${tot} mail(s) verstuurd in ${st.uit.length} gebouw(en)${fouten ? `, ${fouten} mislukt: zie de tabel onderaan` : ''}.` };
    UIT.routes.mailing();
  };
};
{ const oud = UIT.bind.mail; UIT.bind.mail = async () => { await oud(); const doel = document.getElementById('tabinhoud'); if (doel && !doel.querySelector('.kmlink')) doel.insertAdjacentHTML('beforeend', '<p class="kmlink klein">Hetzelfde bericht voor meerdere gebouwen? <a href="#/mailing" style="color:var(--b)">Mailing naar meerdere gebouwen</a></p>'); }; }

// ---- 2. dubbele contacten samenvoegen ---------------------------------------------------------
// De databankfunctie voeg_contacten_samen verhuist alles (kavels, mandaten, verstuurde mails, handtekeningen)
// naar het contact dat je behoudt en voegt e-mailadressen en rekeningnummers samen zonder dubbels.
// Daarna wist dit scherm het lege dubbele contact. Dat wissen kan niet ongedaan gemaakt worden, vandaar het vinkje.
const SV_VELDEN = [['naam', 'Naam'], ['telefoon', 'Telefoon'], ['gsm', 'Gsm'], ['adres', 'Adres'], ['taal', 'Taal']];
async function svKaart(anker, opnieuw) {
  let lijst;
  try { lijst = await q(sb.from('contact').select('id, soort, voornaam, achternaam, bedrijfsnaam, emails, telefoon, gsm, adres_straat, postcode, gemeente, taal').order('achternaam').order('bedrijfsnaam')); } catch (e) { return; }
  if (!anker.isConnected || lijst.length < 2) return;
  const st = (S.sv ??= { behoud: '', weg: '', velden: {} });
  const naam = (c) => contactNaam(c) || '(zonder naam)', kort = (c) => `${naam(c)}${(c.emails ?? []).length ? ` · ${c.emails[0]}` : ''}${c.gemeente ? ` · ${c.gemeente}` : ''}`;
  // Vermoedelijke dubbels: zelfde e-mailadres, of dezelfde naam (hoofdletters en spaties tellen niet).
  const sleutel = (t) => String(t ?? '').toLowerCase().replace(/[^a-z0-9à-ÿ]/g, ''), groep = new Map();
  for (const c of lijst) for (const s of [...(c.emails ?? []).map((a) => `m:${a.toLowerCase()}`), sleutel(naam(c)).length > 3 ? `n:${[sleutel(c.achternaam), sleutel(c.voornaam)].sort().join('|')}${sleutel(c.bedrijfsnaam)}` : null].filter(Boolean)) groep.set(s, [...(groep.get(s) ?? []), c]);
  const paren = new Map();
  for (const g of groep.values()) if (g.length > 1 && g.every((c) => c.soort === g[0].soort)) for (let i = 1; i < g.length; i++) paren.set([g[0].id, g[i].id].sort().join('|'), [g[0], g[i]]);
  const opties = (gekozen, soort) => `<option value="">kies een contact</option>${lijst.filter((c) => !soort || c.soort === soort).map((c) => `<option value="${c.id}"${c.id === gekozen ? ' selected' : ''}>${esc(kort(c))}</option>`).join('')}`;
  const b = lijst.find((c) => c.id === st.behoud), w = lijst.find((c) => c.id === st.weg);
  const adresVan = (c) => [c.adres_straat, [c.postcode, c.gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ');
  const waarde = { naam, telefoon: (c) => c.telefoon ?? '', gsm: (c) => c.gsm ?? '', adres: adresVan, taal: (c) => c.taal ?? '' };
  anker.querySelector('.svkaart')?.remove();
  anker.insertAdjacentHTML('beforeend', `<div class="kaart svkaart"><h3 style="margin-top:0">Dubbele contacten samenvoegen</h3>
    <p class="klein">Staat iemand twee keer in de lijst? Kies welk contact blijft. Kavels, mandaten, verstuurde mails en handtekeningen verhuizen mee; e-mailadressen en rekeningnummers worden samengevoegd zonder dubbels. Hangen beide aan dezelfde kavel in dezelfde periode, dan blijft de koppeling van het contact dat je behoudt.</p>
    ${paren.size ? `<p class="klein"><b>Mogelijk dubbel</b> (zelfde naam of e-mailadres):</p><ul class="klein">${[...paren.values()].slice(0, 12).map(([x, y]) => `<li>${esc(kort(x))} ↔ ${esc(kort(y))} <button type="button" class="stil svpaar" data-a="${x.id}" data-b="${y.id}">Kies dit paar</button></li>`).join('')}</ul>` : ''}
    <form id="fsv"><div class="rij">${veld('Dit contact blijft', kies('behoud', opties(st.behoud, w?.soort)), '1 1 260px')}${veld('Dit contact verdwijnt', kies('weg', opties(st.weg, b?.soort)), '1 1 260px')}</div>
      ${b && w ? `${tabel(['Gegeven', 'Blijft', 'Verdwijnt', 'Neem over van het contact dat verdwijnt'], SV_VELDEN.map(([k, label]) => { const x = waarde[k](b), y = waarde[k](w), zelfde = x === y || !y; return `<tr>${cel(label)}${cel(x || '—')}${cel(y || '—')}<td>${zelfde ? '<span class="klein">' + (y ? 'gelijk' : 'niets over te nemen') + '</span>' : !x ? '<span class="klein">wordt aangevuld</span>' : `<input type="checkbox" class="svv" data-k="${k}" style="width:auto"${st.velden[k] ? ' checked' : ''}>`}</td></tr>`; }))}
      <p class="klein">E-mailadressen na samenvoegen: <b>${esc([...new Map([...(b.emails ?? []), ...(w.emails ?? [])].map((a) => [a.toLowerCase(), a])).values()].join(', ') || 'geen')}</b></p>
      <p><label style="display:inline"><input type="checkbox" id="svzeker" style="width:auto"> Ik heb dit nagekeken; voeg samen en verwijder <b>${esc(naam(w))}</b>. Dit kan niet ongedaan gemaakt worden.</label></p>
      <p><button>Samenvoegen</button></p>` : '<p class="klein">Kies twee contacten van dezelfde soort (twee personen of twee vennootschappen).</p>'}</form><div id="svuit"></div></div>`);
  const f = document.getElementById('fsv'), teken = () => svKaart(anker, opnieuw);
  f.behoud.onchange = () => { st.behoud = f.behoud.value; if (st.weg === st.behoud) st.weg = ''; teken(); };
  f.weg.onchange = () => { st.weg = f.weg.value; if (st.weg === st.behoud) st.behoud = ''; teken(); };
  anker.querySelectorAll('.svpaar').forEach((k) => { k.onclick = () => { st.behoud = k.dataset.a; st.weg = k.dataset.b; st.velden = {}; teken(); }; });
  anker.querySelectorAll('.svv').forEach((k) => { k.onchange = () => { st.velden[k.dataset.k] = k.checked; }; });
  f.onsubmit = async (ev) => {
    ev.preventDefault(); const uit = document.getElementById('svuit');
    if (!b || !w) return;
    if (!document.getElementById('svzeker').checked) { uit.innerHTML = '<div class="melding fout">Vink eerst aan dat je het nagekeken hebt.</div>'; return; }
    try {
      const r = await q(sb.rpc('voeg_contacten_samen', { p_behoud: b.id, p_weg: w.id, p_velden: Object.fromEntries(Object.entries(st.velden).filter(([, aan]) => aan)) }));
      let rest = '';
      try { await q(sb.from('kavel_relatie').delete().eq('contact_id', w.id)); await q(sb.from('contact').delete().eq('id', w.id)); }
      catch (e) { rest = ` Het lege contact ${naam(w)} kon niet verwijderd worden (${e.message}); het staat er nog, zonder koppelingen.`; }
      S.bericht = { soort: rest ? 'fout' : 'ok', tekst: `${naam(w)} is samengevoegd met ${naam(b)}: ${r?.verplaatst ?? 0} koppeling(en) verhuisd${r?.dubbel ? `, ${r.dubbel} dubbele koppeling(en) opgeruimd` : ''}.${rest}` };
      S.sv = null; opnieuw();
    } catch (e) { uit.innerHTML = `<div class="melding fout">${esc(e.message)}</div>`; }
  };
}
{ const oudTab = UIT.bind.contacten; UIT.bind.contacten = async () => { await oudTab(); const doel = document.getElementById('tabinhoud'); if (doel) await svKaart(doel, () => schermVme()); };
  const oudRoute = UIT.routes.contacten; UIT.routes.contacten = async () => { await oudRoute(); const k = [...document.querySelectorAll('.kaart')].pop(); if (k?.parentElement) await svKaart(k.parentElement, () => UIT.routes.contacten()); }; }

// ---- 3. rapporten ----------------------------------------------------------------------------
const rapCsv = (naam, koppen, rijen) => {
  const veldje = (v) => { const t = String(v ?? ''); return /[";\n]/.test(t) ? `"${t.replace(/"/g, '""')}"` : t; };
  const blob = new Blob(['﻿' + [koppen, ...rijen].map((r) => r.map(veldje).join(';')).join('\r\n')], { type: 'text/csv;charset=utf-8' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = naam; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
UIT.tabs.push(['rapporten', 'Rapporten']);
UIT.fn.rapporten = () => '<div id="tabinhoud"><p class="leeg">Laden…</p></div>';
UIT.bind.rapporten = async () => {
  const v = S.vme, doel = document.getElementById('tabinhoud'), d = S.d;
  let fout1 = null, foute = [];
  try { foute = await q(sb.from('v_betaling_foute_rekening').select('boekdatum, bedrag, tegenpartij_naam, ogm, kavelnummer, oproep, bedoeld, ontvangen_op, rekening').eq('vme_id', v.id).order('boekdatum', { ascending: false })); } catch (e) { fout1 = e.message; }
  if (!document.body.contains(doel)) return;
  const rek = Object.fromEntries((d.rekeningen ?? []).map((r) => [r.id, r])), sl = Object.fromEntries((d.sleutels ?? []).map((s) => [s.id, s]));
  // Alleen wat over de sleutels verdeeld wordt: een kost die rechtstreeks aan één kavel hangt is privatief en blijft weg.
  const gemeen = (d.kosten ?? []).filter((k) => !k.kavel_id).sort((a, b) => (rek[a.rekening_id]?.nummer ?? '').localeCompare(rek[b.rekening_id]?.nummer ?? '') || String(a.datum).localeCompare(String(b.datum)));
  const privatief = (d.kosten ?? []).length - gemeen.length, totaal = gemeen.reduce((s, k) => s + Number(k.bedrag), 0);
  const perRek = [...new Set(gemeen.map((k) => k.rekening_id))].map((id) => ({ id, lijnen: gemeen.filter((k) => k.rekening_id === id) }));
  const mededeling = (o) => (o && o.length === 12 ? `+++${o.slice(0, 3)}/${o.slice(3, 7)}/${o.slice(7)}+++` : o ?? '');
  doel.innerHTML = `<div class="kaart"><h3 style="margin-top:0">Globale afrekening zonder privatieve kosten, btw en leverancier</h3>
      <p class="klein">De gemeenschappelijke kosten van het gekozen boekjaar, per rekening, met de verdeelsleutel. Bedragen zijn inclusief btw; de btw en de leverancier staan er bewust niet bij, en ${privatief} privatieve kost(en) zijn weggelaten.</p>
      ${gemeen.length ? `${tabel(['Datum', 'Omschrijving', 'Verdeelsleutel', '#Bedrag'], perRek.flatMap((g) => [`<tr class="tot"><td colspan="3">${esc(rek[g.id] ? `${rek[g.id].nummer} ${rek[g.id].naam}` : 'zonder rekening')}</td>${celN(g.lijnen.reduce((s, k) => s + Number(k.bedrag), 0))}</tr>`, ...g.lijnen.map((k) => `<tr>${cel(dat(k.datum))}${cel(k.omschrijving ?? '')}${cel(sl[k.verdeelsleutel_id] ? `${sl[k.verdeelsleutel_id].code} ${sl[k.verdeelsleutel_id].naam}` : '')}${celN(k.bedrag)}</tr>`)]), `<tr class="tot"><td colspan="3">Totaal gemeenschappelijke kosten</td>${celN(totaal)}</tr>`)}
      <p><button type="button" class="stil" id="rapcsv1">Downloaden als csv</button> <button type="button" class="stil" id="rapprint">Afdrukken</button></p>` : '<p class="leeg">Er zijn in dit boekjaar nog geen gemeenschappelijke kosten geboekt.</p>'}</div>
    <div class="kaart"><h3 style="margin-top:0">Betalingen op foutieve rekeningen</h3>
      <p class="klein">Betalingen met de mededeling van een oproep voor het reservekapitaal die op de rekening van het werkkapitaal binnenkwamen, of omgekeerd. Het geld moet dan tussen de twee rekeningen van de VME overgezet worden. Portiek zet zelf niets over.</p>
      ${fout1 ? `<div class="melding fout">${esc(fout1)}</div>` : foute.length ? `${tabel(['Datum', 'Kavel', 'Van', 'Mededeling', 'Bedoeld voor', 'Ontvangen op', '#Bedrag'], foute.map((b) => `<tr>${cel(dat(b.boekdatum))}${cel(b.kavelnummer ?? '')}${cel(b.tegenpartij_naam ?? '')}${cel(mededeling(b.ogm))}${cel(b.bedoeld)}${cel(`${b.ontvangen_op}${b.rekening ? ` (${b.rekening})` : ''}`)}${celN(b.bedrag)}</tr>`), `<tr class="tot"><td colspan="6">Totaal over te zetten</td>${celN(foute.reduce((s, b) => s + Number(b.bedrag), 0))}</tr>`)}
      <p><button type="button" class="stil" id="rapcsv2">Downloaden als csv</button></p>` : '<p class="leeg">Geen enkele betaling kwam op de verkeerde rekening binnen. Dit rapport werkt alleen als bij Bank aangeduid is welke rekening het werkkapitaal en welke het reservekapitaal is.</p>'}</div>`;
  const komma = (n) => Number(n).toFixed(2).replace('.', ',');
  const c1 = document.getElementById('rapcsv1'); if (c1) c1.onclick = () => rapCsv(`afrekening-gemeenschappelijk-${v.naam}.csv`, ['Rekening', 'Datum', 'Omschrijving', 'Verdeelsleutel', 'Bedrag'], gemeen.map((k) => [rek[k.rekening_id] ? `${rek[k.rekening_id].nummer} ${rek[k.rekening_id].naam}` : '', k.datum, k.omschrijving ?? '', sl[k.verdeelsleutel_id]?.code ?? '', komma(k.bedrag)]));
  const c2 = document.getElementById('rapcsv2'); if (c2) c2.onclick = () => rapCsv(`betalingen-foutieve-rekening-${v.naam}.csv`, ['Datum', 'Kavel', 'Van', 'Mededeling', 'Bedoeld voor', 'Ontvangen op', 'Bedrag'], foute.map((b) => [b.boekdatum, b.kavelnummer ?? '', b.tegenpartij_naam ?? '', mededeling(b.ogm), b.bedoeld, b.ontvangen_op, komma(b.bedrag)]));
  const p = document.getElementById('rapprint'); if (p) p.onclick = () => window.print();
};

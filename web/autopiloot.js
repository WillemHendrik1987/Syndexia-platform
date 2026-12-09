// =============================================================================
// Portiek - de autopiloot: de aan/uit-knop voor zelfstandig werken.
//
// Staat standaard UIT. Uit = Syn doet niets uit zichzelf: hij stelt voor en jij beslist.
// Aan = Syn werkt zelf, voor de soorten werk die eronder aangevinkt staan:
//   - Gebouwradar: publieke gegevens ophalen en acties als taak klaarzetten (terwijl Portiek open staat)
//   - Mailbox: elke 10 minuten nieuwe mails lezen en een dossier of taak aanmaken (functie "gmail", autopiloot.js)
//   - Mails beantwoorden is een aparte keuze: niet antwoorden, een concept klaarzetten in Gmail (standaard),
//     of zelf versturen.
// Alleen een beheerder kan omzetten; elke wijziging staat in het logboek. Wat Syn zelf deed staat in
// autopiloot_log en hieronder op het startscherm. Andere modules vragen de stand op met `await autopilootAan('radar')`.
// =============================================================================
const AP_STANDAARD = { radar: true, mailbox: true, antwoorden: 'concept', boeken: false, werkopdracht: false, offertes: false, verwelkoming: false, vakantie: false, kerst: false, vakantie_van: '', vakantie_tot: '', vakantie_tekst: '', welkom_tekst: '', kerst_tekst: '' };
// Het werk van de functie "autopiloot" (om het kwartier). Elk onderdeel staat uit tot een beheerder het aanvinkt.
const AP_WERK = [['boeken', 'Facturen boeken', 'een gelezen factuur (uit de facturenmap of de documenten van het gebouw) wordt geboekt als de leverancier een boekingsregel "automatisch" heeft in dat gebouw; nooit een rappel'],
  ['werkopdracht', 'Werkopdrachten sturen', 'een nieuw dossier met een categorie gaat naar de vaste hersteller van dat gebouw'],
  ['offertes', 'Offertes aanvragen', 'voor een dossier met "Offerte nodig": prijsvraag naar hoogstens drie leveranciers van die categorie'],
  ['verwelkoming', 'Verwelkomingsbrief', 'elke eigenaar die je toevoegt krijgt een welkomstmail'],
  ['vakantie', 'Vakantieregeling', 'een week voor de sluiting krijgt elke eigenaar het bericht'],
  ['kerst', 'Kerstwensen', 'tussen 15 en 24 december krijgt elke eigenaar een kerstwens']];
const AP_SOORTEN = [['radar', 'Gebouwradar', 'publieke gegevens ophalen en acties als taak klaarzetten'], ['mailbox', 'Mailbox afwerken', 'nieuwe mails lezen en een dossier of taak aanmaken']];
const AP_ANTWOORDEN = [['geen', 'Niet antwoorden', 'Syn schrijft geen antwoord'], ['concept', 'Concept klaarzetten', 'het antwoord staat bij Concepten in Gmail; jij verstuurt'], ['versturen', 'Autonoom antwoorden', 'Syn verstuurt de ontvangstbevestiging zelf']];
async function autopilootStand() {
  try { const rij = await q(sb.from('autopiloot').select('aan, instellingen, aan_sinds').eq('kantoor_id', S.kantoor.id).maybeSingle()); const i = rij?.instellingen ?? {}; const werk = Object.fromEntries(AP_WERK.map(([k]) => [k, i[k] === true])), vrij = Object.fromEntries(['vakantie_van', 'vakantie_tot', 'vakantie_tekst', 'welkom_tekst', 'kerst_tekst'].map((k) => [k, typeof i[k] === 'string' ? i[k] : ''])); return { aan: rij?.aan === true, sinds: rij?.aan_sinds ?? null, inst: { radar: i.radar !== false, mailbox: i.mailbox !== false, antwoorden: AP_ANTWOORDEN.some(([k]) => k === i.antwoorden) ? i.antwoorden : AP_STANDAARD.antwoorden, ...werk, ...vrij } }; }
  catch (e) { return { aan: false, sinds: null, inst: { ...AP_STANDAARD } }; }   // bij twijfel: uit
}
async function autopilootAan(soort = null) { const s = await autopilootStand(); return s.aan && (!soort || s.inst[soort] === true); }

UIT.vandaag.push('<div id="autopiloot-start"></div>');
(UIT.naVandaag ??= []).push(async () => {
  const doel = document.getElementById('autopiloot-start'); if (!doel) return;
  const weiger = () => { const p = doel.querySelector('#aptekst'); if (p) p.innerHTML = '<span style="color:var(--fout)">Alleen een beheerder van het kantoor kan de autopiloot omzetten.</span>'; };
  const teken = async (melding = '') => {
    const st = await autopilootStand(); let log = [];
    if (st.aan) { try { log = await q(sb.from('autopiloot_log').select('titel, detail, vme_id, dossier_id, aangemaakt_op').eq('kantoor_id', S.kantoor.id).order('aangemaakt_op', { ascending: false }).limit(12)); } catch (e) { log = []; } }
    if (!document.body.contains(doel)) return;
    const regel = (l) => { const d = l.detail ?? {}, wat = [d.uitkomst, d.antwoord ? `antwoord: ${d.antwoord}` : null].filter(Boolean).join(' · '); return `<li><b>${esc(l.titel)}</b> <span class="klein">${esc(dat(l.aangemaakt_op))} · ${esc(String(d.van ?? '').replace(/<.*>/, '').trim())}</span><br><span class="klein">${esc(wat)}${d.samenvatting ? ` — ${esc(d.samenvatting)}` : ''}</span>${l.dossier_id && l.vme_id ? ` <a class="klein" href="#/vme/${l.vme_id}/dossiers">dossier →</a>` : ''}</li>`; };
    doel.innerHTML = `<div class="kaart apkaart${st.aan ? ' aan' : ''}"><div class="apkop"><div><h3 style="margin:0">Autopiloot ${st.aan ? '<span class="pil ok">aan</span>' : '<span class="pil">uit</span>'}</h3>
      <p class="klein" id="aptekst" style="margin:6px 0 0">${st.aan ? `Syn werkt zelf sinds ${esc(dat(st.sinds))}. Alleen wat daarna binnenkomt wordt afgewerkt; alles wat Syn doet staat hieronder en in het logboek.` : 'Syn doet niets uit zichzelf: hij stelt voor en jij beslist. Zet de autopiloot aan om Syn zelfstandig te laten werken.'}</p></div>
      <button type="button" class="apknop" id="apknop" role="switch" aria-checked="${st.aan}" aria-label="Autopiloot ${st.aan ? 'uitzetten' : 'aanzetten'}"><i></i></button></div>
      ${st.aan ? `<div class="apsoorten">${AP_SOORTEN.map(([k, titel, uitleg]) => `<label class="apsoort"><input type="checkbox" data-apsoort="${k}"${st.inst[k] ? ' checked' : ''}> <span><b>${titel}</b><br><span class="klein">${uitleg}</span></span></label>`).join('')}</div>
        ${st.inst.mailbox ? `<fieldset class="apmail"><legend>Mails beantwoorden</legend><div class="apsoorten">${AP_ANTWOORDEN.map(([k, titel, uitleg]) => `<label class="apsoort${st.inst.antwoorden === k ? ' gekozen' : ''}"><input type="radio" name="apantwoord" value="${k}"${st.inst.antwoorden === k ? ' checked' : ''}> <span><b>${titel}</b><br><span class="klein">${uitleg}</span></span></label>`).join('')}</div>
          <p class="klein">Een antwoord is altijd alleen een ontvangstbevestiging aan de afzender van een melding of vraag, in dezelfde draad. Syn belooft geen termijn of kost.</p></fieldset>` : ''}
        ${st.inst.mailbox ? '<p><button type="button" class="stil" id="apnu">Nu de mailbox afwerken</button> <span class="klein" id="apnuuit"></span></p>' : ''}
        <fieldset class="apmail"><legend>Boeken, opdrachten en brieven</legend><p class="klein">Elk onderdeel staat uit tot je het aanvinkt. Syn kijkt om het kwartier. Mails naar leveranciers en eigenaars vertrekken meteen en vermelden dat ze automatisch verstuurd zijn.</p>
          <div class="apsoorten">${AP_WERK.map(([k, titel, uitleg]) => `<label class="apsoort${st.inst[k] ? ' gekozen' : ''}"><input type="checkbox" data-apsoort="${k}"${st.inst[k] ? ' checked' : ''}> <span><b>${titel}</b><br><span class="klein">${uitleg}</span></span></label>`).join('')}</div>
          <details${st.inst.vakantie && !st.inst.vakantie_van ? ' open' : ''}><summary class="klein" style="cursor:pointer">Vakantiedata en eigen tekst bij de brieven</summary><form id="aptekst2"><div class="rij"><div><label>Kantoor gesloten van</label><input type="date" name="vakantie_van" value="${esc(st.inst.vakantie_van)}"></div><div><label>tot en met</label><input type="date" name="vakantie_tot" value="${esc(st.inst.vakantie_tot)}"></div></div>
            <label>Extra zin bij het vakantiebericht</label><textarea name="vakantie_tekst" rows="2" maxlength="3000">${esc(st.inst.vakantie_tekst)}</textarea><label>Extra tekst bij de welkomstmail</label><textarea name="welkom_tekst" rows="2" maxlength="3000">${esc(st.inst.welkom_tekst)}</textarea><label>Extra tekst bij de kerstwens</label><textarea name="kerst_tekst" rows="2" maxlength="3000">${esc(st.inst.kerst_tekst)}</textarea>
            <p><button class="stil">Bewaren</button> <span class="klein">De vaste tekst blijft; wat je hier schrijft komt eronder.</span></p></form></details>
          ${AP_WERK.some(([k]) => st.inst[k]) ? '<p><button type="button" class="stil" id="apwerk">Nu nakijken</button> <span class="klein" id="apwerkuit"></span></p>' : ''}</fieldset>${melding ? `<p class="melding ok">${esc(melding)}</p>` : ''}
        <h4 style="margin-bottom:4px">Wat Syn zelf deed</h4>${log.length ? `<ul class="aplog">${log.map(regel).join('')}</ul>` : '<p class="klein">Nog niets. Syn kijkt elke 10 minuten naar nieuwe mails en om het kwartier naar het andere werk.</p>'}` : ''}</div>`;
    document.getElementById('apknop').onclick = async (ev) => {
      ev.currentTarget.disabled = true;
      const { error } = await sb.from('autopiloot').upsert({ kantoor_id: S.kantoor.id, aan: !st.aan, gewijzigd_op: new Date().toISOString() }, { onConflict: 'kantoor_id' });
      if (error) return weiger();
      teken();
    };
    doel.querySelectorAll('[data-apsoort]').forEach((vak) => { vak.onchange = async () => {
      const { error } = await sb.from('autopiloot').update({ instellingen: { ...st.inst, [vak.dataset.apsoort]: vak.checked }, gewijzigd_op: new Date().toISOString() }).eq('kantoor_id', S.kantoor.id);
      if (error) { vak.checked = !vak.checked; return weiger(); }
      teken();
    }; });
    doel.querySelectorAll('[name=apantwoord]').forEach((vak) => { vak.onchange = async () => {
      const { error } = await sb.from('autopiloot').update({ instellingen: { ...st.inst, antwoorden: vak.value }, gewijzigd_op: new Date().toISOString() }).eq('kantoor_id', S.kantoor.id);
      if (error) return weiger();
      teken();
    }; });
    const vrij = document.getElementById('aptekst2');
    if (vrij) vrij.onsubmit = async (ev) => {
      ev.preventDefault(); const f = ev.target;
      if (f.vakantie_van.value && f.vakantie_tot.value && f.vakantie_tot.value < f.vakantie_van.value) return teken('De laatste sluitingsdag ligt voor de eerste. Niets bewaard.');
      const { error } = await sb.from('autopiloot').update({ instellingen: { ...st.inst, vakantie_van: f.vakantie_van.value, vakantie_tot: f.vakantie_tot.value, vakantie_tekst: f.vakantie_tekst.value.trim(), welkom_tekst: f.welkom_tekst.value.trim(), kerst_tekst: f.kerst_tekst.value.trim() }, gewijzigd_op: new Date().toISOString() }).eq('kantoor_id', S.kantoor.id);
      if (error) return weiger();
      teken('Bewaard.');
    };
    const werk = document.getElementById('apwerk');
    if (werk) werk.onclick = async () => {
      const uit = document.getElementById('apwerkuit'); werk.disabled = true; uit.textContent = 'Syn kijkt na wat er te doen is…';
      try {
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch(`${SB_URL}/functions/v1/autopiloot`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ actie: 'ronde' }) });
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d?.fout ?? `De functie antwoordt niet (${r.status}).`);
        const u = Object.values(d.ronde ?? {})[0] ?? {}, deel = [];
        if (u.fout || u.storing) throw new Error(u.fout ?? u.storing);
        if (u.boeken) deel.push(`${u.boeken.geboekt ?? 0} factuur/facturen geboekt, ${u.boeken.wacht ?? 0} wachten`);
        if (u.werkopdracht) deel.push(`${u.werkopdracht.verstuurd} werkopdracht(en)`);
        if (u.offertes) deel.push(`${u.offertes.aangevraagd} offertevraag/-vragen`);
        for (const [k, naam] of [['verwelkoming', 'welkomstmail(s)'], ['vakantie', 'vakantiebericht(en)'], ['kerst', 'kerstwens(en)']]) if (u[k]) deel.push(`${u[k].verstuurd} ${naam}${u[k].nog ? `, nog ${u[k].nog} te gaan` : ''}`);
        teken(deel.length ? `Nagekeken: ${deel.join('; ')}.` : 'Nagekeken: er was niets te doen.');
      } catch (e) { werk.disabled = false; uit.innerHTML = `<span style="color:var(--fout)">${esc(e.message)}</span>`; }
    };
    const nu = document.getElementById('apnu');
    if (nu) nu.onclick = async () => {
      const uit = document.getElementById('apnuuit'); nu.disabled = true; uit.textContent = 'Syn leest de nieuwe mails…';
      try {
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch(`${SB_URL}/functions/v1/gmail`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ actie: 'autopiloot_nu' }) });
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d?.fout ?? `De functie antwoordt niet (${r.status}).`);
        teken(d.storing ? `De AI-dienst haperde: ${d.storing}` : d.nieuw ? `${d.nieuw} nieuwe mail(s) afgewerkt: ${d.dossiers} dossier(s), ${d.bijgezet} bijgezet, ${d.taken} taak/taken, ${d.concepten} concept(en), ${d.verstuurd} verstuurd${d.facturen ? `, ${d.facturen} factuur/facturen naar de facturenmap` : ''}.` : 'Geen nieuwe mails sinds de autopiloot aan staat.');
      } catch (e) { nu.disabled = false; uit.innerHTML = `<span style="color:var(--fout)">${esc(e.message)}</span>`; }
    };
  };
  teken();
  // Facturen die de mailbox-autopiloot in de facturenmap zette (map "Mailbox") worden gelezen zodra Portiek open staat:
  // lezen kost AI-tijd en gebeurt daarom hier, hoogstens vijf rondes van vijf documenten per bezoek. Daarna boekt de planner ze.
  try {
    const st = await autopilootStand();
    if (st.aan && st.inst.boeken && !S.apLeest && typeof roepKoppel === 'function') {
      const { count } = await sb.from('facturenmap').select('id', { count: 'exact', head: true }).eq('kantoor_id', S.kantoor.id).eq('map', 'Mailbox').is('soort', null);
      if (count) { S.apLeest = true; try { for (let i = 0; i < 5; i++) { const d = await roepKoppel({ kantoor_id: S.kantoor.id }); if (!d.gelezen || !d.resterend) break; } } finally { S.apLeest = false; } }
    }
  } catch (e) { /* lezen lukt nu niet: de knop bij de gedeelde facturenmap blijft werken */ }
});

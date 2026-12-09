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
const AP_STANDAARD = { radar: true, mailbox: true, antwoorden: 'concept' };
const AP_SOORTEN = [['radar', 'Gebouwradar', 'publieke gegevens ophalen en acties als taak klaarzetten'], ['mailbox', 'Mailbox afwerken', 'nieuwe mails lezen en een dossier of taak aanmaken']];
const AP_ANTWOORDEN = [['geen', 'Niet antwoorden', 'Syn schrijft geen antwoord'], ['concept', 'Concept klaarzetten', 'het antwoord staat bij Concepten in Gmail; jij verstuurt'], ['versturen', 'Autonoom antwoorden', 'Syn verstuurt de ontvangstbevestiging zelf']];
async function autopilootStand() {
  try { const rij = await q(sb.from('autopiloot').select('aan, instellingen, aan_sinds').eq('kantoor_id', S.kantoor.id).maybeSingle()); const i = rij?.instellingen ?? {}; return { aan: rij?.aan === true, sinds: rij?.aan_sinds ?? null, inst: { radar: i.radar !== false, mailbox: i.mailbox !== false, antwoorden: AP_ANTWOORDEN.some(([k]) => k === i.antwoorden) ? i.antwoorden : AP_STANDAARD.antwoorden } }; }
  catch (e) { return { aan: false, sinds: null, inst: { ...AP_STANDAARD } }; }   // bij twijfel: uit
}
async function autopilootAan(soort = null) { const s = await autopilootStand(); return s.aan && (!soort || s.inst[soort] === true); }

UIT.vandaag.push('<div id="autopiloot-start"></div>');
(UIT.naVandaag ??= []).push(async () => {
  const doel = document.getElementById('autopiloot-start'); if (!doel) return;
  const weiger = () => { const p = doel.querySelector('#aptekst'); if (p) p.innerHTML = '<span style="color:var(--fout)">Alleen een beheerder van het kantoor kan de autopiloot omzetten.</span>'; };
  const teken = async (melding = '') => {
    const st = await autopilootStand(); let log = [];
    if (st.aan) { try { log = await q(sb.from('autopiloot_log').select('titel, detail, vme_id, dossier_id, aangemaakt_op').eq('kantoor_id', S.kantoor.id).order('aangemaakt_op', { ascending: false }).limit(8)); } catch (e) { log = []; } }
    if (!document.body.contains(doel)) return;
    const regel = (l) => { const d = l.detail ?? {}, wat = [d.uitkomst, d.antwoord ? `antwoord: ${d.antwoord}` : null].filter(Boolean).join(' · '); return `<li><b>${esc(l.titel)}</b> <span class="klein">${esc(dat(l.aangemaakt_op))} · ${esc(String(d.van ?? '').replace(/<.*>/, '').trim())}</span><br><span class="klein">${esc(wat)}${d.samenvatting ? ` — ${esc(d.samenvatting)}` : ''}</span>${l.dossier_id && l.vme_id ? ` <a class="klein" href="#/vme/${l.vme_id}/dossiers">dossier →</a>` : ''}</li>`; };
    doel.innerHTML = `<div class="kaart apkaart${st.aan ? ' aan' : ''}"><div class="apkop"><div><h3 style="margin:0">Autopiloot ${st.aan ? '<span class="pil ok">aan</span>' : '<span class="pil">uit</span>'}</h3>
      <p class="klein" id="aptekst" style="margin:6px 0 0">${st.aan ? `Syn werkt zelf sinds ${esc(dat(st.sinds))}. Alleen wat daarna binnenkomt wordt afgewerkt; alles wat Syn doet staat hieronder en in het logboek.` : 'Syn doet niets uit zichzelf: hij stelt voor en jij beslist. Zet de autopiloot aan om Syn zelfstandig te laten werken.'}</p></div>
      <button type="button" class="apknop" id="apknop" role="switch" aria-checked="${st.aan}" aria-label="Autopiloot ${st.aan ? 'uitzetten' : 'aanzetten'}"><i></i></button></div>
      ${st.aan ? `<div class="apsoorten">${AP_SOORTEN.map(([k, titel, uitleg]) => `<label class="apsoort"><input type="checkbox" data-apsoort="${k}"${st.inst[k] ? ' checked' : ''}> <span><b>${titel}</b><br><span class="klein">${uitleg}</span></span></label>`).join('')}</div>
        ${st.inst.mailbox ? `<fieldset class="apmail"><legend>Mails beantwoorden</legend><div class="apsoorten">${AP_ANTWOORDEN.map(([k, titel, uitleg]) => `<label class="apsoort${st.inst.antwoorden === k ? ' gekozen' : ''}"><input type="radio" name="apantwoord" value="${k}"${st.inst.antwoorden === k ? ' checked' : ''}> <span><b>${titel}</b><br><span class="klein">${uitleg}</span></span></label>`).join('')}</div>
          <p class="klein">Een antwoord is altijd alleen een ontvangstbevestiging aan de afzender van een melding of vraag, in dezelfde draad. Syn belooft geen termijn of kost.</p></fieldset>` : ''}
        ${st.inst.mailbox ? '<p><button type="button" class="stil" id="apnu">Nu de mailbox afwerken</button> <span class="klein" id="apnuuit"></span></p>' : ''}${melding ? `<p class="melding ok">${esc(melding)}</p>` : ''}
        <h4 style="margin-bottom:4px">Wat Syn zelf deed</h4>${log.length ? `<ul class="aplog">${log.map(regel).join('')}</ul>` : '<p class="klein">Nog niets. Syn kijkt elke 10 minuten naar nieuwe mails.</p>'}` : ''}</div>`;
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
    const nu = document.getElementById('apnu');
    if (nu) nu.onclick = async () => {
      const uit = document.getElementById('apnuuit'); nu.disabled = true; uit.textContent = 'Syn leest de nieuwe mails…';
      try {
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch(`${SB_URL}/functions/v1/gmail`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ actie: 'autopiloot_nu' }) });
        const d = await r.json().catch(() => ({})); if (!r.ok) throw new Error(d?.fout ?? `De functie antwoordt niet (${r.status}).`);
        teken(d.storing ? `De AI-dienst haperde: ${d.storing}` : d.nieuw ? `${d.nieuw} nieuwe mail(s) afgewerkt: ${d.dossiers} dossier(s), ${d.bijgezet} bijgezet, ${d.taken} taak/taken, ${d.concepten} concept(en), ${d.verstuurd} verstuurd.` : 'Geen nieuwe mails sinds de autopiloot aan staat.');
      } catch (e) { nu.disabled = false; uit.innerHTML = `<span style="color:var(--fout)">${esc(e.message)}</span>`; }
    };
  };
  teken();
});

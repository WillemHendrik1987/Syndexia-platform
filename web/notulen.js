// =============================================================================
// Portiek - notulen uit wat op de vergadering gezegd is.
//
// Twee manieren om aan de tekst te komen:
//   - meeluisteren: de browser schrijft uit wat hij via de microfoon hoort (spraakherkenning van de browser zelf);
//   - plakken: de uitgeschreven tekst van een opname (Teams, Zoom, een dicteerapp) in het vak plakken.
// Daarna maakt de AI (functie "werkhulp") per agendapunt een ontwerp: kort verslag, besluit en stemming ALLEEN als ze
// duidelijk uitgesproken zijn, en de actiepunten. De syndicus leest na, verbetert, en bewaart per punt in het vak
// "besluit" van de vergadering; actiepunten kunnen taken worden. De uitgeschreven tekst zelf wordt nergens bewaard.
// Een geluidsbestand opladen kan niet: Portiek heeft geen dienst die audio uitschrijft.
// =============================================================================
const NT_SPRAAK = window.SpeechRecognition || window.webkitSpeechRecognition || null;
const ntBesluit = (p) => [p.verslag, p.besluit ? `Besluit: ${p.besluit}` : null, p.stemming ? `Stemming: ${p.stemming}` : null].filter(Boolean).join('\n').slice(0, 4000);

UIT.tabs.push(['notulen', 'Notulen']);
UIT.fn.notulen = () => '<div id="tabinhoud"><p class="leeg">Laden…</p></div>';
UIT.bind.notulen = async () => {
  const doel = document.getElementById('tabinhoud'), v = S.vme, st = ((S.notulen ??= {})[v.id] ??= { vergadering: '', tekst: '', uit: null, luistert: false }); let lijst;
  try { lijst = await q(sb.from('vergadering').select('id, datum, soort, status').eq('vme_id', v.id).order('datum', { ascending: false }).limit(50)); } catch (e) { doel.innerHTML = `<div class="melding fout">${esc(e.message)}</div>`; return; }
  if (!st.vergadering || !lijst.some((x) => x.id === st.vergadering)) st.vergadering = lijst[0]?.id ?? '';
  const stop = () => { st.luistert = false; try { st.oor?.stop(); } catch (e) { /* stond al stil */ } st.oor = null; };
  const teken = async (melding = '') => {
    if (!document.body.contains(doel)) { stop(); return; }
    let punten = [];
    if (st.vergadering) { try { punten = await q(sb.from('agendapunt').select('id, volgnummer, titel, besluit').eq('vergadering_id', st.vergadering).order('volgnummer')); } catch (e) { melding += `<div class="melding fout">${esc(e.message)}</div>`; } }
    if (!document.body.contains(doel)) { stop(); return; }
    doel.innerHTML = `${melding}<div class="kaart"><h3 style="margin-top:0">Notulen maken</h3>
      ${lijst.length ? `<p class="klein">Laat Portiek meeluisteren of plak de uitgeschreven tekst van een opname. De AI maakt per agendapunt een ontwerp; jij leest na en bewaart. Besluiten en stemuitslagen neemt ze alleen over als ze duidelijk uitgesproken zijn: kijk ze na tegen de aanwezigheidslijst en de stemming.</p>
        <div class="rij"><div style="flex:1 1 240px"><label>Vergadering</label><select id="ntverg">${lijst.map((x) => `<option value="${esc(x.id)}"${x.id === st.vergadering ? ' selected' : ''}>${esc(dat(x.datum))} · ${esc(x.soort)} · ${esc(x.status)}</option>`).join('')}</select></div></div>
        <p class="klein">${punten.length ? `Agenda: ${punten.map((p) => `${p.volgnummer}. ${esc(p.titel)}`).join(' · ')}` : '<span style="color:var(--fout)">Deze vergadering heeft nog geen agendapunten. Zet eerst de agenda in het tabblad Vergaderingen.</span>'}</p>
        <label>Wat er gezegd is</label><textarea id="nttekst" rows="9" maxlength="60000" placeholder="Plak hier de uitgeschreven tekst, of klik op Luister mee.">${esc(st.tekst)}</textarea>
        <p>${NT_SPRAAK ? `<button type="button" class="stil" id="ntluister">${st.luistert ? '■ Stop met luisteren' : '● Luister mee'}</button> ` : ''}<button id="ntmaak"${punten.length ? '' : ' disabled'}>Maak notulen</button> <span class="klein" id="ntstand">${st.luistert ? 'Portiek luistert. Spreek duidelijk en dicht bij de microfoon.' : ''}</span></p>
        <p class="klein">${NT_SPRAAK ? 'Meeluisteren gebruikt de spraakherkenning van je browser: het geluid gaat daarvoor naar de dienst van de browsermaker (bij Chrome is dat Google). Zeg de aanwezigen vooraf dat de vergadering uitgeschreven wordt. Wil je dat niet, plak dan zelf de tekst.' : 'Deze browser kan niet meeluisteren (probeer Chrome of Edge). Plakken werkt overal.'} Een geluidsbestand opladen kan niet. De tekst wordt niet bewaard in Portiek.</p>`
      : '<p class="leeg">Dit gebouw heeft nog geen vergadering. Maak ze eerst aan in het tabblad Vergaderingen.</p>'}</div>
      ${st.uit ? `<div class="kaart"><h3 style="margin-top:0">Ontwerp <span class="pil">opgesteld met AI, na te kijken</span></h3><form id="ntbewaar">
        ${st.uit.punten.map((p, n) => { const al = punten.find((x) => x.id === p.agendapunt_id)?.besluit; return `<div class="knregel"><div class="knkop"><b>${p.volgnummer}. ${esc(p.titel)}</b><span class="pil ${p.besproken ? 'ok' : ''}">${p.besproken ? 'besproken' : 'niet aan bod gekomen'}</span></div>
          ${p.besproken ? `<textarea name="t${n}" rows="4" maxlength="4000">${esc(ntBesluit(p))}</textarea><label class="apsoort"><input type="checkbox" name="b${n}"${al ? '' : ' checked'}> <span>Bewaren bij dit agendapunt${al ? `<br><span class="klein" style="color:var(--fout)">Er staat al een besluit: “${esc(String(al).slice(0, 140))}”. Aanvinken overschrijft het.</span>` : ''}</span></label>
            ${p.actiepunten.map((a, m) => `<label class="apsoort"><input type="checkbox" name="a${n}_${m}" checked> <span>Taak: <b>${esc(a.wat)}</b>${a.wie ? ` · ${esc(a.wie)}` : ''}${a.tegen ? ` · tegen ${esc(dat(a.tegen))}` : ''}</span></label>`).join('')}` : ''}</div>`; }).join('')}
        ${st.uit.varia ? `<div class="knregel"><b>Buiten de agenda</b><p>${esc(st.uit.varia)}</p></div>` : ''}${st.uit.onduidelijk.length ? `<div class="knregel"><b>Onduidelijk in de tekst, na te vragen</b><ul>${st.uit.onduidelijk.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        <p><button>Bewaar wat aangevinkt is</button></p></form></div>` : ''}`;
    if (!lijst.length) return;
    const vak = document.getElementById('nttekst'); vak.oninput = () => { st.tekst = vak.value; };
    document.getElementById('ntverg').onchange = (ev) => { st.vergadering = ev.target.value; st.uit = null; teken(); };
    const luister = document.getElementById('ntluister');
    if (luister) luister.onclick = () => {
      if (st.luistert) { stop(); return teken(); }
      const oor = new NT_SPRAAK(); oor.lang = 'nl-BE'; oor.continuous = true; oor.interimResults = false; st.oor = oor; st.luistert = true;
      oor.onresult = (ev) => { for (let i = ev.resultIndex; i < ev.results.length; i++) if (ev.results[i].isFinal) st.tekst = `${st.tekst}${st.tekst && !/\s$/.test(st.tekst) ? ' ' : ''}${ev.results[i][0].transcript.trim()}`.slice(0, 60000); const vak2 = document.getElementById('nttekst'); if (vak2) { vak2.value = st.tekst; vak2.scrollTop = vak2.scrollHeight; } };
      oor.onerror = (ev) => { if (ev.error === 'no-speech' || ev.error === 'aborted') return; stop(); teken(`<div class="melding fout">Meeluisteren lukt niet (${esc(ev.error === 'not-allowed' ? 'de microfoon is niet toegelaten voor deze pagina' : ev.error)}).</div>`); };
      oor.onend = () => { if (st.luistert && st.oor === oor) { try { oor.start(); } catch (e) { stop(); teken(); } } };   // de browser stopt na een stilte: opnieuw starten zolang de knop aan staat
      try { oor.start(); } catch (e) { stop(); } teken();
    };
    document.getElementById('ntmaak').onclick = async (ev) => {
      stop(); ev.currentTarget.disabled = true; document.getElementById('ntstand').textContent = 'De AI schrijft het ontwerp. Dit duurt tot een minuut.';
      try {
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch(`${SB_URL}/functions/v1/werkhulp`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ actie: 'notulen', vergadering_id: st.vergadering, transcript: st.tekst }) });
        const d = await r.json().catch(() => ({})); if (!r.ok || !d.notulen) throw new Error(d?.fout ?? `De functie antwoordt niet (${r.status}).`);
        st.uit = d.notulen; teken();
      } catch (e) { teken(`<div class="melding fout">${esc(e.message)}</div>`); }
    };
    const bewaar = document.getElementById('ntbewaar');
    if (bewaar) bewaar.onsubmit = async (ev) => {
      ev.preventDefault(); let besluiten = 0, taken = 0; const fouten = [];
      for (const [n, p] of st.uit.punten.entries()) {
        if (!p.besproken) continue;
        if (bewaar[`b${n}`]?.checked && bewaar[`t${n}`].value.trim()) { try { await q(sb.from('agendapunt').update({ besluit: bewaar[`t${n}`].value.trim() }).eq('id', p.agendapunt_id)); besluiten += 1; } catch (e) { fouten.push(`${p.volgnummer}: ${e.message}`); } }
        for (const [m, a] of p.actiepunten.entries()) if (bewaar[`a${n}_${m}`]?.checked) { try { await q(sb.from('taak').insert({ kantoor_id: S.kantoor.id, vme_id: v.id, titel: a.wat.slice(0, 120), omschrijving: `Actiepunt uit de vergadering, agendapunt ${p.volgnummer} (${p.titel}).${a.wie ? ` Door: ${a.wie}.` : ''}`, vervaldatum: a.tegen ?? null })); taken += 1; } catch (e) { fouten.push(`taak "${a.wat}": ${e.message}`); } }
      }
      if (!fouten.length) st.uit = null;
      teken(`<div class="melding ${fouten.length ? 'fout' : 'ok'}">${besluiten} agendapunt(en) bijgewerkt en ${taken} taak/taken aangemaakt.${fouten.length ? ` Niet gelukt: ${esc(fouten.join('; '))}` : ''}</div>`);
    };
  };
  await teken();
};

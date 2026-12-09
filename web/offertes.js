// =============================================================================
// Portiek - offertes vergelijken.
//
// Kies twee tot vijf offertes uit de documenten van het gebouw. De AI (functie "offertes") leest ze en zet per offerte
// dezelfde vakken naast elkaar: prijs zonder en met btw, wat inbegrepen is en wat niet, termijn, garantie, betaling.
// Ze spreekt geen voorkeur uit: de keuze is aan de raad van mede-eigendom of de algemene vergadering. Wat niet in een
// offerte staat blijft "niet vermeld". De tabel kan je afdrukken of als notitie bij een dossier zetten.
// =============================================================================
const OF_LEEG = '<span class="klein">niet vermeld</span>';
const ofGeld = (b) => (b == null ? OF_LEEG : `${esc(eur(b))} euro`);
function ofNotitie(v) {   // dezelfde tekst als alsTekst in de functie, hier voor de notitie bij een dossier
  const g = (b) => (b == null ? 'niet vermeld' : `${eur(b)} euro`);
  return `Offertevergelijking (opgesteld met AI, na te kijken; geen aanbeveling)\n${v.offertes.map((o, n) => `${n + 1}. ${o.leverancier ?? o.bestand}${o.is_offerte ? '' : ' (geen offerte herkend)'}\n   zonder btw: ${g(o.prijs_excl)} · met btw: ${g(o.prijs_incl)}${o.uitvoeringstermijn ? `\n   termijn: ${o.uitvoeringstermijn}` : ''}${o.garantie ? `\n   garantie: ${o.garantie}` : ''}${o.niet_inbegrepen.length ? `\n   niet inbegrepen: ${o.niet_inbegrepen.join('; ')}` : ''}`).join('\n')}${v.verschillen.length ? `\nVerschillen:\n- ${v.verschillen.join('\n- ')}` : ''}${v.vragen.length ? `\nNog na te vragen:\n- ${v.vragen.join('\n- ')}` : ''}`.slice(0, 1990);
}
function ofTabel(v) {
  const rij = (kop, f) => `<tr><th>${kop}</th>${v.offertes.map((o) => `<td>${f(o)}</td>`).join('')}</tr>`, ul = (l) => (l.length ? `<ul>${l.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : OF_LEEG), t = (x) => (x ? esc(x) : OF_LEEG);
  return `<div class="oftabel"><table><thead><tr><th></th>${v.offertes.map((o) => `<th>${esc(o.leverancier ?? o.bestand)}${o.is_offerte ? '' : '<br><span class="pil warn">geen offerte herkend</span>'}<br><span class="klein">${esc(o.bestand)}</span></th>`).join('')}</tr></thead><tbody>
    ${rij('Zonder btw', (o) => `<b>${ofGeld(o.prijs_excl)}</b>`)}${rij('Btw', (o) => (o.btw_percent == null ? OF_LEEG : `${esc(String(o.btw_percent))}%`))}${rij('Met btw', (o) => `<b>${ofGeld(o.prijs_incl)}</b>`)}
    ${rij('Datum', (o) => (o.datum ? esc(dat(o.datum)) : OF_LEEG))}${rij('Geldig tot', (o) => (o.geldig_tot ? esc(dat(o.geldig_tot)) : OF_LEEG))}${rij('Inbegrepen', (o) => ul(o.inbegrepen))}${rij('Niet inbegrepen', (o) => ul(o.niet_inbegrepen))}
    ${rij('Termijn', (o) => t(o.uitvoeringstermijn))}${rij('Garantie', (o) => t(o.garantie))}${rij('Betaling', (o) => t(o.betaling))}${rij('Opmerking', (o) => t(o.opmerking))}</tbody></table></div>
    ${v.verschillen.length ? `<h4>Verschillen</h4><ul>${v.verschillen.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}${v.vragen.length ? `<h4>Nog na te vragen</h4><ul>${v.vragen.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}`;
}

UIT.tabs.push(['offertes', 'Offertes']);
UIT.fn.offertes = () => '<div id="tabinhoud"><p class="leeg">Laden…</p></div>';
UIT.bind.offertes = async () => {
  const doel = document.getElementById('tabinhoud'), st = ((S.offertes ??= {})[S.vme.id] ??= { gekozen: [], zoek: 'offerte', uit: null, dossier: '', context: '' }); let docs, dossiers;
  try { [docs, dossiers] = await Promise.all([q(sb.from('document').select('id, map, naam, grootte, aangemaakt_op').eq('vme_id', S.vme.id).order('aangemaakt_op', { ascending: false }).limit(1000)), q(sb.from('dossier').select('id, nummer, titel').eq('vme_id', S.vme.id).neq('status', 'afgesloten').order('nummer', { ascending: false }).limit(200))]); }
  catch (e) { doel.innerHTML = `<div class="melding fout">${esc(e.message)}</div>`; return; }
  const leesbaar = docs.filter((d) => /\.(pdf|jpe?g|png|webp)$/i.test(d.naam));
  const teken = (melding = '') => {
    if (!document.body.contains(doel)) return;   // het tabblad is intussen verlaten
    const z = st.zoek.trim().toLowerCase(), lijst = leesbaar.filter((d) => st.gekozen.includes(d.id) || !z || `${d.map} ${d.naam}`.toLowerCase().includes(z)).slice(0, 60);
    doel.innerHTML = `<div class="kaart"><h3 style="margin-top:0">Offertes vergelijken</h3>
      <p class="klein">Vink twee tot vijf offertes aan uit de documenten van dit gebouw. De AI zet ze naast elkaar; ze kiest niet en raadt niets aan. Kijk de bedragen na in de offerte zelf voor je de tabel doorgeeft.</p>
      <div class="rij"><div style="flex:2 1 200px"><label>Zoek in de documenten</label><input id="ofzoek" value="${esc(st.zoek)}" placeholder="bv. offerte, dak, lift"></div><div style="flex:3 1 240px"><label>Waarover gaat het? (helpt de AI)</label><input id="ofcontext" maxlength="500" value="${esc(st.context)}" placeholder="bv. vernieuwen dakbedekking plat dak"></div></div>
      ${lijst.length ? `<div class="oflijst">${lijst.map((d) => `<label class="apsoort"><input type="checkbox" data-ofdoc="${esc(d.id)}"${st.gekozen.includes(d.id) ? ' checked' : ''}> <span><b>${esc(d.naam)}</b><br><span class="klein">${esc(d.map ?? '')} · ${esc(dat(d.aangemaakt_op))}</span></span></label>`).join('')}</div>` : `<p class="leeg">${leesbaar.length ? 'Geen document met dit zoekwoord. Maak het zoekvak leeg om alles te zien.' : 'Dit gebouw heeft nog geen pdf of foto bij de documenten. Laad de offertes eerst op in het tabblad Documenten.'}</p>`}
      <p><button id="ofstart"${st.gekozen.length < 2 || st.gekozen.length > 5 ? ' disabled' : ''}>Vergelijk ${st.gekozen.length} offerte(s)</button> <span class="klein" id="ofstand">${st.gekozen.length > 5 ? 'Hoogstens vijf.' : ''}</span></p>${melding}</div>
      ${st.uit ? `<div class="kaart" id="ofuit"><h3 style="margin-top:0">Vergelijking <span class="pil">opgesteld met AI, na te kijken</span></h3>${ofTabel(st.uit)}
        <div class="rij geen-druk" style="align-items:end"><div style="flex:2 1 220px"><label>Bij dossier</label><select id="ofdossier"><option value="">kies een dossier</option>${dossiers.map((d) => `<option value="${esc(d.id)}"${st.dossier === d.id ? ' selected' : ''}>#${d.nummer} ${esc(d.titel)}</option>`).join('')}</select></div><div style="flex:1 1 200px"><button class="stil" id="ofbewaar">Zet als notitie bij het dossier</button> <button class="stil" id="ofdruk">Afdrukken</button></div></div></div>` : ''}`;
    document.getElementById('ofzoek').oninput = (ev) => { st.zoek = ev.target.value; clearTimeout(st.t); st.t = setTimeout(() => { teken(); const z2 = document.getElementById('ofzoek'); z2.focus(); z2.setSelectionRange(z2.value.length, z2.value.length); }, 250); };
    document.getElementById('ofcontext').oninput = (ev) => { st.context = ev.target.value; };
    doel.querySelectorAll('[data-ofdoc]').forEach((vak) => { vak.onchange = () => { st.gekozen = vak.checked ? [...st.gekozen, vak.dataset.ofdoc] : st.gekozen.filter((x) => x !== vak.dataset.ofdoc); teken(); }; });
    document.getElementById('ofstart').onclick = async (ev) => {
      ev.currentTarget.disabled = true; document.getElementById('ofstand').textContent = 'De AI leest de offertes. Dit duurt tot een minuut.';
      try {
        const { data: { session } } = await sb.auth.getSession();
        const r = await fetch(`${SB_URL}/functions/v1/offertes`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ vme_id: S.vme.id, document_ids: st.gekozen, context: st.context }) });
        const d = await r.json().catch(() => ({})); if (!r.ok || !d.vergelijking) throw new Error(d?.fout ?? `De functie antwoordt niet (${r.status}).`);
        st.uit = d.vergelijking; teken();
      } catch (e) { teken(`<div class="melding fout">${esc(e.message)}</div>`); }
    };
    const bewaar = document.getElementById('ofbewaar');
    if (bewaar) {
      document.getElementById('ofdossier').onchange = (ev) => { st.dossier = ev.target.value; };
      bewaar.onclick = async () => { if (!st.dossier) return teken('<div class="melding fout">Kies eerst een dossier.</div>');
        try { await q(sb.from('dossier_notitie').insert({ kantoor_id: S.kantoor.id, dossier_id: st.dossier, tekst: ofNotitie(st.uit) })); teken('<div class="melding ok">De vergelijking staat als notitie bij het dossier.</div>'); } catch (e) { teken(`<div class="melding fout">${esc(e.message)}</div>`); } };
      document.getElementById('ofdruk').onclick = () => { document.body.classList.add('ofdruk'); window.print(); setTimeout(() => document.body.classList.remove('ofdruk'), 500); };
    }
  };
  teken();
};

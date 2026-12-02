// =============================================================================
// Rondgang in het gebouw.
//
// De syndicus loopt door het gebouw en neemt foto's met zijn gsm, eventueel met een korte notitie.
// Eén klik op "Rondgang verwerken" en het platform:
//   1. verkleint de foto's (een gsm-foto is 3 tot 8 MB; de AI heeft genoeg aan 1400 pixels),
//   2. laat Syn ze bekijken (serverfunctie "rondgang": die leest en stelt voor, ze maakt niets aan),
//   3. maakt per vastgesteld probleem meteen een dossier met de foto's, actiepunten als taken en
//      het voorstel als notitie. Gaat een bevinding over een dossier dat al openstaat, dan komt
//      ze daar als notitie bij in plaats van een dubbel dossier te maken.
// Er gaat niets het gebouw uit: geen mail en geen werkopdracht. Die stuur je zelf vanuit het dossier.
// =============================================================================
const RG_MAX = 10, RG_RAND = 1400;

// Verkleint een foto tot hoogstens RG_RAND pixels aan de langste zijde en maakt er een jpg van.
async function rgVerklein(bestand) {
  const beeld = await createImageBitmap(bestand, { imageOrientation: 'from-image' }).catch(() => createImageBitmap(bestand));
  const f = Math.min(1, RG_RAND / Math.max(beeld.width, beeld.height)), doek = document.createElement('canvas');
  doek.width = Math.round(beeld.width * f); doek.height = Math.round(beeld.height * f);
  doek.getContext('2d').drawImage(beeld, 0, 0, doek.width, doek.height); beeld.close?.();
  const blob = await new Promise((klaar) => doek.toBlob(klaar, 'image/jpeg', 0.8));
  if (!blob) throw new Error('De foto kon niet verwerkt worden.');
  return blob;
}
const rgBase64 = (blob) => new Promise((klaar, mis) => { const l = new FileReader(); l.onload = () => klaar(String(l.result).split(',')[1]); l.onerror = () => mis(new Error('De foto kon niet gelezen worden.')); l.readAsDataURL(blob); });

UIT.tabs.push(['rondgang', 'Rondgang']);
UIT.fn.rondgang = () => '<div id="tabinhoud"></div>';
UIT.bind.rondgang = () => {
  const v = S.vme, doel = document.getElementById('tabinhoud');
  if (S.rondgang?.vme !== v.id) { (S.rondgang?.fotos ?? []).forEach((f) => URL.revokeObjectURL(f.url)); S.rondgang = { vme: v.id, fotos: [], notitie: '', bezig: null, klaar: null }; }
  const st = S.rondgang;
  const teken = () => {
    if (st.klaar) return tekenKlaar();
    doel.innerHTML = `<div class="kaart rg"><h3 style="margin-top:0">Rondgang in ${esc(v.naam)}</h3>
      <p class="klein">Neem een foto van alles wat opvolging vraagt. Syn bekijkt de foto's en maakt er meteen dossiers van, met actiepunten en een voorstel van aanpak. Er wordt niets verstuurd.</p>
      <div class="rgknoppen"><button type="button" id="rgneem" ${st.bezig || st.fotos.length >= RG_MAX ? 'disabled' : ''}>Foto nemen</button> <button type="button" class="stil" id="rgkies" ${st.bezig || st.fotos.length >= RG_MAX ? 'disabled' : ''}>Foto's kiezen</button></div>
      <input type="file" id="rgcamera" accept="image/*" capture="environment" hidden><input type="file" id="rgbestand" accept="image/*" multiple hidden>
      ${st.fotos.length ? `<ul class="rgfotos">${st.fotos.map((f, n) => `<li><img src="${f.url}" alt="Foto ${n + 1}"><div><b>Foto ${n + 1}</b><input data-rgn="${n}" value="${esc(f.notitie)}" placeholder="Notitie (mag leeg), bv. kelder, lek aan plafond" maxlength="400" ${st.bezig ? 'disabled' : ''}>
          ${st.bezig ? '' : `<button type="button" class="stil tmweg" data-rgweg="${n}">Weg</button>`}</div></li>`).join('')}</ul>
        <label>Algemene notitie (mag leeg)</label><textarea id="rgnotitie" rows="2" maxlength="1000" placeholder="bv. rondgang met de voorzitter van de raad" ${st.bezig ? 'disabled' : ''}>${esc(st.notitie)}</textarea>
        ${st.fotos.length >= RG_MAX ? `<p class="klein">Dit zijn de ${RG_MAX} foto's die in één keer verwerkt kunnen worden. Verwerk ze en ga daarna verder.</p>` : ''}
        ${st.bezig ? `<div class="melding" id="rgbezig"><span class="draai"></span> ${esc(st.bezig)}</div>` : `<p><button type="button" id="rgverwerk">Rondgang verwerken (${st.fotos.length} foto${st.fotos.length === 1 ? '' : '\'s'})</button></p>`}`
      : '<p class="leeg">Nog geen foto\'s. De foto\'s blijven op dit toestel tot je ze verwerkt: laat deze pagina open tijdens je rondgang.</p>'}</div>`;
    const erbij = async (bestanden) => {
      for (const b of [...bestanden]) {
        if (st.fotos.length >= RG_MAX) { S.bericht = { soort: 'fout', tekst: `Hoogstens ${RG_MAX} foto's per keer. Verwerk deze eerst.` }; break; }
        try { const blob = await rgVerklein(b); st.fotos.push({ blob, url: URL.createObjectURL(blob), notitie: '' }); }
        catch (e) { S.bericht = { soort: 'fout', tekst: `${b.name}: dit bestand is geen foto die gelezen kan worden.` }; }
      }
      if (S.bericht) return schermVme();
      teken();
    };
    const camera = document.getElementById('rgcamera'), bestand = document.getElementById('rgbestand');
    document.getElementById('rgneem').onclick = () => { camera.value = ''; camera.click(); };
    document.getElementById('rgkies').onclick = () => { bestand.value = ''; bestand.click(); };
    camera.onchange = () => erbij(camera.files); bestand.onchange = () => erbij(bestand.files);
    doel.querySelectorAll('[data-rgn]').forEach((i) => { i.oninput = () => { st.fotos[Number(i.dataset.rgn)].notitie = i.value; }; });
    doel.querySelectorAll('[data-rgweg]').forEach((b) => { b.onclick = () => { const [weg] = st.fotos.splice(Number(b.dataset.rgweg), 1); URL.revokeObjectURL(weg.url); teken(); }; });
    const nt = document.getElementById('rgnotitie'); if (nt) nt.oninput = () => { st.notitie = nt.value; };
    const knop = document.getElementById('rgverwerk'); if (knop) knop.onclick = verwerk;
  };
  const stap = (tekst) => { st.bezig = tekst; const b = document.getElementById('rgbezig'); if (b) b.lastChild.textContent = ` ${tekst}`; else teken(); };

  async function verwerk() {
    const vandaag = new Date().toLocaleDateString('nl-BE'), n = st.fotos.length;
    try {
      stap(`Syn bekijkt ${n} foto${n === 1 ? '' : '\'s'}…`);
      const fotos = []; for (const f of st.fotos) fotos.push({ media: 'image/jpeg', base64: await rgBase64(f.blob), notitie: f.notitie.trim() });
      const { data: { session } } = await sb.auth.getSession();
      const r = await fetch(`${SB_URL}/functions/v1/rondgang`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ vme_id: v.id, fotos, notitie: st.notitie.trim() }) });
      const antw = await r.json().catch(() => ({}));
      if (!r.ok || !antw.verslag) throw new Error(antw.fout ?? 'De foto\'s konden niet bekeken worden.');
      const verslag = antw.verslag, gemaakt = [], waarbij = new Map();   // waarbij: fotonummer → dossier

      // 1. per bevinding een dossier (of een notitie bij het dossier dat al openstaat), de taken en het voorstel
      for (const [i, b] of verslag.bevindingen.entries()) {
        stap(`Dossier ${i + 1} van ${verslag.bevindingen.length} aanmaken…`);
        let dossier = null, nieuw = false;
        if (b.bestaand_dossier) [dossier] = await q(sb.from('dossier').select('id, nummer, titel').eq('vme_id', v.id).eq('nummer', b.bestaand_dossier).neq('status', 'afgesloten'));
        if (!dossier) { nieuw = true;
          dossier = await q(sb.from('dossier').insert({ kantoor_id: S.kantoor.id, vme_id: v.id, titel: b.titel, soort: b.soort, bron: 'rondgang', categorie: b.categorie, dringend: b.dringend, leverancier_id: b.leverancier_id,
            omschrijving: `${b.plaats ? `${b.plaats}: ` : ''}${b.vaststelling}` }).select('id, nummer, titel').single()); }
        const regels = [nieuw ? `Vastgesteld tijdens de rondgang van ${vandaag}.` : `Opnieuw vastgesteld tijdens de rondgang van ${vandaag}: ${b.plaats ? `${b.plaats}: ` : ''}${b.vaststelling}`,
          b.voorstel ? `Voorstel van Syn op basis van de foto's: ${b.voorstel}` : null,
          b.leverancier ? `Vaste hersteller voor ${b.categorie}: ${b.leverancier}. Er is nog niets naar hem verstuurd.` : null].filter(Boolean);
        await q(sb.from('dossier_notitie').insert({ kantoor_id: S.kantoor.id, dossier_id: dossier.id, tekst: regels.join('\n') }));
        if (b.actiepunten.length) await q(sb.from('taak').insert(b.actiepunten.map((a) => ({ kantoor_id: S.kantoor.id, vme_id: v.id, dossier_id: dossier.id, titel: a.titel, vervaldatum: a.tegen }))));
        b.fotos.forEach((nr) => { if (!waarbij.has(nr)) waarbij.set(nr, dossier.id); });
        gemaakt.push({ ...b, dossier, nieuw });
      }

      // 2. alle foto's bewaren bij de documenten van het gebouw; wie bij een bevinding hoort hangt aan dat dossier
      let mislukt = 0;
      for (const [i, f] of st.fotos.entries()) {
        stap(`Foto ${i + 1} van ${n} bewaren…`);
        const pad = `${S.kantoor.id}/${v.id}/${crypto.randomUUID()}.jpg`;
        const { error } = await sb.storage.from('documenten').upload(pad, f.blob, { contentType: 'image/jpeg', upsert: false });
        if (error) { mislukt += 1; continue; }
        try { await q(sb.from('document').insert({ kantoor_id: S.kantoor.id, vme_id: v.id, map: '4. TECHNISCH BEHEER', naam: `Rondgang ${new Date().toISOString().slice(0, 10)} - foto ${i + 1}.jpg`, pad, grootte: f.blob.size, soort: 'image/jpeg', dossier_id: waarbij.get(i + 1) ?? null })); }
        catch (e) { mislukt += 1; await sb.storage.from('documenten').remove([pad]); }
      }
      st.klaar = { verslag, gemaakt, mislukt, urls: st.fotos.map((f) => f.url) }; st.fotos = []; st.notitie = ''; st.bezig = null;
      teken();
    } catch (e) { st.bezig = null; fout(e); schermVme(); }
  }

  function tekenKlaar() {
    const { verslag, gemaakt, mislukt, urls } = st.klaar, nieuw = gemaakt.filter((g) => g.nieuw).length, taken = gemaakt.reduce((t, g) => t + g.actiepunten.length, 0);
    doel.innerHTML = `<div class="kaart rg"><h3 style="margin-top:0">Rondgang verwerkt</h3>
      <div class="melding ok">${gemaakt.length ? `${nieuw} nieuw${nieuw === 1 ? '' : 'e'} dossier${nieuw === 1 ? '' : 's'}${gemaakt.length > nieuw ? `, ${gemaakt.length - nieuw} aangevuld` : ''} en ${taken} ${taken === 1 ? 'taak' : 'taken'} aangemaakt.` : 'Syn zag op deze foto\'s niets dat opvolging vraagt. Er is geen dossier aangemaakt.'} De foto's staan bij Documenten.</div>
      ${mislukt ? `<div class="melding fout">${mislukt} foto('s) konden niet bewaard worden. De dossiers zijn wel aangemaakt.</div>` : ''}
      ${verslag.algemeen ? `<p>${esc(verslag.algemeen)}</p>` : ''}
      ${gemaakt.map((g) => `<div class="rgbev"><div class="rgbeeld">${g.fotos.map((nr) => `<img src="${urls[nr - 1]}" alt="Foto ${nr}">`).join('')}</div>
        <div><p><b>${esc(g.titel)}</b> ${g.dringend ? '<span class="pil fout">dringend</span>' : ''} <span class="pil">${esc(g.categorie)}</span> ${g.nieuw ? '' : '<span class="pil warn">bij bestaand dossier</span>'}</p>
          <p>${g.plaats ? `<span class="klein">${esc(g.plaats)}</span><br>` : ''}${esc(g.vaststelling)}</p>
          ${g.actiepunten.length ? `<ul class="rgacties">${g.actiepunten.map((a) => `<li>${esc(a.titel)}${a.tegen ? ` <span class="klein">tegen ${dat(a.tegen)}</span>` : ''}</li>`).join('')}</ul>` : ''}
          ${g.voorstel ? `<p><b>Voorstel:</b> ${esc(g.voorstel)}</p>` : ''}${g.leverancier ? `<p class="klein">Vaste hersteller: ${esc(g.leverancier)}. Er is nog niets verstuurd.</p>` : ''}
          <p><button type="button" class="stil" data-rgdossier="${g.dossier.id}">Dossier #${g.dossier.nummer} openen</button></p></div></div>`).join('')}
      ${verslag.in_orde.length ? `<h4>In orde</h4><ul class="rgacties">${verslag.in_orde.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
      <p class="klein">Dit is een voorstel op basis van foto's. Syn ziet alleen wat op de foto staat en kan zich vergissen: kijk elk dossier na voor je iets bestelt of verstuurt.</p>
      <p><button type="button" id="rgnieuw">Verder met de rondgang</button></p></div>`;
    doel.querySelectorAll('[data-rgdossier]').forEach((b) => { b.onclick = () => { S.dossierOpen = b.dataset.rgdossier; location.hash = `#/vme/${v.id}/dossiers`; }; });
    document.getElementById('rgnieuw').onclick = () => { st.klaar.urls.forEach((u) => URL.revokeObjectURL(u)); st.klaar = null; teken(); };
  }
  teken();
};

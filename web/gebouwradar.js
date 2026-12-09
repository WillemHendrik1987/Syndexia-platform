// =============================================================================
// Portiek - Gebouwradar: preventief opsporen van problemen met dakgoten en afvoeren.
//
// Per gebouw twee scores (dakgoot en afvoer, elk op 100) met de factoren erachter, een kalender van
// preventieve acties en een weerwaarschuwing. De rekenregels staan in radar-kern.js.
//
// Waar komen de gegevens vandaan?
//   - uit Portiek zelf: geboekte kosten, dossiers (ook meldingen van bewoners) en agendapunten van het gebouw
//   - uit de gebouwfiche (tabel radar_fiche): wat nergens geboekt staat, zoals kelder, terugslagklep, bouwjaar
//   - publieke gegevens op basis van het adres: adressenregister en overstromingskaarten van de Vlaamse
//     overheid, en regen en wind van Open-Meteo. Naar buiten gaat alleen het adres of een coördinaat.
// Staat de autopiloot van het kantoor AAN (standaard uit, zie autopiloot.js), dan werkt Syn hier zelf: ontbrekende of
// verouderde publieke gegevens worden vanzelf opgehaald, en acties die binnen 45 dagen vallen worden vanzelf een taak
// (één keer per actie en datum). Staat hij UIT, dan gebeurt dat alleen als je zelf op de knop klikt.
// =============================================================================
const RADAR_BRON = { geo: 'https://geo.api.vlaanderen.be/geolocation/v4/Location', pluviaal: 'https://inspirepub.waterinfo.be/arcgis/services/informatieplicht/overstromingsgevoelige_gebieden_pluviaal/MapServer/WMSServer', rog: 'https://geo.api.vlaanderen.be/ROG/wfs', archief: 'https://archive-api.open-meteo.com/v1/archive', verwachting: 'https://api.open-meteo.com/v1/forecast' };
const RADAR_MAAND = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec'];
const radarVandaag = () => new Date().toLocaleDateString('sv-SE');
const radarAdres = (v) => [v.adres_straat, [v.postcode, v.gemeente].filter(Boolean).join(' ')].filter(Boolean).join(', ');
const radarPil = (niveau) => `<span class="pil ${{ hoog: 'fout', verhoogd: 'warn', laag: 'ok' }[niveau] ?? ''}">${esc(niveau)}</span>`;
const radarKleur = (score, niveau) => (niveau === 'onvoldoende gegevens' ? 'var(--g)' : score >= 60 ? 'var(--fout)' : score >= 30 ? 'var(--koper)' : 'var(--ok)');
const radarXml = (tekst) => new DOMParser().parseFromString(tekst, 'text/xml');
const radarKind = (el, naam) => [...el.children].find((c) => c.localName === naam)?.textContent ?? null;
async function radarAlles(maak) { const uit = []; for (let van = 0; van < 100000; van += 1000) { const d = await q(maak().range(van, van + 999)); uit.push(...d); if (d.length < 1000) break; } return uit; }

// ---- publieke gegevens ophalen (alleen adres of coördinaat gaat naar buiten) ---------------------
// Elke stap faalt zacht: lukt een bron niet, dan staat die factor op "onbekend" en loopt de rest door.
async function radarHaalGeo(vme, oud = {}) {
  const adres = radarAdres(vme), geo = { ...oud, adres }, stap = async (naam, werk) => { try { geo[naam] = await werk(); } catch (e) { geo[naam] = { status: 'onbekend', reden: String(e.message ?? e).slice(0, 200) }; } };
  if (!adres) return { ...geo, ligging: { status: 'onbekend', reden: 'Het gebouw heeft nog geen adres.' } };
  await stap('ligging', async () => RADAR.leesLigging(adres, await (await fetch(`${RADAR_BRON.geo}?q=${encodeURIComponent(RADAR.zoekadres(adres))}&c=1`)).json()));
  if (geo.ligging.status !== 'ok') return geo;   // zonder coördinaat heeft de rest geen zin
  const { x, y, lat, lon } = geo.ligging;
  await stap('pluviaal', async () => {
    const lagen = [...radarXml(await (await fetch(`${RADAR_BRON.pluviaal}?service=WMS&request=GetCapabilities&version=1.3.0`)).text()).getElementsByTagName('*')].filter((l) => l.localName === 'Layer' && ['1', 'true'].includes(l.getAttribute('queryable'))).map((l) => [radarKind(l, 'Name'), radarKind(l, 'Title')]).filter(([n]) => n);
    if (!lagen.length) return { status: 'onbekend', reden: 'geen bevraagbare lagen' };
    const treffers = [];
    for (const [naam, titel] of lagen) {
      const p = new URLSearchParams({ service: 'WMS', version: '1.3.0', request: 'GetFeatureInfo', layers: naam, query_layers: naam, styles: '', crs: 'EPSG:31370', bbox: `${x - 5},${y - 5},${x + 5},${y + 5}`, width: 11, height: 11, i: 5, j: 5, info_format: 'text/xml', feature_count: 3 });
      const r = await fetch(`${RADAR_BRON.pluviaal}?${p}`); if (!r.ok) continue;
      if ([...radarXml(await r.text()).getElementsByTagName('*')].some((el) => ['FIELDS', 'featureMember', 'member'].includes(el.localName))) treffers.push(titel ?? naam);
    }
    return { status: 'ok', in_zone: treffers.length > 0, lagen: treffers };
  });
  await stap('recent_overstroomd', async () => {
    const typen = [...radarXml(await (await fetch(`${RADAR_BRON.rog}?service=WFS&request=GetCapabilities&version=2.0.0`)).text()).getElementsByTagName('*')].filter((e) => e.localName === 'FeatureType').map((e) => radarKind(e, 'Name')).filter(Boolean);
    if (!typen.length) return { status: 'onbekend', reden: 'geen objecttypes gevonden' };
    let aantal = 0;
    for (const t of typen) { const p = new URLSearchParams({ service: 'WFS', version: '2.0.0', request: 'GetFeature', typeNames: t, outputFormat: 'application/json', count: 5, srsName: 'EPSG:31370', bbox: `${x - 10},${y - 10},${x + 10},${y + 10},EPSG:31370` }); const r = await fetch(`${RADAR_BRON.rog}?${p}`); if (r.ok) aantal += ((await r.json()).features ?? []).length; }
    return { status: 'ok', aantal };
  });
  await stap('weer', async () => { const eind = new Date(Date.now() - 7 * 864e5), begin = new Date(Date.UTC(eind.getUTCFullYear() - 10, eind.getUTCMonth(), 1)), iso = (d) => d.toISOString().slice(0, 10);
    const r = await fetch(`${RADAR_BRON.archief}?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&start_date=${iso(begin)}&end_date=${iso(eind)}&daily=precipitation_sum,wind_gusts_10m_max&timezone=Europe%2FBrussels`); if (!r.ok) throw new Error(`weerarchief ${r.status}`); return RADAR.leesHistoriek(await r.json()); });
  return geo;
}
// De verwachting voor de komende 3 dagen; buren (zelfde ~1 km) delen één opvraging.
const radarWeerCache = {};
function radarVerwachting(lat, lon) {
  const sleutel = `${lat.toFixed(2)},${lon.toFixed(2)}`;
  return (radarWeerCache[sleutel] ??= fetch(`${RADAR_BRON.verwachting}?latitude=${lat.toFixed(3)}&longitude=${lon.toFixed(3)}&forecast_days=3&daily=precipitation_sum,wind_gusts_10m_max&hourly=precipitation&timezone=Europe%2FBrussels`).then((r) => r.json()).then(RADAR.leesVerwachting).catch(() => []));
}

// ---- alles van het kantoor (of van één gebouw) ophalen en berekenen ------------------------------
async function radarLaad(vmeId = null) {
  const op = (vraag) => (vmeId ? vraag.eq('vme_id', vmeId) : vraag.eq('kantoor_id', S.kantoor.id));
  const [vmes, fiches, kosten, dossiers, punten, taken] = await Promise.all([
    q((vmeId ? sb.from('vme').select('id, naam, adres_straat, postcode, gemeente').eq('id', vmeId) : sb.from('vme').select('id, naam, adres_straat, postcode, gemeente').eq('kantoor_id', S.kantoor.id).is('gedeactiveerd_op', null)).order('naam')),
    q(op(sb.from('radar_fiche').select('*'))),
    radarAlles(() => op(sb.from('kost').select('id, vme_id, datum, omschrijving, leverancier')).order('id')),
    radarAlles(() => op(sb.from('dossier').select('id, vme_id, nummer, titel, omschrijving, categorie, ai_samenvatting, soort, bron, geopend_op, afgesloten_op')).order('id')),
    radarAlles(() => op(sb.from('agendapunt').select('id, vme_id, titel, toelichting, besluit')).order('id')),
    q(sb.from('taak').select('id, automatisch, klaar_op').eq('kantoor_id', S.kantoor.id).like('automatisch', 'radar:%')),
  ]);
  const vandaag = radarVandaag();
  return vmes.map((v) => {
    const fiche = fiches.find((f) => f.vme_id === v.id) ?? null, interventies = RADAR.interventiesUit({ kosten: kosten.filter((k) => k.vme_id === v.id), dossiers: dossiers.filter((d) => d.vme_id === v.id) });
    const agendapunt = RADAR.avPunt(punten.filter((p) => p.vme_id === v.id).reverse());
    return { vme: v, fiche, interventies, agendapunt, taken, r: RADAR.bereken({ geo: fiche?.geo ?? {}, fiche: fiche ?? {}, interventies, agendapunt, vandaag }) };
  });
}
// Syn werkt zelf: publieke gegevens ophalen als ze ontbreken of ouder zijn dan 120 dagen. Geeft true als er iets bijkwam.
const radarBezig = {};   // het scherm tekent soms twee keer kort na elkaar: één opvraging per gebouw tegelijk
function radarVerversGeo(g) { return (radarBezig[g.vme.id] ??= radarVerversGeoNu(g).finally(() => { delete radarBezig[g.vme.id]; })); }
async function radarVerversGeoNu(g) {
  const oud = g.fiche?.geo ?? {}, leeftijd = g.fiche?.geo_op ? (Date.now() - Date.parse(g.fiche.geo_op)) / 864e5 : Infinity;
  const volledig = ['ligging', 'pluviaal', 'weer'].every((k) => (oud[k]?.status ?? (oud[k] ? 'ok' : 'x')) === 'ok');
  if (!radarAdres(g.vme) || (volledig && leeftijd < 120) || leeftijd < 1) return false;   // na een mislukte poging hoogstens één keer per dag opnieuw
  const geo = await radarHaalGeo(g.vme, oud);
  await q(sb.from('radar_fiche').upsert({ vme_id: g.vme.id, kantoor_id: S.kantoor.id, geo, geo_op: new Date().toISOString() }, { onConflict: 'vme_id' }));
  return true;
}
// Syn werkt zelf: een actie die binnen 45 dagen valt (of "zo snel mogelijk" is) wordt een taak. De sleutel in
// "automatisch" maakt dat dezelfde actie voor dezelfde datum nooit twee keer een taak wordt, ook niet als ze klaar is.
const radarTaakSleutel = (g, a) => `radar:${g.vme.id}:${a.code}:${a.eerstvolgende}`;
async function radarMaakTaken(lijst, alleen = null) {
  const vandaag = radarVandaag(), binnen = new Date(Date.now() + 45 * 864e5).toLocaleDateString('sv-SE'); let nieuw = 0;
  for (const g of lijst) {
    if (g.r.dakgoot.niveau === 'onvoldoende gegevens') continue;   // eerst gegevens, dan pas werk uitdelen
    for (const a of g.r.acties) {
      if (alleen ? alleen !== radarTaakSleutel(g, a) : (a.weergestuurd || a.prioriteit === 'laag' || a.eerstvolgende > binnen)) continue;
      const sleutel = radarTaakSleutel(g, a); if (g.taken.some((t) => t.automatisch === sleutel)) continue;
      const { error } = await sb.from('taak').insert({ kantoor_id: S.kantoor.id, vme_id: g.vme.id, titel: `${a.titel} (${a.uitvoerder})`, omschrijving: `Gebouwradar: ${a.waarom}. Ritme: ${a.frequentie}.`.slice(0, 900), vervaldatum: a.eerstvolgende || vandaag, automatisch: sleutel });
      if (!error) { nieuw += 1; g.taken.push({ automatisch: sleutel, klaar_op: null }); }
    }
  }
  return nieuw;
}

// ---- tekenen ---------------------------------------------------------------------------------
function radarMeter(titel, deel) {
  const kleur = radarKleur(deel.score, deel.niveau), omtrek = 2 * Math.PI * 42;
  return `<div class="rdmeter"><svg viewBox="0 0 100 100" role="img" aria-label="${esc(titel)}: ${deel.score} op 100, ${esc(deel.niveau)}"><circle cx="50" cy="50" r="42" fill="none" stroke="var(--l)" stroke-width="9"/><circle cx="50" cy="50" r="42" fill="none" stroke="${kleur}" stroke-width="9" stroke-linecap="round" stroke-dasharray="${(omtrek * deel.score / 100).toFixed(1)} ${omtrek.toFixed(1)}" transform="rotate(-90 50 50)"/><text x="50" y="56" text-anchor="middle" font-size="26" font-weight="600" fill="var(--inkt)">${deel.score}</text></svg><div><b>${esc(titel)}</b><br>${radarPil(deel.niveau)}</div></div>`;
}
const radarFactoren = (deel) => deel.factoren.map((f) => `<div class="rdfactor${f.bekend ? '' : ' onbekend'}"><div class="rdkop"><span>${esc(f.titel)}${f.bekend ? '' : ' <span class="pil">onbekend</span>'}</span><b>${f.punten} / ${f.max}</b></div><div class="rdbalk"><i style="width:${Math.round(100 * f.punten / f.max)}%"></i></div><p class="klein">${esc(f.uitleg)} <span class="rdbron">${esc(f.bron)}</span></p></div>`).join('');
const radarMaanden = (a) => `<span class="rdjaar" aria-hidden="true">${RADAR_MAAND.map((m, i) => `<i class="${a.maanden.includes(i + 1) ? 'aan' : ''}" title="${m}"></i>`).join('')}</span>`;
const radarWeerHtml = (dagen, advies) => `<div class="rdweer">${dagen.map((d) => `<div><b>${esc(dat(d.datum).slice(0, 5))}</b><span>${d.regen_mm} mm</span><span class="klein">${d.windstoot_kmh} km/u</span></div>`).join('')}</div>${advies ? `<div class="melding fout"><b>${esc(dat(advies.datum))}: ${esc(advies.redenen.join(', '))}.</b> ${esc(advies.advies.join(' '))}</div>` : '<p class="klein">Geen zware regen of storm verwacht in de komende 3 dagen.</p>'}`;

// ---- tabblad Gebouwradar per gebouw ------------------------------------------------------------
UIT.tabs.push(['radar', 'Gebouwradar']);
UIT.fn.radar = () => '<div id="tabinhoud"><p class="leeg">De radar draait…</p></div>';
UIT.bind.radar = async () => {
  const doel = document.getElementById('tabinhoud'), opnieuw = () => schermVme(); let g, zelf = false;
  try {
    [g] = await radarLaad(S.vme.id); zelf = await autopilootAan('radar');
    if (zelf) {
      if (await radarVerversGeo(g)) [g] = await radarLaad(S.vme.id);
      const nieuw = await radarMaakTaken([g]); if (nieuw) S.radarTaken = `${nieuw} nieuwe taak/taken klaargezet door de Gebouwradar.`;
    }
  } catch (e) { doel.innerHTML = `<div class="melding fout">${esc(e.message)}</div>`; return; }
  if (!document.body.contains(doel)) return;
  const f = g.fiche ?? {}, geo = f.geo ?? {}, r = g.r, lig = geo.ligging?.status === 'ok' ? geo.ligging : null, drie = (naam, label, waarde) => `<div><label>${label}</label><select name="${naam}"><option value="">onbekend</option><option value="true"${waarde === true ? ' selected' : ''}>ja</option><option value="false"${waarde === false ? ' selected' : ''}>nee</option></select></div>`;
  const keuze = (naam, label, waarde, opties) => `<div><label>${label}</label><select name="${naam}"><option value="">onbekend</option>${opties.map(([k, t]) => `<option value="${k}"${waarde === k ? ' selected' : ''}>${t}</option>`).join('')}</select></div>`;
  doel.innerHTML = `${S.radarTaken ? `<div class="melding ok">${esc(S.radarTaken)}</div>` : ''}
    <div class="kaart"><div class="rdtop">${radarMeter('Dakgoten en dakafvoer', r.dakgoot)}${radarMeter('Afvoeren en riolering', r.afvoer)}<div class="rddek"><b>${r.dekking}%</b> van de gegevens is bekend<div class="rdbalk"><i style="width:${r.dekking}%"></i></div><p class="klein">${r.dekking < 40 ? 'Te weinig gegevens: een lage score is hier geen geruststelling. Vul de gebouwfiche hieronder aan.' : 'Hoe meer bekend is, hoe scherper de score. Onbekende punten tellen licht mee.'}</p></div></div>
      ${geo.ligging?.waarschuwing ? `<p class="melding fout">${esc(geo.ligging.waarschuwing)}</p>` : ''}${geo.ligging?.status === 'onbekend' ? `<p class="melding fout">Publieke gegevens: ${esc(geo.ligging.reden)}</p>` : ''}
      <div id="rdweer">${lig ? '<p class="klein">Weersverwachting laden…</p>' : ''}</div></div>
    <div class="kaart"><h3 style="margin-top:0">Wat te doen</h3><p class="klein">${zelf ? 'De autopiloot staat aan: acties die binnen 45 dagen vallen zet Syn zelf als taak klaar.' : 'De autopiloot staat uit voor de Gebouwradar: Syn zet niets klaar. Klik op "Zet als taak" bij wat je wil laten opvolgen.'} De bolletjes tonen de maanden waarin de actie terugkomt.</p>
      ${r.acties.map((a) => { const sleutel = radarTaakSleutel(g, a), taak = g.taken.find((t) => t.automatisch === sleutel); return `<div class="rdactie"><div><b>${esc(a.titel)}</b> <span class="pil ${{ hoog: 'fout', middel: 'warn' }[a.prioriteit] ?? ''}">${esc(a.prioriteit)}</span><br><span class="klein">${esc(a.uitvoerder)} · ${esc(a.frequentie)}${a.eerstvolgende ? ` · eerstvolgende ${esc(dat(a.eerstvolgende))}` : ''}</span><p class="klein">${esc(a.waarom)}</p></div><div class="rdactier">${a.weergestuurd ? '' : radarMaanden(a)}${a.weergestuurd ? '' : taak ? `<span class="pil ok">${taak.klaar_op ? 'taak afgewerkt' : 'taak staat klaar'}</span>` : `<button type="button" class="stil" data-rdtaak="${esc(sleutel)}">Zet als taak</button>`}</div></div>`; }).join('')}</div>
    <div class="rdtwee"><div class="kaart"><h3 style="margin-top:0">Waarom deze score: dakgoten</h3>${radarFactoren(r.dakgoot)}</div><div class="kaart"><h3 style="margin-top:0">Waarom deze score: afvoeren</h3>${radarFactoren(r.afvoer)}</div></div>
    <div class="kaart"><h3 style="margin-top:0">Wat Portiek zelf al weet</h3>${g.interventies.length || g.agendapunt ? `<ul>${g.interventies.map((i) => `<li><b>${esc(dat(i.datum))}</b> · ${esc({ gootreiniging: 'gootreiniging', ontstopping: 'ontstopping', rioolinspectie: 'camera-inspectie', vetafscheider: 'vetafscheider', dakherstelling: 'dakherstelling', snoeiwerken: 'snoeiwerken', melding_dak: 'melding dak', melding_afvoer: 'melding afvoer' }[i.soort])} <span class="klein">${esc(i.tekst)} (${i.bron === 'kost' ? 'geboekte kost' : 'dossier'})</span></li>`).join('')}${g.agendapunt ? `<li>Open agendapunt: ${esc(g.agendapunt)}</li>` : ''}</ul>` : '<p class="leeg">Nog niets gevonden in de kosten, dossiers of agendapunten van dit gebouw. Zodra er een gootreiniging, ontstopping, camera-inspectie of schademelding in Portiek staat, telt die vanzelf mee.</p>'}</div>
    <div class="kaart"><h3 style="margin-top:0">Gebouwfiche</h3><p class="klein">Wat niet uit de boekhouding of de dossiers te halen is. Laat op "onbekend" wat je niet zeker weet.</p>
      <form id="rdfiche"><div class="rij"><div><label>Bouwjaar</label><input name="bouwjaar" type="number" min="1500" max="2100" value="${esc(f.bouwjaar ?? '')}"></div>${keuze('dakvorm', 'Dakvorm', f.dakvorm, [['plat', 'plat dak'], ['hellend', 'hellend dak']])}${keuze('groen', 'Bomen dicht bij het gebouw', f.groen, [['geen', 'geen'], ['weinig', 'enkele'], ['veel', 'veel'], ['boven_dak', 'takken boven het dak']])}</div>
      <div class="rij">${drie('kelder', 'Kelder of ondergrondse garage', f.kelder)}${drie('terugslagklep', 'Terugslagklep', f.terugslagklep)}${drie('pompput', 'Pompput of hefinstallatie', f.pompput)}${drie('vetafscheider', 'Vetafscheider of horeca', f.vetafscheider)}</div>
      <div class="rij">${drie('waterschade_dak', 'Al waterschade via dak of goot', f.waterschade_dak)}${drie('verstopping', 'Al een verstopping gehad', f.verstopping)}<div><label>Laatste gootreiniging</label><input name="laatste_gootreiniging" type="date" value="${esc(f.laatste_gootreiniging ?? '')}"></div><div><label>Laatste camera-inspectie</label><input name="laatste_rioolinspectie" type="date" value="${esc(f.laatste_rioolinspectie ?? '')}"></div></div>
      <label>Notitie</label><textarea name="notitie" rows="2">${esc(f.notitie ?? '')}</textarea>
      <p><button>Fiche bewaren</button> <button type="button" class="stil" id="rdgeo">${f.geo_op ? 'Publieke gegevens opnieuw ophalen' : 'Publieke gegevens ophalen'}</button> <span class="klein">${f.geo_op ? `Laatst opgehaald op ${esc(dat(f.geo_op))}${lig ? ` voor ${esc(lig.adres_officieel ?? '')}` : ''}.` : 'Nog niet opgehaald.'}${geo.hoogte?.status === 'ok' ? ' Bomen en dak zijn gemeten met het hoogtemodel (analyse van oktober 2026).' : ' Bomen en dak zijn niet gemeten: vul ze hierboven in.'}</span></p></form></div>`;
  delete S.radarTaken;
  if (lig) radarVerwachting(lig.lat, lig.lon).then((dagen) => { const vak = document.getElementById('rdweer'); if (vak) vak.innerHTML = dagen.length ? radarWeerHtml(dagen, RADAR.weerAdvies(dagen, r.dakgoot.score, r.afvoer.score, r.dakgoot.factoren.find((x) => x.code === 'onderhoud_goot')?.uitleg ?? '')) : '<p class="klein">De weersverwachting is nu niet bereikbaar.</p>'; });
  const jn = (v) => (v === 'true' ? true : v === 'false' ? false : null);
  document.getElementById('rdfiche').onsubmit = async (ev) => {
    ev.preventDefault(); const fo = ev.target, leeg = (v) => (v === '' ? null : v);
    try { await q(sb.from('radar_fiche').upsert({ vme_id: S.vme.id, kantoor_id: S.kantoor.id, bouwjaar: fo.bouwjaar.value ? Number(fo.bouwjaar.value) : null, dakvorm: leeg(fo.dakvorm.value), groen: leeg(fo.groen.value), kelder: jn(fo.kelder.value), terugslagklep: jn(fo.terugslagklep.value), pompput: jn(fo.pompput.value), vetafscheider: jn(fo.vetafscheider.value), waterschade_dak: jn(fo.waterschade_dak.value), verstopping: jn(fo.verstopping.value), laatste_gootreiniging: leeg(fo.laatste_gootreiniging.value), laatste_rioolinspectie: leeg(fo.laatste_rioolinspectie.value), notitie: leeg(fo.notitie.value.trim()), gewijzigd_op: new Date().toISOString() }, { onConflict: 'vme_id' }));
      S.bericht = { soort: 'ok', tekst: 'De gebouwfiche is bewaard; de scores zijn herberekend.' }; } catch (e) { fout(e); }
    opnieuw();
  };
  document.getElementById('rdgeo').onclick = async (ev) => { ev.target.disabled = true; ev.target.textContent = 'Bezig…';
    try { const geoNieuw = await radarHaalGeo(S.vme, geo); await q(sb.from('radar_fiche').upsert({ vme_id: S.vme.id, kantoor_id: S.kantoor.id, geo: geoNieuw, geo_op: new Date().toISOString() }, { onConflict: 'vme_id' })); S.bericht = { soort: 'ok', tekst: 'De publieke gegevens zijn opgehaald.' }; } catch (e) { fout(e); }
    opnieuw(); };
  doel.querySelectorAll('[data-rdtaak]').forEach((b) => { b.onclick = async () => { b.disabled = true; try { const n = await radarMaakTaken([g], b.dataset.rdtaak); S.bericht = n ? { soort: 'ok', tekst: 'De taak staat klaar bij Taken.' } : { soort: 'fout', tekst: 'De taak kon niet aangemaakt worden.' }; } catch (e) { fout(e); } opnieuw(); }; });
};

// ---- pagina: alle gebouwen ---------------------------------------------------------------------
UIT.routes.radar = async () => {
  let lijst;
  try {
    lijst = await radarLaad();
    if (await autopilootAan('radar')) {
      let bij = false; for (const g of lijst) { try { if (await radarVerversGeo(g)) bij = true; } catch (e) { /* één gebouw dat hapert houdt de rest niet tegen */ } }
      if (bij) lijst = await radarLaad();
      const nieuw = await radarMaakTaken(lijst); if (nieuw) S.bericht = { soort: 'ok', tekst: `De Gebouwradar heeft ${nieuw} taak/taken klaargezet.` };
    }
  } catch (e) { toon(`<p><a href="#/">← alle VME's</a></p><h2>Gebouwradar</h2><div class="melding fout">${esc(e.message)}</div>`); return; }
  lijst.sort((a, b) => Math.max(b.r.dakgoot.score, b.r.afvoer.score) - Math.max(a.r.dakgoot.score, a.r.afvoer.score));
  const balk = (deel) => `<div class="rdmini"><div class="rdbalk"><i style="width:${deel.score}%;background:${radarKleur(deel.score, deel.niveau)}"></i></div><b>${deel.score}</b></div>`;
  const nu = new Date().getMonth(), maanden = Array.from({ length: 12 }, (_, i) => (nu + i) % 12);
  toon(`<p><a href="#/">← alle VME's</a></p><h2>Gebouwradar</h2>
    <p class="klein">Waar is de kans op een verstopte dakgoot of afvoer het grootst, en wat doe je eraan? De scores komen uit de kosten, dossiers en agendapunten in Portiek, de gebouwfiche en publieke gegevens over de ligging. Klik op een gebouw voor de uitleg per factor.</p>
    <div id="rdalarm"></div>
    <div class="kaart">${lijst.length ? tabel(['VME', 'Dakgoten', 'Afvoeren', 'Niveau', 'Gegevens', 'Eerstvolgende actie'], lijst.map((g) => { const a = g.r.acties.find((x) => !x.weergestuurd); return `<tr><td><a href="#/vme/${g.vme.id}/radar">${esc(g.vme.naam)}</a><br><span class="klein">${esc(radarAdres(g.vme))}</span></td><td>${balk(g.r.dakgoot)}</td><td>${balk(g.r.afvoer)}</td><td>${radarPil(g.r.dakgoot.score >= g.r.afvoer.score ? g.r.dakgoot.niveau : g.r.afvoer.niveau)}</td><td>${g.r.dekking}%</td><td>${a ? `${esc(a.titel)}<br><span class="klein">${esc(dat(a.eerstvolgende))} · ${esc(a.uitvoerder)}</span>` : ''}</td></tr>`; })) : '<p class="leeg">Nog geen gebouwen.</p>'}</div>
    <div class="kaart"><h3 style="margin-top:0">Jaarkalender</h3><p class="klein">Per gebouw de maanden waarin preventief werk gepland staat, vanaf deze maand. Rood = hoge prioriteit.</p>
      <div style="overflow-x:auto"><table class="rdkal"><thead><tr><th>VME</th>${maanden.map((m) => `<th>${RADAR_MAAND[m]}</th>`).join('')}</tr></thead><tbody>${lijst.map((g) => `<tr><td>${esc(g.vme.naam)}</td>${maanden.map((m) => { const hier = g.r.acties.filter((a) => a.maanden.includes(m + 1)); return `<td>${hier.length ? `<span class="rdstip${hier.some((a) => a.prioriteit === 'hoog') ? ' hoog' : ''}" title="${esc(hier.map((a) => a.titel).join(' · '))}">${hier.length}</span>` : ''}</td>`; }).join('')}</tr>`).join('')}</tbody></table></div></div>`);
  // weerwaarschuwing over alle gebouwen: alleen waar een verstopte goot of afvoer waarschijnlijk is
  const vak = document.getElementById('rdalarm'), meldingen = [];
  await Promise.all(lijst.map(async (g) => { const lig = g.fiche?.geo?.ligging; if (lig?.status !== 'ok') return; const a = RADAR.weerAdvies(await radarVerwachting(lig.lat, lig.lon), g.r.dakgoot.score, g.r.afvoer.score, g.r.dakgoot.factoren.find((x) => x.code === 'onderhoud_goot')?.uitleg ?? ''); if (a) meldingen.push({ g, a }); }));
  if (vak && document.body.contains(vak) && meldingen.length) vak.innerHTML = `<div class="melding fout"><b>Weerwaarschuwing</b><ul>${meldingen.sort((x, y) => x.a.datum.localeCompare(y.a.datum)).map(({ g, a }) => `<li><a href="#/vme/${g.vme.id}/radar">${esc(g.vme.naam)}</a> · ${esc(dat(a.datum))}: ${esc(a.redenen.join(', '))}. ${esc(a.advies.join(' '))}</li>`).join('')}</ul></div>`;
};

// ---- startscherm -------------------------------------------------------------------------------
UIT.vandaag.push('<p><a class="knop licht" href="#/radar">Gebouwradar</a></p>');

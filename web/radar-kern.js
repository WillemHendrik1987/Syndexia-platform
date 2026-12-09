// =============================================================================
// Portiek - Gebouwradar: de kern (risicomodel en preventieve acties voor dakgoten en afvoeren).
//
// Overgezet uit het losse Gebouwradar-programma (radar/risico.py, facturen.py, weertrigger.py), met dezelfde
// factoren en punten. Bewust geen "zwarte doos": elke factor geeft een vast aantal punten met een uitleg en
// een bron, zodat je bij elk gebouw ziet WAAROM het hoog scoort. Punten tellen op tot hoogstens 100 per score.
// Ontbrekende gegevens geven een kleine onzekerheidstoeslag in plaats van 0: geen bewijs van onderhoud is
// zelf een risico.
//
// Nieuw tegenover het losse programma: de gegevens komen uit Portiek zelf.
//   - interventies (gootreiniging, ontstopping, camera-inspectie…) uit de geboekte KOSTEN en afgesloten DOSSIERS
//   - schademeldingen (dak, afvoer) uit de DOSSIERS (ook wat bewoners via de QR-code of het portaal melden)
//   - open punten over dak of riolering uit de AGENDAPUNTEN van de vergaderingen
//   - wat nergens te vinden is (kelder, terugslagklep, bouwjaar…) staat in de gebouwfiche
// Dit bestand heeft geen scherm en geen databank nodig: zo is het te testen (tests/radar-kern.test.mjs).
// =============================================================================
const RADAR = (() => {
  const norm = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');

  // ---- wat was het? Volgorde telt: de eerste soort die past wint (zoals in het losse programma).
  const SOORTEN = [
    ['rioolinspectie', ['camera-inspectie', 'camera inspectie', 'camerainspectie', 'rioolinspectie', 'inspectie riolering']],
    ['ontstopping', ['ontstop', 'verstopping', 'rioolreiniging', 'reinigen riolering', 'hogedruk', 'ruimen put', 'ledigen put', 'pompput reinig']],
    ['vetafscheider', ['vetafscheider', 'vetvanger']],
    ['gootreiniging', ['dakgoot', 'dakgoten', 'goten reinigen', 'gootreiniging', 'reinigen goten', 'bakgoot', 'kiezelbak', 'regenpijp']],
    ['dakherstelling', ['dakwerken', 'herstelling dak', 'dakherstelling', 'lekkage dak', 'roofing', 'epdm', 'dakdekker', 'nokpannen']],
    ['snoeiwerken', ['snoeien', 'snoeiwerken', 'bomen kappen', 'boomverzorging', 'vellen boom']],
  ];
  const soortVan = (tekst) => { const t = norm(tekst); return (SOORTEN.find(([, woorden]) => woorden.some((w) => t.includes(w))) ?? [null])[0]; };
  // Een melding van schade: over het dak (lek, insijpeling, overlopende goot) of over de afvoer (verstopt, terugstromend).
  const meldingVan = (tekst) => {
    const t = norm(tekst);
    if (/verstop|ontstop|riool|terugstro|afvoer (loopt|is|zit)|afvoer.{0,20}(traag|niet)/.test(t)) return 'melding_afvoer';
    if (/(dak|goot|goten|regenpijp|spuwer|plafond)/.test(t) && /(lek|infiltr|insijpel|waterschade|vocht|overlo|druppel)/.test(t)) return 'melding_dak';
    return null;
  };
  // Maakt van kosten en dossiers uit Portiek de lijst "wat is er gebeurd", met datum en waar het vandaan komt.
  function interventiesUit({ kosten = [], dossiers = [] }) {
    const uit = [];
    for (const k of kosten) { const s = soortVan(`${k.omschrijving ?? ''} ${k.leverancier ?? ''}`); if (s && k.datum) uit.push({ soort: s, datum: String(k.datum).slice(0, 10), bron: 'kost', tekst: [k.leverancier, k.omschrijving].filter(Boolean).join(' - ').slice(0, 140), id: k.id }); }
    for (const d of dossiers) {
      const tekst = `${d.titel ?? ''} ${d.omschrijving ?? ''} ${d.categorie ?? ''} ${d.ai_samenvatting ?? ''}`, datum = String(d.geopend_op ?? d.aangemaakt_op ?? '').slice(0, 10) || null;
      const m = (d.soort === 'schade' || d.bron === 'qr' || d.bron === 'portaal' || d.bron === 'rondgang') ? meldingVan(tekst) : null;
      if (m && datum) { uit.push({ soort: m, datum, bron: 'dossier', tekst: `Dossier ${d.nummer ?? ''}: ${d.titel ?? ''}`.slice(0, 140), id: d.id }); continue; }
      const s = soortVan(tekst);   // een afgesloten onderhoudsdossier telt als uitgevoerd werk
      if (s && d.afgesloten_op) uit.push({ soort: s, datum: String(d.afgesloten_op).slice(0, 10), bron: 'dossier', tekst: `Dossier ${d.nummer ?? ''}: ${d.titel ?? ''}`.slice(0, 140), id: d.id });
      else if (!m && d.soort === 'schade' && meldingVan(tekst) && datum) uit.push({ soort: meldingVan(tekst), datum, bron: 'dossier', tekst: `Dossier ${d.nummer ?? ''}: ${d.titel ?? ''}`.slice(0, 140), id: d.id });
    }
    return uit.sort((a, b) => b.datum.localeCompare(a.datum));
  }
  const laatste = (interventies, ...soorten) => interventies.filter((i) => soorten.includes(i.soort) && i.datum).map((i) => i.datum).sort().pop() ?? null;
  // Het jongste agendapunt over dak, goten of riolering dat nog geen besluit heeft.
  const avPunt = (agendapunten = []) => { const p = agendapunten.find((a) => /\b(dak|dakwerken|goot|goten|riolering|regenpijp)/.test(norm(`${a.titel ?? ''} ${a.toelichting ?? ''}`)) && !String(a.besluit ?? '').trim()); return p ? String(p.titel ?? '').slice(0, 200) : null; };

  // ---- hulpjes voor de punten
  const schaal = (waarde, nul, vol, punten) => (waarde <= nul ? 0 : waarde >= vol ? punten : Math.round(10 * punten * (waarde - nul) / (vol - nul)) / 10);
  const maandenGeleden = (iso, vandaag) => { if (!iso || !/^\d{4}-\d{2}/.test(iso)) return null; return (Number(vandaag.slice(0, 4)) - Number(iso.slice(0, 4))) * 12 + Number(vandaag.slice(5, 7)) - Number(iso.slice(5, 7)); };
  const meestRecent = (...iso) => iso.filter(Boolean).sort().pop() ?? null;
  const ok = (geo, sleutel) => { const d = (geo ?? {})[sleutel]; return d && (d.status ?? 'ok') === 'ok' ? d : null; };
  const F = (code, titel, punten, max, uitleg, bron, extra = {}) => ({ code, titel, punten, max, uitleg, bron, bekend: true, datum: null, ...extra });
  const FICHE = 'gebouwfiche';

  // Het hoogtemodel (bomen, dakrand) komt uit de eerdere Gebouwradar-analyse. Is er geen meting, dan telt de eigen
  // inschatting uit de fiche (geen / weinig / veel groen / takken boven het dak), met ronde waarden die dat zeggen.
  const GROEN = { geen: { g10: 0, boven: 0 }, weinig: { g10: 58, boven: 0 }, veel: { g10: 110, boven: 0 }, boven_dak: { g10: 124, boven: 39 } };
  function hoogteVan(geo, fiche) {
    const h = ok(geo, 'hoogte');
    if (h && h.raster_ok !== false && h.groen_m2_10m != null) return { ...h, gemeten: true };
    const g = GROEN[fiche?.groen];
    return { gemeten: false, geschat: !!g, groen_m2_10m: g?.g10, groen_boven_dakrand_m2_15m: g?.boven, dakvorm: fiche?.dakvorm ?? null, maaiveld_tov_omgeving_m: h?.maaiveld_tov_omgeving_m ?? null };
  }

  function dakgootFactoren(geo, fiche, interventies, vandaag, agendapunt = null) {
    const f = [], h = hoogteVan(geo, fiche), hb = 'publieke gegevens: Digitaal Hoogtemodel Vlaanderen II';
    if (h.gemeten) {
      const g10 = h.groen_m2_10m, g25 = h.groen_m2_25m ?? 0, boven = h.groen_boven_dakrand_m2_15m ?? 0;
      f.push(F('groen_10m', 'Bomen of hoog groen binnen 10 m', schaal(g10, 5, 150, 22), 22, `${g10} m² hoog groen binnen 10 m van de gevel`, hb));
      f.push(F('groen_boven_dak', 'Groen hoger dan de dakrand (binnen 15 m)', schaal(boven, 2, 60, 18), 18, `${boven} m² kruin hoger dan de dakrand (${h.dakrand_m} m); hoogste boom ${h.max_boomhoogte_15m} m`, hb));
      f.push(F('groen_25m', 'Groen in de ruimere omgeving (25 m)', schaal(g25, 50, 600, 6), 6, `${g25} m² hoog groen binnen 25 m`, hb));
      if ((h.aandeel_groen_zw ?? 0) >= 0.4 && g10 > 20) f.push(F('groen_zw', 'Groen aan de windzijde (zuidwest)', 4, 4, `${Math.round(h.aandeel_groen_zw * 100)}% van het groen staat zuidwest; de overheersende wind blaast bladeren richting dak`, hb));
      f.push(F('dakvorm', 'Dakvorm', h.dakvorm === 'plat' ? 10 : 4, 10, h.dakvorm === 'plat' ? 'Plat dak: bladeren blijven liggen bij spuwers en kiezelbakken en water blijft staan' : 'Hellend dak met goten', hb));
      const opp = h.dak_oppervlak_m2 ?? 0; f.push(F('dakoppervlak', 'Dakoppervlak', schaal(opp, 150, 800, 6), 6, `${opp} m² dak: meer water per afvoerpunt bij een stortbui`, 'publieke gegevens: GRB'));
    } else if (h.geschat) {
      const tekst = { geen: 'Geen bomen of hoog groen dicht bij het gebouw', weinig: 'Enkele bomen of hoog groen dicht bij het gebouw', veel: 'Veel bomen of hoog groen dicht bij het gebouw', boven_dak: 'Bomen dicht bij het gebouw, met takken boven de dakrand' }[fiche.groen];
      f.push(F('groen_10m', 'Bomen of hoog groen dicht bij het gebouw', schaal(h.groen_m2_10m, 5, 150, 22), 22, tekst, `${FICHE} (eigen inschatting)`));
      if (h.groen_boven_dakrand_m2_15m > 0) f.push(F('groen_boven_dak', 'Takken hoger dan de dakrand', schaal(h.groen_boven_dakrand_m2_15m, 2, 60, 18), 18, 'Takken hangen boven of tegen de dakrand', `${FICHE} (eigen inschatting)`));
    } else f.push(F('groen_10m', 'Bomen rond het gebouw', 8, 22, 'Niet gemeten en niet ingevuld in de gebouwfiche', FICHE, { bekend: false }));
    if (!h.gemeten) {
      if (h.dakvorm) f.push(F('dakvorm', 'Dakvorm', h.dakvorm === 'plat' ? 10 : 4, 10, h.dakvorm === 'plat' ? 'Plat dak: bladeren blijven liggen bij spuwers en kiezelbakken en water blijft staan' : 'Hellend dak met goten', FICHE));
      else f.push(F('dakvorm', 'Dakvorm', 5, 10, 'Niet ingevuld in de gebouwfiche', FICHE, { bekend: false }));
    }
    // Onderhoud: wat in Portiek geboekt of afgehandeld is, en anders de datum uit de fiche
    const uitPortiek = laatste(interventies, 'gootreiniging'), laatst = meestRecent(fiche?.laatste_gootreiniging, uitPortiek), m = maandenGeleden(laatst, vandaag);
    if (m == null) f.push(F('onderhoud_goot', 'Laatste gootreiniging', 12, 20, 'Geen reiniging teruggevonden in de kosten, de dossiers of de fiche', 'Portiek: kosten en dossiers', { bekend: false }));
    else f.push(F('onderhoud_goot', 'Laatste gootreiniging', m <= 12 ? 0 : m <= 24 ? 10 : 20, 20, `Laatste reiniging ${laatst}, ${m} maanden geleden`, laatst === uitPortiek ? 'Portiek: kosten en dossiers' : FICHE, { datum: laatst }));
    const melding = laatste(interventies, 'melding_dak');
    if (fiche?.waterschade_dak === true || melding) f.push(F('historiek_dak', 'Eerdere waterschade via dak of goot', 15, 15, [fiche?.waterschade_dak === true ? 'Waterschade via dak of goot bekend' : '', melding ? `schademelding van ${melding}` : ''].filter(Boolean).join('; '), [fiche?.waterschade_dak === true ? FICHE : '', melding ? 'Portiek: dossiers' : ''].filter(Boolean).join(' + '), { datum: melding }));
    if (agendapunt) f.push(F('av_dak', 'Open punt over dak of goten op de vergadering', 4, 4, agendapunt, 'Portiek: agendapunten'));
    const weer = ok(geo, 'weer');
    if (weer) { const d20 = weer.dagen_20mm_per_jaar ?? 0; f.push(F('stortbuien', 'Stortbuien op deze locatie', schaal(d20, 2, 8, 5), 5, `Gemiddeld ${d20} dagen per jaar met minstens 20 mm regen`, 'publieke gegevens: Open-Meteo')); }
    return f;
  }

  function afvoerFactoren(geo, fiche, interventies, vandaag) {
    const f = [], pl = ok(geo, 'pluviaal'), h = hoogteVan(geo, fiche);
    if (pl) f.push(F('pluviaal', 'Overstromingsgevoelig bij hevige regen', pl.in_zone ? 18 : 0, 18, pl.in_zone ? `Ligt in: ${(pl.lagen ?? []).join(', ')}` : 'Niet in een overstromingsgevoelige zone bij hevige regen', 'publieke gegevens: VMM watertoetskaart'));
    else f.push(F('pluviaal', 'Overstromingsgevoeligheid', 4, 18, 'Nog niet opgehaald', 'publieke gegevens: VMM', { bekend: false }));
    const rog = ok(geo, 'recent_overstroomd');
    if (rog && rog.aantal) f.push(F('rog', 'In recent overstroomd gebied', 12, 12, 'Het adres valt binnen een gekarteerde recente overstroming', 'publieke gegevens: ROG'));
    const verschil = h.maaiveld_tov_omgeving_m;
    if (verschil != null) f.push(F('laagte', 'Ligt lager dan de omgeving', schaal(-verschil, 0.15, 0.8, 10), 10, `Het maaiveld aan het gebouw ligt ${Math.abs(verschil).toFixed(2)} m ${verschil < 0 ? 'lager' : 'hoger'} dan de omgeving`, 'publieke gegevens: DTM'));
    const kelder = fiche?.kelder ?? null;
    if (kelder === true) f.push(F('kelder', 'Kelder of ondergrondse garage', 14, 14, 'Er is een kelder of ondergrondse garage', FICHE));
    else if (kelder == null) f.push(F('kelder', 'Kelder', 4, 14, 'Niet ingevuld in de gebouwfiche', FICHE, { bekend: false }));
    const tk = fiche?.terugslagklep ?? null;
    if (kelder === true || (pl && pl.in_zone)) {
      if (tk === false) f.push(F('terugslagklep', 'Geen terugslagklep', 10, 10, 'Er is geen terugslagklep op de riolering', FICHE));
      else if (tk == null) f.push(F('terugslagklep', 'Terugslagklep onbekend', 6, 10, 'Niet ingevuld of er een terugslagklep is', FICHE, { bekend: false }));
    }
    const ontst = laatste(interventies, 'ontstopping', 'melding_afvoer');
    if (fiche?.verstopping === true || ontst) {
      const m = maandenGeleden(ontst, vandaag);
      f.push(F('historiek_afvoer', 'Eerdere verstopping', m == null || m <= 36 ? 18 : 10, 18, ontst ? `Ontstopping of melding van ${ontst}` : 'Een eerdere verstopping is bekend', ontst ? 'Portiek: kosten en dossiers' : FICHE, { datum: ontst }));
    }
    // Camera-inspectie apart van ontstoppingen: een ontstopping lost op, een inspectie toont de oorzaak
    const insp = meestRecent(fiche?.laatste_rioolinspectie, laatste(interventies, 'rioolinspectie')), mi = maandenGeleden(insp, vandaag);
    if (mi == null || mi > 60) f.push(F('inspectie', 'Geen recente camera-inspectie', 8, 8, mi == null ? 'Geen camera-inspectie in de laatste 5 jaar teruggevonden' : `Laatste camera-inspectie ${insp}`, 'Portiek: kosten en dossiers', { bekend: mi != null, datum: insp }));
    else f.push(F('inspectie', 'Recente camera-inspectie', 0, 8, `Laatste camera-inspectie ${insp}`, 'Portiek: kosten en dossiers', { datum: insp }));
    const jaar = Number(fiche?.bouwjaar) || null;
    if (jaar) f.push(F('bouwjaar', 'Leeftijd riolering', jaar < 1980 ? 10 : jaar < 2000 ? 5 : 0, 10, `Bouwjaar ${jaar}${jaar < 1980 ? ': oudere leidingen (gres of beton), gevoeliger voor wortels en scheuren' : ''}`, FICHE));
    else f.push(F('bouwjaar', 'Leeftijd riolering', 4, 10, 'Bouwjaar niet ingevuld', FICHE, { bekend: false }));
    if ((h.groen_m2_10m ?? 0) > 40) f.push(F('wortels', 'Bomen dicht bij leidingen', 5, 5, h.gemeten ? `${h.groen_m2_10m} m² groen binnen 10 m: kans op wortelingroei` : 'Bomen dicht bij het gebouw: kans op wortelingroei', h.gemeten ? 'publieke gegevens: DHMV' : `${FICHE} (eigen inschatting)`));
    if (fiche?.pompput === true) f.push(F('pompput', 'Pompput of hefinstallatie', 7, 7, 'Een pomp is een extra faalpunt (stroomuitval, vlotter, slijtage)', FICHE));
    if (fiche?.vetafscheider === true) f.push(F('vet', 'Vetafscheider of horeca', 8, 8, 'Er is een vetafscheider of een horecazaak in het gebouw', FICHE));
    return f;
  }

  const som = (factoren) => Math.min(100, Math.round(factoren.reduce((s, x) => s + x.punten, 0)));
  const niveau = (score) => (score >= 60 ? 'hoog' : score >= 30 ? 'verhoogd' : 'laag');

  // ---- acties
  function volgende(maanden, vandaag, dag = 20) {
    const v = new Date(`${vandaag}T12:00:00Z`);
    if (!maanden.length) { v.setUTCDate(v.getUTCDate() + 30); return v.toISOString().slice(0, 10); }
    const kandidaten = [];
    for (const m of maanden) for (const j of [v.getUTCFullYear(), v.getUTCFullYear() + 1]) { const d = `${j}-${String(m).padStart(2, '0')}-${String(Math.min(dag, 28)).padStart(2, '0')}`; if (d >= vandaag) kandidaten.push(d); }
    return kandidaten.sort()[0];
  }
  const dagenTussen = (a, b) => Math.round((Date.parse(`${b}T12:00:00Z`) - Date.parse(`${a}T12:00:00Z`)) / 864e5);
  const A = (code, titel, waarom, uitvoerder, frequentie, maanden, prioriteit, categorie, extra = {}) => ({ code, titel, waarom, uitvoerder, frequentie, maanden, prioriteit, categorie, eerstvolgende: '', ...extra });

  function acties(dak, afv, dakScore, afvScore, geo, fiche, vandaag) {
    const a = [], fd = Object.fromEntries(dak.map((x) => [x.code, x])), fa = Object.fromEntries(afv.map((x) => [x.code, x])), h = hoogteVan(geo, fiche), p = (o, c) => (o[c] ? o[c].punten : 0);
    let maanden = [11], freq = '1x per jaar (nazicht volstaat meestal)';
    if (dakScore >= 60) { maanden = [11, 4]; freq = '2x per jaar (na de bladval en in het voorjaar)'; } else if (dakScore >= 30) freq = '1x per jaar, na de bladval';
    if ((h.groen_boven_dakrand_m2_15m ?? 0) >= 40) { maanden = [10, 12, 4]; freq = '3x per jaar: begin en einde bladval + voorjaar'; }
    const reiniging = A('gootreiniging', 'Dakgoten en dakafvoeren reinigen', `Score dakgoot ${dakScore}${fd.groen_10m ? `; ${fd.groen_10m.uitleg}` : ''}`, 'dakwerker', freq, maanden, dakScore >= 60 ? 'hoog' : 'middel', 'dak');
    a.push(reiniging);
    const ond = fd.onderhoud_goot;
    if (ond && (!ond.bekend || ond.punten >= 20)) {
      // Valt de gewone reiniging binnen 2 maanden? Dan geen aparte inhaalbeurt, wel hogere prioriteit
      if (dagenTussen(vandaag, volgende(maanden, vandaag)) <= 60) { reiniging.prioriteit = 'hoog'; reiniging.waarom += `. Inhaalbeurt: ${ond.uitleg.charAt(0).toLowerCase()}${ond.uitleg.slice(1)}`; }
      else a.push(A('goot_inhaal', 'Inhaalbeurt: goten laten nakijken', ond.uitleg, 'dakwerker', 'eenmalig, zo snel mogelijk', [], 'hoog', 'dak'));
    }
    if (h.dakvorm === 'plat') a.push(A('plat_dak', 'Spuwers, kiezelbakken en noodoverlopen vrijmaken', 'Plat dak: één verstopte spuwer kan het dak onder water zetten', 'dakwerker', 'samen met elke gootreiniging', maanden, 'middel', 'dak'));
    if ((h.groen_boven_dakrand_m2_15m ?? 0) >= 10) {
      a.push(A('bladvangers', 'Gootbescherming (bladvangers of gootroosters) laten offreren', fd.groen_boven_dak?.uitleg ?? 'Takken boven de dakrand', 'dakwerker', 'eenmalig', [2], 'middel', 'dak'));
      a.push(A('snoeien', 'Overhangende takken laten snoeien', 'Kruinen boven de dakrand. Snoei bij voorkeur in de winter, buiten het broedseizoen; vraag bij de gemeente na of een vergunning nodig is (bomen op openbaar domein of bij buren: eerst overleg).', 'groenaannemer', 'om de 2-3 jaar', [1], 'laag', 'dak'));
    }
    a.push(A('storm_check', 'Controle na storm of zware bui', 'Wordt voorgesteld door de weerwaarschuwing', 'dakwerker of conciërge', 'bij waarschuwing', [], 'laag', 'dak', { weergestuurd: true }));
    const hist = fa.historiek_afvoer, insp = fa.inspectie;
    if (hist || p(fa, 'inspectie') > 0 || p(fa, 'bouwjaar') >= 10 || fa.wortels) {
      // Dringend als er een recente verstopping was zonder inspectie erna, of als er nooit één was
      const recent = hist && (maandenGeleden(hist.datum, vandaag) ?? 0) <= 24, naVerstopping = insp && insp.datum && hist && hist.datum && insp.datum >= hist.datum;
      const dringend = !!((recent && !naVerstopping) || (insp && !insp.bekend && (hist || p(fa, 'bouwjaar') >= 10)));
      const redenen = ['historiek_afvoer', 'inspectie', 'bouwjaar', 'wortels'].filter((c) => fa[c] && fa[c].punten > 0).map((c) => fa[c].titel);
      a.push(A('camera', 'Camera-inspectie van de riolering', redenen.join('; ') || 'periodiek nazicht', 'ontstoppingsbedrijf', 'elke 5 jaar (en na een verstopping)', dringend ? [] : [3], dringend || afvScore >= 60 ? 'hoog' : 'middel', 'afvoer'));
    }
    if (hist) a.push(A('hogedruk', 'Hogedrukreiniging hoofdleiding + bewonersinfo', `${hist.uitleg}. Herinner bewoners: geen vet, vochtige doekjes of kattenbakvulling in de afvoer.`, 'ontstoppingsbedrijf', '1x per jaar', [9], 'middel', 'afvoer'));
    if (fa.terugslagklep) a.push(A('terugslagklep', 'Terugslagklep plaatsen of laten nakijken', `${fa.terugslagklep.uitleg} - bij een kelder of overstromingsgevoelige ligging kan rioolwater bij een stortbui terugstromen.`, 'loodgieter', 'eenmalig, daarna jaarlijks nazicht', fa.terugslagklep.punten >= 10 ? [] : [10], 'hoog', 'afvoer'));
    else if (fa.kelder && fa.kelder.bekend) a.push(A('terugslagklep_nazicht', 'Terugslagklep nakijken en reinigen', 'Kelder aanwezig', 'loodgieter', '1x per jaar, voor de winter', [10], 'middel', 'afvoer'));
    if (fa.pompput) a.push(A('pompput', 'Onderhoud pompput: vlotter, pomp en alarm testen', fa.pompput.uitleg, 'ontstoppingsbedrijf', '1x per jaar', [9], 'middel', 'afvoer'));
    if (fa.vet) a.push(A('vet', 'Vetafscheider laten ledigen en controleren', `${fa.vet.uitleg} - leegfrequentie afstemmen op het gebruik.`, 'ontstoppingsbedrijf', 'volgens gebruik', [1, 4, 7, 10], 'middel', 'afvoer'));
    if ((p(fa, 'pluviaal') > 0 && fa.pluviaal.bekend) || fa.rog || p(fa, 'laagte') >= 5) a.push(A('straatkolken', 'Kolken en roosters op het eigen terrein vrijmaken; noodplan bij wateroverlast', 'Ligging gevoelig voor wateroverlast', 'conciërge of tuinaannemer', 'voor de winter en na de bladval', [11], 'middel', 'afvoer'));
    for (const x of a) x.eerstvolgende = x.weergestuurd ? '' : volgende(x.maanden, vandaag);
    const orde = { hoog: 0, middel: 1, laag: 2 };
    return a.sort((x, y) => orde[x.prioriteit] - orde[y.prioriteit] || (x.eerstvolgende || '9999').localeCompare(y.eerstvolgende || '9999'));
  }

  // Alles samen voor één gebouw. vandaag = 'JJJJ-MM-DD'.
  function bereken({ geo = {}, fiche = {}, interventies = [], agendapunt = null, vandaag }) {
    const dak = dakgootFactoren(geo, fiche, interventies, vandaag, agendapunt), afv = afvoerFactoren(geo, fiche, interventies, vandaag), ds = som(dak), as = som(afv), alle = [...dak, ...afv];
    const dekking = Math.round(100 * alle.filter((x) => x.bekend).length / Math.max(alle.length, 1));
    // Bij te weinig gegevens is een lage score geen geruststelling: dat staat er dan uitdrukkelijk bij
    const lvl = (s) => (dekking < 40 ? 'onvoldoende gegevens' : niveau(s));
    return { dakgoot: { score: ds, niveau: lvl(ds), factoren: dak }, afvoer: { score: as, niveau: lvl(as), factoren: afv }, dekking, acties: acties(dak, afv, ds, as, geo, fiche, vandaag), berekend_op: vandaag };
  }

  // ---- weerwaarschuwing: alleen voor gebouwen waar een verstopte goot of afvoer waarschijnlijk is
  const DREMPELS = { regen_dag_mm: 20, regen_uur_mm: 10, windstoot_kmh: 75, min_dakgootscore: 30 };
  function weerAdvies(dagen, dakScore, afvScore, laatstUitleg = '', d = DREMPELS) {
    for (const dag of dagen ?? []) {
      const redenen = [];
      if (dag.regen_mm >= d.regen_dag_mm) redenen.push(`${dag.regen_mm} mm regen verwacht`);
      if (dag.max_uur_mm >= d.regen_uur_mm) redenen.push(`stortbui tot ${dag.max_uur_mm} mm per uur`);
      const storm = dag.windstoot_kmh >= d.windstoot_kmh; if (storm) redenen.push(`windstoten tot ${dag.windstoot_kmh} km/u`);
      if (!redenen.length) continue;
      const regen = redenen.length > (storm ? 1 : 0);
      if (regen && dakScore < d.min_dakgootscore && afvScore < 60 && !storm) continue;
      const advies = [];
      if (regen && dakScore >= d.min_dakgootscore) advies.push(`Goten en spuwers vooraf laten controleren${laatstUitleg ? ` (${laatstUitleg.charAt(0).toLowerCase()}${laatstUitleg.slice(1)})` : ''}.`);
      if (regen && afvScore >= 60) advies.push('Terugslagklep, pompput en kolken controleren; bewoners vragen de kelder vrij te maken.');
      if (storm) advies.push('Na de storm dak en goten laten nakijken op takken en verschoven pannen.');
      return { datum: dag.datum, redenen, advies };   // één melding per gebouw: de eerste dag die het haalt
    }
    return null;
  }
  // Open-Meteo: de verwachting en de 10 jaar weerhistoriek omzetten naar wat het model nodig heeft.
  function leesVerwachting(js) {
    const perDag = {}; (js?.hourly?.time ?? []).forEach((t, i) => { const d = t.slice(0, 10); perDag[d] = Math.max(perDag[d] ?? 0, js.hourly.precipitation[i] ?? 0); });
    return (js?.daily?.time ?? []).map((t, i) => ({ datum: t, regen_mm: Math.round(10 * (js.daily.precipitation_sum[i] ?? 0)) / 10, windstoot_kmh: Math.round(js.daily.wind_gusts_10m_max[i] ?? 0), max_uur_mm: Math.round(10 * (perDag[t] ?? 0)) / 10 }));
  }
  function leesHistoriek(js) {
    const d = js?.daily ?? {}, regen = (d.precipitation_sum ?? []).map((v) => v ?? 0), wind = (d.wind_gusts_10m_max ?? []).map((v) => v ?? 0), jaren = Math.max(regen.length / 365.25, 0.5), r1 = (v) => Math.round(10 * v) / 10;
    return { status: 'ok', periode: `${d.time?.[0] ?? ''} – ${d.time?.[d.time.length - 1] ?? ''}`, jaarneerslag_mm: Math.round(regen.reduce((s, v) => s + v, 0) / jaren), dagen_20mm_per_jaar: r1(regen.filter((v) => v >= 20).length / jaren), dagen_30mm_per_jaar: r1(regen.filter((v) => v >= 30).length / jaren), stormdagen_75kmh_per_jaar: r1(wind.filter((v) => v >= 75).length / jaren) };
  }
  // 'Josef Suvéestraat 14-16' of 'Jeanne De Beirstraat 26/27' -> eerste huisnummer, want zo staat het in het adressenregister
  const zoekadres = (adres) => String(adres ?? '').replace(/(\d+[A-Za-z]?)\s*[-/]\s*\d+[A-Za-z]?/, '$1').replace(/,(?=\S)/g, ', ');
  // Het register zoekt vergevingsgezind: vraag je nr. 14 en bestaat dat niet, dan krijg je soms nr. 140. Dat mag niet stil gebeuren.
  function leesLigging(adres, js) {
    const loc = (js?.LocationResult ?? [])[0]; if (!loc) return { status: 'onbekend', reden: `Adres niet gevonden: ${adres}` };
    const gevraagd = (zoekadres(adres).match(/\s(\d+)[A-Za-z]?\b/) ?? [])[1], gevonden = (String(loc.Housenumber ?? '').match(/\d+/) ?? [])[0], soort = String(loc.LocationType ?? '');
    return { status: 'ok', adres_officieel: loc.FormattedAddress, x: loc.Location.X_Lambert72, y: loc.Location.Y_Lambert72, lat: loc.Location.Lat_WGS84, lon: loc.Location.Lon_WGS84,
      waarschuwing: gevraagd && gevonden && gevraagd !== gevonden ? `Huisnummer ${gevraagd} bestaat niet in het adressenregister; gevonden: ${loc.FormattedAddress}. Controleer het adres.` : /huisnummer/.test(soort) ? null : 'Adres niet tot op het huisnummer gevonden' };
  }

  return { SOORTEN, soortVan, meldingVan, interventiesUit, laatste, avPunt, schaal, maandenGeleden, dakgootFactoren, afvoerFactoren, acties, bereken, niveau, volgende, weerAdvies, leesVerwachting, leesHistoriek, leesLigging, zoekadres, DREMPELS };
})();
if (typeof module !== 'undefined') module.exports = RADAR;

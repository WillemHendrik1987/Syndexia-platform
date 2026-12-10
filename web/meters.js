// =============================================================================
// Portiek - meterstanden.
//
// De tellers van een gebouw (water, gas, elektriciteit, warmte) en hun standen in de tijd. Bij elke nieuwe stand
// rekent de databank het verbruik en het verbruik per dag uit (view v_meterverbruik). Het scherm waarschuwt bij een
// stand die lager is dan de vorige (teller vervangen, of een tikfout) en bij een verbruik per dag dat meer dan het
// dubbele is van de vorige periode (mogelijk een lek). Een foto van de teller kan de AI aflezen (functie "werkhulp");
// de foto wordt niet bewaard en de afgelezen stand vul je pas in na nakijken.
// =============================================================================
const MT_SOORT = { water: ['Water', 'm³'], gas: ['Gas', 'm³'], elektriciteit: ['Elektriciteit', 'kWh'], warmte: ['Warmte', 'MWh'], andere: ['Andere', ''] };
const mtGetal = (v, n = 3) => (v == null ? '' : Number(v).toLocaleString('nl-BE', { maximumFractionDigits: n }));
// Wat er met de laatste stand aan de hand kan zijn. Geeft [tekst, kleur] of null.
function mtSignaal(laatste, vorige) {
  if (!laatste || laatste.verbruik == null) return null;
  if (Number(laatste.verbruik) < 0) return ['lager dan de vorige stand: teller vervangen of tikfout?', 'fout'];
  if (vorige?.per_dag > 0 && laatste.per_dag != null && Number(laatste.per_dag) > 2 * Number(vorige.per_dag) && Number(laatste.verbruik) > 1) return ['verbruik per dag meer dan verdubbeld: mogelijk een lek', 'warn'];
  return null;
}
// Een foto verkleinen tot hoogstens 1600 pixels en als jpeg teruggeven (base64), zodat ze vlot naar de AI kan.
const mtFoto = (bestand) => new Promise((klaar, mis) => { const beeld = new Image(), url = URL.createObjectURL(bestand);
  beeld.onload = () => { const f = Math.min(1, 1600 / Math.max(beeld.width, beeld.height)), c = document.createElement('canvas'); c.width = Math.round(beeld.width * f); c.height = Math.round(beeld.height * f); c.getContext('2d').drawImage(beeld, 0, 0, c.width, c.height); URL.revokeObjectURL(url); klaar(c.toDataURL('image/jpeg', 0.85).split(',')[1]); };
  beeld.onerror = () => { URL.revokeObjectURL(url); mis(new Error('Dit bestand is geen leesbare foto.')); }; beeld.src = url; });

UIT.tabs.push(['meters', 'Meterstanden']);
UIT.fn.meters = () => '<div id="tabinhoud"><p class="leeg">Laden…</p></div>';
UIT.bind.meters = async () => {
  const doel = document.getElementById('tabinhoud'), v = S.vme;
  const teken = async (melding = '', voor = {}) => {
    if (!document.body.contains(doel)) return;
    let meters, standen;
    try { [meters, standen] = await Promise.all([q(sb.from('meter').select('id, soort, naam, nummer, eenheid, kavel_id, actief').eq('vme_id', v.id).order('naam')), q(sb.from('v_meterverbruik').select('id, meter_id, datum, stand, bron, notitie, verbruik, dagen, per_dag').eq('vme_id', v.id).order('datum', { ascending: false }).limit(1000))]); }
    catch (e) { doel.innerHTML = `<div class="melding fout">${esc(e.message)}</div>`; return; }
    if (!document.body.contains(doel)) return;   // het tabblad is verlaten terwijl de gegevens kwamen
    const van = (id) => standen.filter((s) => s.meter_id === id), kavel = (id) => S.d.kavels.find((k) => k.id === id)?.kavelnummer, actief = meters.filter((m) => m.actief);
    doel.innerHTML = `${melding}<div class="kaart"><h3 style="margin-top:0">Meterstanden</h3>
      ${meters.length ? meters.map((m) => { const r = van(m.id), sig = mtSignaal(r[0], r[1]);
        return `<details class="knregel"><summary><div class="knkop"><span><b>${esc(m.naam)}</b> <span class="klein">${esc(MT_SOORT[m.soort]?.[0] ?? m.soort)}${m.nummer ? ` · nr. ${esc(m.nummer)}` : ''}${m.kavel_id ? ` · kavel ${esc(kavel(m.kavel_id) ?? '?')}` : ' · gemeenschappelijk'}${m.actief ? '' : ' · niet meer in gebruik'}</span></span>
          <span>${r[0] ? `<b>${esc(mtGetal(r[0].stand))} ${esc(m.eenheid)}</b> <span class="klein">op ${esc(dat(r[0].datum))}</span>` : '<span class="klein">nog geen stand</span>'}</span></div>
          ${r[0]?.verbruik != null ? `<p class="klein">${esc(mtGetal(r[0].verbruik))} ${esc(m.eenheid)} in ${r[0].dagen} dagen${r[0].per_dag != null ? ` (${esc(mtGetal(r[0].per_dag, 2))} per dag)` : ''} ${sig ? `<span class="pil ${sig[1]}">${esc(sig[0])}</span>` : ''}</p>` : ''}</summary>
          ${r.length ? `<div class="schuif"><table><thead><tr><th>Datum</th><th class="n">Stand</th><th class="n">Verbruik</th><th class="n">Per dag</th><th>Hoe</th><th></th></tr></thead><tbody>${r.slice(0, 24).map((s) => `<tr><td>${esc(dat(s.datum))}</td><td class="n">${esc(mtGetal(s.stand))}</td><td class="n">${esc(mtGetal(s.verbruik))}</td><td class="n">${esc(mtGetal(s.per_dag, 2))}</td><td>${s.bron === 'foto' ? 'foto' : 'getypt'}${s.notitie ? ` · ${esc(s.notitie)}` : ''}</td><td><button type="button" class="stil" data-mtweg="${esc(s.id)}">Wissen</button></td></tr>`).join('')}</tbody></table></div>` : ''}
          <p><button type="button" class="stil" data-mtactief="${esc(m.id)}" data-nu="${m.actief ? 1 : 0}">${m.actief ? 'Niet meer in gebruik' : 'Terug in gebruik'}</button></p></details>`; }).join('') : '<p class="leeg">Nog geen meters. Voeg hieronder de eerste toe.</p>'}</div>
      ${actief.length ? `<div class="kaart"><h3 style="margin-top:0">Stand invoeren</h3><form id="mtstand"><div class="rij">
          <div style="flex:2 1 200px"><label>Meter</label><select name="meter">${actief.map((m) => `<option value="${esc(m.id)}"${voor.meter === m.id ? ' selected' : ''}>${esc(m.naam)} (${esc(m.eenheid)})</option>`).join('')}</select></div>
          <div><label>Datum</label><input type="date" name="datum" required max="${new Date().toISOString().slice(0, 10)}" value="${esc(voor.datum ?? new Date().toISOString().slice(0, 10))}"></div>
          <div><label>Stand</label><input name="stand" required inputmode="decimal" placeholder="bv. 1234,5" value="${esc(voor.stand ?? '')}"></div>
          <div style="flex:2 1 200px"><label>Notitie (mag leeg)</label><input name="notitie" maxlength="200" value="${esc(voor.notitie ?? '')}"></div></div>
          <p><label class="knop licht" style="display:inline-block;cursor:pointer">Foto van de teller laten aflezen<input type="file" id="mtfoto" accept="image/*" capture="environment" hidden></label> <span class="klein" id="mtfotouit">${voor.foto ?? 'De AI leest de stand af; de foto wordt niet bewaard. Kijk de stand na voor je bewaart.'}</span></p>
          <input type="hidden" name="bron" value="${voor.bron ?? 'manueel'}"><p><button>Stand bewaren</button></p></form></div>` : ''}
      <div class="kaart"><details${meters.length ? '' : ' open'}><summary><b>Meter toevoegen</b></summary><form id="mtnieuw"><div class="rij">
          <div style="flex:2 1 200px"><label>Naam</label><input name="naam" required maxlength="80" placeholder="bv. Hoofdteller water"></div>
          <div><label>Soort</label><select name="soort">${Object.entries(MT_SOORT).map(([k, [naam]]) => `<option value="${k}">${naam}</option>`).join('')}</select></div>
          <div><label>Eenheid</label><input name="eenheid" required maxlength="12" value="m³"></div><div><label>Meternummer</label><input name="nummer" maxlength="40"></div>
          <div><label>Van</label><select name="kavel"><option value="">het hele gebouw</option>${S.d.kavels.map((k) => `<option value="${esc(k.id)}">kavel ${esc(k.kavelnummer)}</option>`).join('')}</select></div></div><p><button class="stil">Meter toevoegen</button></p></form></details></div>`;
    const ok = (t) => `<div class="melding ok">${esc(t)}</div>`, mis = (e) => `<div class="melding fout">${esc(e.message ?? e)}</div>`;
    const nieuw = document.getElementById('mtnieuw');
    nieuw.soort.onchange = () => { nieuw.eenheid.value = MT_SOORT[nieuw.soort.value][1] || nieuw.eenheid.value; };
    nieuw.onsubmit = async (ev) => { ev.preventDefault(); try { await q(sb.from('meter').insert({ kantoor_id: S.kantoor.id, vme_id: v.id, naam: nieuw.naam.value.trim(), soort: nieuw.soort.value, eenheid: nieuw.eenheid.value.trim(), nummer: nieuw.nummer.value.trim() || null, kavel_id: nieuw.kavel.value || null })); teken(ok('Meter toegevoegd.')); } catch (e) { teken(mis(e)); } };
    doel.querySelectorAll('[data-mtactief]').forEach((k) => { k.onclick = async () => { try { await q(sb.from('meter').update({ actief: k.dataset.nu !== '1' }).eq('id', k.dataset.mtactief)); teken(); } catch (e) { teken(mis(e)); } }; });
    doel.querySelectorAll('[data-mtweg]').forEach((k) => { k.onclick = async () => { if (k.dataset.zeker !== '1') { k.dataset.zeker = '1'; k.textContent = 'Zeker wissen?'; return; } try { await q(sb.from('meterstand').delete().eq('id', k.dataset.mtweg)); teken(ok('Stand gewist.')); } catch (e) { teken(mis(e)); } }; });
    const f = document.getElementById('mtstand'); if (!f) return;
    const nu = () => ({ meter: f.meter.value, datum: f.datum.value, stand: f.stand.value, notitie: f.notitie.value, bron: f.bron.value });
    f.stand.oninput = () => { f.bron.value = 'manueel'; };   // wie de afgelezen stand verbetert, typt hem zelf
    document.getElementById('mtfoto').onchange = async (ev) => {
      const bestand = ev.target.files?.[0], uit = document.getElementById('mtfotouit'); if (!bestand) return;
      uit.textContent = 'De AI leest de foto…';
      try {
        const foto = await mtFoto(bestand), { data: { session } } = await sb.auth.getSession();
        const r = await fetch(`${SB_URL}/functions/v1/werkhulp`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: SB_KEY, Authorization: `Bearer ${session?.access_token ?? ''}` }, body: JSON.stringify({ actie: 'meter', media: 'image/jpeg', foto }) });
        const d = await r.json().catch(() => ({})); if (!r.ok || !d.meter) throw new Error(d?.fout ?? `De functie antwoordt niet (${r.status}).`);
        if (!d.meter.leesbaar) { uit.innerHTML = `<span style="color:var(--fout)">De stand is niet met zekerheid te lezen${d.meter.opmerking ? ` (${esc(d.meter.opmerking)})` : ''}. Typ ze zelf.</span>`; return; }
        const past = d.meter.meternummer ? actief.find((m) => m.nummer && m.nummer.replace(/\W/g, '').toLowerCase() === d.meter.meternummer.replace(/\W/g, '').toLowerCase()) : null;
        teken('', { ...nu(), meter: past?.id ?? f.meter.value, stand: String(d.meter.stand).replace('.', ','), bron: 'foto', foto: `Afgelezen: <b>${esc(mtGetal(d.meter.stand))}${d.meter.eenheid ? ` ${esc(d.meter.eenheid)}` : ''}</b>${d.meter.meternummer ? `, meternummer ${esc(d.meter.meternummer)}${past ? ' (deze meter gekozen)' : ''}` : ''}${d.meter.opmerking ? `. ${esc(d.meter.opmerking)}` : ''}. Kijk na en bewaar.` });
      } catch (e) { uit.innerHTML = `<span style="color:var(--fout)">${esc(e.message)}</span>`; }
    };
    f.onsubmit = async (ev) => {
      ev.preventDefault(); const stand = Number(f.stand.value.trim().replace(/\s/g, '').replace(',', '.'));
      if (!Number.isFinite(stand) || stand < 0) return teken(mis('De stand is geen getal.'), nu());
      const vorige = van(f.meter.value).find((s) => s.datum < f.datum.value);
      if (vorige && stand < Number(vorige.stand) && f.dataset.lager !== `${f.meter.value}:${stand}`) { const b = nu(); await teken(`<div class="melding fout">Deze stand (${esc(mtGetal(stand))}) is lager dan de vorige (${esc(mtGetal(vorige.stand))} op ${esc(dat(vorige.datum))}). Is de teller vervangen? Klik dan nog eens op "Stand bewaren".</div>`, b); const f2 = document.getElementById('mtstand'); if (f2) f2.dataset.lager = `${b.meter}:${stand}`; return; }
      try { await q(sb.from('meterstand').insert({ kantoor_id: S.kantoor.id, vme_id: v.id, meter_id: f.meter.value, datum: f.datum.value, stand, bron: f.bron.value === 'foto' ? 'foto' : 'manueel', notitie: f.notitie.value.trim() || null })); teken(ok('Stand bewaard.'), { meter: f.meter.value }); }
      catch (e) { teken(mis(/meterstand_meter_id_datum_key|duplicate/.test(e.message) ? 'Voor deze meter staat er al een stand op die datum. Wis die eerst of kies een andere datum.' : e), nu()); }
    };
  };
  await teken();
};

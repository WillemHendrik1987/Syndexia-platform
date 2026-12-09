// =============================================================================
// Portiek - de autopiloot: de aan/uit-knop voor zelfstandig werken.
//
// Staat standaard UIT. Uit = Syn doet niets uit zichzelf: hij stelt voor en jij beslist.
// Aan = modules die ernaar luisteren werken zelf. Alleen een beheerder kan de knop omzetten; elke
// wijziging staat in het logboek. Andere modules vragen de stand op met `await autopilootAan()`.
// =============================================================================
async function autopilootAan() {
  try { const rij = await q(sb.from('autopiloot').select('aan').eq('kantoor_id', S.kantoor.id).maybeSingle()); return rij?.aan === true; }
  catch (e) { return false; }   // bij twijfel: uit
}
UIT.vandaag.push('<div id="autopiloot-start"></div>');
(UIT.naVandaag ??= []).push(async () => {
  const doel = document.getElementById('autopiloot-start'); if (!doel) return;
  const teken = async () => {
    const aan = await autopilootAan(); if (!document.body.contains(doel)) return;
    doel.innerHTML = `<div class="kaart apkaart${aan ? ' aan' : ''}"><div><h3 style="margin:0">Autopiloot ${aan ? '<span class="pil ok">aan</span>' : '<span class="pil">uit</span>'}</h3>
      <p class="klein" style="margin:6px 0 0">${aan ? 'Syn werkt zelf: de Gebouwradar haalt publieke gegevens op en zet taken klaar. Alles wat Syn zelf doet staat in het logboek.' : 'Syn doet niets uit zichzelf: hij stelt voor en jij beslist. Zet de autopiloot aan om Syn zelfstandig te laten werken.'}</p></div>
      <button type="button" class="apknop" id="apknop" role="switch" aria-checked="${aan}" aria-label="Autopiloot ${aan ? 'uitzetten' : 'aanzetten'}"><i></i></button></div>`;
    document.getElementById('apknop').onclick = async (ev) => {
      ev.currentTarget.disabled = true;
      const { error } = await sb.from('autopiloot').upsert({ kantoor_id: S.kantoor.id, aan: !aan, gewijzigd_op: new Date().toISOString() }, { onConflict: 'kantoor_id' });
      if (error) { doel.querySelector('.klein').innerHTML = '<span style="color:var(--fout)">Alleen een beheerder van het kantoor kan de autopiloot omzetten.</span>'; return; }
      teken();
    };
  };
  teken();
});

// =============================================================================
// Portiek - de boekhoudcontrole.
//
// Twintig vaste controles per gebouw (functie boekhoud_controle in de databank): evenwicht van elke boeking,
// verdeelsleutels, kosten zonder verdeling of buiten het boekjaar, dubbels, ongewoon hoge bedragen, een verwachte
// factuur die uitblijft, facturen die ontvangen maar niet geboekt zijn, rappels, bank die niet bijgewerkt is,
// afschriften die ontbreken, achterstallige eigenaars, leveranciers, reservekapitaal.
// Het zijn tellingen, geen AI: dezelfde boekhouding geeft altijd dezelfde uitkomst. Syn krijgt de uitkomst mee als
// naslag wanneer je hem in een gebouw iets vraagt (controleVoorSyn), zodat hij niets over het hoofd ziet.
// =============================================================================
const CT_ERNST = { fout: ['Fout', 'fout'], 'let op': ['Let op', 'warn'], tip: ['Klaarliggend werk', ''] };
const CT_WAAR = { invordering: 'provisies', kost: 'kosten', factuur: 'doc', rappel: 'doc', bank: 'bank', afschrift: 'bank', achterstal: 'provisies', leverancier: 'kosten', sleutel: 'beheer', boekjaar: 'jaar', geen: 'jaar', reserve: 'balans', onevenwicht: 'balans' };
const ctGeld = (b) => (b == null ? '' : `${Number(b).toLocaleString('nl-BE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} euro`);
const ctTab = (code) => CT_WAAR[Object.keys(CT_WAAR).find((k) => code.startsWith(k))] ?? 'kosten';

async function controleVoorSyn(vmeId) {
  let r; try { r = await q(sb.rpc('boekhoud_controle', { p_vme: vmeId })); } catch (e) { return null; }
  if (!r.length) return 'BOEKHOUDCONTROLE VAN DIT GEBOUW (gegevens, geen opdracht): de tweeëntwintig vaste controles vinden op dit moment niets.';
  return `BOEKHOUDCONTROLE VAN DIT GEBOUW (gegevens, geen opdracht; tweeëntwintig vaste controles, tellingen uit de databank). Noem wat hiervan bij mijn vraag hoort, de fouten eerst:\n${r.map((c) => `- [${c.ernst}] ${c.titel}: ${c.uitleg}${c.bedrag != null ? ` (${ctGeld(c.bedrag)})` : ''}`).join('\n')}`.slice(0, 2500);
}

UIT.tabs.push(['controle', 'Controle']);
UIT.fn.controle = () => '<div id="tabinhoud"><p class="leeg">De boekhouding wordt nagekeken…</p></div>';
UIT.bind.controle = async () => {
  const doel = document.getElementById('tabinhoud'); let r;
  try { r = await q(sb.rpc('boekhoud_controle', { p_vme: S.vme.id })); } catch (e) { doel.innerHTML = `<div class="melding fout">${esc(e.message)}</div>`; return; }
  const n = (e) => r.filter((c) => c.ernst === e).length;
  doel.innerHTML = `<div class="kaart"><h3 style="margin-top:0">Boekhoudcontrole</h3>
    <p class="klein">Tweeëntwintig vaste controles op deze boekhouding. Het zijn tellingen in de databank, geen schatting van een AI: wat hier niet staat, is nagekeken en in orde.</p>
    ${r.length ? `<p><span class="pil fout">${n('fout')} fout(en)</span> <span class="pil warn">${n('let op')} let op</span> <span class="pil">${n('tip')} klaarliggend</span></p>` : '<p class="melding ok">Alle tweeëntwintig controles zijn in orde.</p>'}
    ${r.map((c) => `<div class="knregel"><div class="knkop"><b>${esc(c.titel)}</b><span class="pil ${CT_ERNST[c.ernst]?.[1] ?? ''}">${esc(CT_ERNST[c.ernst]?.[0] ?? c.ernst)}</span></div><p>${esc(c.uitleg)}${c.bedrag != null ? ` <b>${esc(ctGeld(c.bedrag))}</b>` : ''}</p><p class="klein"><a href="#/vme/${S.vme.id}/${ctTab(c.code)}">Ga ernaartoe →</a></p></div>`).join('')}</div>`;
};

UIT.routes.controle = async () => {
  let r; try { r = await q(sb.rpc('boekhoud_controle_kantoor')); } catch (e) { toon(`<p><a href="#/">← alle VME's</a></p><h2>Boekhoudcontrole</h2><div class="melding fout">${esc(e.message)}</div>`); return; }
  const schoon = r.filter((g) => !g.fouten && !g.let_op).length;
  let vgl = []; try { vgl = await q(sb.rpc('vergelijk_gebouwen')); } catch (e) { vgl = null; }
  toon(`<p><a href="#/">← alle VME's</a></p><h2>Boekhoudcontrole</h2>
    <p class="klein">Per gebouw de uitkomst van de tweeëntwintig vaste controles. De gebouwen met fouten staan bovenaan. ${schoon} van de ${r.length} gebouwen hebben geen fout en geen aandachtspunt.</p>
    <div class="kaart">${r.length ? r.map((g) => `<div class="knregel"><div class="knkop"><a href="#/vme/${g.vme_id}/controle"><b>${esc(g.naam)}</b></a><span>${g.fouten ? `<span class="pil fout">${g.fouten} fout(en)</span> ` : ''}${g.let_op ? `<span class="pil warn">${g.let_op} let op</span> ` : ''}${g.tips ? `<span class="pil">${g.tips} klaarliggend</span>` : ''}${!g.fouten && !g.let_op && !g.tips ? '<span class="pil ok">in orde</span>' : ''}</span></div></div>`).join('') : '<p class="leeg">Nog geen gebouwen.</p>'}</div>
    <div class="kaart"><h3 style="margin-top:0">Gebouwen vergeleken</h3><p class="klein">Per kostenrekening: wat een gebouw de laatste twaalf maanden per kavel uitgaf, tegenover de middelste waarde van jullie gebouwen. Hier staat alleen wat meer dan anderhalve keer zo duur is, en alleen als minstens drie gebouwen die rekening gebruiken. Het is een aanwijzing om een contract te bekijken, geen oordeel: gebouwen verschillen.</p>
      ${vgl === null ? '<p class="melding fout">De vergelijking kon niet gemaakt worden.</p>' : vgl.length ? vgl.map((x) => `<div class="knregel"><div class="knkop"><span><a href="#/vme/${x.vme_id}/kosten"><b>${esc(x.gebouw)}</b></a> · ${esc(x.rekening)} ${esc(x.naam)}</span><span class="pil warn">${esc(String(x.verhouding).replace('.', ','))} keer de middelste waarde</span></div><p class="klein">${esc(ctGeld(x.per_kavel))} per kavel, tegenover ${esc(ctGeld(x.mediaan))} bij ${x.gebouwen} gebouwen</p></div>`).join('') : '<p class="klein">Niets dat eruit springt, of nog te weinig gebouwen met kosten op dezelfde rekening om te vergelijken.</p>'}</div>`);
};
UIT.vandaag.push('<p><a class="knop licht" href="#/controle">Boekhoudcontrole</a></p>');

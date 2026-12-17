/* LP DAOUKRO — ESPACE DU PROFESSEUR PRINCIPAL : ÉQUIPE PÉDAGOGIQUE DE LA CLASSE (version 3.24)
 * Fil commun de la classe, messages privés PP ↔ professeur, demandes du PP avec suivi, équipe tirée de l'emploi du temps. */
'use strict';

const EQ = { onglet: 'fil', fil: 'CLASSE' };
const PLACE_LIB = { PP: 'Professeur principal', PROF: 'Professeur de la classe', LECTEUR: 'Consultation (direction)' };

async function pageEquipe(c, arg) {
  const k = arg ? decodeURIComponent(arg) : (EQ.classe || '');
  if (k && k !== EQ.classe) { EQ.classe = k; EQ.fil = 'CLASSE'; }
  c.innerHTML = '<div class="chargement">Chargement…</div>';
  let R;
  try { R = await api('equipeRef', { classe: EQ.classe || '', fil: EQ.fil }); } catch (e) { c.innerHTML = `<h1>👥 Équipe de classe</h1><div class="erreur">${esc(e.message)}</div>`; return; }
  if (!R.courante) { c.innerHTML = '<h1>👥 Équipe de classe</h1><div class="info">Vous n\'êtes rattaché à aucune classe (ni professeur principal, ni professeur à l\'emploi du temps).</div>'; return; }
  const C = R.courante; EQ.classe = C.code; EQ.fil = C.fil;
  const pp = C.place === 'PP', lect = C.place === 'LECTEUR';
  const nPriv = C.fils.filter(f => f.fil !== 'CLASSE').reduce((t, f) => t + f.nonLus, 0), nFil = (C.fils.find(f => f.fil === 'CLASSE') || {}).nonLus || 0;
  const aFaire = C.demandes.filter(d => d.pourMoi && !d.faitParMoi && d.statut === 'OUVERTE').length;
  const ong = [['fil', '💬 Fil de la classe' + (nFil ? ` <span class="pastille-n">${nFil}</span>` : '')]];
  if (!lect) ong.push(['prives', '✉ Messages privés' + (nPriv ? ` <span class="pastille-n">${nPriv}</span>` : '')]);
  ong.push(['demandes', '📌 Demandes' + (aFaire ? ` <span class="pastille-n">${aFaire}</span>` : '')], ['equipe', '👨‍🏫 L\'équipe']);
  if (!ong.some(o => o[0] === EQ.onglet)) EQ.onglet = 'fil';
  if (EQ.onglet === 'fil' && EQ.fil !== 'CLASSE') EQ.onglet = 'prives';
  c.innerHTML = `<h1>👥 Équipe de classe</h1>
    ${R.classes.length > 1 ? `<div class="eq-classes">${R.classes.map(x => `<a href="#/equipe/${encodeURIComponent(x.code)}" class="${x.code === C.code ? 'actif' : ''}">${esc(x.code)}${x.place === 'PP' ? ' ⭐' : ''}${x.nonLus ? ` <span class="pastille-n">${x.nonLus}</span>` : ''}</a>`).join('')}</div>` : ''}
    <div class="carte eq-tete"><div><b>${esc(C.libelle)}</b> <span class="aide">(${esc(C.code)})</span></div>
      <div class="aide">Professeur principal : <b>${esc(C.ppNom || 'non désigné')}</b> · ${C.membres.length} professeur(s) · vous : <b>${PLACE_LIB[C.place]}</b></div>
      ${!C.pp ? `<div class="alerte">Aucun professeur principal n'est désigné pour cette classe. ${role() === 'admin' ? 'Désignez-le dans Élèves → Élèves → « ⚙ Classes et montants ».' : 'L\'administrateur le désigne dans « Classes et montants ».'}</div>` : ''}
      ${lect ? '<div class="bandeau-charge">👁 Consultation seulement : le fil est réservé au professeur principal et aux professeurs de la classe. Les messages privés ne sont pas visibles.</div>' : ''}</div>
    <div class="onglets">${ong.map(([o, l]) => `<button data-eo="${o}" class="${o === EQ.onglet ? 'actif' : ''}">${l}</button>`).join('')}</div><div id="eq-z"></div>`;
  $$('[data-eo]', c).forEach(b => b.onclick = () => { EQ.onglet = b.dataset.eo; if (b.dataset.eo === 'fil') EQ.fil = 'CLASSE'; if (b.dataset.eo === 'prives') EQ.fil = !pp && C.pp ? filCle(C.moi, C.pp) : ''; pageEquipe(c); });
  const z = $('#eq-z', c), re = () => pageEquipe(c);
  if (EQ.onglet === 'fil') return filEquipe(z, C, re, true);
  if (EQ.onglet === 'prives') return privesEquipe(z, C, re);
  if (EQ.onglet === 'demandes') return demandesEquipe(z, C, re);
  return membresEquipe(z, C, c);
}

const filCle = (a, b) => 'P:' + [String(a).toUpperCase(), String(b).toUpperCase()].sort().join('|');

function bulleEq(m, C) {
  const moi = m.auteur === C.moi;
  return `<div class="eq-msg ${moi ? 'eq-moi' : ''} ${m.epingle ? 'epingle' : ''}"><div class="eq-qui">${moi ? 'Vous' : esc(m.nom)} · <span>${fr(m.le)} ${esc(m.le.slice(11, 16))}</span>${m.epingle ? ' · 📌' : ''}</div>
    ${m.texte ? `<div class="eq-txt">${esc(m.texte).replace(/\n/g, '<br>')}</div>` : ''}
    ${m.eleve ? `<a class="eq-eleve" href="#/eleve/${encodeURIComponent(m.eleve.id)}">🎓 ${esc(m.eleve.nom)}</a>` : ''}
    ${m.piece ? `<button class="btn petit secondaire" data-pj="${m.id}">📎 ${esc(m.pieceNom || 'Pièce jointe')}</button><div id="pj-${m.id}"></div>` : ''}
    ${C.place === 'PP' && m.fil === 'CLASSE' ? `<button class="eq-pin" data-pin="${m.id}" data-v="${m.epingle ? '' : '1'}">${m.epingle ? 'Retirer l\'épingle' : '📌 Épingler'}</button>` : ''}</div>`;
}

function filEquipe(z, C, re, commun) {
  const lect = C.place === 'LECTEUR';
  z.innerHTML = `${commun && C.epingles.length ? `<div class="eq-epingles"><b>📌 Épinglé</b>${C.epingles.map(m => `<div>${esc(m.texte || '📎 pièce jointe')} <span class="aide">— ${esc(m.nom)}, ${fr(m.le)}</span></div>`).join('')}</div>` : ''}
    <div class="eq-fil" id="eq-fil">${C.messages.map(m => bulleEq(m, C)).join('') || `<div class="info">${commun ? 'Aucun message. Écrivez le premier : une réunion, une information sur la classe, une question à l\'équipe…' : 'Aucun message pour le moment.'}</div>`}</div>
    ${lect ? '' : `<form class="carte eq-ecrire" id="eq-f"><textarea name="texte" rows="2" maxlength="2000" placeholder="${commun ? 'Message à toute l\'équipe de la classe…' : 'Votre message…'}"></textarea>
      <div class="actions"><select name="eleve" style="max-width:240px"><option value="">🎓 Mentionner un élève (facultatif)</option>${C.eleves.map(e => `<option value="${e.id}">${esc(e.nom)}</option>`).join('')}</select>
      <input type="file" id="eq-pf" accept="application/pdf,image/*" hidden><button type="button" class="btn petit secondaire" id="eq-pb">📎 Joindre</button><span class="aide" id="eq-pa"></span>
      <button class="btn vert">Envoyer</button></div></form>`}`;
  const f = $('#eq-fil', z); f.scrollTop = f.scrollHeight;
  brancherBulles(z, re);
  if (C.messages.length) api('equipeLu', { classe: C.code, fil: C.fil }).catch(() => {});
  if (lect) return;
  let piece = '', pieceNom = '';
  $('#eq-pb', z).onclick = () => $('#eq-pf', z).click();
  $('#eq-pf', z).onchange = async e => { const fi = e.target.files[0]; if (!fi) return;
    try { if (/^image\//.test(fi.type)) piece = await reduireDocument(fi); else { if (fi.size > 1000000) throw new Error('PDF trop lourd (1 Mo au plus).'); piece = await new Promise((ok, ko) => { const r = new FileReader(); r.onload = () => ok(r.result.replace(/^data:[^;]*;/, 'data:application/pdf;')); r.onerror = ko; r.readAsDataURL(fi); }); }
      pieceNom = fi.name; $('#eq-pa', z).textContent = '✔ ' + fi.name; } catch (er) { piece = ''; toast(er.message, 6000); } };
  const fo = $('#eq-f', z);
  fo.onsubmit = async e => { e.preventDefault(); const b = $('button.vert', fo); b.disabled = true;
    try { const r = await api('equipePoster', { classe: C.code, fil: C.fil, avec: C.fil === 'CLASSE' ? '' : C.fil.replace(/^P:/, '').split('|').find(m => m !== C.moi), texte: fo.texte.value, eleve: fo.eleve.value, piece, pieceNom });
      EQ.fil = r.fil; re(); } catch (er) { toast(er.message, 7000); b.disabled = false; } };
}
function brancherBulles(z, re) {
  $$('[data-pj]', z).forEach(b => b.onclick = async () => { const zz = $('#pj-' + b.dataset.pj, z); if (zz.innerHTML) { zz.innerHTML = ''; return; }
    try { const r = await api('equipePiece', { id: b.dataset.pj }), p = r.piece; zz.innerHTML = /^data:image/.test(p) ? `<img src="${p}" style="max-width:100%;border-radius:8px;margin-top:6px">` : `<a class="btn petit" href="${p}" download="${esc(r.nom || 'piece.pdf')}">⬇ Télécharger</a>`; } catch (e) { toast(e.message, 6000); } });
  $$('[data-pin]', z).forEach(b => b.onclick = async () => { try { toast((await api('equipeEpingler', { id: b.dataset.pin, oui: !!b.dataset.v })).message); re(); } catch (e) { toast(e.message, 6000); } });
}

function privesEquipe(z, C, re) {
  const pp = C.place === 'PP', fils = {}; C.fils.forEach(f => { if (f.fil !== 'CLASSE') fils[f.avec] = f; });
  const autres = pp ? C.membres.filter(m => !m.moi) : C.membres.filter(m => m.pp && !m.moi);
  if (!autres.length) { z.innerHTML = `<div class="info">${pp ? 'Aucun autre professeur à l\'emploi du temps de la classe.' : 'Aucun professeur principal désigné : pas de messages privés.'}</div>`; return; }
  if (!pp && !EQ.fil) EQ.fil = filCle(C.moi, autres[0].matricule);
  if (EQ.fil && EQ.fil !== 'CLASSE' && C.fil === EQ.fil) {
    const avec = EQ.fil.replace(/^P:/, '').split('|').find(m => m !== C.moi), m = C.membres.find(x => x.matricule === avec) || { nom: avec };
    z.innerHTML = `<div class="actions" style="margin-bottom:6px">${pp ? '<button class="btn petit secondaire" id="eq-ret">← Toutes les conversations</button>' : ''}<b>Conversation avec ${esc(m.nom)}</b></div><div id="eq-pz"></div>`;
    if ($('#eq-ret', z)) $('#eq-ret', z).onclick = () => { EQ.fil = ''; re(); };
    return filEquipe($('#eq-pz', z), C, re, false);
  }
  if (EQ.fil && EQ.fil !== 'CLASSE' && C.fil !== EQ.fil) {   // nouvelle conversation : le serveur ne connaît pas encore ce fil
    const avec = EQ.fil.replace(/^P:/, '').split('|').find(m => m !== C.moi), m = C.membres.find(x => x.matricule === avec) || { nom: avec };
    z.innerHTML = `<div class="actions" style="margin-bottom:6px">${pp ? '<button class="btn petit secondaire" id="eq-ret">← Toutes les conversations</button>' : ''}<b>Conversation avec ${esc(m.nom)}</b></div><div id="eq-pz"></div>`;
    if ($('#eq-ret', z)) $('#eq-ret', z).onclick = () => { EQ.fil = ''; re(); };
    return filEquipe($('#eq-pz', z), Object.assign({}, C, { fil: EQ.fil, messages: [], epingles: [] }), re, false);
  }
  z.innerHTML = `<p class="aide">Échanges privés entre vous et chaque professeur de la classe : seuls vous deux les lisez.</p>
    ${autres.map(m => { const f = fils[m.matricule]; return `<div class="carte eq-conv" data-av="${m.matricule}"><div class="par-mat-t"><span>${avatar(m.matricule, m.nom, 'petit')} <b>${esc(m.nom)}</b></span>${f && f.nonLus ? `<span class="pastille-n">${f.nonLus}</span>` : ''}</div>
      <div class="aide">${esc(m.matieres.join(', ') || '—')}${f ? ` · ${f.n} message(s), dernier le ${fr(f.dernier)} ${esc(f.dernier.slice(11, 16))}` : ' · aucun message'}${m.compte ? '' : ' · pas encore inscrit dans l\'application'}</div></div>`; }).join('')}`;
  $$('[data-av]', z).forEach(d => d.onclick = () => { EQ.fil = filCle(C.moi, d.dataset.av); re(); });
}

function demandesEquipe(z, C, re) {
  const pp = C.place === 'PP', profs = C.membres.filter(m => !m.moi);
  z.innerHTML = `${pp ? `<form class="carte" id="eq-df"><b>📌 Nouvelle demande à l'équipe</b>
      <textarea name="texte" rows="2" maxlength="500" required placeholder="ex. Merci de saisir vos notes du semestre 1 / Donnez votre appréciation sur l'élève X"></textarea>
      <div class="ligne"><div><label>À faire avant le (facultatif)</label><input type="date" name="echeance"></div></div>
      <label>Destinataires</label><div class="eq-cibles">${profs.map(m => `<label class="case"><input type="checkbox" value="${m.matricule}" checked> ${esc(m.nom)} <span class="aide">${esc(m.matieres.join(', '))}</span></label>`).join('')}</div>
      <div class="actions"><button class="btn vert">Envoyer la demande</button></div></form>` : ''}
    ${C.demandes.map(d => { const faits = d.cibles.filter(x => x.fait).length, moi = d.cibles.find(x => x.matricule === C.moi);
      return `<div class="carte ${d.statut === 'CLOSE' ? 'eq-close' : ''}"><div class="par-mat-t"><b>${esc(d.texte)}</b><span class="badge ${d.statut === 'CLOSE' ? 'C' : faits === d.cibles.length ? 'P' : 'attente'}">${d.statut === 'CLOSE' ? 'close' : faits + ' / ' + d.cibles.length + ' fait(s)'}</span></div>
        <div class="aide">De ${esc(d.auteur)}, le ${fr(d.le)}${d.echeance ? ` · <b>avant le ${fr(d.echeance)}</b>` : ''}${d.relanceLe ? ` · relancé le ${fr(d.relanceLe)}` : ''}</div>
        ${pp || C.place === 'LECTEUR' ? `<div class="eq-suivi">${d.cibles.map(x => `<div>${x.fait ? '✅' : '⏳'} ${esc(x.nom)}${x.fait ? ` <span class="aide">le ${fr(x.le)}${x.reponse ? ' — « ' + esc(x.reponse) + ' »' : ''}</span>` : ''}</div>`).join('')}</div>` : ''}
        ${pp ? `<div class="actions">${d.statut === 'OUVERTE' && faits < d.cibles.length ? `<button class="btn petit" data-rl="${d.id}">🔔 Relancer ceux qui n'ont pas répondu</button>` : ''}<button class="btn petit secondaire" data-cl="${d.id}" data-v="${d.statut === 'CLOSE' ? '1' : ''}">${d.statut === 'CLOSE' ? 'Rouvrir' : 'Clore'}</button></div>` : ''}
        ${moi && d.statut === 'OUVERTE' ? (moi.fait ? `<div class="actions"><span class="badge P">✔ Fait le ${fr(moi.le)}</span>${moi.reponse ? ` <span class="aide">« ${esc(moi.reponse)} »</span>` : ''}<button class="btn petit secondaire" data-fx="${d.id}">Annuler</button></div>`
          : `<div class="actions"><input data-rp="${d.id}" placeholder="Réponse (facultative)" maxlength="300" style="flex:1;min-width:180px"><button class="btn petit vert" data-fa="${d.id}">✔ C'est fait</button></div>`) : ''}</div>`; }).join('') || `<div class="info">${pp ? 'Aucune demande envoyée.' : 'Aucune demande du professeur principal.'}</div>`}`;
  const go = async (a, q, b) => { b.disabled = true; try { toast((await api(a, q)).message, 5000); re(); } catch (e) { toast(e.message, 7000); b.disabled = false; } };
  const f = $('#eq-df', z);
  if (f) f.onsubmit = e => { e.preventDefault(); go('equipeDemande', { classe: C.code, texte: f.texte.value, echeance: f.echeance.value, cibles: $$('.eq-cibles input:checked', f).map(i => i.value) }, $('button.vert', f)); };
  $$('[data-rl]', z).forEach(b => b.onclick = () => go('equipeRelancer', { id: b.dataset.rl }, b));
  $$('[data-cl]', z).forEach(b => b.onclick = () => go('equipeClore', { id: b.dataset.cl, rouvrir: !!b.dataset.v }, b));
  $$('[data-fa]', z).forEach(b => b.onclick = () => go('equipeFait', { id: b.dataset.fa, reponse: ($(`[data-rp="${b.dataset.fa}"]`, z) || {}).value || '' }, b));
  $$('[data-fx]', z).forEach(b => b.onclick = () => go('equipeFait', { id: b.dataset.fx, annuler: true }, b));
}

function membresEquipe(z, C, c) {
  const pp = C.place === 'PP';
  z.innerHTML = `<p class="aide">L'équipe est tirée automatiquement des matières de la classe et de l'emploi du temps en cours.</p>
    <div class="table-defil"><table><thead><tr><th>Professeur</th><th>Matière(s)</th><th class="n">H / sem.</th><th>Application</th><th></th></tr></thead><tbody>
    ${C.membres.map(m => `<tr><td>${avatar(m.matricule, m.nom, 'petit')} <b>${esc(m.nom)}</b>${m.pp ? ' <span class="badge P">PP</span>' : ''}${m.moi ? ' <span class="aide">(vous)</span>' : ''}</td><td>${esc(m.matieres.join(', ') || '—')}</td><td class="n">${m.heures ? nb(m.heures) : '—'}</td>
      <td>${m.compte ? '<span class="badge P">inscrit</span>' : '<span class="badge attente">pas encore inscrit</span>'}</td>
      <td>${!m.moi && C.place !== 'LECTEUR' && (pp || m.pp) ? `<button class="btn petit" data-ms="${m.matricule}">💬 Message</button>` : ''}</td></tr>`).join('')}</tbody></table></div>
    ${C.membres.some(m => !m.compte) ? '<p class="aide">Un professeur « pas encore inscrit » ne reçoit ni les messages ni les notifications : invitez-le à faire sa « Première connexion ».</p>' : ''}`;
  $$('[data-ms]', z).forEach(b => b.onclick = () => { EQ.onglet = 'prives'; EQ.fil = filCle(C.moi, b.dataset.ms); pageEquipe(c); });
}

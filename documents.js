/* LP DAOUKRO — DEMANDES DE DOCUMENTS ADMINISTRATIFS (version 3.24)
 * Personnel : demande → censeur (préparation) → directeur (signature dans l'application ou à la main).
 * Élèves : parent (espace parents) ou éducateur (guichet) → éducateur de la classe → directeur. */
'use strict';

const BADGE_DOC = { 'PRÉPARATION': 'attente', 'SIGNATURE': 'attente', 'SIGNATURE MAIN': 'attente', 'PRÊT': 'P', 'RETIRÉ': 'P', 'REFUSÉ': 'A', 'ANNULÉ': 'C' };
const MOIS_FR = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'];
const dateLongue = s => { const p = String(s || '').slice(0, 10).split('-'); return p.length === 3 ? `${+p[2] === 1 ? '1er' : +p[2]} ${MOIS_FR[+p[1] - 1]} ${p[0]}` : ''; };

async function pageDocuments(c, arg) {
  c.innerHTML = '<div class="chargement">Chargement…</div>';
  const R = await api('docsRef', {});
  const ong = [['demande', '➕ Demander'], ['mes', '📄 Mes demandes']];
  if (R.guichet) ong.push(['guichet', '🏫 Pour un élève']);
  if (R.prepare || R.signe) ong.push(['traiter', '✅ À traiter' + (R.aTraiter ? ` (${R.aTraiter})` : '')]);
  if (R.voitRegistre) ong.push(['registre', '📚 Registre']);
  if (R.admin) ong.push(['modeles', '⚙ Modèles']);
  const mes = R.demandes.filter(d => d.moi && d.cible === 'PERSONNEL');
  const o = ong.some(x => x[0] === arg) ? arg : R.aTraiter ? 'traiter' : mes.some(d => !['REFUSÉ', 'ANNULÉ', 'RETIRÉ'].includes(d.statut)) ? 'mes' : 'demande';
  c.innerHTML = `<h1>🗂 Documents administratifs</h1><div class="onglets">${ong.map(([k, l]) => `<a href="#/documents/${k}" class="${k === o ? 'actif' : ''}">${l}</a>`).join('')}</div><div id="dc-z"></div>`;
  const z = $('#dc-z', c), re = () => pageDocuments(c, o);
  if (o === 'demande') return formulaireDoc(z, R, R.types.filter(t => t.cible === 'PERSONNEL'), null, () => { location.hash = '#/documents/mes'; });
  if (o === 'guichet') return guichetDoc(z, R);
  if (o === 'modeles') return modelesDoc(z);
  let L;
  if (o === 'mes') L = mes;
  else if (o === 'traiter') L = R.demandes.filter(d => (d.peutPreparer && ['PRÉPARATION', 'SIGNATURE MAIN'].includes(d.statut)) || (d.peutPreparer && d.statut === 'PRÊT' && d.mode === 'MAIN') || (d.peutSigner && d.statut === 'SIGNATURE'));
  else L = R.demandes;
  const filtre = o === 'registre' ? `<div class="ligne"><div><input id="dc-q" placeholder="Rechercher : nom, numéro, document, classe"></div><div style="flex:0 0 auto"><select id="dc-c"><option value="">Personnel et élèves</option><option value="PERSONNEL">Personnel</option><option value="ELEVE">Élèves</option></select></div><div style="flex:0 0 auto"><button class="btn secondaire" id="dc-pr">🖨 Imprimer le registre</button></div></div>` : '';
  z.innerHTML = filtre + '<div id="dc-l"></div>';
  const dessiner = () => {
    const q = normal(($('#dc-q', z) || {}).value || ''), ci = ($('#dc-c', z) || {}).value || '';
    const V = L.filter(d => (!ci || d.cible === ci) && (!q || normal([d.nom, d.numero, d.titre, d.classe, d.demandeur].join(' ')).includes(q)));
    $('#dc-l', z).innerHTML = V.map(d => carteDoc(d, R, o)).join('') || `<div class="info">${o === 'mes' ? 'Aucune demande. Touchez « ➕ Demander ».' : o === 'traiter' ? 'Rien à traiter pour le moment.' : 'Aucun document.'}</div>`;
    brancherDocs($('#dc-l', z), R, re, o);
  };
  dessiner();
  if ($('#dc-q', z)) { $('#dc-q', z).oninput = dessiner; $('#dc-c', z).onchange = dessiner; $('#dc-pr', z).onclick = () => imprimerRegistreDocs(L); }
}

function carteDoc(d, R, o) {
  const act = [], gere = d.peutPreparer || d.peutSigner;
  if (d.statut === 'PRÉPARATION' && d.peutPreparer && o !== 'mes') act.push(`<button class="btn petit" data-dp="${d.id}">✏ Préparer le document</button>`);
  if (d.statut === 'SIGNATURE' && d.peutSigner && o !== 'mes') act.push(`<button class="btn petit secondaire" data-va="${d.id}">👁 Aperçu</button><button class="btn petit vert" data-sg="${d.id}" data-v="SIGNER">✍ Signer dans l'application</button><button class="btn petit" data-sg="${d.id}" data-v="MAIN">🖊 Signer à la main</button><button class="btn petit rouge" data-rf="${d.id}">❌ Refuser</button>`);
  if (d.statut === 'SIGNATURE' && d.peutPreparer && !d.peutSigner && o !== 'mes') act.push(`<button class="btn petit secondaire" data-dp="${d.id}">✏ Corriger le texte</button>`);
  if (d.statut === 'SIGNATURE MAIN' && gere) act.push(`<button class="btn petit" data-im="${d.id}">🖨 Imprimer pour signature</button><button class="btn petit vert" data-et="${d.id}" data-v="SIGNE_MAIN">✔ Signé, à retirer</button>`);
  if (d.statut === 'PRÊT' && d.mode === 'MAIN' && d.peutPreparer) act.push(`<button class="btn petit vert" data-et="${d.id}" data-v="RETIRE">✔ Remis à l'intéressé</button>`);
  if (['PRÊT', 'RETIRÉ'].includes(d.statut) && (d.mode === 'APPLI' || gere)) act.push(`<button class="btn petit ${d.mode === 'APPLI' ? 'vert' : 'secondaire'}" data-im="${d.id}">${d.mode === 'APPLI' ? '⬇ Télécharger / imprimer' : '🖨 Réimprimer'}</button>`);
  if (d.moi && ['PRÉPARATION', 'SIGNATURE'].includes(d.statut)) act.push(`<button class="btn petit secondaire" data-an="${d.id}">Annuler ma demande</button>`);
  if (o === 'registre' && d.peutSigner && ['PRÊT', 'RETIRÉ', 'SIGNATURE MAIN'].includes(d.statut)) act.push(`<button class="btn petit secondaire" data-an="${d.id}" data-emis="1">Annuler le document</button>`);
  const det = (d.champs || []).filter(ch => d.details[ch.k]).map(ch => `${esc(ch.lib)} : <b>${esc(ch.type === 'date' ? fr(d.details[ch.k]) : d.details[ch.k])}</b>`).join(' · ');
  const etat = d.statut === 'PRÊT' && d.mode === 'MAIN' ? `prêt — original à retirer ${d.cible === 'ELEVE' ? 'auprès de l\'éducateur' : 'auprès du censeur'}` : d.statut === 'PRÊT' && d.mode === 'APPLI' ? 'prêt — signé dans l\'application' : d.statutLib;
  return `<div class="carte dc-c ${['PRÊT', 'RETIRÉ'].includes(d.statut) ? 'au-ok' : ''}"><div class="par-mat-t"><b>${esc(d.titre)}</b><span class="badge ${BADGE_DOC[d.statut] || 'C'}">${esc(etat)}</span></div>
    <div><b>${esc(d.nom)}</b>${d.cible === 'ELEVE' ? ` · ${esc(d.classe)}` : d.fonction ? ` · ${esc(d.fonction)}` : ''}${d.numero ? ` · <b>N° ${esc(d.numero)}</b>` : ''}</div>
    <div class="aide">Demandé le ${fr(d.le)}${d.cible === 'ELEVE' || !d.moi ? ` par ${esc(d.demandeur)}${d.source === 'GUICHET' ? ' (guichet)' : ''}` : ''} · ${d.exemplaires} exemplaire(s)${d.motif ? ` · motif : « ${esc(d.motif)} »` : ''}</div>
    ${det ? `<div class="aide">${det}</div>` : ''}
    ${d.preparePar ? `<div class="aide">Préparé par ${esc(d.preparePar)} le ${fr(d.prepareLe)}${d.signePar ? ` · ${d.mode === 'MAIN' ? 'signature à la main décidée' : 'signé'} par ${esc(d.signePar)} le ${fr(d.signeLe)}` : ''}${d.retireLe ? ` · retiré le ${fr(d.retireLe)}` : ''}</div>` : ''}
    ${d.note ? `<div class="cr-annot">${esc(d.note)}</div>` : ''}
    ${d.statut === 'SIGNATURE' && d.peutSigner && o !== 'mes' && d.texte ? `<details><summary class="aide">Lire le texte du document</summary><div class="dc-texte">${esc(d.texte).replace(/\n/g, '<br>')}</div></details>` : ''}
    ${act.length ? `<div class="actions">${act.join('')}</div>` : ''}<div id="dc-ed-${d.id}"></div></div>`;
}

function brancherDocs(z, R, re, o) {
  const trouve = id => R.demandes.find(d => d.id === id);
  const go = async (q, b) => { b.disabled = true; try { const r = await api('docTraiter', q); toast(r.message, 6000); re(); return r; } catch (e) { toast(e.message, 8000); b.disabled = false; } };
  $$('[data-dp]', z).forEach(b => b.onclick = () => editeurDoc($('#dc-ed-' + b.dataset.dp, z), trouve(b.dataset.dp), re));
  $$('[data-va]', z).forEach(b => b.onclick = async () => { try { const d = trouve(b.dataset.va); await imprimerDocAdmin(Object.assign({}, await api('docImprimer', { id: d.id }), { projet: true })); } catch (e) { toast(e.message, 6000); } });
  $$('[data-sg]', z).forEach(b => b.onclick = () => {
    const d = trouve(b.dataset.sg), appli = b.dataset.v === 'SIGNER';
    if (!confirm(appli ? `Signer « ${d.titre} » de ${d.nom} avec votre signature et votre cachet enregistrés ?\n\nLe document recevra un numéro de registre et sera aussitôt téléchargeable par le demandeur.`
      : `Signer « ${d.titre} » de ${d.nom} à la main ?\n\nLe document reçoit un numéro de registre ; ${d.cible === 'ELEVE' ? 'l\'éducateur' : 'le censeur'} l'imprime, vous le signez sur papier, puis il le marque « Signé, à retirer ».`)) return;
    go({ id: d.id, etape: b.dataset.v }, b);
  });
  $$('[data-rf]', z).forEach(b => b.onclick = () => { const m = prompt('Raison du refus (le demandeur la recevra) :', ''); if (m === null) return; go({ id: b.dataset.rf, etape: 'REFUSER', note: m }, b); });
  $$('[data-et]', z).forEach(b => b.onclick = () => go({ id: b.dataset.et, etape: b.dataset.v }, b));
  $$('[data-an]', z).forEach(b => b.onclick = () => {
    const emis = !!b.dataset.emis, m = prompt(emis ? 'Annuler ce document délivré ? Son QR code le signalera comme non valable.\nRaison :' : 'Annuler cette demande ? Raison (facultative) :', ''); if (m === null) return;
    go({ id: b.dataset.an, etape: 'ANNULER', note: m }, b);
  });
  $$('[data-im]', z).forEach(b => b.onclick = async () => { b.disabled = true; try { await imprimerDocAdmin(await api('docImprimer', { id: b.dataset.im })); } catch (e) { toast(e.message, 7000); } b.disabled = false; });
}

/** Préparation : texte pré-rempli, modifiable, puis transmis au directeur. */
async function editeurDoc(z, d, re) {
  if (z.innerHTML) { z.innerHTML = ''; return; }
  z.innerHTML = '<div class="chargement">Préparation du texte…</div>';
  try {
    const T = await api('docTraiter', { id: d.id, etape: 'TEXTE' });
    z.innerHTML = `<div class="dc-ed"><label>Texte du document (modifiable)</label><textarea rows="10" id="dc-tx-${d.id}">${esc(T.texte)}</textarea>
      <p class="aide">Les « …… » signalent une information absente du fichier : complétez-la directement dans le texte. Une ligne vide sépare deux paragraphes.</p>
      <div class="actions"><button class="btn petit secondaire" data-x="apercu">👁 Aperçu</button><button class="btn petit secondaire" data-x="origine">↺ Texte proposé</button>
      <button class="btn petit vert" data-x="envoyer">➡ Transmettre au directeur</button><button class="btn petit rouge" data-x="refuser">❌ Refuser la demande</button></div></div>`;
    const tx = $('textarea', z);
    $('[data-x="origine"]', z).onclick = () => { if (confirm('Remplacer le texte par le texte proposé automatiquement ?')) tx.value = T.propose; };
    $('[data-x="apercu"]', z).onclick = async () => { try { const I = await api('docImprimer', { id: d.id }); I.texte = tx.value; I.projet = true; await imprimerDocAdmin(I); } catch (e) { toast(e.message, 6000); } };
    $('[data-x="refuser"]', z).onclick = async e => { const m = prompt('Raison du refus (le demandeur la recevra) :', ''); if (m === null) return; e.target.disabled = true;
      try { toast((await api('docTraiter', { id: d.id, etape: 'REFUSER', note: m })).message, 6000); re(); } catch (er) { toast(er.message, 7000); e.target.disabled = false; } };
    $('[data-x="envoyer"]', z).onclick = async e => { e.target.disabled = true;
      try { let r = await api('docTraiter', { id: d.id, etape: 'PREPARER', texte: tx.value });
        if (r.manque) { if (!confirm(r.message + '\n\nTransmettre quand même ?')) { e.target.disabled = false; return; } r = await api('docTraiter', { id: d.id, etape: 'PREPARER', texte: tx.value, malgre: true }); }
        toast(r.message, 6000); re(); } catch (er) { toast(er.message, 7000); e.target.disabled = false; } };
  } catch (e) { z.innerHTML = `<div class="erreur">${esc(e.message)}</div>`; }
}

/** Formulaire de demande (personnel pour soi-même, ou élève au guichet). */
function formulaireDoc(z, R, types, eleve, apres) {
  if (!types.length) { z.innerHTML = '<div class="info">Aucun document disponible pour le moment.</div>'; return; }
  z.innerHTML = `<form class="carte" id="dc-f">
    ${eleve ? `<p>Élève : <b>${esc(eleve.nom)}</b> (${esc(eleve.classe)})</p>` : `<p class="aide">Le document sera établi au nom de <b>${esc(R.moi.nom)}</b>, matricule ${esc(R.moi.matricule)}${R.moi.fonction ? ', ' + esc(R.moi.fonction) : ''}${R.moi.priseService ? `, en service depuis le ${esc(R.moi.priseService)}` : ''}.</p>`}
    <label>Document *</label><select name="type" required><option value="">— choisir —</option>${types.map(t => `<option value="${t.code}">${esc(t.titre.charAt(0) + t.titre.slice(1).toLowerCase())}</option>`).join('')}</select>
    <div id="dc-ch"></div>
    <label>À quoi servira-t-il ?${eleve ? '' : ' *'}</label><input name="motif" maxlength="200" ${eleve ? '' : 'required'} placeholder="ex. dossier de banque, constitution de dossier…">
    <label>Nombre d'exemplaires</label><select name="ex">${[1, 2, 3, 4, 5].map(n => `<option>${n}</option>`).join('')}</select>
    <div class="actions"><button class="btn vert">Envoyer la demande</button></div></form>
    <p class="aide">${eleve ? 'Vous préparez ensuite le document dans « ✅ À traiter », puis le directeur le signe.' : 'Le censeur prépare le document, puis le directeur le signe dans l\'application ou à la main. Vous êtes prévenu à chaque étape.'}</p>`;
  const f = $('#dc-f', z);
  f.type.onchange = () => { const t = types.find(x => x.code === f.type.value);
    $('#dc-ch', z).innerHTML = t && t.champs.length ? t.champs.map(ch => `<label>${esc(ch.lib)} *</label><input data-ch="${ch.k}" ${ch.type === 'date' ? 'type="date"' : 'maxlength="200"'} required>`).join('') : ''; };
  f.onsubmit = async e => { e.preventDefault(); const b = $('button.vert', f); b.disabled = true;
    const details = {}; $$('[data-ch]', f).forEach(i => { details[i.dataset.ch] = i.value; });
    try { const r = await api('docDemander', { type: f.type.value, motif: f.motif.value, exemplaires: +f.ex.value, details, id_eleve: eleve ? eleve.id : '' }); toast(r.message, 6000); apres(r); }
    catch (er) { toast(er.message, 8000); b.disabled = false; } };
}

/** Guichet : l'éducateur enregistre la demande d'un élève ou d'un parent venu au bureau. */
async function guichetDoc(z, R) {
  z.innerHTML = '<div class="chargement">Chargement des élèves…</div>';
  let L = [];
  try { const E = await api('elevesListe', {}); L = (E.eleves || []).filter(e => !['SORTI', 'TRANSFÉRÉ'].includes(e.situation)); } catch (e) { z.innerHTML = `<div class="erreur">${esc(e.message)}</div>`; return; }
  const classes = [...new Set(L.map(e => e.classe))].sort();
  z.innerHTML = `<div class="carte"><label>Classe</label><select id="dc-cl"><option value="">— choisir —</option>${classes.map(k => `<option>${esc(k)}</option>`).join('')}</select>
    <label>Élève</label><select id="dc-el" disabled><option value="">— choisir d'abord la classe —</option></select></div><div id="dc-gf"></div>`;
  $('#dc-cl', z).onchange = e => { const k = e.target.value, s = $('#dc-el', z);
    s.innerHTML = '<option value="">— choisir —</option>' + L.filter(x => x.classe === k).sort((a, b) => cmp(a.nom + a.prenoms, b.nom + b.prenoms)).map(x => `<option value="${x.id}">${esc(x.nom)} ${esc(x.prenoms)}</option>`).join('');
    s.disabled = !k; $('#dc-gf', z).innerHTML = ''; if (k && typeof enChargeC === 'function' && !enChargeC(k)) $('#dc-gf', z).innerHTML = '<div class="bandeau-charge">👁 Cette classe n\'est pas dans votre charge : c\'est son éducateur qui enregistre la demande.</div>'; };
  $('#dc-el', z).onchange = e => { const x = L.find(y => y.id === e.target.value); if (!x) { $('#dc-gf', z).innerHTML = ''; return; }
    formulaireDoc($('#dc-gf', z), R, R.types.filter(t => t.cible === 'ELEVE'), { id: x.id, nom: x.nom + ' ' + x.prenoms, classe: x.classe }, () => { location.hash = '#/documents/traiter'; }); };
}

/** Modèles : l'administrateur modifie le texte des documents et en ajoute. */
async function modelesDoc(z) {
  z.innerHTML = '<div class="chargement">Chargement…</div>';
  const D = await api('docTypes', {});
  z.innerHTML = `<p class="aide">Champs automatiques à placer dans le texte : <b>personnel</b> ${D.variables.PERSONNEL.split(' ').map(v => `<code>{${v}}</code>`).join(' ')} — <b>élèves</b> ${D.variables.ELEVE.split(' ').map(v => `<code>{${v}}</code>`).join(' ')} — <b>tous</b> ${D.variables.TOUS.split(' ').map(v => `<code>{${v}}</code>`).join(' ')}.
    <code>{e}</code> ajoute un « e » au féminin (présent<b>{e}</b>), <code>{e_dir}</code> de même pour le directeur (soussigné<b>{e_dir}</b>). Le nom du ministère se règle dans Administration → Établissement.</p>
    <div class="actions"><button class="btn" id="dc-nv">➕ Nouveau type de document</button></div><div id="dc-mf"></div>
    ${D.types.map(t => `<div class="carte"><div class="par-mat-t"><b>${esc(t.titre)}</b><span class="badge ${t.actif ? 'P' : 'C'}">${t.actif ? 'proposé' : 'masqué'}</span></div>
      <div class="aide">${t.cible === 'ELEVE' ? 'Élèves' : 'Personnel'}${t.defaut ? (t.modifie ? ' · texte modifié' : ' · texte d\'origine') : ' · ajouté'}${t.champs.length ? ' · à remplir par le demandeur : ' + t.champs.map(ch => esc(ch.lib)).join(', ') : ''}</div>
      <div class="actions"><button class="btn petit secondaire" data-md="${t.code}">✏ Modifier</button>${t.defaut && t.modifie ? `<button class="btn petit secondaire" data-rt="${t.code}">↺ Texte d'origine</button>` : ''}</div></div>`).join('')}`;
  const form = t => {
    t = t || { code: '', cible: 'PERSONNEL', titre: '', texte: '', champs: [], actif: true, defaut: false };
    $('#dc-mf', z).innerHTML = `<form class="carte" id="dc-mfm"><h3 style="margin-top:0">${t.code ? 'Modifier : ' + esc(t.titre) : 'Nouveau type de document'}</h3>
      <div class="ligne"><div><label>Titre *</label><input name="titre" value="${esc(t.titre)}" maxlength="80" required placeholder="ATTESTATION DE …"></div>
      <div style="flex:0 0 200px"><label>Pour</label><select name="cible" ${t.defaut ? 'disabled' : ''}><option value="PERSONNEL" ${t.cible === 'PERSONNEL' ? 'selected' : ''}>le personnel</option><option value="ELEVE" ${t.cible === 'ELEVE' ? 'selected' : ''}>les élèves</option></select></div></div>
      <label>Texte *</label><textarea name="texte" rows="9" required>${esc(t.texte)}</textarea>
      <label>Informations à demander au demandeur (une par ligne, ex. « Lieu de la mission »)</label><textarea name="champs" rows="3">${esc(t.champs.map(ch => ch.lib + (ch.type === 'date' ? ' (date)' : '')).join('\n'))}</textarea>
      <p class="aide">Chaque information devient un champ automatique : <code>{champ1}</code>, <code>{champ2}</code>… dans l'ordre (ou le nom existant pour les documents d'origine). Ajoutez « (date) » pour une date.</p>
      <label class="case"><input type="checkbox" name="actif" ${t.actif ? 'checked' : ''}> Proposé dans la liste des demandes</label>
      <div class="actions"><button class="btn vert">Enregistrer</button><button type="button" class="btn secondaire" id="dc-mx">Fermer</button></div></form>`;
    const f = $('#dc-mfm', z); f.scrollIntoView({ behavior: 'smooth' });
    $('#dc-mx', z).onclick = () => { $('#dc-mf', z).innerHTML = ''; };
    f.onsubmit = async e => { e.preventDefault(); const b = $('button.vert', f); b.disabled = true;
      const champs = f.champs.value.split('\n').map(x => x.trim()).filter(Boolean).map((x, i) => { const d = /\(date\)\s*$/i.test(x), lib = x.replace(/\(date\)\s*$/i, '').trim(); const old = (t.champs || [])[i]; return { k: old ? old.k : 'champ' + (i + 1), lib, type: d ? 'date' : '' }; });
      try { toast((await api('docEnregistrerType', { code: t.code, cible: f.cible.value, titre: f.titre.value, texte: f.texte.value, champs, actif: f.actif.checked })).message, 5000); modelesDoc(z); }
      catch (er) { toast(er.message, 7000); b.disabled = false; } };
  };
  $('#dc-nv', z).onclick = () => form(null);
  $$('[data-md]', z).forEach(b => b.onclick = () => form(D.types.find(t => t.code === b.dataset.md)));
  $$('[data-rt]', z).forEach(b => b.onclick = async () => { if (!confirm('Rétablir le texte d\'origine de ce document ?')) return; try { toast((await api('docEnregistrerType', { code: b.dataset.rt, retablir: true })).message); modelesDoc(z); } catch (e) { toast(e.message, 6000); } });
}

/** Impression A4 officielle : en-tête République / ministère, numéro, texte, signature et cachet, QR de vérification. */
async function imprimerDocAdmin(o) {
  await preparerQR();
  const P = S.session.params || {}, E = P.etab || {}, ville = villeEtab() || P.ville || '';
  const url = o.qr ? location.origin + location.pathname + '#/verifier/' + o.qr : '';
  const corps = String(o.texte || '').split(/\n\s*\n/).map(p => `<p>${esc(p.trim()).replace(/\n/g, '<br>')}</p>`).join('');
  const sg = o.sign && (o.sign.signature || o.sign.cachet) ? `<div class="da-sg">${o.sign.cachet ? `<img class="da-cachet" src="${o.sign.cachet}" alt="">` : ''}${o.sign.signature ? `<img class="da-signature" src="${o.sign.signature}" alt="">` : ''}</div>` : '<div class="da-sg"></div>';
  const page = `<div class="page off doc-adm${o.projet || o.annule ? ' da-filigrane' : ''}" data-filigrane="${o.annule ? 'ANNULÉ' : 'PROJET'}">
    <div class="da-entete"><div class="da-g"><b>${esc(E.ministere || 'MINISTÈRE CHARGÉ DE L\'ENSEIGNEMENT TECHNIQUE')}</b><span class="da-trait"></span>${E.dretfpa ? `<span>${esc(E.dretfpa)}</span><span class="da-trait"></span>` : ''}<b>${esc(String(P.etablissement || MQ().nom || '').toUpperCase())}</b>${E.adresse ? `<span>${esc(E.adresse)}</span>` : ''}<span class="da-trait"></span><span>N° ${esc(o.numero || '……………')}</span></div>
      <div class="da-d"><img src="medias/armoiries.png" alt=""><b>RÉPUBLIQUE DE CÔTE D'IVOIRE</b><span>Union – Discipline – Travail</span><span class="da-trait"></span></div></div>
    <div class="da-titre">${esc(o.titre)}</div>
    <div class="da-corps">${corps}</div>
    <div class="da-fait">${ville ? 'Fait à ' + esc(ville) + ', le ' : 'Fait le '}${dateLongue(o.date || dateLocale())}</div>
    <div class="da-bas"><div class="da-qr">${url ? qrSvg(url, 22) + '<span>Authenticité : scannez ce code</span>' : ''}</div>
      <div class="da-signe"><div>${esc(o.titreDirecteur || 'Le Directeur')}</div>${sg}<b>${esc(o.directeur || '')}</b></div></div>
    ${typeof piedOfficiel === 'function' ? piedOfficiel() : ''}</div>`;
  imprimer(Array.from({ length: o.projet ? 1 : Math.max(1, o.exemplaires || 1) }, () => page).join(''), `${o.titre.charAt(0) + o.titre.slice(1).toLowerCase()} - ${o.nom}${o.numero ? ' - ' + o.numero.replace(/\//g, '-') : ''}`);
}

function imprimerRegistreDocs(L) {
  const V = L.filter(d => d.numero).sort((a, b) => a.numero.localeCompare(b.numero));
  imprimer(`<div class="page paysage">${entete('REGISTRE DES DOCUMENTS ADMINISTRATIFS DÉLIVRÉS')}<table class="prog-t"><thead><tr><th>N°</th><th>Date</th><th>Document</th><th>Bénéficiaire</th><th>Motif</th><th>Signature</th><th>État</th></tr></thead><tbody>
    ${V.map(d => `<tr><td>${esc(d.numero)}</td><td>${fr(d.signeLe)}</td><td>${esc(d.titre)}</td><td>${esc(d.nom)}${d.classe ? ' (' + esc(d.classe) + ')' : ''}</td><td>${esc(d.motif || '')}</td><td>${d.mode === 'APPLI' ? 'application' : 'à la main'}</td><td>${esc(d.statutLib)}</td></tr>`).join('') || '<tr><td colspan="7" class="aide">Aucun document délivré.</td></tr>'}</tbody></table>
    <div class="signatures" style="grid-template-columns:1fr 1fr"><div>Le Censeur</div><div>Le Directeur</div></div></div>`, 'Registre des documents administratifs');
}

/* ----- page publique : vérification d'un document par son QR code ----- */
async function pageVerifierDoc(code) {
  $('#entete').hidden = true; $('#menu').hidden = true;
  const c0 = $('#contenu'), c = c0.cloneNode(false); c0.replaceWith(c); c.style.maxWidth = '520px'; c.style.padding = '16px';
  c.innerHTML = '<div class="chargement">Vérification du document…</div>';
  try {
    const R = await api('docVerifier', { code });
    const ok = R.trouve && R.valide;
    c.innerHTML = `<div class="cq-res ${ok ? 'ok' : 'non'}" style="text-align:center"><img src="medias/armoiries.png" alt="" style="height:60px"><h2>${esc(R.etab)}</h2>
      <div class="cq-res-t">${!R.trouve ? '⛔ Document inconnu' : R.annule ? '⛔ Document annulé' : ok ? '✅ Document authentique' : '⛔ Document non valable'}</div>
      ${R.trouve ? `<p><b>${esc(R.titre)}</b><br>N° ${esc(R.numero)} du ${fr(R.date)}<br>Délivré à : <b>${esc(R.nom)}</b><br><span class="aide">${esc(R.mode)}</span></p>` : '<p class="aide">Ce code ne correspond à aucun document délivré par l\'établissement.</p>'}
      <p class="aide">Comparez ces informations avec le document présenté. En cas de doute, contactez l'établissement.</p></div>`;
  } catch (e) { c.innerHTML = `<div class="erreur">${esc(e.message)}</div>`; }
}

/* ----- espace parents : onglet « Documents » ----- */
async function ongletDocsParent(z, idEleve) {
  z.innerHTML = '<div class="chargement">Chargement…</div>';
  try {
    const R = await api('parentDocs', { id: idEleve });
    z.innerHTML = `<div class="carte"><b>📄 Demander un document</b>
      <form id="pd-f"><label>Document</label><select name="type" required><option value="">— choisir —</option>${R.types.map(t => `<option value="${t.code}">${esc(t.titre.charAt(0) + t.titre.slice(1).toLowerCase())}</option>`).join('')}</select>
      <div id="pd-ch"></div><label>À quoi servira-t-il ?</label><input name="motif" maxlength="200" required placeholder="ex. dossier de bourse">
      <label>Nombre d'exemplaires</label><select name="ex"><option>1</option><option>2</option><option>3</option></select>
      <div class="actions"><button class="btn vert">Envoyer la demande</button></div></form>
      <p class="aide">L'éducateur prépare le document, puis le directeur le signe. Vous êtes prévenu quand il est prêt : à télécharger ici s'il est signé dans l'application, sinon à retirer auprès de l'éducateur.</p></div>
      <h2>Mes demandes</h2>${R.demandes.map(d => `<div class="par-note"><span><b>${esc(d.titre)}</b> <i>${fr(d.le)}</i><br><span class="aide">${d.statut === 'PRÊT' && d.mode === 'MAIN' ? 'prêt — à retirer auprès de l\'éducateur' : esc(d.statutLib)}${d.numero ? ' · N° ' + esc(d.numero) : ''}${d.note ? ' · ' + esc(d.note) : ''}</span></span>
        ${['PRÊT', 'RETIRÉ'].includes(d.statut) && d.mode === 'APPLI' ? `<button class="btn petit" data-pdi="${d.id}">⬇ Télécharger</button>` : `<span class="badge ${BADGE_DOC[d.statut] || 'C'}">${esc(d.statut === 'PRÊT' && d.mode === 'MAIN' ? 'à retirer' : d.statutLib)}</span>`}</div>`).join('') || '<p class="aide">Aucune demande pour le moment.</p>'}`;
    const f = $('#pd-f', z);
    f.type.onchange = () => { const t = R.types.find(x => x.code === f.type.value); $('#pd-ch', z).innerHTML = t && t.champs.length ? t.champs.map(ch => `<label>${esc(ch.lib)}</label><input data-ch="${ch.k}" ${ch.type === 'date' ? 'type="date"' : ''} required>`).join('') : ''; };
    f.onsubmit = async e => { e.preventDefault(); const b = $('button.vert', f); b.disabled = true; const details = {}; $$('[data-ch]', f).forEach(i => { details[i.dataset.ch] = i.value; });
      try { toast((await api('parentDocDemander', { id: idEleve, type: f.type.value, motif: f.motif.value, exemplaires: +f.ex.value, details })).message, 6000); ongletDocsParent(z, idEleve); } catch (er) { toast(er.message, 7000); b.disabled = false; } };
    $$('[data-pdi]', z).forEach(b => b.onclick = async () => { b.disabled = true;
      try { const I = await api('parentDocImprimer', { id: b.dataset.pdi }); S.session.params = Object.assign({}, S.session.params, I.params, { etab: I.etab }); await imprimerDocAdmin(I); } catch (e) { toast(e.message, 7000); } b.disabled = false; });
  } catch (e) { z.innerHTML = `<div class="erreur">${esc(e.message)}</div>`; }
}

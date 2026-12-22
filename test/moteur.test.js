'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const N = require('../namana.js');

// Mardi 22 décembre 2026, 10 h (heure locale).
const MAINTENANT = new Date(2026, 11, 22, 10, 0);

function locale(d) {
  return [d.getFullYear(), d.getMonth() + 1, d.getDate(), d.getHours(), d.getMinutes()];
}

test('lireDate : jours nommés et heures', () => {
  let r = N.lireDate("appeler Haja demain à 9h", MAINTENANT);
  assert.deepEqual(locale(r.date), [2026, 12, 23, 9, 0]);
  assert.equal(r.heureDonnee, true);
  assert.equal(r.reste, 'appeler Haja');

  r = N.lireDate('après-demain 14h30', MAINTENANT);
  assert.deepEqual(locale(r.date), [2026, 12, 24, 14, 30]);

  r = N.lireDate('ce soir', MAINTENANT);
  assert.deepEqual(locale(r.date), [2026, 12, 22, 19, 0]);

  r = N.lireDate('demain matin', MAINTENANT);
  assert.deepEqual(locale(r.date), [2026, 12, 23, 9, 0]);

  r = N.lireDate('8h du soir', MAINTENANT);
  assert.deepEqual(locale(r.date), [2026, 12, 22, 20, 0]);
});

test("lireDate : une heure déjà passée aujourd'hui va au lendemain", () => {
  const r = N.lireDate('à 8h', MAINTENANT);
  assert.deepEqual(locale(r.date), [2026, 12, 23, 8, 0]);
});

test("lireDate : « aujourd'hui » sans heure après 9 h donne 18 h", () => {
  const r = N.lireDate("aujourd'hui", MAINTENANT);
  assert.deepEqual(locale(r.date), [2026, 12, 22, 18, 0]);
  assert.equal(r.heureDonnee, false);
});

test('lireDate : durées relatives', () => {
  assert.deepEqual(locale(N.lireDate('dans 20 minutes', MAINTENANT).date), [2026, 12, 22, 10, 20]);
  assert.deepEqual(locale(N.lireDate('dans deux heures', MAINTENANT).date), [2026, 12, 22, 12, 0]);
  assert.deepEqual(locale(N.lireDate('dans 3 jours', MAINTENANT).date), [2026, 12, 25, 9, 0]);
  assert.deepEqual(locale(N.lireDate('dans une semaine', MAINTENANT).date), [2026, 12, 29, 9, 0]);
});

test('lireDate : jours de la semaine', () => {
  assert.deepEqual(locale(N.lireDate('vendredi', MAINTENANT).date), [2026, 12, 25, 9, 0]);
  assert.deepEqual(locale(N.lireDate('lundi prochain à 10h', MAINTENANT).date), [2026, 12, 28, 10, 0]);
  // Le même jour de la semaine sans heure : la semaine suivante.
  assert.deepEqual(locale(N.lireDate('mardi', MAINTENANT).date), [2026, 12, 29, 9, 0]);
  // Le même jour avec une heure encore à venir : aujourd'hui.
  assert.deepEqual(locale(N.lireDate('mardi à 16h', MAINTENANT).date), [2026, 12, 22, 16, 0]);
});

test('lireDate : dates écrites', () => {
  assert.deepEqual(locale(N.lireDate('le 28/12', MAINTENANT).date), [2026, 12, 28, 9, 0]);
  assert.deepEqual(locale(N.lireDate('25 décembre à 7h', MAINTENANT).date), [2026, 12, 25, 7, 0]);
  // Une date passée sans année : l'année suivante.
  assert.deepEqual(locale(N.lireDate('le 3 mars', MAINTENANT).date), [2027, 3, 3, 9, 0]);
  assert.deepEqual(locale(N.lireDate('le 1er janvier 2027', MAINTENANT).date), [2027, 1, 1, 9, 0]);
  // « le 3 » seul : ce mois-ci s'il n'est pas passé, sinon le mois suivant.
  assert.deepEqual(locale(N.lireDate('le 30', MAINTENANT).date), [2026, 12, 30, 9, 0]);
  assert.deepEqual(locale(N.lireDate('le 3', MAINTENANT).date), [2027, 1, 3, 9, 0]);
  // Pas une date : des quantités.
  assert.equal(N.lireDate("j'ai acheté 3 kg de riz", MAINTENANT).date, null);
  assert.equal(N.lireDate('le 31/02', MAINTENANT).date, null);
});

test('lireDate : mots malgaches', () => {
  assert.deepEqual(locale(N.lireDate('rahampitso hariva', MAINTENANT).date), [2026, 12, 23, 18, 0]);
  assert.deepEqual(locale(N.lireDate("anio amin'ny 3 ora tolakandro", MAINTENANT).date), [2026, 12, 22, 15, 0]);
  assert.deepEqual(locale(N.lireDate('zoma', MAINTENANT).date), [2026, 12, 25, 9, 0]);
  assert.deepEqual(locale(N.lireDate('afaka ampitso', MAINTENANT).date), [2026, 12, 24, 9, 0]);
  assert.deepEqual(locale(N.lireDate('25 desambra', MAINTENANT).date), [2026, 12, 25, 9, 0]);
});

test('lireDate : répétitions', () => {
  let r = N.lireDate('tous les jours à 8h', MAINTENANT);
  assert.equal(r.repetition, 'jour');
  assert.deepEqual(locale(r.date), [2026, 12, 23, 8, 0]);
  r = N.lireDate('tous les lundis à 7h', MAINTENANT);
  assert.equal(r.repetition, 'semaine');
  assert.deepEqual(locale(r.date), [2026, 12, 28, 7, 0]);
  r = N.lireDate('isan-andro hariva', MAINTENANT);
  assert.equal(r.repetition, 'jour');
  assert.deepEqual(locale(r.date), [2026, 12, 22, 18, 0]);
});

test('comprendre : intentions', () => {
  const c = (t) => N.comprendre(t, MAINTENANT).intention;
  assert.equal(c("Rappelle-moi d'appeler Haja demain"), 'tache');
  assert.equal(c("N'oublie pas : acheter du pain"), 'tache');
  assert.equal(c('Ampahatsiahivo aho rahampitso hiantso an-dRakoto'), 'tache');
  assert.equal(c('rdv dentiste lundi 14h30'), 'tache');
  assert.equal(c('Je suis inquiet pour le loyer'), 'souci');
  assert.equal(c('Souci : la voiture fait un bruit'), 'souci');
  assert.equal(c('Manahy aho'), 'souci');
  assert.equal(c("Aujourd'hui j'ai bien mangé"), 'note');
  assert.equal(c('mes tâches'), 'liste-taches');
  assert.equal(c("Qu'est-ce que j'ai à faire aujourd'hui ?"), 'liste-taches');
  assert.equal(c('mes soucis'), 'liste-soucis');
  assert.equal(c('mon journal'), 'journal');
  assert.equal(c('fait 2'), 'fait');
  assert.equal(c("c'est fait"), 'fait');
  assert.equal(c('supprime 3'), 'supprimer');
  assert.equal(c('reporte 2 à demain'), 'reporter');
  assert.equal(c('réglé 1'), 'regler');
  assert.equal(c('souci 4 réglé'), 'regler');
  assert.equal(c('aide'), 'aide');
  assert.equal(c('Bonjour'), 'salut');
  assert.equal(c('merci'), 'merci');
  assert.equal(c('cherche loyer'), 'recherche');
});

test('comprendre : un rappel explicite passe avant les mots de souci', () => {
  const r = N.comprendre("Rappelle-moi demain d'appeler la banque pour mon problème de dette", MAINTENANT);
  assert.equal(r.intention, 'tache');
  assert.equal(r.texte, "Appeler la banque pour mon problème de dette");
});

test('comprendre : les messages de détresse ont une réponse prudente', () => {
  for (const t of ["J'ai envie de mourir", 'je pense au suicide', "Je n'ai plus envie de vivre", 'te-hamono tena aho']) {
    assert.equal(N.comprendre(t, MAINTENANT).intention, 'crise', t);
  }
  const e = N.etatVide();
  const r = N.traiter(e, "j'ai envie d'en finir", MAINTENANT);
  assert.equal(r.intention, 'crise');
  assert.match(r.reponse, /urgences/);
  assert.equal(e.soucis.length, 1, 'le message est quand même gardé');
});

test('traiter : texte de la tâche nettoyé', () => {
  const e = N.etatVide();
  N.traiter(e, "Rappelle-moi d'appeler Haja demain à 9h", MAINTENANT);
  N.traiter(e, 'Il faut que je rende le mémoire avant le 15 janvier', MAINTENANT);
  N.traiter(e, 'rappelle moi de payer la Jirama vendredi', MAINTENANT);
  assert.deepEqual(e.taches.map((t) => t.texte), ['Appeler Haja', 'Rende le mémoire', 'Payer la Jirama']);
  assert.deepEqual(locale(new Date(e.taches[1].echeance)), [2027, 1, 15, 9, 0]);
});

test('traiter : rappel sans texte', () => {
  const e = N.etatVide();
  const r = N.traiter(e, 'rappelle-moi demain', MAINTENANT);
  assert.equal(e.taches.length, 0);
  assert.match(r.reponse, /Que dois-je/);
});

test('traiter : cycle complet d’une tâche', () => {
  const e = N.etatVide();
  N.traiter(e, 'Je dois acheter du riz', MAINTENANT);
  N.traiter(e, 'Je dois appeler maman demain', MAINTENANT);
  N.traiter(e, 'Je dois appeler le garage lundi', MAINTENANT);
  assert.equal(e.taches[0].echeance, null);

  let r = N.traiter(e, 'fait appeler', MAINTENANT);
  assert.match(r.reponse, /Laquelle/);
  r = N.traiter(e, 'fait appeler maman', MAINTENANT);
  assert.equal(e.taches[1].faite, true);

  r = N.traiter(e, 'reporte 1 à demain 17h', MAINTENANT);
  assert.deepEqual(locale(new Date(e.taches[0].echeance)), [2026, 12, 23, 17, 0]);
  assert.match(r.reponse, /demain à 17h/);

  r = N.traiter(e, 'supprime 3', MAINTENANT);
  assert.equal(e.taches.length, 2);
  r = N.traiter(e, 'supprime 9', MAINTENANT);
  assert.match(r.reponse, /Je ne trouve pas/);

  const liste = N.traiter(e, 'mes tâches', MAINTENANT).reponse;
  assert.match(liste, /1\. Acheter du riz \(demain à 17h\)/);
  assert.doesNotMatch(liste, /maman/);
  // Messages gardés dans l'historique.
  assert.equal(e.messages.length, 18);
});

test('rappelsDus : une seule fois par tâche', () => {
  const e = N.etatVide();
  N.traiter(e, 'Rappelle-moi dans 20 minutes de sortir le riz', MAINTENANT);
  assert.deepEqual(N.rappelsDus(e, MAINTENANT), []);
  const plusTard = new Date(2026, 11, 22, 10, 21);
  const dus = N.rappelsDus(e, plusTard);
  assert.equal(dus.length, 1);
  assert.equal(dus[0].texte, 'Sortir le riz');
  assert.deepEqual(N.rappelsDus(e, plusTard), []);
  // « fait » sans numéro vise la tâche qui vient d'être rappelée.
  const r = N.traiter(e, 'fait', plusTard);
  assert.equal(r.intention, 'fait');
  assert.equal(e.taches[0].faite, true);
  assert.match(N.texteRappel(dus[0]), /C'est l'heure/);
});

test('rappelsDus : une tâche qui se répète avance à la prochaine date', () => {
  const e = N.etatVide();
  N.traiter(e, 'Tous les jours à 8h prendre mes médicaments', MAINTENANT);
  const t = e.taches[0];
  const lendemain = new Date(2026, 11, 23, 8, 5);
  assert.equal(N.rappelsDus(e, lendemain).length, 1);
  assert.deepEqual(locale(new Date(t.echeance)), [2026, 12, 24, 8, 0]);
  assert.equal(t.faite, false);
  N.terminerTache(e, t.id, new Date(2026, 11, 24, 9, 0));
  assert.deepEqual(locale(new Date(t.echeance)), [2026, 12, 25, 8, 0]);
  assert.equal(t.faite, false);
});

test('prochaineEcheance et classerTaches', () => {
  const e = N.etatVide();
  N.ajouterTache(e, 'En retard', { date: new Date(2026, 11, 21, 9, 0) }, MAINTENANT);
  N.ajouterTache(e, 'Ce soir', { date: new Date(2026, 11, 22, 19, 0) }, MAINTENANT);
  N.ajouterTache(e, 'Plus tard', { date: new Date(2026, 11, 30, 9, 0) }, MAINTENANT);
  N.ajouterTache(e, 'Sans date', {}, MAINTENANT);
  const c = N.classerTaches(e, MAINTENANT);
  assert.deepEqual([c.enRetard, c.aujourdhui, c.plusTard, c.sansDate].map((l) => l.map((t) => t.texte)),
    [['En retard'], ['Ce soir'], ['Plus tard'], ['Sans date']]);
  assert.deepEqual(locale(N.prochaineEcheance(e)), [2026, 12, 21, 9, 0]);
  assert.match(N.resumeDuJour(e, MAINTENANT), /1 tâche aujourd'hui et 1 en retard/);
});

test('soucis : ajout, liste, réglé', () => {
  const e = N.etatVide();
  N.traiter(e, "J'ai peur de rater l'examen", MAINTENANT);
  N.traiter(e, 'Olana : tsy ampy ny vola', MAINTENANT);
  assert.deepEqual(e.soucis.map((s) => s.texte), ["J'ai peur de rater l'examen", 'tsy ampy ny vola']);
  N.traiter(e, 'réglé 1', MAINTENANT);
  const liste = N.traiter(e, 'mes soucis', MAINTENANT).reponse;
  assert.doesNotMatch(liste, /examen/);
  assert.match(liste, /2\. tsy ampy ny vola/);
});

test('recherche dans tout', () => {
  const e = N.etatVide();
  N.traiter(e, 'Je dois payer le loyer le 30', MAINTENANT);
  N.traiter(e, 'Le loyer augmente, ça me stresse', MAINTENANT);
  N.traiter(e, 'Rien à voir', MAINTENANT);
  assert.equal(N.rechercher(e, 'LOYER').length, 2);
  assert.match(N.traiter(e, 'cherche loyer', MAINTENANT).reponse, /Tâche 1.*\n.*Souci 1/);
});

test('formaterDate', () => {
  assert.equal(N.formaterDate(new Date(2026, 11, 22, 9, 0), MAINTENANT), "aujourd'hui à 9h");
  assert.equal(N.formaterDate(new Date(2026, 11, 23, 14, 30), MAINTENANT), 'demain à 14h30');
  assert.equal(N.formaterDate(new Date(2026, 11, 26, 9, 0), MAINTENANT), 'samedi à 9h');
  assert.equal(N.formaterDate(new Date(2027, 0, 1, 9, 0), MAINTENANT), 'vendredi 1er janvier 2027 à 9h');
});

test('versIcs : événement avec alarme et répétition', () => {
  const e = N.etatVide();
  N.traiter(e, 'Tous les lundis à 7h sortir la poubelle, bacs; verts', MAINTENANT);
  const ics = N.versIcs(e.taches[0], MAINTENANT);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /RRULE:FREQ=WEEKLY/);
  assert.match(ics, /BEGIN:VALARM/);
  assert.match(ics, /SUMMARY:Sortir la poubelle\\, bacs\\; verts/);
  assert.match(ics, new RegExp('DTSTART:' + new Date(2026, 11, 28, 7, 0).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '')));
  assert.equal(N.versIcs(N.ajouterTache(e, 'Sans date', {}, MAINTENANT)), null);
});

test('chiffrement : aller-retour et mauvais code', async () => {
  const e = N.etatVide();
  N.traiter(e, 'Un secret très personnel', MAINTENANT);
  const paquet = await N.chiffrer(e, 'mon code 1234');
  assert.equal(N.estChiffre(paquet), true);
  assert.doesNotMatch(JSON.stringify(paquet), /secret/);
  const lu = await N.dechiffrer(paquet, 'mon code 1234');
  assert.deepEqual(lu, e);
  await assert.rejects(N.dechiffrer(paquet, 'mauvais'), /Code incorrect/);
});

test('sauvegardes : lecture et vérification', async () => {
  const e = N.etatVide();
  N.traiter(e, 'Je dois appeler Haja demain', MAINTENANT);
  const clair = N.lireSauvegarde(JSON.stringify(e));
  assert.equal(clair.chiffre, false);
  assert.equal(clair.etat.taches[0].texte, 'Appeler Haja');
  const chiffre = N.lireSauvegarde(JSON.stringify(await N.chiffrer(e, 'x')));
  assert.equal(chiffre.chiffre, true);
  assert.throws(() => N.lireSauvegarde('{"autre":1}'), /pas une sauvegarde/);
  assert.throws(() => N.lireSauvegarde('pas du json'), /pas une sauvegarde/);
  assert.equal(N.nomDeSauvegarde(MAINTENANT), 'namana-sauvegarde-2026-12-22.json');
});

test('normaliserEtat : répare un état incomplet', () => {
  const e = N.normaliserEtat({ taches: [{ id: 7, texte: 'Vieille tâche' }, null] });
  assert.equal(e.taches.length, 1);
  assert.equal(e.compteurs.tache, 7);
  N.ajouterTache(e, 'Nouvelle', {}, MAINTENANT);
  assert.equal(e.taches[1].id, 8);
  assert.deepEqual(N.normaliserEtat('n importe quoi'), N.etatVide());
});

test('coffre : une clé calculée une fois, plusieurs enregistrements', async () => {
  const coffre = await N.creerCoffre('1234');
  const a = await N.chiffrerAvecCoffre({ x: 1 }, coffre);
  const b = await N.chiffrerAvecCoffre({ x: 2 }, coffre);
  assert.equal(a.sel, b.sel);
  assert.notEqual(a.iv, b.iv);
  const ouvert = await N.ouvrirAvecCode(b, '1234');
  assert.deepEqual(ouvert.donnees, { x: 2 });
  const c = await N.chiffrerAvecCoffre({ x: 3 }, ouvert.coffre);
  assert.deepEqual(await N.dechiffrer(c, '1234'), { x: 3 });
});

test('réglages gardés par normaliserEtat', () => {
  const e = N.normaliserEtat({ reglages: { notificationsDiscretes: true } });
  assert.equal(e.reglages.notificationsDiscretes, true);
  assert.equal(N.etatVide().reglages.notificationsDiscretes, false);
});

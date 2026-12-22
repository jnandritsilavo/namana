/*!
 * Namana — moteur de l'assistant personnel (tâches, rappels, soucis, journal).
 * Licence MIT.
 *
 * Ce fichier ne dépend de rien et fonctionne tel quel :
 *   - dans un navigateur, avec <script src="namana.js"></script> → objet global `Namana` ;
 *   - dans Node.js 18 ou plus, avec require("./namana.js").
 *
 * Rien n'est envoyé sur Internet : l'assistant comprend des phrases simples en français
 * (et quelques mots malgaches) à l'aide de règles, directement sur l'appareil.
 */
(function (racine, fabrique) {
  'use strict';
  if (typeof module === 'object' && module.exports) {
    module.exports = fabrique();
  } else {
    racine.Namana = fabrique();
  }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  var VERSION = '1.0.0';
  var FORMAT = 'namana';
  var FORMAT_CHIFFRE = 'namana-chiffre';

  // ---------------------------------------------------------------------------
  // Outils de texte
  // ---------------------------------------------------------------------------

  /** Minuscules, sans accents, apostrophes droites. Garde la même longueur que le texte. */
  function norm(texte) {
    var s = String(texte == null ? '' : texte);
    var sortie = '';
    for (var i = 0; i < s.length; i++) {
      var c = s.charAt(i);
      if (c === '\u2019' || c === '\u2018' || c === '`') { sortie += "'"; continue; }
      var bas = c.toLowerCase();
      if (bas.length !== 1) bas = c;
      var sans = bas.normalize ? bas.normalize('NFD').replace(/[\u0300-\u036f]/g, '') : bas;
      sortie += sans.length === 1 ? sans : bas;
    }
    return sortie;
  }

  function nettoyer(texte) {
    return String(texte || '').replace(/\s+/g, ' ').trim();
  }

  function majuscule(texte) {
    return texte ? texte.charAt(0).toUpperCase() + texte.slice(1) : texte;
  }

  function deuxChiffres(n) { return (n < 10 ? '0' : '') + n; }

  // ---------------------------------------------------------------------------
  // Dates
  // ---------------------------------------------------------------------------

  var JOURS = ['dimanche', 'lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi'];
  var JOURS_MG = ['alahady', 'alatsinainy', 'talata', 'alarobia', 'alakamisy', 'zoma', 'asabotsy'];
  var MOIS = ['janvier', 'fevrier', 'mars', 'avril', 'mai', 'juin', 'juillet', 'aout',
    'septembre', 'octobre', 'novembre', 'decembre'];
  var MOIS_AFFICHES = ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août',
    'septembre', 'octobre', 'novembre', 'décembre'];
  var MOIS_MG = ['janoary', 'febroary', 'martsa', 'aprily', 'mey', 'jona', 'jolay', 'aogositra',
    'septambra', 'oktobra', 'novambra', 'desambra'];

  var NOMBRES = { un: 1, une: 1, deux: 2, trois: 3, quatre: 4, cinq: 5, six: 6, sept: 7, huit: 8,
    neuf: 9, dix: 10, quinze: 15, vingt: 20, trente: 30, iray: 1, roa: 2, telo: 3, efatra: 4, dimy: 5 };

  // Heure choisie quand on dit seulement « ce soir », « demain matin », etc.
  var PERIODES = { matin: 9, midi: 12, 'apres-midi': 15, aprem: 15, soir: 19, nuit: 21,
    maraina: 8, atoandro: 12, tolakandro: 15, hariva: 18, alina: 21 };

  var HEURE_PAR_DEFAUT = 9;

  function debutDuJour(d) { return new Date(d.getFullYear(), d.getMonth(), d.getDate()); }
  function ajouterJours(d, n) { return new Date(d.getFullYear(), d.getMonth(), d.getDate() + n, d.getHours(), d.getMinutes()); }
  function ecartEnJours(a, b) {
    return Math.round((debutDuJour(b) - debutDuJour(a)) / 86400000);
  }

  function indexJour(mot) {
    var i = JOURS.indexOf(mot);
    return i >= 0 ? i : JOURS_MG.indexOf(mot);
  }

  function indexMois(mot) {
    for (var i = 0; i < 12; i++) {
      if (mot === MOIS[i] || mot === MOIS_MG[i]) return i;
      if (mot.length >= 3 && MOIS[i].indexOf(mot) === 0 && mot !== 'mar') return i;
    }
    if (mot === 'mar') return 2;
    return -1;
  }

  /**
   * Cherche une date ou une heure dans une phrase.
   * Rend { date: Date|null, heureDonnee, repetition: null|'jour'|'semaine', reste }
   * où `reste` est la phrase sans les mots de date.
   */
  function lireDate(texte, maintenant) {
    maintenant = maintenant || new Date();
    var original = String(texte || '');
    var n = norm(original);
    var zones = [];
    var jour = null;          // Date à minuit
    var jourSemaine = -1;     // 0 = dimanche
    var heure = null;
    var minute = 0;
    var periode = null;
    var exacte = null;        // Date complète (« dans 2 heures »)
    var repetition = null;
    var dateImpossible = false;

    function prendre(re, quoi) {
      var m = re.exec(n);
      if (!m) return null;
      if (quoi(m) === false) return null;
      zones.push([m.index, m.index + m[0].length]);
      n = n.slice(0, m.index) + new Array(m[0].length + 1).join(' ') + n.slice(m.index + m[0].length);
      return m;
    }

    var jourMots = '(lundi|mardi|mercredi|jeudi|vendredi|samedi|dimanche|alatsinainy|talata|alarobia|alakamisy|zoma|asabotsy|alahady)';

    // 1. Répétitions
    prendre(/\b(?:tous les jours|toutes les journees|chaque jour|chaque matin|chaque soir|quotidiennement|isan[-']?andro|isanandro|isan[-']?maraina|isan[-']?hariva)\b/, function (m) {
      repetition = 'jour';
      if (/matin|maraina/.test(m[0])) periode = periode || (m[0].indexOf('maraina') >= 0 ? 'maraina' : 'matin');
      if (/soir|hariva/.test(m[0])) periode = periode || (m[0].indexOf('hariva') >= 0 ? 'hariva' : 'soir');
    });
    prendre(new RegExp('\\b(?:tous les|chaque|isaky ny) ' + jourMots + 's?\\b'), function (m) {
      repetition = 'semaine';
      jourSemaine = indexJour(m[1]);
    });
    prendre(/\b(?:toutes les semaines|chaque semaine|une fois par semaine|isan-?kerinandro)\b/, function () {
      repetition = repetition || 'semaine';
    });

    // 2. Jours nommés
    prendre(/\b(apres-demain|apres demain|afak'?ampitso|afaka ampitso|aujourd'?hui|anio|androany|demain|rahampitso|ampitso)\b/, function (m) {
      var mot = m[1];
      var decalage = 0;
      if (/apres|afak/.test(mot)) decalage = 2;
      else if (/demain|ampitso/.test(mot)) decalage = 1;
      jour = ajouterJours(debutDuJour(maintenant), decalage);
    });

    // 3. Durées relatives : « dans 2 heures », « dans 3 jours », « afaka 10 minitra »
    prendre(/\b(?:dans|d'ici|afaka) (\d+|un|une|deux|trois|quatre|cinq|six|sept|huit|neuf|dix|quinze|vingt|trente|iray|roa|telo|efatra|dimy) ?(minutes?|mn|min|minitra|heures?|h|ora|adiny|jours?|andro|semaines?|herinandro|mois|volana)\b/, function (m) {
      var q = /^\d+$/.test(m[1]) ? parseInt(m[1], 10) : NOMBRES[m[1]];
      var u = m[2];
      var d = new Date(maintenant.getTime());
      if (/^(minutes?|mn|min|minitra)$/.test(u)) { exacte = new Date(d.getTime() + q * 60000); return; }
      if (/^(heures?|h|ora|adiny)$/.test(u)) { exacte = new Date(d.getTime() + q * 3600000); return; }
      if (/^(jours?|andro)$/.test(u)) { jour = ajouterJours(debutDuJour(d), q); return; }
      if (/^(semaines?|herinandro)$/.test(u)) { jour = ajouterJours(debutDuJour(d), 7 * q); return; }
      jour = new Date(d.getFullYear(), d.getMonth() + q, d.getDate());
    });
    prendre(/\bdans (?:une )?demi-heure\b/, function () { exacte = new Date(maintenant.getTime() + 30 * 60000); });
    prendre(/\bdans un quart d'heure\b/, function () { exacte = new Date(maintenant.getTime() + 15 * 60000); });

    // 4. Heures : « à 9h », « 14h30 », « 18:00 », « 8h du soir », « amin'ny 9 ora »
    prendre(/(?:\b(?:a|vers|pour|avant|amin'ny|tokony ho amin'ny) )?\b(\d{1,2}) ?(?:h|:|heures?|ora)(?: ?(\d{2}))?\b(?: ?(du matin|du soir|de l'apres-midi|de l'aprem|ny maraina|ny hariva|ny tolakandro|tolakandro|alina|hariva|maraina))?/, function (m) {
      var h = parseInt(m[1], 10);
      var mn = m[2] ? parseInt(m[2], 10) : 0;
      if (h > 23 || mn > 59) return false;
      var suffixe = m[3] || '';
      if (/soir|apres-midi|aprem|hariva|tolakandro/.test(suffixe) && h < 12) h += 12;
      if (/alina/.test(suffixe) && h >= 6 && h < 12) h += 12;
      heure = h; minute = mn;
    });
    prendre(/(?:\b(?:a|vers|pour) )?\b(midi|minuit)\b/, function (m) {
      if (m[1] === 'midi') { heure = 12; minute = 0; } else { heure = 23; minute = 59; }
    });

    // 5. Moments de la journée : « ce soir », « demain matin », « hariva »
    prendre(/(?:\b(?:ce|cet|cette|le|du|de l'|dans la|en|amin'ny|ny) )?\b(matin|apres-midi|aprem|soir|nuit|maraina|atoandro|tolakandro|hariva|alina)\b/, function (m) {
      periode = m[1];
    });

    // 6. Dates : « 25/12 », « 25 décembre 2026 », « le 3 »
    prendre(/\b(?:avant le |d'ici le |le |du |au |ny )?(\d{1,2})(?:er)? ?[\/.-] ?(\d{1,2})(?:[\/.-](\d{2,4}))?\b/, function (m) {
      var j = parseInt(m[1], 10), mo = parseInt(m[2], 10) - 1;
      if (j < 1 || j > 31 || mo < 0 || mo > 11) return false;
      var a = m[3] ? parseInt(m[3], 10) : null;
      if (a !== null && a < 100) a += 2000;
      var d = dateDuJourMois(j, mo, a, maintenant);
      if (d) jour = d; else dateImpossible = true; // « 31/02 » : ni date, ni « le 31 »
    });
    prendre(/\b(?:avant le |d'ici le |le |du |au |ny )?(\d{1,2})(?:er)? (janvier|fevrier|mars|avril|mai|juin|juillet|aout|septembre|octobre|novembre|decembre|janv|fevr?|avr|juil|sept|oct|nov|dec|janoary|febroary|martsa|aprily|mey|jona|jolay|aogositra|septambra|oktobra|novambra|desambra)\.?(?: (\d{4}))?\b/, function (m) {
      var j = parseInt(m[1], 10), mo = indexMois(m[2]);
      if (j < 1 || j > 31 || mo < 0) return false;
      jour = dateDuJourMois(j, mo, m[3] ? parseInt(m[3], 10) : null, maintenant);
      if (!jour) return false;
    });
    if (!jour && !dateImpossible) {
      prendre(/\b(?:le|ny) (\d{1,2})(?:er)?\b(?! ?(?:h|:|heures?|minutes?|jours?|ans?|kg|km|ar|ariary|euros?|%|fois|personnes?))/, function (m) {
        var j = parseInt(m[1], 10);
        if (j < 1 || j > 31) return false;
        var d = new Date(maintenant.getFullYear(), maintenant.getMonth(), j);
        if (d.getDate() !== j) return false;
        if (d < debutDuJour(maintenant)) d = new Date(maintenant.getFullYear(), maintenant.getMonth() + 1, j);
        if (d.getDate() !== j) return false;
        jour = d;
      });
    }

    // 7. Jours de la semaine : « lundi », « vendredi prochain », « zoma »
    prendre(new RegExp('\\b(?:ce |cette |le |ny |amin\'ny )?' + jourMots + '(?: prochain| ho avy| matin| soir)?\\b'), function (m) {
      if (jourSemaine < 0) jourSemaine = indexJour(m[1]);
      if (/matin/.test(m[0]) && !periode) periode = 'matin';
      if (/soir/.test(m[0]) && !periode) periode = 'soir';
    });

    // Assemblage
    var date = null;
    var heureDonnee = false;
    if (exacte) {
      date = exacte;
      heureDonnee = true;
    } else if (jour || jourSemaine >= 0 || heure !== null || periode || repetition) {
      var h = heure !== null ? heure : (periode ? PERIODES[periode] : null);
      var mn = heure !== null ? minute : 0;
      heureDonnee = h !== null;
      if (h === null) h = HEURE_PAR_DEFAUT;
      if (jour) {
        date = new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), h, mn);
        if (!heureDonnee && ecartEnJours(maintenant, jour) === 0 && date <= maintenant) {
          // « aujourd'hui » sans heure, alors que 9 h est passée : en fin de journée ou dans une heure.
          date = new Date(jour.getFullYear(), jour.getMonth(), jour.getDate(), 18, 0);
          if (date <= maintenant) date = arrondiQuartDHeure(new Date(maintenant.getTime() + 3600000));
        }
      } else if (jourSemaine >= 0) {
        var ecart = (jourSemaine - maintenant.getDay() + 7) % 7;
        var essai = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate() + ecart, h, mn);
        if (ecart === 0 && (essai <= maintenant || !heureDonnee)) essai = ajouterJours(essai, 7);
        date = essai;
      } else {
        date = new Date(maintenant.getFullYear(), maintenant.getMonth(), maintenant.getDate(), h, mn);
        if (date <= maintenant) date = ajouterJours(date, 1);
      }
    }

    // Phrase sans les mots de date
    zones.sort(function (a, b) { return b[0] - a[0]; });
    var reste = original;
    zones.forEach(function (z) { reste = reste.slice(0, z[0]) + ' ' + reste.slice(z[1]); });

    return { date: date, heureDonnee: heureDonnee, repetition: repetition, reste: nettoyer(reste) };
  }

  function dateDuJourMois(j, mo, annee, maintenant) {
    var a = annee || maintenant.getFullYear();
    var d = new Date(a, mo, j);
    if (d.getMonth() !== mo) return null;
    if (!annee && d < debutDuJour(maintenant)) d = new Date(a + 1, mo, j);
    return d;
  }

  function arrondiQuartDHeure(d) {
    var q = 15 * 60000;
    return new Date(Math.ceil(d.getTime() / q) * q);
  }

  function formaterHeure(d) {
    return d.getHours() + 'h' + (d.getMinutes() ? deuxChiffres(d.getMinutes()) : '');
  }

  /** « demain à 9h », « lundi à 14h30 », « samedi 2 janvier à 9h ». */
  function formaterDate(date, maintenant, avecHeure) {
    if (!date) return '';
    var d = date instanceof Date ? date : new Date(date);
    maintenant = maintenant || new Date();
    var e = ecartEnJours(maintenant, d);
    var jourTexte;
    if (e === 0) jourTexte = "aujourd'hui";
    else if (e === 1) jourTexte = 'demain';
    else if (e === 2) jourTexte = 'après-demain';
    else if (e === -1) jourTexte = 'hier';
    else if (e > 2 && e < 7) jourTexte = JOURS[d.getDay()];
    else {
      jourTexte = JOURS[d.getDay()] + ' ' + (d.getDate() === 1 ? '1er' : d.getDate()) + ' ' + MOIS_AFFICHES[d.getMonth()];
      if (d.getFullYear() !== maintenant.getFullYear()) jourTexte += ' ' + d.getFullYear();
    }
    return avecHeure === false ? jourTexte : jourTexte + ' à ' + formaterHeure(d);
  }

  function texteRepetition(t) {
    if (t.repetition === 'jour') return 'tous les jours à ' + formaterHeure(new Date(t.echeance));
    if (t.repetition === 'semaine') {
      var d = new Date(t.echeance);
      return 'tous les ' + JOURS[d.getDay()] + 's à ' + formaterHeure(d);
    }
    return '';
  }

  function texteEcheance(t, maintenant) {
    if (!t.echeance) return '';
    if (t.repetition) return texteRepetition(t);
    return formaterDate(new Date(t.echeance), maintenant, true);
  }

  function prochaineOccurrence(t, maintenant) {
    var d = new Date(t.echeance);
    var pas = t.repetition === 'semaine' ? 7 : 1;
    while (d <= maintenant) d = ajouterJours(d, pas);
    return d;
  }

  // ---------------------------------------------------------------------------
  // État
  // ---------------------------------------------------------------------------

  function etatVide() {
    return { format: FORMAT, version: 1, compteurs: { tache: 0, souci: 0, note: 0 },
      taches: [], soucis: [], notes: [], messages: [], reglages: { notificationsDiscretes: false } };
  }

  /** Complète un état lu (ancien ou abîmé) pour qu'il ait tous ses champs. */
  function normaliserEtat(e) {
    var vide = etatVide();
    if (!e || typeof e !== 'object') return vide;
    var r = {
      format: FORMAT,
      version: 1,
      compteurs: Object.assign({}, vide.compteurs, e.compteurs || {}),
      taches: Array.isArray(e.taches) ? e.taches.filter(estObjet) : [],
      soucis: Array.isArray(e.soucis) ? e.soucis.filter(estObjet) : [],
      notes: Array.isArray(e.notes) ? e.notes.filter(estObjet) : [],
      messages: Array.isArray(e.messages) ? e.messages.filter(estObjet) : [],
      reglages: Object.assign({}, vide.reglages, estObjet(e.reglages) ? e.reglages : {})
    };
    ['tache', 'souci', 'note'].forEach(function (k) {
      var liste = r[k === 'tache' ? 'taches' : k === 'souci' ? 'soucis' : 'notes'];
      var max = liste.reduce(function (m, x) { return Math.max(m, Number(x.id) || 0); }, 0);
      if (!(r.compteurs[k] >= max)) r.compteurs[k] = max;
    });
    return r;
  }

  function estObjet(x) { return x && typeof x === 'object'; }

  function iso(d) { return d ? new Date(d).toISOString() : null; }

  function ajouterTache(etat, texte, options, maintenant) {
    options = options || {};
    maintenant = maintenant || new Date();
    etat.compteurs.tache += 1;
    var t = {
      id: etat.compteurs.tache,
      texte: majuscule(nettoyer(texte)),
      creeLe: iso(maintenant),
      echeance: iso(options.date),
      heureDonnee: !!options.heureDonnee,
      repetition: options.date ? (options.repetition || null) : null,
      faite: false,
      faiteLe: null,
      rappeleLe: null
    };
    etat.taches.push(t);
    return t;
  }

  function ajouterSouci(etat, texte, maintenant) {
    etat.compteurs.souci += 1;
    var s = { id: etat.compteurs.souci, texte: nettoyer(texte), le: iso(maintenant || new Date()), regle: false, regleLe: null };
    etat.soucis.push(s);
    return s;
  }

  function ajouterNote(etat, texte, maintenant) {
    etat.compteurs.note += 1;
    var n = { id: etat.compteurs.note, texte: nettoyer(texte), le: iso(maintenant || new Date()) };
    etat.notes.push(n);
    return n;
  }

  function trouver(liste, id) {
    for (var i = 0; i < liste.length; i++) if (Number(liste[i].id) === Number(id)) return liste[i];
    return null;
  }

  function tachesEnCours(etat) {
    return etat.taches.filter(function (t) { return !t.faite; });
  }

  /** Marque une tâche faite. Une tâche qui se répète passe à sa prochaine date. */
  function terminerTache(etat, id, maintenant) {
    maintenant = maintenant || new Date();
    var t = trouver(etat.taches, id);
    if (!t || t.faite) return null;
    if (t.repetition && t.echeance) {
      t.echeance = iso(prochaineOccurrence(t, maintenant));
      t.rappeleLe = null;
      t.faiteLe = iso(maintenant);
    } else {
      t.faite = true;
      t.faiteLe = iso(maintenant);
    }
    return t;
  }

  function supprimerTache(etat, id) {
    var t = trouver(etat.taches, id);
    if (!t) return null;
    etat.taches = etat.taches.filter(function (x) { return x !== t; });
    return t;
  }

  function reporterTache(etat, id, date, heureDonnee) {
    var t = trouver(etat.taches, id);
    if (!t || t.faite) return null;
    t.echeance = iso(date);
    t.heureDonnee = !!heureDonnee;
    t.rappeleLe = null;
    return t;
  }

  function reglerSouci(etat, id, maintenant) {
    var s = trouver(etat.soucis, id);
    if (!s || s.regle) return null;
    s.regle = true;
    s.regleLe = iso(maintenant || new Date());
    return s;
  }

  /**
   * Tâches dont l'heure est arrivée et qui n'ont pas encore été rappelées.
   * Les marque comme rappelées (et avance celles qui se répètent).
   * Rend une liste de { id, texte, echeance }.
   */
  function rappelsDus(etat, maintenant) {
    maintenant = maintenant || new Date();
    var dus = [];
    etat.taches.forEach(function (t) {
      if (t.faite || !t.echeance || t.rappeleLe) return;
      var d = new Date(t.echeance);
      if (d > maintenant) return;
      dus.push({ id: t.id, texte: t.texte, echeance: t.echeance });
      if (t.repetition) {
        t.echeance = iso(prochaineOccurrence(t, maintenant));
      } else {
        t.rappeleLe = iso(maintenant);
      }
    });
    return dus;
  }

  /** Prochaine échéance à surveiller (pour programmer un minuteur). */
  function prochaineEcheance(etat) {
    var min = null;
    etat.taches.forEach(function (t) {
      if (t.faite || !t.echeance || t.rappeleLe) return;
      var d = new Date(t.echeance);
      if (!min || d < min) min = d;
    });
    return min;
  }

  /** Classe les tâches en cours : en retard, aujourd'hui, plus tard, sans date. */
  function classerTaches(etat, maintenant) {
    maintenant = maintenant || new Date();
    var r = { enRetard: [], aujourdhui: [], plusTard: [], sansDate: [] };
    tachesEnCours(etat).forEach(function (t) {
      if (!t.echeance) { r.sansDate.push(t); return; }
      var d = new Date(t.echeance);
      var e = ecartEnJours(maintenant, d);
      if (d <= maintenant && !t.repetition) r.enRetard.push(t);
      else if (e <= 0) r.aujourdhui.push(t);
      else r.plusTard.push(t);
    });
    var parDate = function (a, b) { return new Date(a.echeance) - new Date(b.echeance); };
    r.enRetard.sort(parDate); r.aujourdhui.sort(parDate); r.plusTard.sort(parDate);
    return r;
  }

  // ---------------------------------------------------------------------------
  // Compréhension des messages
  // ---------------------------------------------------------------------------

  var RE_CRISE = /\b(suicid\w*|me tuer|me suicider|en finir|mettre fin a (?:ma vie|mes jours)|envie de mourir|veux mourir|voudrais mourir|plus envie de vivre|plus la peine de vivre|me faire du mal|me blesser|me scarifier|automutil\w*|hamono tena|hamono ny tenako|te ho faty|tiako ho faty|hanapoizina tena)\b/;

  var RE_RAPPEL = /^(?:(?:est-ce que tu peux|tu peux|peux-tu|stp|s'il te plait|svp)\s+)?(?:rappelle[sz]?[- ]?moi|rappeler[- ]moi|rappel ?:|n'oublie pas|noublie pas|pense a me rappeler|fais-moi penser|fais moi penser|je dois|je devrais|il faut que je|faut que je|j'ai a|tache ?:|a faire ?:|todo ?:?|ajoute(?: une tache)?|ampahatsiahivo(?: aho)?|tadidio|tsarovy|tsy maintsy(?: aho)?)\s*(?:de |d'|que |qu'|a |:|-)?\s*/;

  var RE_SOUCI_PREFIXE = /^(?:souci|probleme|inquietude|olana|ahiahy)\s*:\s*/;
  var RE_SOUCI = /\b(soucis?|inquiet(?:e|s|es)?|inquietude|m'inquiete|stress\w*|angoiss\w*|j'ai peur|peur de|anxi\w*|triste|tristesse|deprim\w*|fatigue(?:e)?|epuise(?:e)?|a bout|seul(?:e)?|ca va pas|ca ne va pas|je n'en peux plus|j'en peux plus|probleme|galere|j'ai du mal|enerve(?:e)?|en colere|colere|decourage(?:e)?|perdu(?:e)?|pleur\w*|dette|manahy|mitebiteby|tebiteby|ory|malahelo|sorena|reraka|kivy|tezitra|olana|matahotra|very hevitra|mitomany)\b/;

  /**
   * Devine ce que veut dire un message.
   * Rend { intention, ... } où intention vaut : crise, aide, salut, merci, liste-taches,
   * liste-soucis, journal, recherche, fait, supprimer, reporter, regler, tache, souci, note.
   */
  function comprendre(texte, maintenant) {
    maintenant = maintenant || new Date();
    var brut = nettoyer(texte);
    var n = norm(brut);
    var m;

    if (!brut) return { intention: 'vide' };
    if (RE_CRISE.test(n)) return { intention: 'crise', texte: brut };

    if (/^(?:aide|help|\?|que sais-tu faire|tu sais faire quoi|comment ca marche|mode d'emploi|fanampiana|inona no hainao)\s*[?!.]*$/.test(n)) {
      return { intention: 'aide' };
    }
    if (/^(?:salut|bonjour|bonsoir|coucou|hello|hey|yo|salama|manao ahoana|akory|bonjour namana|salut namana)\b[\s!.,a-z]*$/.test(n) && n.length < 30) {
      return { intention: 'salut' };
    }
    if (/^(?:merci|merci beaucoup|misaotra|super|parfait|ok|okay|d'accord|dac|cool|top|genial|tsara|eny|bien)\s*[!.]*$/.test(n)) {
      return { intention: 'merci' };
    }

    if (/^(?:mes taches|taches|ma liste|liste|la liste|mes rappels|rappels|a faire|qu'est-ce que j'ai(?: a faire)?(?: aujourd'hui| demain)?|qu est ce que j ai(?: a faire)?|j'ai quoi(?: a faire)?(?: aujourd'hui| demain)?|quoi de prevu|mon programme|programme|agenda|aujourd'hui|inona no atao|inona no ataoko|ny asako|lisitra)\s*[?!.]*$/.test(n)) {
      return { intention: 'liste-taches' };
    }
    if (/^(?:mes soucis|soucis|mes problemes|mes inquietudes|ny olako|ny ahiahiko)\s*[?!.]*$/.test(n)) {
      return { intention: 'liste-soucis' };
    }
    if (/^(?:mon journal|journal|mes notes|notes|ny naoty)\s*[?!.]*$/.test(n)) {
      return { intention: 'journal' };
    }
    if ((m = /^(?:cherche|recherche|trouve|tadiavo)\s+(.+)$/.exec(n))) {
      return { intention: 'recherche', mot: brut.slice(brut.length - m[1].length) };
    }

    if ((m = /^(?:souci\s+)?(?:n°\s*)?(\d+)\s+(?:est\s+)?(?:regle|resolu|vita)e?\s*[!.]*$/.exec(n)) ||
        (m = /^(?:regle|resolu|vita)e?\s+(?:le\s+)?(?:souci\s+)?(?:n°\s*)?(\d+)\s*[!.]*$/.exec(n))) {
      return { intention: 'regler', id: parseInt(m[1], 10) };
    }

    if ((m = /^(?:supprime|supprimer|efface|effacer|annule|annuler|retire|enleve|arrete|fafao|esory)\s+(?:la\s+)?(?:tache\s+)?(?:le\s+)?(?:n°\s*)?(\d+)\s*[!.]*$/.exec(n))) {
      return { intention: 'supprimer', id: parseInt(m[1], 10) };
    }

    if ((m = /^(?:reporte|reporter|repousse|repousser|decale|decaler|deplace|deplacer|ahemory)\s+(?:la\s+)?(?:tache\s+)?(?:n°\s*)?(\d+)\s*(.*)$/.exec(n))) {
      var dt = lireDate(brut.slice(brut.length - m[2].length), maintenant);
      return { intention: 'reporter', id: parseInt(m[1], 10), date: dt.date, heureDonnee: dt.heureDonnee };
    }

    if ((m = /^(?:c'est fait|c est fait|fait|faite|fini|finie|termine|terminee|j'ai fini|j'ai fait|j'ai termine|vita|efa vita)\b\s*(?::|-)?\s*(?:la\s+)?(?:tache\s+)?(?:n°\s*)?(.*)$/.exec(n))) {
      var arg = m[1].replace(/[!.]+$/, '').trim();
      if (/^\d+$/.test(arg)) return { intention: 'fait', id: parseInt(arg, 10) };
      return { intention: 'fait', recherche: arg.replace(/^(?:de |d'|l'|le |la |les )/, '') };
    }

    var estRappel = RE_RAPPEL.exec(n);
    if (estRappel) {
      var apres = brut.slice(estRappel[0].length);
      var dr = lireDate(apres, maintenant);
      return { intention: 'tache', texte: retirerLiaisons(dr.reste), date: dr.date,
        heureDonnee: dr.heureDonnee, repetition: dr.repetition };
    }

    if (RE_SOUCI_PREFIXE.test(n)) {
      return { intention: 'souci', texte: brut.slice(RE_SOUCI_PREFIXE.exec(n)[0].length) };
    }
    if (RE_SOUCI.test(n)) return { intention: 'souci', texte: brut };

    // Une phrase avec une date précise est sans doute un rendez-vous ou une tâche.
    var d = lireDate(brut, maintenant);
    if (d.date && d.reste && (d.heureDonnee || d.repetition || /\b(rdv|rendez-vous|reunion|examen|anniversaire|payer|appeler|envoyer|rendre|acheter|aller|voir|fotoana|fivoriana)\b/.test(n))) {
      return { intention: 'tache', texte: retirerLiaisons(d.reste), date: d.date,
        heureDonnee: d.heureDonnee, repetition: d.repetition };
    }

    return { intention: 'note', texte: brut };
  }

  function retirerLiaisons(texte) {
    var t = nettoyer(texte);
    var avant;
    do {
      avant = t;
      t = t.replace(/^(?:de |d'|d’|que |qu'|qu’|à |a |pour |:|-|,)\s*/i, '');
      t = t.replace(/\s*(?:,|\.|;|!|\bà|\ba|\ble|\bla|\bvers|\bavant|\bpour|\bde|\bet|\bamin'ny|\bny)\s*$/i, '');
    } while (t !== avant);
    return majuscule(t.trim());
  }

  // ---------------------------------------------------------------------------
  // Réponses
  // ---------------------------------------------------------------------------

  var REPONSES_SOUCI = [
    "Je l'ai noté. Merci de me l'avoir confié, ça a l'air lourd à porter.",
    "C'est gardé dans tes soucis. Tu n'as plus besoin de le garder en tête tout seul.",
    "Noté. Ça fait du bien de le poser quelque part. Tu veux en dire un peu plus ?",
    "Je garde ça pour toi. Quand tu voudras faire le point, écris « mes soucis »."
  ];
  var REPONSES_NOTE = [
    'Noté dans ton journal.',
    "C'est écrit. Je t'écoute si tu veux continuer.",
    'Je garde ça dans ton journal.',
    "D'accord, c'est noté."
  ];

  var TEXTE_AIDE = [
    'Tu peux tout me dire. Voici ce que je comprends :',
    '• « Rappelle-moi d\'appeler Haja demain à 9h » : une tâche avec un rappel.',
    '• « Je dois payer la Jirama vendredi » ou « Tous les jours à 8h prendre mes médicaments ».',
    '• « Mes tâches » : la liste, avec les numéros.',
    '• « Fait 2 » ou « Fait appeler Haja » : la tâche est faite.',
    '• « Reporte 2 à lundi 10h », « Supprime 2 ».',
    '• « Je suis inquiet pour… », « Souci : … » : je garde tes soucis. « Mes soucis » pour les revoir, « Réglé 1 » quand c\'est réglé.',
    '• Tout le reste va dans ton journal. « Mon journal » pour le relire, « Cherche loyer » pour retrouver un mot.',
    'Je comprends aussi quelques mots malgaches : rahampitso, anio, hariva, ampahatsiahivo aho…',
    'Rien ne quitte ton appareil.'
  ].join('\n');

  var TEXTE_CRISE = "Merci de me l'avoir dit. Ce que tu ressens compte, et tu n'as pas à le porter seul.\n" +
    "Est-ce que tu penses en ce moment à te faire du mal ou à mettre fin à ta vie ? Si c'est le cas, appelle tout de suite les urgences " +
    "ou va aux urgences les plus proches, et demande à quelqu'un de confiance de venir près de toi.\n" +
    "Si quelque chose de dangereux est à portée de main, mets-le loin de toi ou confie-le à quelqu'un.\n" +
    "Je ne suis qu'une appli : je garde ce que tu écris, mais une personne peut t'aider bien mieux que moi.";

  function choisir(liste, n) { return liste[Math.abs(n) % liste.length]; }

  function ligneTache(t, maintenant) {
    var e = texteEcheance(t, maintenant);
    return t.id + '. ' + t.texte + (e ? ' (' + e + ')' : '');
  }

  function texteListeTaches(etat, maintenant) {
    var c = classerTaches(etat, maintenant);
    var total = c.enRetard.length + c.aujourdhui.length + c.plusTard.length + c.sansDate.length;
    if (!total) return "Tu n'as aucune tâche en cours. Dis-moi « rappelle-moi de… » pour en ajouter une.";
    var lignes = [];
    function bloc(titre, liste) {
      if (!liste.length) return;
      lignes.push(titre);
      liste.forEach(function (t) { lignes.push('• ' + ligneTache(t, maintenant)); });
    }
    bloc('En retard :', c.enRetard);
    bloc("Aujourd'hui :", c.aujourdhui);
    bloc('Plus tard :', c.plusTard);
    bloc('Sans date :', c.sansDate);
    lignes.push('Écris « fait » et le numéro quand c\'est fait.');
    return lignes.join('\n');
  }

  function texteListeSoucis(etat, maintenant) {
    var ouverts = etat.soucis.filter(function (s) { return !s.regle; });
    if (!ouverts.length) return "Tu n'as aucun souci noté en ce moment.";
    var lignes = ['Tes soucis du moment :'];
    ouverts.slice(-15).forEach(function (s) {
      lignes.push('• ' + s.id + '. ' + s.texte + ' (' + formaterDate(new Date(s.le), maintenant, false) + ')');
    });
    lignes.push('Écris « réglé » et le numéro quand un souci est derrière toi.');
    return lignes.join('\n');
  }

  function texteJournal(etat, maintenant) {
    if (!etat.notes.length) return 'Ton journal est vide pour le moment.';
    var lignes = ['Les dernières lignes de ton journal :'];
    etat.notes.slice(-10).forEach(function (x) {
      lignes.push('• ' + formaterDate(new Date(x.le), maintenant, true) + ' : ' + x.texte);
    });
    return lignes.join('\n');
  }

  function rechercher(etat, mot) {
    var cle = norm(nettoyer(mot));
    if (!cle) return [];
    var res = [];
    etat.taches.forEach(function (t) { if (norm(t.texte).indexOf(cle) >= 0) res.push({ type: 'tache', element: t }); });
    etat.soucis.forEach(function (s) { if (norm(s.texte).indexOf(cle) >= 0) res.push({ type: 'souci', element: s }); });
    etat.notes.forEach(function (x) { if (norm(x.texte).indexOf(cle) >= 0) res.push({ type: 'note', element: x }); });
    return res;
  }

  function resumeDuJour(etat, maintenant) {
    var c = classerTaches(etat, maintenant);
    var morceaux = [];
    if (c.aujourdhui.length) morceaux.push(c.aujourdhui.length + (c.aujourdhui.length > 1 ? " tâches aujourd'hui" : " tâche aujourd'hui"));
    if (c.enRetard.length) morceaux.push(c.enRetard.length + ' en retard');
    if (!morceaux.length) return "Rien de prévu aujourd'hui.";
    return 'Tu as ' + morceaux.join(' et ') + '. Écris « mes tâches » pour les voir.';
  }

  /**
   * Traite un message : met l'état à jour et rend la réponse de l'assistant.
   * Le message et la réponse sont ajoutés à l'historique (etat.messages).
   * Rend { intention, reponse, element }.
   */
  function traiter(etat, texte, maintenant) {
    maintenant = maintenant || new Date();
    var c = comprendre(texte, maintenant);
    var reponse = '';
    var element = null;
    var t, s;

    switch (c.intention) {
      case 'vide':
        return { intention: 'vide', reponse: '', element: null };

      case 'crise':
        element = ajouterSouci(etat, c.texte, maintenant);
        reponse = TEXTE_CRISE;
        break;

      case 'aide':
        reponse = TEXTE_AIDE;
        break;

      case 'salut':
        reponse = (maintenant.getHours() >= 18 ? 'Bonsoir' : 'Bonjour') + ' ! ' + resumeDuJour(etat, maintenant) +
          ' Tu peux tout me dire.';
        break;

      case 'merci':
        reponse = choisir(['Avec plaisir.', "D'accord.", 'Je suis là.'], etat.messages.length);
        break;

      case 'liste-taches':
        reponse = texteListeTaches(etat, maintenant);
        break;

      case 'liste-soucis':
        reponse = texteListeSoucis(etat, maintenant);
        break;

      case 'journal':
        reponse = texteJournal(etat, maintenant);
        break;

      case 'recherche': {
        var res = rechercher(etat, c.mot);
        if (!res.length) { reponse = 'Je ne trouve rien avec « ' + c.mot + ' ».'; break; }
        var noms = { tache: 'Tâche', souci: 'Souci', note: 'Journal' };
        reponse = res.slice(-10).map(function (r) {
          var x = r.element;
          var quand = r.type === 'tache' ? (x.faite ? ' (faite)' : (x.echeance ? ' (' + texteEcheance(x, maintenant) + ')' : ''))
            : ' (' + formaterDate(new Date(x.le), maintenant, false) + ')';
          return '• ' + noms[r.type] + ' ' + x.id + ' : ' + x.texte + quand;
        }).join('\n');
        break;
      }

      case 'regler':
        s = reglerSouci(etat, c.id, maintenant);
        element = s;
        reponse = s ? 'Bonne nouvelle : le souci ' + s.id + ' est réglé. Je le garde dans ton historique.'
          : "Je ne trouve pas de souci ouvert numéro " + c.id + '. Écris « mes soucis » pour voir les numéros.';
        break;

      case 'supprimer':
        t = supprimerTache(etat, c.id);
        element = t;
        reponse = t ? 'Supprimé : « ' + t.texte + ' ».' : "Je ne trouve pas de tâche numéro " + c.id + '.';
        break;

      case 'reporter':
        if (!c.date) { reponse = 'À quand veux-tu la reporter ? Par exemple « reporte ' + c.id + ' à demain 9h ».'; break; }
        t = reporterTache(etat, c.id, c.date, c.heureDonnee);
        element = t;
        reponse = t ? 'C\'est reporté : « ' + t.texte + ' », ' + texteEcheance(t, maintenant) + '.'
          : "Je ne trouve pas de tâche en cours numéro " + c.id + '.';
        break;

      case 'fait': {
        var cible = null;
        if (c.id) {
          cible = trouver(etat.taches, c.id);
          if (!cible || cible.faite) { reponse = "Je ne trouve pas de tâche en cours numéro " + c.id + '.'; break; }
        } else if (c.recherche) {
          var cle = norm(c.recherche);
          var candidates = tachesEnCours(etat).filter(function (x) { return norm(x.texte).indexOf(cle) >= 0; });
          if (candidates.length === 1) cible = candidates[0];
          else if (candidates.length > 1) {
            reponse = 'Laquelle ? ' + candidates.map(function (x) { return x.id + '. ' + x.texte; }).join(' · ') +
              '. Écris « fait » et le numéro.';
            break;
          } else { reponse = 'Je ne trouve pas de tâche en cours qui parle de « ' + c.recherche + ' ».'; break; }
        } else {
          var rappelees = tachesEnCours(etat).filter(function (x) { return x.rappeleLe; })
            .sort(function (a, b) { return new Date(b.rappeleLe) - new Date(a.rappeleLe); });
          if (rappelees.length) cible = rappelees[0];
          else { reponse = 'Quelle tâche ? Écris par exemple « fait 2 ». « Mes tâches » montre les numéros.'; break; }
        }
        terminerTache(etat, cible.id, maintenant);
        element = cible;
        reponse = cible.repetition
          ? 'Bravo ! Prochain rappel pour « ' + cible.texte + ' » : ' + formaterDate(new Date(cible.echeance), maintenant, true) + '.'
          : choisir(['Bravo, « ' + cible.texte + ' » est fait.', 'Bien joué ! « ' + cible.texte + ' » est fait.',
            'Une de moins : « ' + cible.texte + ' ».'], cible.id);
        break;
      }

      case 'tache':
        if (!c.texte) { reponse = 'Que dois-je te rappeler ?'; break; }
        t = ajouterTache(etat, c.texte, c, maintenant);
        element = t;
        if (t.echeance) {
          reponse = 'C\'est noté : « ' + t.texte + ' », ' + texteEcheance(t, maintenant) + '. Je te le rappellerai.';
        } else {
          reponse = 'C\'est noté dans tes tâches : « ' + t.texte + ' » (n° ' + t.id + '). ' +
            'Pour un rappel, écris par exemple « reporte ' + t.id + ' à demain 9h ».';
        }
        break;

      case 'souci':
        if (!c.texte) { reponse = "Je t'écoute. Qu'est-ce qui te tracasse ?"; break; }
        s = ajouterSouci(etat, c.texte, maintenant);
        element = s;
        reponse = choisir(REPONSES_SOUCI, s.id - 1);
        break;

      default:
        element = ajouterNote(etat, c.texte, maintenant);
        reponse = choisir(REPONSES_NOTE, element.id - 1);
    }

    etat.messages.push({ de: 'moi', texte: nettoyer(texte), le: iso(maintenant) });
    etat.messages.push({ de: 'namana', texte: reponse, le: iso(maintenant) });
    return { intention: c.intention, reponse: reponse, element: element };
  }

  /** Message de l'assistant quand une tâche arrive à son heure. */
  function texteRappel(r) {
    return "C'est l'heure : « " + r.texte + ' ». Écris « fait » quand c\'est fait, ou « reporte ' + r.id + ' à … ».';
  }

  // ---------------------------------------------------------------------------
  // Agenda (.ics) : pour un rappel du téléphone même quand l'appli est fermée
  // ---------------------------------------------------------------------------

  function dateIcs(d) {
    return new Date(d).toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  }

  function echapperIcs(s) {
    return String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');
  }

  function versIcs(t, maintenant) {
    if (!t || !t.echeance) return null;
    maintenant = maintenant || new Date();
    var debut = new Date(t.echeance);
    var fin = new Date(debut.getTime() + 15 * 60000);
    var lignes = [
      'BEGIN:VCALENDAR',
      'VERSION:2.0',
      'PRODID:-//Namana//Assistant personnel ' + VERSION + '//FR',
      'CALSCALE:GREGORIAN',
      'BEGIN:VEVENT',
      'UID:namana-' + t.id + '-' + dateIcs(t.creeLe || maintenant) + '@namana',
      'DTSTAMP:' + dateIcs(maintenant),
      'DTSTART:' + dateIcs(debut),
      'DTEND:' + dateIcs(fin),
      'SUMMARY:' + echapperIcs(t.texte)
    ];
    if (t.repetition === 'jour') lignes.push('RRULE:FREQ=DAILY');
    if (t.repetition === 'semaine') lignes.push('RRULE:FREQ=WEEKLY');
    lignes.push('BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:' + echapperIcs(t.texte), 'TRIGGER:PT0M', 'END:VALARM',
      'END:VEVENT', 'END:VCALENDAR');
    return lignes.join('\r\n') + '\r\n';
  }

  // ---------------------------------------------------------------------------
  // Chiffrement (code secret) : AES-GCM, clé tirée du code avec PBKDF2
  // ---------------------------------------------------------------------------

  var ITERATIONS = 200000;

  function webCrypto() {
    if (typeof crypto !== 'undefined' && crypto && crypto.subtle) return crypto;
    if (typeof require === 'function') return require('crypto').webcrypto;
    throw new Error('Le chiffrement n\'est pas disponible dans ce navigateur.');
  }

  function versBase64(octets) {
    var b = '';
    var u = new Uint8Array(octets);
    for (var i = 0; i < u.length; i++) b += String.fromCharCode(u[i]);
    return btoa(b);
  }

  function depuisBase64(texte) {
    var b = atob(texte);
    var u = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) u[i] = b.charCodeAt(i);
    return u;
  }

  function deriverCle(code, sel, iterations) {
    var c = webCrypto();
    return c.subtle.importKey('raw', new TextEncoder().encode(String(code)), 'PBKDF2', false, ['deriveKey'])
      .then(function (base) {
        return c.subtle.deriveKey({ name: 'PBKDF2', salt: sel, iterations: iterations, hash: 'SHA-256' },
          base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      });
  }

  /**
   * Prépare un « coffre » à partir d'un code : la clé est calculée une seule fois,
   * puis chaque enregistrement est chiffré rapidement avec chiffrerAvecCoffre.
   */
  function creerCoffre(code) {
    if (!code) return Promise.reject(new Error('Code vide.'));
    var sel = webCrypto().getRandomValues(new Uint8Array(16));
    return deriverCle(code, sel, ITERATIONS).then(function (cle) {
      return { cle: cle, sel: sel, iterations: ITERATIONS };
    });
  }

  function chiffrerAvecCoffre(objet, coffre) {
    var c = webCrypto();
    var iv = c.getRandomValues(new Uint8Array(12));
    return c.subtle.encrypt({ name: 'AES-GCM', iv: iv }, coffre.cle, new TextEncoder().encode(JSON.stringify(objet)))
      .then(function (chiffre) {
        return { format: FORMAT_CHIFFRE, version: 1, algo: 'AES-GCM-256/PBKDF2-SHA256', iterations: coffre.iterations,
          sel: versBase64(coffre.sel), iv: versBase64(iv), donnees: versBase64(chiffre) };
      });
  }

  /** Ouvre des données chiffrées. Rend { donnees, coffre }. La promesse échoue si le code est faux. */
  function ouvrirAvecCode(paquet, code) {
    if (!estChiffre(paquet)) return Promise.reject(new Error('Ce ne sont pas des données chiffrées.'));
    var c = webCrypto();
    var sel = depuisBase64(paquet.sel);
    var iterations = paquet.iterations || ITERATIONS;
    var cleGardee;
    return deriverCle(code, sel, iterations).then(function (cle) {
      cleGardee = cle;
      return c.subtle.decrypt({ name: 'AES-GCM', iv: depuisBase64(paquet.iv) }, cle, depuisBase64(paquet.donnees));
    }).then(function (clair) {
      return { donnees: JSON.parse(new TextDecoder().decode(clair)),
        coffre: { cle: cleGardee, sel: sel, iterations: iterations } };
    }, function () {
      throw new Error('Code incorrect.');
    });
  }

  /** Chiffre un objet avec un code. Rend une promesse d'objet { format: 'namana-chiffre', ... }. */
  function chiffrer(objet, code) {
    return creerCoffre(code).then(function (coffre) { return chiffrerAvecCoffre(objet, coffre); });
  }

  /** Déchiffre. La promesse échoue si le code est faux. */
  function dechiffrer(paquet, code) {
    return ouvrirAvecCode(paquet, code).then(function (r) { return r.donnees; });
  }

  function estChiffre(x) {
    return !!(x && typeof x === 'object' && x.format === FORMAT_CHIFFRE && x.sel && x.iv && x.donnees);
  }

  // ---------------------------------------------------------------------------
  // Sauvegardes
  // ---------------------------------------------------------------------------

  /**
   * Lit le contenu d'un fichier de sauvegarde.
   * Rend { chiffre: true, paquet } ou { chiffre: false, etat }. Lève une erreur si le fichier n'est pas reconnu.
   */
  function lireSauvegarde(texte) {
    var obj;
    try { obj = JSON.parse(texte); } catch (e) { throw new Error("Ce fichier n'est pas une sauvegarde Namana."); }
    if (estChiffre(obj)) return { chiffre: true, paquet: obj };
    if (obj && obj.format === FORMAT) return { chiffre: false, etat: normaliserEtat(obj) };
    throw new Error("Ce fichier n'est pas une sauvegarde Namana.");
  }

  function nomDeSauvegarde(maintenant) {
    var d = maintenant || new Date();
    return 'namana-sauvegarde-' + d.getFullYear() + '-' + deuxChiffres(d.getMonth() + 1) + '-' + deuxChiffres(d.getDate()) + '.json';
  }

  return {
    VERSION: VERSION,
    norm: norm,
    lireDate: lireDate,
    formaterDate: formaterDate,
    texteEcheance: texteEcheance,
    etatVide: etatVide,
    normaliserEtat: normaliserEtat,
    ajouterTache: ajouterTache,
    ajouterSouci: ajouterSouci,
    ajouterNote: ajouterNote,
    terminerTache: terminerTache,
    supprimerTache: supprimerTache,
    reporterTache: reporterTache,
    reglerSouci: reglerSouci,
    rappelsDus: rappelsDus,
    prochaineEcheance: prochaineEcheance,
    classerTaches: classerTaches,
    rechercher: rechercher,
    comprendre: comprendre,
    traiter: traiter,
    resumeDuJour: resumeDuJour,
    texteRappel: texteRappel,
    texteAide: function () { return TEXTE_AIDE; },
    texteCrise: function () { return TEXTE_CRISE; },
    versIcs: versIcs,
    creerCoffre: creerCoffre,
    chiffrerAvecCoffre: chiffrerAvecCoffre,
    ouvrirAvecCode: ouvrirAvecCode,
    chiffrer: chiffrer,
    dechiffrer: dechiffrer,
    estChiffre: estChiffre,
    lireSauvegarde: lireSauvegarde,
    nomDeSauvegarde: nomDeSauvegarde
  };
});

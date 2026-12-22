/* Namana — interface. Licence MIT. Tout reste dans ce navigateur. */
(function () {
  'use strict';

  var N = window.Namana;
  var CLE = 'namana-donnees';
  var VERROU_APRES_MS = 5 * 60 * 1000; // avec un code : verrouillage après 5 min en arrière-plan
  var MESSAGES_AFFICHES = 300;

  var etat = null;     // données en clair, en mémoire seulement
  var coffre = null;   // clé du code secret, en mémoire seulement
  var minuteur = null;
  var cacheDepuis = null;
  var enregistrement = Promise.resolve();

  function $(id) { return document.getElementById(id); }
  function deuxChiffres(n) { return (n < 10 ? '0' : '') + n; }
  function maintenant() { return new Date(); }

  // -------------------------------------------------------------------------
  // Stockage
  // -------------------------------------------------------------------------

  function lireStockage() {
    var brut;
    try { brut = localStorage.getItem(CLE); } catch (e) { return { erreur: e }; }
    if (!brut) return null;
    try {
      return JSON.parse(brut);
    } catch (e) {
      // Ne jamais écraser des données illisibles : on les met de côté.
      try { localStorage.setItem(CLE + '-illisibles-' + Date.now(), brut); } catch (e2) { /* rien */ }
      return null;
    }
  }

  function enregistrer() {
    if (!etat) return enregistrement;
    var copie = JSON.parse(JSON.stringify(etat));
    var c = coffre;
    enregistrement = enregistrement.then(function () {
      return c ? N.chiffrerAvecCoffre(copie, c) : copie;
    }).then(function (obj) {
      localStorage.setItem(CLE, JSON.stringify(obj));
    }).catch(function (e) {
      console.error(e);
      alert("Namana n'a pas pu enregistrer sur cet appareil (" + (e && e.message ? e.message : e) +
        '). Télécharge une sauvegarde dans les réglages.');
    });
    return enregistrement;
  }

  // -------------------------------------------------------------------------
  // Démarrage, verrou
  // -------------------------------------------------------------------------

  function demarrer() {
    $('version').textContent = N.VERSION;
    var stocke = lireStockage();
    if (stocke && stocke.erreur) {
      alert("Ce navigateur ne laisse pas Namana garder des données (navigation privée ?). Tes messages seront perdus en fermant la page.");
      stocke = null;
    }
    if (N.estChiffre(stocke)) montrerVerrou(stocke);
    else { etat = N.normaliserEtat(stocke); ouvrirAppli(); }

    if ('serviceWorker' in navigator && location.protocol !== 'file:') {
      navigator.serviceWorker.register('sw.js').catch(function () { /* hors ligne indisponible */ });
    }
    if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(function () {});
  }

  function montrerVerrou(paquet) {
    $('appli').hidden = true;
    $('verrou').hidden = false;
    var champ = $('code-verrou');
    var bouton = $('bouton-ouvrir');
    champ.value = '';
    $('message-verrou').textContent = '';
    champ.focus();
    $('form-verrou').onsubmit = function (ev) {
      ev.preventDefault();
      bouton.disabled = true;
      bouton.textContent = 'Ouverture…';
      N.ouvrirAvecCode(paquet, champ.value).then(function (r) {
        coffre = r.coffre;
        etat = N.normaliserEtat(r.donnees);
        champ.value = '';
        $('verrou').hidden = true;
        ouvrirAppli();
      }, function () {
        $('message-verrou').textContent = 'Code incorrect.';
        champ.select();
      }).then(function () {
        bouton.disabled = false;
        bouton.textContent = 'Ouvrir';
      });
    };
  }

  function verrouiller() {
    if (!coffre) return;
    enregistrer().then(function () { location.reload(); });
  }

  function toutEffacer() {
    if (!confirm('Effacer définitivement toutes tes tâches, tes soucis, ton journal et la discussion sur cet appareil ?')) return;
    try {
      Object.keys(localStorage).forEach(function (k) { if (k.indexOf(CLE) === 0) localStorage.removeItem(k); });
    } catch (e) { /* rien */ }
    etat = null;
    coffre = null;
    location.reload();
  }

  var TEXTE_BIENVENUE = "Salut, je suis Namana, ton assistant personnel. Tu peux tout me dire : je garde tes tâches et je te les rappelle, " +
    "j'écoute tes soucis et je note le reste dans ton journal. Tout reste sur ton appareil, rien ne part sur Internet.\n" +
    "Essaie par exemple : « Rappelle-moi d'appeler Haja demain à 9h ». Écris « aide » pour voir tout ce que je comprends.";

  function direNamana(texte, rappel) {
    var m = { de: 'namana', texte: texte, le: maintenant().toISOString() };
    if (rappel) m.rappel = true;
    etat.messages.push(m);
  }

  function ouvrirAppli() {
    $('appli').hidden = false;
    var now = maintenant();
    if (!etat.messages.length) {
      direNamana(TEXTE_BIENVENUE);
    } else {
      // Un petit point au premier passage de la journée.
      var dernier = null;
      for (var i = etat.messages.length - 1; i >= 0; i--) {
        if (etat.messages[i].de === 'namana') { dernier = new Date(etat.messages[i].le); break; }
      }
      if (!dernier || dernier.toDateString() !== now.toDateString()) {
        direNamana((now.getHours() >= 18 ? 'Bonsoir' : 'Bonjour') + ' ! ' + N.resumeDuJour(etat, now));
      }
    }
    verifierRappels();
    rendreTout();
    enregistrer();
    afficherOnglet('discussion');
    if (minuteur) clearInterval(minuteur);
    minuteur = setInterval(verifierRappels, 15000);
  }

  // -------------------------------------------------------------------------
  // Rappels et notifications
  // -------------------------------------------------------------------------

  function verifierRappels() {
    if (!etat) return;
    var dus = N.rappelsDus(etat, maintenant());
    if (!dus.length) return;
    dus.forEach(function (r, i) {
      direNamana(N.texteRappel(r), true);
      if (i < 3) notifier(r);
    });
    if (dus.length > 3) notifier({ id: 'plus', echeance: '', texte: 'et ' + (dus.length - 3) + ' autres rappels' });
    rendreTout();
    enregistrer();
  }

  function notifier(r) {
    if (!('Notification' in window) || Notification.permission !== 'granted') return;
    var corps = etat.reglages.notificationsDiscretes ? 'Tu as un rappel.' : r.texte;
    var options = { body: corps, tag: 'namana-' + r.id + '-' + r.echeance, icon: 'icone-192.png', badge: 'icone-192.png' };
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.ready.then(function (reg) { return reg.showNotification('Namana', options); })
        .catch(function () { notifierDirect(options); });
    } else {
      notifierDirect(options);
    }
  }

  function notifierDirect(options) {
    try { new Notification('Namana', options); } catch (e) { /* ce navigateur exige le service worker */ }
  }

  // -------------------------------------------------------------------------
  // Discussion
  // -------------------------------------------------------------------------

  function envoyer(texte) {
    texte = String(texte || '').trim();
    if (!texte || !etat) return;
    var r = N.traiter(etat, texte, maintenant());
    if (r.intention === 'tache' && r.element && r.element.echeance && !etat.reglages.astuceNotifications &&
        'Notification' in window && Notification.permission === 'default') {
      etat.reglages.astuceNotifications = true;
      direNamana('Pour que je puisse te prévenir à l\'heure, active les notifications dans « Réglages ».');
    }
    verifierRappels();
    rendreTout();
    enregistrer();
  }

  function heure(d) { return deuxChiffres(d.getHours()) + ':' + deuxChiffres(d.getMinutes()); }

  function majuscule(t) { return t.charAt(0).toUpperCase() + t.slice(1); }

  function rendreFil() {
    var fil = $('fil');
    fil.textContent = '';
    var now = maintenant();
    var jourPrecedent = '';
    var messages = etat.messages.slice(-MESSAGES_AFFICHES);
    messages.forEach(function (m) {
      var d = new Date(m.le);
      var cleJour = d.toDateString();
      if (cleJour !== jourPrecedent) {
        jourPrecedent = cleJour;
        var sep = document.createElement('li');
        sep.className = 'jour';
        sep.textContent = majuscule(N.formaterDate(d, now, false));
        fil.appendChild(sep);
      }
      var li = document.createElement('li');
      li.className = 'bulle ' + (m.de === 'moi' ? 'moi' : 'namana') + (m.rappel ? ' rappel' : '');
      li.appendChild(document.createTextNode(m.texte));
      var t = document.createElement('time');
      t.dateTime = m.le;
      t.textContent = (m.de === 'moi' ? '' : 'Namana · ') + heure(d);
      li.appendChild(t);
      fil.appendChild(li);
    });
    if (!$('vue-discussion').hidden) defilerEnBas();
  }

  function defilerEnBas() {
    requestAnimationFrame(function () { window.scrollTo(0, document.body.scrollHeight); });
  }

  // -------------------------------------------------------------------------
  // Tâches
  // -------------------------------------------------------------------------

  function bouton(texte, quoi, classe) {
    var b = document.createElement('button');
    b.type = 'button';
    b.className = 'petit' + (classe ? ' ' + classe : '');
    b.textContent = texte;
    b.addEventListener('click', quoi);
    return b;
  }

  function telecharger(contenu, nom, type) {
    var blob = new Blob([contenu], { type: type });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url;
    a.download = nom;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 2000);
  }

  function ligneTache(t, enRetard) {
    var now = maintenant();
    var li = document.createElement('li');
    var case_ = document.createElement('input');
    case_.type = 'checkbox';
    case_.id = 'tache-' + t.id;
    case_.setAttribute('aria-label', 'Fait : ' + t.texte);
    case_.addEventListener('change', function () {
      N.terminerTache(etat, t.id, maintenant());
      rendreTout();
      enregistrer();
    });
    li.appendChild(case_);

    var texte = document.createElement('label');
    texte.className = 'texte';
    texte.htmlFor = case_.id;
    texte.textContent = t.id + '. ' + t.texte;
    if (t.echeance) {
      var quand = document.createElement('span');
      quand.className = 'quand' + (enRetard ? ' retard' : '');
      quand.textContent = (enRetard ? 'En retard : ' : '') + N.texteEcheance(t, now);
      texte.appendChild(quand);
    }
    li.appendChild(texte);

    var actions = document.createElement('span');
    actions.className = 'actions';
    if (t.echeance) {
      actions.appendChild(bouton('Agenda', function () {
        telecharger(N.versIcs(t, maintenant()), 'namana-tache-' + t.id + '.ics', 'text/calendar');
      }));
    }
    actions.appendChild(bouton('Supprimer', function () {
      if (!confirm('Supprimer la tâche « ' + t.texte + ' » ?')) return;
      N.supprimerTache(etat, t.id);
      rendreTout();
      enregistrer();
    }, 'danger'));
    li.appendChild(actions);
    return li;
  }

  function rendreTaches() {
    var c = N.classerTaches(etat, maintenant());
    var zone = $('liste-taches');
    zone.textContent = '';
    var groupes = [['En retard', c.enRetard, true], ["Aujourd'hui", c.aujourdhui], ['Plus tard', c.plusTard], ['Sans date', c.sansDate]];
    var total = 0;
    groupes.forEach(function (g) {
      if (!g[1].length) return;
      total += g[1].length;
      var h = document.createElement('h3');
      h.textContent = g[0];
      zone.appendChild(h);
      var ul = document.createElement('ul');
      ul.className = 'liste';
      g[1].forEach(function (t) { ul.appendChild(ligneTache(t, g[2])); });
      zone.appendChild(ul);
    });
    if (!total) {
      var p = document.createElement('p');
      p.className = 'vide';
      p.textContent = "Aucune tâche en cours. Écris par exemple « Je dois payer la Jirama vendredi » dans la discussion.";
      zone.appendChild(p);
    }

    var faites = etat.taches.filter(function (t) { return t.faite; })
      .sort(function (a, b) { return new Date(b.faiteLe) - new Date(a.faiteLe); }).slice(0, 30);
    var ulF = $('liste-faites');
    ulF.textContent = '';
    faites.forEach(function (t) {
      var li = document.createElement('li');
      var s = document.createElement('span');
      s.className = 'texte';
      s.textContent = t.texte;
      li.appendChild(s);
      li.appendChild(bouton('Remettre', function () {
        t.faite = false;
        t.faiteLe = null;
        rendreTout();
        enregistrer();
      }));
      ulF.appendChild(li);
    });
    if (!faites.length) ulF.appendChild(vide('Aucune pour le moment.'));

    var aVoir = c.enRetard.length + c.aujourdhui.length;
    $('pastille-taches').hidden = !aVoir;
    $('pastille-taches').textContent = aVoir;
  }

  function vide(texte) {
    var li = document.createElement('li');
    li.className = 'vide';
    li.textContent = texte;
    return li;
  }

  // -------------------------------------------------------------------------
  // Soucis et journal
  // -------------------------------------------------------------------------

  function ligneCarnet(element, sousTexte, actions) {
    var li = document.createElement('li');
    var s = document.createElement('span');
    s.className = 'texte';
    s.textContent = element.texte;
    var q = document.createElement('span');
    q.className = 'quand';
    q.textContent = sousTexte;
    s.appendChild(q);
    li.appendChild(s);
    var zone = document.createElement('span');
    zone.className = 'actions';
    actions.forEach(function (a) { zone.appendChild(a); });
    li.appendChild(zone);
    return li;
  }

  function retirer(liste, element, question) {
    if (!confirm(question)) return;
    etat[liste] = etat[liste].filter(function (x) { return x !== element; });
    rendreTout();
    enregistrer();
  }

  function rendreCarnet() {
    var now = maintenant();
    var ouverts = etat.soucis.filter(function (s) { return !s.regle; }).reverse();
    var regles = etat.soucis.filter(function (s) { return s.regle; }).reverse().slice(0, 50);
    var ul = $('liste-soucis');
    ul.textContent = '';
    ouverts.forEach(function (s) {
      ul.appendChild(ligneCarnet(s, majuscule(N.formaterDate(new Date(s.le), now, true)), [
        bouton('Réglé', function () { N.reglerSouci(etat, s.id, maintenant()); rendreTout(); enregistrer(); }),
        bouton('Supprimer', function () { retirer('soucis', s, 'Supprimer ce souci ?'); }, 'danger')
      ]));
    });
    if (!ouverts.length) ul.appendChild(vide("Aucun souci noté. Tu peux m'écrire ce qui te tracasse, quand tu veux."));

    var ulR = $('liste-regles');
    ulR.textContent = '';
    regles.forEach(function (s) {
      ulR.appendChild(ligneCarnet(s, 'Réglé ' + N.formaterDate(new Date(s.regleLe), now, false), [
        bouton('Supprimer', function () { retirer('soucis', s, 'Supprimer ce souci ?'); }, 'danger')
      ]));
    });
    if (!regles.length) ulR.appendChild(vide('Aucun pour le moment.'));

    var ulJ = $('liste-journal');
    ulJ.textContent = '';
    etat.notes.slice(-100).reverse().forEach(function (n) {
      ulJ.appendChild(ligneCarnet(n, majuscule(N.formaterDate(new Date(n.le), now, true)), [
        bouton('Supprimer', function () { retirer('notes', n, 'Supprimer cette ligne du journal ?'); }, 'danger')
      ]));
    });
    if (!etat.notes.length) ulJ.appendChild(vide('Ton journal est vide. Tout ce que tu me dis qui n\'est ni une tâche ni un souci arrive ici.'));
  }

  // -------------------------------------------------------------------------
  // Réglages
  // -------------------------------------------------------------------------

  function rendreReglages() {
    $('etat-code').textContent = coffre
      ? 'Un code secret protège tes notes : elles sont chiffrées sur cet appareil.'
      : 'Pas de code secret pour le moment : tes notes sont gardées en clair dans ce navigateur.';
    $('bouton-code').textContent = coffre ? 'Changer de code' : 'Choisir ce code';
    $('bouton-verrouiller').hidden = !coffre;
    $('bouton-retirer-code').hidden = !coffre;

    var texte;
    var b = $('bouton-notifications');
    b.hidden = true;
    if (!('Notification' in window)) {
      texte = "Ce navigateur ne propose pas de notifications. Les rappels s'affichent dans la discussion.";
    } else if (Notification.permission === 'granted') {
      texte = 'Notifications activées.';
    } else if (Notification.permission === 'denied') {
      texte = 'Les notifications sont bloquées pour cette page. Tu peux les autoriser dans les réglages du navigateur (icône à gauche de l\'adresse).';
    } else {
      texte = 'Les notifications ne sont pas encore activées. Les rappels apparaissent quand même dans la discussion.';
      b.hidden = false;
    }
    if (location.protocol === 'file:') texte += ' Ouverte comme fichier, la page ne peut pas toujours notifier : ouvre-la depuis son adresse en ligne pour de meilleurs rappels.';
    $('etat-notifications').textContent = texte;
    $('notif-discretes').checked = !!etat.reglages.notificationsDiscretes;
  }

  function rendreTout() {
    if (!etat) return;
    rendreFil();
    rendreTaches();
    rendreCarnet();
    rendreReglages();
  }

  // -------------------------------------------------------------------------
  // Onglets
  // -------------------------------------------------------------------------

  var ONGLETS = ['discussion', 'taches', 'carnet', 'reglages'];

  function afficherOnglet(nom) {
    ONGLETS.forEach(function (o) {
      var actif = o === nom;
      $('onglet-' + o).setAttribute('aria-selected', actif ? 'true' : 'false');
      $('onglet-' + o).tabIndex = actif ? 0 : -1;
      $('vue-' + o).hidden = !actif;
    });
    if (nom === 'discussion') defilerEnBas(); else window.scrollTo(0, 0);
  }

  // -------------------------------------------------------------------------
  // Événements
  // -------------------------------------------------------------------------

  function brancher() {
    ONGLETS.forEach(function (o, i) {
      var b = $('onglet-' + o);
      b.addEventListener('click', function () { afficherOnglet(o); });
      b.addEventListener('keydown', function (ev) {
        if (ev.key !== 'ArrowRight' && ev.key !== 'ArrowLeft') return;
        var suivant = ONGLETS[(i + (ev.key === 'ArrowRight' ? 1 : ONGLETS.length - 1)) % ONGLETS.length];
        afficherOnglet(suivant);
        $('onglet-' + suivant).focus();
      });
    });

    var champ = $('champ-message');
    function ajusterHauteur() {
      champ.style.height = 'auto';
      champ.style.height = Math.min(champ.scrollHeight + 2, 144) + 'px';
    }
    champ.addEventListener('input', ajusterHauteur);
    champ.addEventListener('keydown', function (ev) {
      if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
        ev.preventDefault();
        $('form-saisie').requestSubmit ? $('form-saisie').requestSubmit() : $('form-saisie').dispatchEvent(new Event('submit'));
      }
    });
    $('form-saisie').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var t = champ.value;
      champ.value = '';
      ajusterHauteur();
      envoyer(t);
    });
    Array.prototype.forEach.call(document.querySelectorAll('[data-dire]'), function (b) {
      b.addEventListener('click', function () { envoyer(b.getAttribute('data-dire')); });
    });

    // Code secret
    $('form-code').addEventListener('submit', function (ev) {
      ev.preventDefault();
      var a = $('nouveau-code').value, b = $('nouveau-code-2').value;
      var msg = $('message-code');
      msg.classList.remove('erreur');
      if (a.length < 6) { msg.textContent = 'Choisis au moins 6 caractères.'; msg.classList.add('erreur'); return; }
      if (a !== b) { msg.textContent = 'Les deux codes ne sont pas pareils.'; msg.classList.add('erreur'); return; }
      $('bouton-code').disabled = true;
      msg.textContent = 'Chiffrement…';
      N.creerCoffre(a).then(function (c) {
        coffre = c;
        return enregistrer();
      }).then(function () {
        $('nouveau-code').value = '';
        $('nouveau-code-2').value = '';
        msg.textContent = 'Code enregistré. Tes notes sont chiffrées, et il faudra ce code pour ouvrir Namana.';
        rendreReglages();
      }, function (e) {
        msg.textContent = 'Impossible de chiffrer : ' + (e && e.message ? e.message : e);
        msg.classList.add('erreur');
      }).then(function () { $('bouton-code').disabled = false; });
    });
    $('bouton-verrouiller').addEventListener('click', verrouiller);
    $('bouton-retirer-code').addEventListener('click', function () {
      if (!confirm('Retirer le code ? Tes notes seront gardées en clair dans ce navigateur.')) return;
      coffre = null;
      enregistrer().then(function () {
        $('message-code').textContent = 'Code retiré.';
        rendreReglages();
      });
    });

    // Notifications
    $('bouton-notifications').addEventListener('click', function () {
      Notification.requestPermission().then(rendreReglages, rendreReglages);
    });
    $('notif-discretes').addEventListener('change', function () {
      etat.reglages.notificationsDiscretes = $('notif-discretes').checked;
      enregistrer();
    });

    // Sauvegarde
    $('bouton-exporter').addEventListener('click', function () {
      var copie = JSON.parse(JSON.stringify(etat));
      Promise.resolve(coffre ? N.chiffrerAvecCoffre(copie, coffre) : copie).then(function (obj) {
        telecharger(JSON.stringify(obj, null, 1), N.nomDeSauvegarde(maintenant()), 'application/json');
        $('message-sauvegarde').textContent = coffre ? 'Sauvegarde chiffrée téléchargée.' : 'Sauvegarde téléchargée (non chiffrée).';
      });
    });
    $('fichier-import').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f) return;
      var msg = $('message-sauvegarde');
      f.text().then(function (texte) {
        var lu = N.lireSauvegarde(texte);
        if (!lu.chiffre) return { etat: lu.etat, coffre: coffre };
        var code = prompt('Code secret de cette sauvegarde :');
        if (code === null) return null;
        return N.ouvrirAvecCode(lu.paquet, code).then(function (r) {
          return { etat: N.normaliserEtat(r.donnees), coffre: r.coffre };
        });
      }).then(function (r) {
        if (!r) return;
        if (!confirm('Remplacer tout ce qui est sur cet appareil par cette sauvegarde (' + r.etat.taches.length +
          ' tâches, ' + r.etat.soucis.length + ' soucis, ' + r.etat.notes.length + ' lignes de journal) ?')) return;
        var avaitCode = !!coffre;
        etat = r.etat;
        coffre = r.coffre;
        rendreTout();
        return enregistrer().then(function () {
          msg.classList.remove('erreur');
          msg.textContent = 'Sauvegarde restaurée.' + (coffre && !avaitCode ? ' Elle garde le code secret avec lequel elle a été faite.' : '');
        });
      }).catch(function (e) {
        msg.textContent = e && e.message ? e.message : String(e);
        msg.classList.add('erreur');
      });
    });

    // Effacer
    $('bouton-effacer-discussion').addEventListener('click', function () {
      if (!confirm('Effacer la discussion ? Tes tâches, tes soucis et ton journal restent.')) return;
      etat.messages = [];
      direNamana('Discussion effacée. Tes tâches, tes soucis et ton journal sont toujours là.');
      rendreTout();
      enregistrer();
    });
    $('bouton-tout-effacer').addEventListener('click', toutEffacer);
    $('bouton-effacer-verrou').addEventListener('click', toutEffacer);

    // Verrouillage automatique et rappels au retour sur la page
    document.addEventListener('visibilitychange', function () {
      if (document.hidden) { cacheDepuis = Date.now(); return; }
      if (coffre && cacheDepuis && Date.now() - cacheDepuis > VERROU_APRES_MS) { verrouiller(); return; }
      cacheDepuis = null;
      verifierRappels();
    });
  }

  brancher();
  demarrer();
})();

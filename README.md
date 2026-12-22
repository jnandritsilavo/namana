# Namana

[![Tests](https://github.com/jnandritsilavo/namana/actions/workflows/tests.yml/badge.svg)](https://github.com/jnandritsilavo/namana/actions/workflows/tests.yml)
[![Licence MIT](https://img.shields.io/badge/licence-MIT-green.svg)](LICENSE)

**Un assistant personnel en discussion : tu lui dis tout, il garde tes tâches, te les rappelle et écoute tes soucis.**
*Namana* veut dire « ami » en malgache.

*English version below.*

Tout se passe dans le navigateur, sur ordinateur comme sur téléphone :
**rien de ce que tu écris n'est envoyé sur Internet**, et la page marche hors ligne.

## Ce que fait Namana

- **Comprend des phrases simples** en français, et quelques mots malgaches :
  « Rappelle-moi d'appeler Haja demain à 9h », « Je dois payer la Jirama vendredi »,
  « Tous les jours à 8h prendre mes médicaments », « Ampahatsiahivo aho rahampitso hariva… ».
- **Rappelle les tâches à l'heure** : un message dans la discussion et une notification.
- **Garde tes soucis** (« Je suis inquiet pour… », « Souci : … ») et te les montre quand tu veux faire le point.
- **Note tout le reste dans un journal**, que tu peux relire et fouiller (« Cherche loyer »).
- **Protège tout par un code secret** si tu veux : les données sont alors chiffrées sur l'appareil
  (AES-GCM 256 bits, clé tirée du code avec PBKDF2, 200 000 tours), et Namana se verrouille après
  5 minutes en arrière-plan.
- **Ajoute une tâche à l'agenda du téléphone** (fichier `.ics` avec alarme) pour un rappel sûr même quand Namana est fermé.
- **Sauvegarde et restaure** tout dans un fichier (chiffré si tu as un code).

## Ce que Namana comprend

| Tu écris | Namana fait |
|---|---|
| Rappelle-moi d'appeler Haja demain à 9h | Ajoute la tâche « Appeler Haja », rappel demain à 9 h |
| Je dois envoyer le dossier le 28/12 | Tâche avec rappel le 28 décembre à 9 h |
| rdv dentiste lundi 14h30 | Tâche (une heure précise suffit) |
| Rappelle-moi dans 20 minutes de sortir le riz | Rappel dans 20 minutes |
| Tous les lundis à 7h sortir la poubelle | Tâche qui revient chaque semaine |
| Mes tâches | Liste : en retard, aujourd'hui, plus tard, sans date |
| Fait 2 · Fait appeler Haja · Fait | Tâche faite (« Fait » seul : la dernière rappelée) |
| Reporte 2 à jeudi 10h · Supprime 2 | Change la date · supprime |
| Je suis inquiet pour le loyer · Souci : … | Garde le souci |
| Mes soucis · Réglé 1 | Liste des soucis · souci réglé |
| Mon journal · Cherche loyer | Relit le journal · cherche partout |
| Aide | Rappelle tout ça |

Dates comprises : aujourd'hui, demain, après-demain, ce soir, demain matin, lundi… dimanche, le 25, 25/12,
25 décembre 2026, dans 2 heures, dans 3 jours, à 9h, 14h30, 8h du soir, midi.
En malgache : anio, rahampitso, afaka ampitso, maraina, atoandro, tolakandro, hariva, alina,
alatsinainy… alahady, janoary… desambra, amin'ny 9 ora, isan'andro.

Namana répond en français. Il fonctionne par règles, sans intelligence artificielle en ligne :
une phrase très libre peut finir dans le journal au lieu des tâches. Commencer par « Rappelle-moi »
ou « Je dois » marche toujours.

## Tes données

- Elles sont gardées **dans ce navigateur, sur cet appareil** (stockage local de la page). La page
  interdit toute connexion à un serveur (règle de sécurité `connect-src 'none'`).
- Personne d'autre ne peut les lire, sauf quelqu'un qui utilise le même appareil et le même navigateur.
  Le code secret protège contre ce cas.
- **Code oublié = données perdues** : personne ne peut les déchiffrer.
- Effacer les données du navigateur, ou changer de téléphone, les efface aussi. Fais une sauvegarde de temps en temps.

## Les rappels, honnêtement

Une page web ne peut pas sonner quand elle est complètement fermée sans passer par un serveur, ce que Namana refuse.
Donc :

- Namana ouvert, ou encore en arrière-plan : message et notification à l'heure.
- Namana fermé : les rappels manqués s'affichent dès que tu l'ouvres.
- Pour un rappel sûr à coup sûr : bouton **Agenda** sur la tâche, qui l'ajoute à l'agenda du téléphone avec une alarme.
- Avec un code secret, Namana ne peut lire les échéances qu'une fois ouvert avec le code.

## Utilisation

### Sur ton ordinateur, sans connexion

Ouvre `index.html` dans Chrome, Edge, Firefox ou Safari. (Ouverte comme fichier, la page ne s'installe pas et
les notifications peuvent ne pas marcher.)

### Sur téléphone

Ouvre la page publiée sur GitHub Pages (voir ci-dessous), puis menu du navigateur >
**Ajouter à l'écran d'accueil**. Namana s'ouvre alors comme une application, même sans connexion.
Les données restent sur le téléphone : l'hébergeur ne voit que les fichiers de la page.

### Mettre la page en ligne (GitHub Pages)

Dans le dépôt : **Settings > Pages**, source **Deploy from a branch**, branche `main`, dossier `/ (root)`.
La page est alors disponible à l'adresse `https://<ton-compte>.github.io/namana/`.

## Pour les développeurs

Le moteur `namana.js` ne dépend de rien et marche dans le navigateur (`window.Namana`) comme dans Node.js 18 ou plus :

```js
const N = require('./namana.js');
const etat = N.etatVide();
N.traiter(etat, "Rappelle-moi d'appeler Haja demain à 9h").reponse;
// « C'est noté : « Appeler Haja », demain à 9h. Je te le rappellerai. »
N.rappelsDus(etat, new Date());   // tâches arrivées à leur heure
N.lireDate('vendredi 8h du soir'); // { date, heureDonnee, repetition, reste }
```

Tests :

```sh
npm test
```

## Fichiers

- `index.html`, `style.css`, `app.js` : la page.
- `namana.js` : le moteur (compréhension des phrases, dates, tâches, soucis, chiffrement, agenda).
- `sw.js`, `manifest.webmanifest`, icônes : fonctionnement hors ligne et installation sur l'écran d'accueil.
- `test/` : tests du moteur (`node --test`).

---

## English

**Namana** (“friend” in Malagasy) is a private chat assistant that keeps your tasks, reminds you of them and
listens to your worries. It runs entirely in the browser: nothing you type is sent anywhere, and it works offline.
It understands simple French sentences (and some Malagasy words), stores everything locally, can encrypt it with a
passcode (AES-GCM, PBKDF2), exports tasks to your phone calendar (`.ics` with an alarm) and makes backups.
It is rule-based, with no online AI. Run the tests with `npm test`.

## Licence

MIT

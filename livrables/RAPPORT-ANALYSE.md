# Biscuit : analyse RGPD, code, déploiement et refonte

Projet analysé : `leguigou/biscuit` v0.2.1 (commit `bac4dc2`). Modifications : branche `refonte-design-rgpd` sur GitHub.

> Ce rapport est une **analyse technique**. Il ne remplace pas l'avis du DPO ni du service juridique. Ils doivent valider la qualification des traceurs, les textes de la bannière et les durées de conservation avant la mise en production.

---

## 1. Conformité RGPD et CNIL du recueil du consentement

### Ce qui est conforme (vérifié en test dans un navigateur)

| Exigence (CNIL, art. 82 loi I&L, RGPD art. 4 et 7) | Résultat |
|---|---|
| Aucun traceur facultatif avant le choix (le silence vaut refus) | ✅ Aucun script ou iframe chargé avant la décision |
| Refuser aussi simple qu'accepter, dès le premier écran | ✅ « Tout refuser » et « Tout accepter » côte à côte, même style (imposé par le code) |
| Finalités décochées par défaut | ✅ |
| Choix granulaire par finalité, et par partenaire si besoin | ✅ |
| Information : responsable, finalités, liste des partenaires, liens vers les politiques | ✅ (les partenaires apparaissent via « Personnaliser ») |
| Retrait aussi simple que l'accord, accessible en permanence | ✅ Bouton ou lien du site. Au retrait, les scripts sont retirés, les traceurs déclarés effacés et la page rechargée |
| Durée du choix | ✅ 6 mois, puis nouvelle demande. Nouvelle demande aussi si les finalités ou les textes changent |
| Pas de « cookie wall » | ✅ Le site reste utilisable sans choix |
| Origine des appels contrôlée | ✅ Une origine non autorisée reçoit une erreur 403 |
| Google Consent Mode v2 | ⚠️ Corrigé (voir §2) |

### Points à traiter par Cabesto (hors logiciel)

1. **Qualifier chaque traceur.** Classer un service en « nécessaire » dans Biscuit ne suffit pas à l'exempter de consentement. L'analyse se fait service par service, avec le DPO.
2. **Preuve du consentement.** Biscuit n'enregistre aucune preuve individuelle côté serveur. C'est un choix de conception, pour la protection des données. Il prouve le *dispositif* : versions publiées avec empreintes, captures et audits. C'est une différence avec les « consentements certifiés » d'Axeptio. Le DPO doit confirmer que ce niveau de preuve est suffisant.
3. **Lien « Gérer mes cookies » sur toutes les pages.** C'est obligatoire si le bouton est masqué après le choix (fonctionnement que vous demandez). Votre pied de page l'a déjà ✅.
4. **Journaux Apache** (adresses IP des visiteurs) : fixer une durée de conservation et une purge.
5. **Données saisies dans « Preuves et audits »** : ne pas y mettre de noms, d'identifiants ni de valeurs de cookies.
6. **Textes** : citer les finalités et indiquer qu'on peut refuser. « Non merci » est un libellé de refus acceptable s'il garde la même apparence que « Accepter ».

---

## 2. Revue du code

Le code est propre, sans dépendance externe et bien sécurisé. Écritures protégées par un contrôle d'origine, cookie de session `HttpOnly` / `SameSite=Strict` / `__Host-`, limitation des tentatives de connexion, CSP stricte, requêtes SQL préparées. Contrôles passés : `php -l`, `node --check`, installation sur SQLite, parcours silence / refus / acceptation / retrait.

### Corrigé dans la branche

| Problème | Impact | Correction |
|---|---|---|
| Les signaux Google « denied » par défaut n'étaient envoyés **que** pour une balise Google chargée par Biscuit, et non pour GTM ni pour une balise installée par le site | Balises Google potentiellement déclenchées sans état de consentement | Signaux « denied » envoyés dès l'initialisation, puis mis à jour à chaque choix |
| Ressources publiques servies sans cache (`no-store`) | Chaque page vue sur le site décode toute la base Biscuit, avec un risque de lenteur en période de forte affluence | Cache de 5 min (script, CSS) et de 1 min (configuration) |
| Pas de redirection HTTP → HTTPS ni de HSTS dans le modèle Apache | Durcissement | Ajoutés (nécessite `a2enmod headers`) |
| Texte d'intro non modifiable, libellés des boutons figés | Fonctionnel | Tous les textes sont modifiables |

### Risques restants (non bloquants, à connaître)

- ~~**Stockage en un seul bloc JSON.**~~ **Résolu en 0.3.0** : tables séparées par projet, publication et preuve, avec migration automatique.
- **Un seul mot de passe administrateur**, sans comptes individuels ni double authentification. Il n'y a donc pas de traçabilité de qui modifie quoi. Recommandation : n'ouvrir le back-office que depuis le réseau interne ou le VPN.
- **Derrière un CDN ou un proxy**, toutes les connexions semblent venir de la même adresse IP. Le blocage après 12 échecs devient alors commun à tous.
- **Mises à jour automatiques.** Le système de mise à jour refuse de s'appliquer sur un clone modifié. Pour déployer cette version, publiez-la dans **votre propre dépôt GitHub** (fork), avec un tag et un fichier `VERSION` cohérents, puis faites pointer `GITHUB_REPOSITORY` vers ce dépôt.

---

## 3. Peut-on le mettre en production ?

**Oui, après recette sur un projet « Test ».** Étapes :

1. Serveur Debian ou Ubuntu : PHP 8.2+, Apache avec PHP-FPM, MariaDB 10.6+, HTTPS. Activer `proxy proxy_fcgi ssl headers`.
2. Créer la base et le compte SQL dédié, puis `.env` avec `APP_URL` en HTTPS et un mot de passe administrateur aléatoire d'au moins 24 caractères. Le fichier `.env` ne doit pas être accessible en écriture par le serveur web.
3. `php bin/console install` puis `php bin/console check`, et `curl https://…/health`.
4. Créer un projet **Test** (origine de préproduction), puis déclarer les services : GA4, pixels, YouTube, etc.
5. Configurer **Apparence** (disposition « Barre de trois boutons », couleurs, logo, « Tant qu'aucun choix ») et **Bannière** (textes). Puis **Publier**.
6. Recette dans une fenêtre de navigation privée : premier affichage, refus, choix partiel, acceptation, retrait via le lien du pied de page. Contrôler l'onglet Réseau et les cookies, et archiver le tout dans « Preuves et audits ».
7. Migration : **retirer le script Axeptio**, insérer celui de Biscuit et remplacer le lien du pied de page par `<a href="#biscuit-preferences">Gérer mes cookies</a>`. Tous les visiteurs reverront la bannière une fois, ce qui est normal. Recommandé : ajouter les cookies `axeptio_*` dans « Traceurs à effacer ».
8. Créer le projet **Production** et reprendre la même recette.

> Rappel : tester d'abord hors production, et prévoir une sauvegarde de la base avant chaque mise à jour.

---

## 4. Refonte visuelle et fonctions ajoutées

**Back-office :**
- Navigation groupée et repliable (Pilotage, Configuration, Déploiement, Suivi, Système) et sélecteur de projet.
- Indicateur « Version N en ligne » ou « Modifications non publiées ».
- Composants : interrupteurs, radios en cartes, cases à cocher stylisées, zones de **glisser-déposer** pour les fichiers PNG, CSV et HAR, contrôles segmentés, boutons en dégradé.
- **Nuanciers avec pipette**, et **aperçu en direct** des couleurs avant même d'enregistrer.
- Thèmes clair et sombre (palette Biscuit conservée : violet, menthe, marine), adaptation au mobile, navigation au clavier.

**Bannière (popin) :**
- Couleurs par thème : fond, texte, liens et interrupteurs, boutons.
- Disposition empilée ou **barre de 3 boutons** (Non merci · Je choisis · Accepter), proche de votre popin actuelle.
- Logo, police (système, celle du site, avec empattements), largeur, arrondis.
- **Tous les textes modifiables** : titre, message (en plusieurs paragraphes), libellés des boutons et des liens.
- Interrupteurs accessibles et mention « Toujours actif » pour la section nécessaire.

**Bouton de réouverture :**
- Modes : toujours / **tant qu'aucun choix** (votre fonctionnement actuel) / jamais. Forme texte ou pastille ronde.

**Lien du pied de page :**
- Utiliser `<a href="#biscuit-preferences">Gérer mes cookies</a>`. Aucun lien `javascript:` n'est utilisé.
- Le lien ouvre la fenêtre au clic. Il fonctionne aussi s'il est cliqué avant la fin du chargement, ou depuis une autre page (ex. `/mentions-legales#biscuit-preferences`). L'ancre est ensuite retirée de l'adresse ✅ (testé).

*Ce rapport est un document de travail : relecture humaine requise avant diffusion.*

---

## 5. Version 0.3.0

- **Changements avant publication** : la liste des modifications depuis la version en ligne s'affiche, avec un avertissement si les visiteurs devront refaire leur choix.
- **Copie d'un projet vers un autre** (par exemple de Test vers Production) : vous choisissez les éléments copiés, et les origines et l'historique du projet de destination sont conservés.
- **Publication automatique des versions** : si le fichier `VERSION` change sur `main`, les tests sont relancés, puis le tag et la Release GitHub sont créés.
- **Stockage en tables séparées**, avec migration automatique depuis la 0.2.x. L'ancien état est conservé comme sauvegarde.
- **Retour arrière en un clic** vers la version précédente (0.3.0 ou plus récente).
- **Surveillance de `/health`** toutes les 5 minutes, avec alerte par webhook (Teams, Slack, Google Chat).
- **Inventaire des cookies assisté** : exploration du site ou capture HAR, catalogue de 25 services courants et ajout au brouillon.
- **Bannière en 6 langues** (fr, en, de, es, it, nl) : la langue suit l'attribut `lang` de la page.
- **Back-office découpé en modules**, avec un gabarit HTML qui échappe par défaut tout ce qu'on y insère. Un test automatique vérifie qu'une donnée piégée reste du texte.


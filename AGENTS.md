# AGENTS.md — Guide de maintenance de Biscuit

Ce guide s’applique à tout le dépôt. Biscuit est un gestionnaire de consentement web auto-hébergé pour plusieurs sites et environnements. Suivre le [README](README.md) pour installer le serveur et intégrer la bannière. Vérifier les règles locales applicables au site déployé. Le cadre réglementaire décrit ici concerne principalement la France et l’Union européenne.

## Invariants du projet

- Le projet et ses exemples restent génériques. Utiliser des domaines et des données fictifs dans le dépôt, les captures, la démo et les tests.
- Avant une autorisation valide, bloquer les opérations facultatives que Biscuit pilote. L’absence de choix, le silence, la navigation, un choix expiré et un échec de chargement équivalent à une absence d’autorisation.
- Présenter « Tout refuser » et « Tout accepter » au premier niveau avec la même présentation et le même effort. Laisser les finalités facultatives décochées au départ. Conserver un accès permanent aux préférences et un retrait aussi simple que l’accord.
- Stocker les choix visiteurs dans le navigateur uniquement. Garder les identifiants visiteurs, événements individuels et profils hors de la base Biscuit. Un jeton de projet est public et partagé par les visiteurs d’un même projet.
- Préserver la séparation entre brouillon et version publiée. Une édition du brouillon ne change pas la configuration visitée. Conserver les versions antérieures et leurs preuves.
- Limiter le périmètre des exports publics et des réponses d’intégration. Les secrets, notes privées, preuves d’audit, images et statistiques privées passent par des accès appropriés. Les descriptions de service enregistrées pour la bannière sont publiques.
- Séparer l’administration web du déploiement. Autoriser les écritures administratives par session et contrôle d’origine. Garder le dépôt Git de production et les identifiants de déploiement hors d’écriture pour PHP-FPM.

## Fonctionnalités

| Écran ou fonction | Comportement |
| --- | --- |
| Connexion et navigation | Une instance utilise un mot de passe d’administration défini dans .env. La connexion dure ADMIN_SESSION_DAYS jours (30 par défaut, de 1 à 90) : un jeton aléatoire en cookie, dont seule l’empreinte est stockée dans biscuit_admin_sessions. La déconnexion révoque le jeton et un changement d’ADMIN_PASSWORD invalide toutes les connexions. Le thème clair ou sombre de l’extranet est mémorisé dans ce navigateur. |
| Projets et vue d’ensemble | Créer des projets Production ou Test avec un jeton public par projet. Définir les origines autorisées exactes, le responsable, la politique de confidentialité et le contact public du DPO. La vue affiche les compteurs et donne accès à l’intégration et à l’aperçu. La copie recopie des parties choisies du brouillon (catalogue, textes et langues, apparence, informations légales) vers le brouillon d’un autre projet, existant ou nouveau, sans toucher à ses origines, son jeton ni ses publications. |
| Services | Déclarer un partenaire et son responsable, un identifiant technique, une finalité, un type, un état d’inventaire, des descriptions, des liens, les traceurs et les clés à nettoyer. L’activation est distincte de l’inventaire. Types disponibles : JavaScript ou SDK, iframe, pixel, balise Google, GTM et intégration manuelle. |
| Services strictement nécessaires | Entrées déclaratives de type intégration manuelle. Elles apparaissent sans interrupteur dans la bannière. Le site hôte gère leur éventuelle exécution. La qualification doit être justifiée par leur usage réel. |
| Bannière | Configurer le titre, les textes, la section nécessaire, le thème, les finalités et les langues (fr, en, de, es, it, nl). Les traductions des langues secondaires complètent les textes standard de la même langue ; la langue affichée suit l’attribut lang de la page. Une finalité facultative peut autoriser le choix par partenaire. Dans ce cas, la case de finalité pilote tous ses services et indique un état mixte lors d’un choix partiel. |
| Apparence | Régler, pour chaque thème, les couleurs de fond, de texte, d’accent et des boutons, avec nuancier et pipette. Choisir la disposition, la police, le logo, la largeur et l’arrondi de la fenêtre. Régler le libellé, la forme, la position, les dimensions et le mode d’affichage du bouton permanent. Le texte des boutons s’adapte au contraste. L’aperçu authentifié simule les choix sans déclencher les services ni écrire les choix visiteurs. |
| Intégration | Copier le script de chargement et le bouton de pied de page. L’extranet décrit les parcours HTML, Magento et GTM. Le projet doit être publié et l’origine du site autorisée pour lire la configuration. |
| Consent Mode v2 | Associer les quatre signaux Google à une finalité, un service ou au refus permanent. Le détail de l’intégration figure ci-dessous. |
| Publication et historique | Avant publication, l’extranet liste les changements depuis la version en ligne et indique si la portée change. La publication fige la configuration, le JavaScript et le CSS, avec numéro, date et empreintes SHA-256. Les versions s’exportent en JSON. Les routes publiques servent la dernière version du projet. |
| Preuves et audits | Archiver des observations et contrôles, éventuellement liés à une version. Importer un PNG jusqu’à 1,8 Mo. Le binaire est stocké séparément en base et servi après authentification. L’export de synthèse JSON contient les métadonnées et notes. |
| Inventaire | Explorer jusqu’à douze pages des origines du projet sans exécuter le JavaScript, ou analyser un HAR dans le navigateur. Relever uniquement les domaines, noms de cookies et identifiants de balises. Rapprocher du catalogue public/admin/catalog.js et des services déclarés, pré-remplir les fiches et archiver un résumé dans les preuves. L’exploration refuse les adresses IP internes ou réservées (sauf instance locale), épingle l’IP résolue et ne suit que les liens et redirections de la même origine. |
| Analyse HAR | Importer des captures avant décision, après refus ou après acceptation. Le navigateur administrateur transmet un résumé par scénario avec des hôtes observés et des compteurs. Les captures brutes, URL complètes, valeurs de cookies et en-têtes restent hors du rapport généré. |
| Statistiques | Importer ou exporter des compteurs agrégés par date et appareil. Filtrer les périodes et appareils, consulter affichages, interaction, consentement, opt-in, répartition et détail quotidien. Une ligne importée remplace celle de même date et appareil. La bannière n’envoie aucun événement de mesure à Biscuit. |
| Mises à jour et retour arrière | Comparer VERSION aux GitHub Releases stables du dépôt configuré. Sur confirmation et si activé, mettre en file le tag de la dernière version ou de la version précédente (au moins Updates::ROLLBACK_FLOOR). Le service CLI séparé vérifie le dépôt et le fichier VERSION, applique une avance Git sans fusion ou, pour un retour arrière, revient à un tag de l’historique installé, puis rejoue l’installation du schéma. Le workflow Publication crée le tag et la Release quand VERSION change sur main. |
| Démo et santé | La démo facultative est prévue pour la recette et utilise des services fictifs locaux. GET /health vérifie la base et renvoie la version (200 ou 503). bin/console health --notify, lancé par biscuit-health.timer, mémorise l’état dans var/health.json et prévient HEALTH_WEBHOOK_URL lors d’un changement. |

Un examen du trafic exige des captures réelles sur le site hôte. L’analyse HAR intégrée travaille sur des fichiers importés. Elle ne parcourt pas automatiquement des sites, ne prouve pas qu’une requête a la bonne finalité et ne valide pas les valeurs effectives des signaux Google.

## Cycle de consentement et intégration

1. Le script public charge le runtime archivé du projet. Le runtime demande la configuration pour l’origine du site hôte, sans envoyer de cookie d’administration. L’API publique fournit les services activés et les déclarations strictement nécessaires.
2. Le runtime lit localStorage à la clé biscuit.consent.<jeton-public>. L’enregistrement contient la date, l’empreinte de portée et les choix booléens. Les choix par service s’ajoutent lorsque la granularité est activée. Le choix a une validité de six mois calendaires et se recontrôle à l’initialisation et lors de certains changements d’état du navigateur.
3. La portée tient compte, entre autres, des finalités, des services déclarés, des signaux et des informations de bannière prises en compte par le calcul. Un nouveau périmètre entraîne une nouvelle demande. Une modification des seules couleurs ou du thème préserve le même périmètre.
4. Seuls les services autorisés sont montés. Après un retrait, le runtime met à jour l’état, retire les éléments concernés, tente le nettoyage explicitement configuré et recharge la page lorsqu’un script déjà exécuté est révoqué. Le site hôte doit arrêter ses intégrations manuelles, traiter ses cookies HttpOnly et gérer les déclenchements côté serveur. Le navigateur ne peut annuler une requête déjà émise ou effacer des données chez un partenaire.
5. Le bouton permanent, un élément doté de data-biscuit-preferences ou un lien vers l’ancre #biscuit-preferences rouvre la bannière. L’ancre est aussi lue au chargement de la page. L’API publique est window.BiscuitConsent. Utiliser ready pour attendre l’initialisation, open() pour ouvrir, isAllowed(finalité) et isServiceAllowed(service) pour vérifier, getState() et getServiceState() pour consulter. subscribe(callback) fournit les états des finalités et des services et renvoie une fonction de désabonnement. L’événement navigateur biscuit:consent annonce l’état des finalités. En granularité par service, isAllowed(finalité) vaut vrai lorsque tous ses services sont autorisés.

### Google, GTM et services externes

- Les signaux sont analytics_storage, ad_storage, ad_user_data et ad_personalization. Pour une balise directe gérée par Biscuit, le mode basique bloque le chargement avant l’autorisation applicable. Le runtime enfile les signaux par défaut à denied, leur mise à jour et l’initialisation de la balise dans cet ordre. Une balise directe dans une finalité à choix par partenaire doit avoir un signal associé à son service.
- Pour GTM, préparer les contrôles de chaque balise dans le conteneur. Le runtime publie biscuit_consent et les objets biscuitConsent, biscuitPurposes et biscuitServices. Utiliser les API de consentement propres à GTM dans le modèle. Une autorisation du conteneur ne dispense pas de vérifier celle des balises qu’il contient. Tester les déclencheurs de démarrage, y compris les fallbacks et les intégrations déjà présentes sur le site. [Documentation Google Consent Mode](https://developers.google.com/tag-platform/security/guides/consent) · [API des modèles GTM](https://developers.google.com/tag-platform/tag-manager/templates/consent-apis)
- Microsoft UET, Clarity, SDK initialisés par le site, APIs partenaires et traitement côté serveur nécessitent une intégration spécifique. Le site doit vérifier l’état adéquat avant le chargement et interrompre ses traitements au retrait. Contrôler aussi les ressources anticipées, les iframes intégrées directement et les requêtes déclenchées par le CMS ou un proxy de suivi.

## Traceurs, RGPD et responsabilités

### Exigences de recueil en France

- L’article 82 encadre la lecture ou l’écriture d’informations dans le terminal, y compris les techniques autres que les cookies. Informer sur les finalités et les moyens de décision, puis recueillir l’accord avant toute opération soumise au consentement. Les exceptions concernent les opérations servant exclusivement la communication électronique ou strictement nécessaires à un service expressément demandé. Une catégorie « nécessaire » dans le logiciel ne suffit pas à établir une exception. Documenter l’analyse de chaque opération. [Article 82 de la loi Informatique et Libertés](https://www.legifrance.gouv.fr/loda/article_lc/LEGIARTI000037813978)
- Le consentement doit être libre, spécifique, éclairé et univoque. Prévoir un acte positif et une vraie granularité par finalité. Présenter clairement les finalités, donner accès aux responsables concernés et expliquer comment retirer son accord. Pour les interfaces de Biscuit, garder le refus et l’acceptation immédiatement accessibles et visuellement équivalents. Un retrait vaut pour l’avenir. [RGPD, art. 4, 7 et considérant 32](https://eur-lex.europa.eu/eli/reg/2016/679/oj/fra) · [Guide CNIL pour les sites](https://www.cnil.fr/fr/cookies-et-autres-traceurs/regles/cookies/comment-mettre-mon-site-web-en-conformite)
- Les six mois de conservation de l’acceptation et du refus sont un choix du projet qui suit une recommandation générale de la CNIL. L’exploitant doit évaluer les durées adaptées à son contexte et recueillir un nouvel accord lorsqu’une finalité ou un traitement sort du périmètre déjà accepté. Une exemption de mesure d’audience demande une configuration et une analyse spécifiques. [Recommandation consolidée de la CNIL](https://www.cnil.fr/sites/default/files/2026-01/recommandation_cookies_consolidee.pdf) · [Mesure d’audience et exemption](https://www.cnil.fr/fr/cookies-solutions-pour-les-outils-de-mesure-daudience)

### Obligations de l’exploitant pour les données personnelles

| Sujet | Ce que l’exploitant doit vérifier |
| --- | --- |
| Licéité et minimisation | Identifier les finalités et bases légales, collecter le strict nécessaire, limiter les accès et les durées de conservation. Analyser séparément le traitement des données personnelles, y compris lorsqu’un traceur est exempté. Articles 5, 6 et 25. |
| Information et droits | Fournir une information compréhensible sur l’identité du responsable, les finalités et bases légales, les destinataires, les durées, les transferts, les droits et les voies de réclamation. Organiser les réponses aux demandes généralement sous un mois, avec les prolongations encadrées par le règlement. Articles 12 à 22. |
| Rôles et partenaires | Qualifier les responsabilités selon les faits, formaliser les responsabilités conjointes ou la sous-traitance lorsque cela s’applique et encadrer les transferts hors EEE. Articles 26, 28 et 44 à 49. |
| Documentation et sécurité | Tenir le registre lorsqu’il est requis, évaluer la nécessité d’une AIPD en présence d’un risque élevé, désigner un DPO si les critères sont remplis. Mettre en place des mesures adaptées au risque, dont la protection des accès, la gestion des journaux, les sauvegardes et la restauration. Articles 24, 25, 30, 32, 35 et 37. |
| Violation | Documenter les violations. Si notification requise, prévenir l’autorité compétente si possible dans les 72 heures après prise de connaissance. En cas de risque élevé, informer aussi les personnes concernées dans les conditions du règlement. Articles 33 et 34. |

Les responsabilités décrites s’évaluent pour l’exploitant, son hébergeur et ses partenaires. Les journaux Apache, les sessions administratives, certains champs d’audit saisis manuellement ou les captures importées peuvent comprendre des données personnelles. Les agrégats CSV doivent être contrôlés à la source. Prévoir des durées et une procédure de purge des preuves, exports, journaux et sauvegardes appropriées. [Texte du RGPD sur EUR-Lex](https://eur-lex.europa.eu/eli/reg/2016/679/oj/fra)

### Preuve et limites

Quand un traitement s’appuie sur le consentement, le responsable doit pouvoir démontrer sa validité. Utiliser l’historique et les empreintes avec des captures horodatées et des recettes représentant ce qui est effectivement servi. Associer chaque preuve à la version, à l’environnement, aux scénarios et à leurs limites. Expurger tout identifiant, cookie, URL sensible et nom de personne des notes, pièces jointes et exports avant leur transmission. Une archive de configuration aide à documenter le dispositif. L’empreinte locale ne constitue pas un horodatage tiers ni une preuve individualisée de l’accord d’une personne. La stratégie de preuve relève du responsable. [RGPD, art. 7 § 1](https://eur-lex.europa.eu/eli/reg/2016/679/oj/fra) · [CNIL, recommandation consolidée, section 4](https://www.cnil.fr/sites/default/files/2026-01/recommandation_cookies_consolidee.pdf)

## Carte du code et de l’exploitation

| Zone | Fichiers |
| --- | --- |
| Point d’entrée et routes | public/index.php. Il valide l’hôte, contrôle l’authentification et l’origine des écritures, sert les ressources publiques et arbitre les routes de l’extranet. |
| Interface web | public/index.html, public/admin.js (structure et navigation), public/admin/ (html.js, ui.js, store.js, actions.js, catalog.js, reports.js) et public/admin/pages/ (un module par écran), public/admin.css, public/preview.* et public/demo*. Tout HTML de l’extranet est produit par le gabarit html`…` de public/admin/html.js, qui échappe chaque valeur insérée : ne jamais construire de HTML par concaténation ni utiliser raw() pour une donnée saisie. |
| Bannière intégrable | public/loader.js, public/runtime.js et public/biscuit.css. Le runtime isole le rendu dans un Shadow DOM. |
| Config et modèle | src/Config.php, src/Projects.php, src/Store.php, src/Inventory.php, src/Health.php et database/schema.sql. Projets, publications, preuves et images ont leurs tables (biscuit_projects, biscuit_revisions, biscuit_audits, biscuit_audit_images) ; biscuit_meta porte le verrou des écritures et l’état d’installation. biscuit_state n’est plus lu qu’à la migration depuis 0.2.x. Les évolutions de schéma restent additives pour permettre le retour arrière. |
| CLI et déploiement | bin/console, src/Updates.php et deploy/. |
| Configuration et version | .env.example documente les variables. .env et les fichiers d’exécution restent hors Git. VERSION doit correspondre au tag d’une GitHub Release stable. |

La production utilise PHP 8.2+, Apache/PHP-FPM et MySQL ou MariaDB. SQLite est prévu pour la recette locale. Utiliser public/ comme racine web. Garder les modifications de schéma rejouables et les écritures d’état transactionnelles. Le cookie de connexion utilise HttpOnly et SameSite=Strict, ainsi que Secure et le préfixe __Host- pour une instance HTTPS. Les tentatives de connexion sont limitées avec une clé dérivée de l’adresse réseau pour cet usage administratif. Pour modifier les fichiers d’une instance en production, utiliser le compte de déploiement et les procédures du README.

| Route | Accès et rôle |
| --- | --- |
| GET /biscuit.js | Chargeur public. |
| GET /embed/{jeton}/config | Configuration publiée et CORS selon les origines autorisées. |
| GET /embed/{jeton}/runtime.js et /style.css | Sources de la publication du projet. |
| POST /api/login | Connexion administrative sur l’origine de l’instance. |
| /api/admin/state, /api/admin/projects et sous-routes | Extranet authentifié. Brouillons (draft), revue des changements (changes), publication, copie (copy), exploration (scan), historique, audits et statistiques. |
| GET /health | Santé publique : version et contrôle de la base, sans donnée sensible. |
| /api/admin/updates | Consultation et mise en file de la publication de l’application. |

## Recette avant modification ou publication

- Lancer node tests/api.mjs puis node tests/e2e.mjs sur une instance de recette avec DEMO_ENABLED=true ; le workflow Contrôles les rejoue sur chaque demande de fusion. Exécuter php bin/console install puis php bin/console check sur une base de recette. Vérifier la syntaxe PHP avec php -l sur les fichiers touchés et la syntaxe JavaScript avec node --check sur les scripts modifiés. Node sert aux contrôles en développement et n’est pas requis pour héberger Biscuit.
- Créer deux projets d’essai avec des origines distinctes. Vérifier l’isolement, l’accès public limité à la configuration publiée, le rejet d’une origine étrangère et la protection des exports et écritures administratives.
- Tester dans un navigateur vierge le silence, le refus, l’acceptation, la granularité par finalité et partenaire, la revisite, le retrait, l’expiration, les onglets multiples et la panne de stockage ou de configuration. Comparer le réseau, les cookies et les stockages du navigateur avant et après les actions. Vérifier les thèmes, le clavier et le mobile.
- Tester une modification de présentation et un changement de portée. Vérifier que les choix valides sont conservés pour la première et redemandés pour le second. Contrôler les nouveaux numéros de publication et les empreintes.
- Tester les signaux Google et les balises réelles pour chaque scénario, les exports CSV et JSON, la protection des PNG et l’absence de champs sensibles dans les résumés HAR. Sur une instance isolée, vérifier la mise en file et l’application d’un tag, y compris le refus d’appliquer une version sur un clone modifié.
- Garder les instructions de référence et le README synchronisés avec toute modification du comportement, de la configuration, des données collectées ou de la procédure de mise à jour.

# Biscuit

Biscuit est un gestionnaire de consentement web auto-hébergé. Il permet de gérer plusieurs sites et environnements, publier une bannière, contrôler les services partenaires, conserver des preuves techniques et consulter des statistiques agrégées.

## Prérequis

- PHP 8.2 ou ultérieur, avec PDO MySQL, cURL, mbstring et les sessions PHP.
- Apache 2.4 avec PHP-FPM et un certificat HTTPS.
- MySQL 8 ou MariaDB 10.6 ou ultérieur.
- Git sur le serveur pour l’installation par clonage et les mises à jour intégrées.

L’extranet et la bannière utilisent du JavaScript et du CSS sans framework. Le déploiement ne requiert ni Node.js, ni Composer, ni moteur de recherche.

## Installation sur un serveur

Les chemins et noms de services de l’exemple correspondent à Debian ou Ubuntu. Adaptez le socket PHP-FPM à la version installée. Si Apache, PHP-FPM et la base sont déjà disponibles, passez à la création de la base.

    sudo apt install apache2 php-fpm php-cli php-mysql php-curl php-mbstring mariadb-server git
    sudo a2enmod proxy proxy_fcgi ssl headers
    sudo systemctl enable --now apache2 mariadb

Créez une base dédiée et son compte applicatif dans MySQL ou MariaDB. Utilisez un mot de passe différent de celui du back-office. Le compte SQL ci-dessous correspond à DB_HOST=127.0.0.1.

    CREATE DATABASE biscuit CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
    CREATE USER 'biscuit'@'127.0.0.1' IDENTIFIED BY 'remplacer-ce-mot-de-passe';
    GRANT SELECT, INSERT, UPDATE, DELETE, CREATE ON biscuit.* TO 'biscuit'@'127.0.0.1';

Clonez le dépôt GitHub dans /srv/biscuit et installez de préférence le tag d’une version stable.

    sudo useradd --system --create-home biscuit-deploy
    sudo install -d -o biscuit-deploy -g www-data -m 2750 /srv/biscuit
    sudo -u biscuit-deploy git clone https://github.com/leguigou/biscuit.git /srv/biscuit
    cd /srv/biscuit
    sudo -u biscuit-deploy cp .env.example .env
    sudo chmod 640 .env

Pour une installation depuis une archive, extrayez son contenu dans /srv/biscuit et créez .env à partir de .env.example. Donnez les droits en lecture au groupe du serveur web et l’écriture au compte de déploiement. La mise à jour depuis le back-office nécessite un clone Git.

Ouvrez .env et définissez au minimum les valeurs suivantes. Pour le mot de passe du back-office, utilisez une valeur aléatoire d’au moins 24 caractères. La commande openssl rand -hex 32 permet d’en générer une. Si une valeur contient des espaces ou un point-virgule, entourez-la de guillemets.

    APP_URL=https://biscuit.example.org
    ADMIN_PASSWORD=remplacer-par-un-secret-long
    ADMIN_SESSION_DAYS=30
    DB_DRIVER=mysql
    DB_HOST=127.0.0.1
    DB_PORT=3306
    DB_NAME=biscuit
    DB_USER=biscuit
    DB_PASSWORD=remplacer-ce-mot-de-passe
    DEMO_ENABLED=false
    GITHUB_REPOSITORY=leguigou/biscuit
    UPDATE_ENABLED=false
    HEALTH_WEBHOOK_URL=

Le fichier .env est ignoré par Git. Les variables du processus, lorsqu’elles sont présentes, sont prioritaires. Le serveur web doit pouvoir lire ce fichier sans pouvoir le modifier.

    sudo -u biscuit-deploy php bin/console install
    sudo -u biscuit-deploy php bin/console check

Préparez un hôte HTTPS avec votre nom de domaine et votre certificat. Copiez le modèle [Apache](deploy/apache-vhost.conf) dans /etc/apache2/sites-available/biscuit.conf. Renseignez ServerName, le chemin du certificat et le socket PHP-FPM avant de l’activer. La racine web doit être /srv/biscuit/public. Activez de préférence la redirection HTTP vers HTTPS dans le vhost existant.

    sudo a2ensite biscuit
    sudo apachectl configtest
    sudo systemctl reload apache2
    curl -fsS https://biscuit.example.org/health

Depuis la version 0.3.0, chaque projet, publication et preuve est stocké dans sa propre ligne de base (tables biscuit_projects, biscuit_revisions, biscuit_audits). Sur une instance 0.2.x, install migre automatiquement l’ancien état et le laisse intact dans biscuit_state comme sauvegarde. Sauvegardez la base avant cette mise à jour.

Ouvrez APP_URL et connectez-vous avec ADMIN_PASSWORD. La connexion reste active ADMIN_SESSION_DAYS jours (30 par défaut, de 1 à 90) sur ce navigateur. « Se déconnecter » la révoque immédiatement. Changer ADMIN_PASSWORD déconnecte tous les appareils, ce qui est utile en cas de perte d’un poste. Une installation neuve sans mode de démonstration vous invite à créer votre premier projet. Indiquez ses origines autorisées, son responsable, sa politique de confidentialité et le contact public du DPO si applicable.

## Essai local

PHP CLI avec pdo_sqlite, cURL et mbstring suffit pour un essai sur votre machine. Copiez .env.example vers .env, choisissez un mot de passe et mettez APP_URL=http://127.0.0.1:4780 et DB_DRIVER=sqlite. DEMO_ENABLED=true crée une démonstration locale lors de la première initialisation. Le fichier de données de test se trouve dans var/biscuit.sqlite, sauf si SQLITE_PATH a été configuré.

    php bin/console install
    php -S 127.0.0.1:4780 -t public public/index.php

Pour reprendre un brouillon de l’ancien prototype, la commande install --import accepte son fichier store.json sur une base Biscuit vierge. L’import conserve aussi les archives des publications. Republiez les projets après migration et utilisez l’API JavaScript BiscuitConsent pour les nouvelles intégrations.

## Intégrer une bannière

La vue d’ensemble guide la première mise en place en quatre étapes. Les nouveaux projets affichent uniquement les finalités comportant un service actif. Avec des services strictement nécessaires uniquement, le visiteur peut les consulter dans les préférences sans qu’un accord lui soit demandé. Ce réglage est disponible dans Bannière. Pour déclarer un service chargé par le site ou par GTM, choisissez Intégration manuelle et raccordez son déclenchement au consentement.

1. Créez un projet distinct pour chaque environnement. Une origine autorisée inclut le protocole et, si nécessaire, le port. Le bouton « Copier vers un projet » de la vue d’ensemble recopie dans le brouillon d’un autre projet, nouveau ou existant, les éléments choisis : finalités et services, textes et langues, apparence, informations légales. Les origines, le jeton et l’historique du projet de destination sont conservés.
2. Dans Services, ajoutez les partenaires courants avec « Ajouter depuis le catalogue » (cochez-les et choisissez leur finalité ; ils sont activés en intégration manuelle) ou renseignez-les un par un : partenaires, leurs finalités, les traceurs et la méthode de chargement. Les services déclarés strictement nécessaires sont présentés à titre informatif. L’écran Inventaire aide à repérer les oublis : il explore jusqu’à douze pages des origines du projet (sans exécuter le JavaScript) ou analyse une capture HAR dans le navigateur, reconnaît les services courants, signale ceux qui ne sont pas déclarés et pré-remplit leur fiche. Seuls les noms de domaines, les noms de cookies et les identifiants de balises sont relevés. L’exploration refuse les adresses internes et suit uniquement les liens et redirections du site.
3. Déplacez les chargements facultatifs existants vers les règles de consentement du site. Contrôlez notamment le thème, les modules, les iframes et les balises ou fallbacks GTM.
4. Utilisez Bannière et Apparence pour vérifier le rendu. Sur écran étroit, la bascule « Réglages / Aperçu » conserve la saisie. Une finalité peut proposer des choix par partenaire. L’en-tête indique l’environnement, la version en ligne et l’état du brouillon. Avec une saisie en cours, « Enregistrer et relire » l’enregistre avant d’ouvrir la revue. Biscuit liste les changements et indique s’ils redemanderont le consentement aux visiteurs. Confirmez la publication, puis copiez le script dans Intégration. Cet écran propose les procédures HTML, Magento et Google Tag Manager.
5. Vérifiez en navigation vierge la première visite, le refus, les choix partiels, la revisite et le retrait. Reprenez ces scénarios pour les pages pertinentes du site et archivez les résultats dans Preuves et audits.

Pour rouvrir les préférences depuis le pied de page, utilisez un lien <a href="#biscuit-preferences">Gérer mes cookies</a> ou ajoutez data-biscuit-preferences à un bouton. Le lien fonctionne aussi lorsqu’il est cliqué avant la fin du chargement de Biscuit ou depuis une autre page, par exemple /mentions-legales#biscuit-preferences : la fenêtre s’ouvre au chargement et l’ancre est retirée de l’adresse. Évitez les liens javascript:, bloqués par certaines politiques CSP et inopérants avant le chargement du script.

L’écran Apparence règle les couleurs de la fenêtre pour chaque thème (fond, texte, liens et interrupteurs, boutons, texte des boutons — automatique si le champ reste vide, avec un indicateur de lisibilité ; une couleur facultative de « Tout accepter » au survol, à faire valider par le DPO), avec un nuancier et une pipette dans les navigateurs compatibles, la disposition (empilée ou barre de trois boutons), la police, le logo, la largeur, les arrondis et le bouton de réouverture. Ce bouton peut rester visible, n’apparaître que tant qu’aucun choix n’est enregistré, ou être remplacé par le lien du site. Dans les deux derniers cas, gardez un lien de gestion des cookies sur toutes les pages. Deux parcours sont proposés. « Un seul écran » déplie toutes les finalités sous le texte ; le bouton « Tout refuser » y laisse alors la place à « Retour », qui ramène à l’accueil. « Par étapes » affiche un accueil (Refuser, Personnaliser, Accepter), puis un écran par finalité, précédé si besoin d’un écran dédié aux signaux Google. Chaque écran propose « Tout cocher », le détail de chaque service (bouton « ? ») et en pied Retour, J’accepte tout et Suivant, puis Terminer. Les interrupteurs sont toujours décochés au départ. Pour un choix service par service, activez « Choix par partenaire » sur la finalité. La fenêtre peut se placer en bas à gauche, au centre ou à droite, en haut au centre, ou au centre de la page avec un voile facultatif ; le logo se place à gauche, à droite, au-dessus (aligné ou centré) ou sous le titre. L’écran Bannière permet de modifier tous les textes et libellés. Le message complémentaire est facultatif : vide, il n’affiche rien. Les textes longs acceptent une mise en forme simple, via la barre d’outils ou en saisie directe : **gras**, *italique* et __souligné__. Aucun HTML n’est interprété. Une modification de texte change la portée et redemande le consentement après publication, une modification d’apparence non.

Le chargeur, le runtime et la feuille de style publics sont servis avec un cache de cinq minutes, la configuration avec un cache privé d’une minute. Une publication peut donc mettre quelques minutes à atteindre tous les visiteurs. Les intégrations JavaScript peuvent utiliser BiscuitConsent.isAllowed('finalite'), BiscuitConsent.isServiceAllowed('partenaire') et BiscuitConsent.subscribe(callback). L’absence d’autorisation doit bloquer les chargements facultatifs. Les cookies HttpOnly, les traitements serveur et les effets déjà produits par un SDK demandent un traitement propre au site ou au fournisseur.

La bannière peut être proposée en plusieurs langues (français, anglais, allemand, espagnol, italien, néerlandais). Choisissez les langues et la langue principale dans l’écran Bannière, puis traduisez les textes et les finalités dans chaque onglet ; un champ vide reprend le texte standard de Biscuit dans cette langue. La bannière s’affiche dans la langue de l’attribut lang de la page si elle est proposée, sinon dans celle du navigateur, sinon dans la langue principale. Faites relire les traductions personnalisées.

Les choix visiteurs restent dans le navigateur pendant six mois, avec la date et l’empreinte de la portée publiée. Biscuit conserve les versions de configuration et les preuves techniques en base.

### Google et autres partenaires

Dans Consent Mode v2, associez les quatre signaux à leurs finalités ou à leurs services. Pour une finalité à choix par partenaire, associez la balise Google au service ciblé. Le chargement direct géré par Biscuit attend l’autorisation applicable.

Pour GTM, configurez setDefaultConsentState lors de l’initialisation du consentement, puis updateConsentState avec biscuitConsent lors de biscuit_consent. Configurez aussi les contrôles propres à chaque balise avec biscuitPurposes ou biscuitServices. Vérifiez le conteneur réel avant mise en production. Pour Microsoft UET et Clarity, utilisez une intégration manuelle et la recette spécifique au fournisseur.

Dans **Bannière**, chaque finalité indique le nombre de services associés. Dans le parcours par étapes, **Services de l’aperçu** suit la fenêtre affichée. Sélectionnez une finalité pour y ajouter un service du catalogue, y déplacer une fiche existante, ou activer, désactiver et modifier un service du brouillon. **Activer le choix par service** ajoute un interrupteur pour chaque service actif dans l’aperçu. Une finalité sans service actif peut rester masquée dans la simulation. Les changements sont servis aux visiteurs après publication.

## Journal de recette

Pour vérifier les parcours pendant une recette, un projet **Test** peut activer le journal de recette (Suivi → Journal de recette, puis publier). Chaque choix fait dans la bannière y apparaît avec la date, un identifiant masqué (ex. a1b2****c9d8), le statut — tout accepté en vert, partiel en bleu, refusé en rouge — le détail par finalité, la version et la langue. L’identifiant complet est généré aléatoirement et reste dans le navigateur du testeur ; il s’affiche en bas de la bannière pour retrouver sa ligne. Aucune adresse IP ni information sur le navigateur n’est enregistrée ; les entrées sont supprimées après 7 jours. Le journal ne peut pas être activé sur un projet Production : conserver les choix des visiteurs réels relèverait d’un registre de consentements à valider avec le DPO.

Le journal indique si la version en ligne est active et si le brouillon attend une publication pour l’activer ou le désactiver. Les résultats s’actualisent toutes les dix secondes en conservant la saisie du formulaire.

## Statistiques et audits

La bannière ne transmet pas d’événements de mesure. L’écran Statistiques importe et exporte des compteurs déjà agrégés par jour et par appareil. Utilisez une ligne globale ou une ventilation par appareil pour une même date. Une ligne du CSV remplace le relevé de même date et de même appareil.

    date;appareil;affichages;acceptations;partiels;refus
    2026-11-30;mobile;100;35;10;25

Les valeurs admises pour l’appareil sont global, ordinateur, mobile, tablette et autre. Le total des décisions ne peut dépasser le nombre d’affichages.

Dans Preuves et audits, importez une ou plusieurs captures HAR prises avant décision, après refus ou après acceptation. Le navigateur analyse les fichiers puis envoie le résumé par domaine et les compteurs. Les URL complètes, valeurs des cookies et captures brutes restent hors du rapport. L’analyse renseigne les requêtes observées, et le contrôle des signaux de consentement se fait séparément dans le navigateur.

## Mises à jour depuis GitHub

1. Dans .env, utilisez GITHUB_REPOSITORY=leguigou/biscuit. Si vous utilisez votre propre dépôt, renseignez son propriétaire et son nom. Pour un dépôt privé, GITHUB_TOKEN doit avoir un accès en lecture aux publications du dépôt. Configurez séparément l’accès Git du compte biscuit-deploy, par exemple via une clé de déploiement SSH en lecture seule.
2. Le dépôt Git origin doit correspondre à la valeur renseignée. Gardez un clone de déploiement propre, sur la branche main. Seules les GitHub Releases stables dont le tag suit le format vX.Y.Z sont proposées, et le fichier VERSION de ce tag doit contenir X.Y.Z. Les branches et commits non publiés ne sont jamais proposés.
3. Pour autoriser l’installation depuis le back-office, définissez UPDATE_ENABLED=true. Installez les unités systemd ci-dessous. Le compte PHP peut enregistrer une demande en base. Le compte de déploiement traite cette demande et possède les fichiers Git.
4. Dans Système, cliquez sur Vérifier GitHub, puis sur Installer la version lorsqu’une version plus récente est proposée. L’écran indique la mise en file et l’état du traitement.

    sudo install -m 644 deploy/biscuit-update.service /etc/systemd/system/
    sudo install -m 644 deploy/biscuit-update.timer /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl enable --now biscuit-update.timer

Le service attend une demande, récupère le tag exact, vérifie le fichier VERSION et applique uniquement un avancement Git sans fusion. Il relance l’installation idempotente du schéma puis indique le résultat. Les fichiers .env et var/ sont ignorés par Git. Maintenez opcache.validate_timestamps=1 côté PHP-FPM ou prévoyez son rechargement dans votre procédure de déploiement. Sauvegardez la base avant une mise à jour. Les détails d’un échec sont visibles avec journalctl -u biscuit-update.service.

### Retour arrière

L’écran Système propose de revenir à la version publiée qui précède la version installée. Le service vérifie que cette version fait partie de l’historique installé, replace les fichiers sur son tag et rejoue l’installation du schéma. Les données sont conservées : les évolutions de schéma restent additives pour que la version précédente puisse les lire. Le retour arrière n’est possible que vers la version 0.3.0 ou une version ultérieure, les versions antérieures utilisant l’ancien stockage. Une mise à jour ultérieure reprend normalement.

### Publier une nouvelle version

Le workflow GitHub Actions « Contrôles » vérifie chaque demande de fusion : syntaxe PHP et JavaScript, installation, tests de l’API et tests navigateur. Pour publier une version, modifiez VERSION (par exemple 0.3.1) dans la demande de fusion. Une fois la demande fusionnée dans main, le workflow « Publication » rejoue les contrôles puis crée le tag v0.3.1 et la GitHub Release. Les instances la proposent alors dans l’écran Système. Les tests peuvent aussi être lancés localement sur une instance de recette avec DEMO_ENABLED=true :

    node tests/api.mjs http://127.0.0.1:4780 "$ADMIN_PASSWORD"
    node tests/e2e.mjs http://127.0.0.1:4780 "$ADMIN_PASSWORD"

Le second script nécessite Playwright (npm install --no-save playwright puis npx playwright install chromium).

## Surveillance

GET /health renvoie 200 et la version lorsque l’application et la base répondent, 503 sinon. Un outil de supervision externe peut l’interroger. Biscuit fournit aussi une surveillance autonome : la commande php bin/console health --notify interroge /health, mémorise l’état dans var/health.json, affiché dans l’écran Système, et prévient le webhook HTTPS HEALTH_WEBHOOK_URL (Teams, Slack, Google Chat) lors d’une panne, toutes les heures tant qu’elle dure, puis au retour à la normale.

    sudo install -m 644 deploy/biscuit-health.service /etc/systemd/system/
    sudo install -m 644 deploy/biscuit-health.timer /etc/systemd/system/
    sudo systemctl daemon-reload
    sudo systemctl enable --now biscuit-health.timer

## Références

- [CNIL – Recommandation consolidée sur les cookies et autres traceurs](https://www.cnil.fr/sites/default/files/2026-01/recommandation_cookies_consolidee.pdf)
- [Google – Consent Mode pour les sites web](https://developers.google.com/tag-platform/security/guides/consent)
- [Google – API de consentement GTM](https://developers.google.com/tag-platform/tag-manager/templates/consent-apis)
- [Microsoft – API de consentement Clarity](https://learn.microsoft.com/en-gb/clarity/setup-and-installation/clarity-consent-api-v2)

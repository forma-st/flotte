# Flotte FORMA'ST

Application autonome de gestion de la flotte de véhicules de FORMA'ST, issue du module « Flotte » du CRM FORMAST.

## Fonctionnalités

- **Véhicules** : immatriculation, marque / modèle, énergie, conducteur attitré, site, VIN, carte carburant,
  financement (achat, LLD, LOA, crédit-bail) avec loueur, fin de contrat et kilométrage contractuel.
- **Suivi** : relevés kilométriques, révisions, réparations, pneus, contrôle technique, carburant, sinistres, avec coûts.
  Une révision ou un CT saisi recalcule automatiquement la prochaine échéance.
- **Alertes** : révision (km ou date), contrôle technique, assurance, fin de contrat de location, kilométrage
  contractuel, relevé oublié. Bandeau et échéancier à 90 jours sur le tableau de bord.
- **Règles d'alerte configurables** : chaque échéance ou intervention déclenche des tâches et / ou des notifications
  (conducteur, gestionnaires, personne précise), une seule fois par échéance. Vérification quotidienne automatique.
- **Tâches** (tableau ou Kanban) liées aux véhicules, **notifications**.
- **Dépenses** : par mois, par type, par véhicule, coût au km, **export CSV** pour la comptabilité.
- **Équipe et rôles** : Administrateur (tout), Gestionnaire de flotte (tous les véhicules, coûts, règles),
  Conducteur (ses véhicules, ses saisies, ses tâches).
- **Sécurité** : mots de passe robustes, blocage après tentatives répétées, double authentification (obligatoire
  pour les administrateurs, réglable par rôle), sessions révocables, journal de sécurité, en-têtes HTTP de protection.

## Installation (gratuite) : Vercel + Neon

1. Créer une base PostgreSQL gratuite sur [neon.tech](https://neon.tech) (région Europe) et copier son URL.
2. Créer un dépôt GitHub (privé) avec ce dossier, puis l'importer dans [Vercel](https://vercel.com) (offre Hobby gratuite).
3. Dans Vercel › Settings › Environment Variables :
   - `DATABASE_URL` : l'URL Neon
   - `SESSION_SECRET` : une longue chaîne aléatoire (`openssl rand -base64 48`)
   - `CRON_SECRET` : une autre chaîne aléatoire (protège la vérification quotidienne des alertes)
4. Déployer. Le build crée les tables et les règles d'alerte par défaut.
5. Ouvrir l'adresse du site : la page « Première connexion » crée le compte administrateur.

## Reprendre les données du CRM

Depuis un poste où le projet est installé (`npm install`), avec l'adresse de la base de la flotte dans `.env` :

```bash
CRM_DATABASE_URL="postgresql://…adresse de la base du CRM…" npm run import:crm
```

Reprend les véhicules, l'historique, les règles d'alerte (et leurs déclenchements, pour ne pas renvoyer les mêmes
alertes), les tâches de véhicule en cours et les personnes concernées avec leur mot de passe actuel.
`-- --dry-run` pour seulement compter. Relançable sans créer de doublons. La base du CRM n'est que lue.

## Développement

```bash
cp .env.example .env    # puis renseigner DATABASE_URL et SESSION_SECRET
npm install
npx prisma db push && npx tsx prisma/migrate.ts
npm run db:seed         # facultatif : données de démonstration
npm run dev
```

Démo : `admin@exemple.fr / admin1234`, `gestion@exemple.fr / gestion1234`, `marc@exemple.fr / marc12345`.

Pile : Next.js 16, React 19, TypeScript, Prisma 6 + PostgreSQL, Tailwind CSS 4.

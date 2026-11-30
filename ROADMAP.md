# ROADMAP — CMS-Maker

Journal d’évolution du projet `MohamedGH/CMS-maker`.

---

## Historique acquis (jusqu’au commit `80d2ecb`)

- **Socle multi-métiers e-commerce & gestion commerciale** (`Boutique`, `Catalogue`, `Commandes`, `Stock & Journal`, `Modules`, `Analytics`) avec 5 modèles métiers (`boucherie`, `boulangerie`, `deco`, `fleuriste`, `epicerie`).
- **Commit `80d2ecb` — `feat: add page management system`** :
  - Introduction des pages multi-blocs (`Page`, `PageBlock`) et du moteur de rendu `PageRenderer.tsx`.
  - Premiers onglets de gestion des pages et blocs dans `OwnerDashboard.tsx` et affichage côté `StorefrontView.tsx`.

---

## Phase actuelle — Audit, Sécurisation & Fiabilisation du Système de Pages

Cette phase stabilise le socle CMS avant la mise en chantier de l’éditeur visuel (redimensionnement et placement interactif des blocs).

### 1. Sécurité Firestore & Séparation des Données (`firestore.rules`, `firebase-blueprint.json`, `src/App.tsx`)
- **Isolation stricte des brouillons (`/pages`)** : lecture publique restreinte aux seules pages `published == true` (`get` et `list`) ; brouillons lisibles uniquement par le propriétaire vérifié du site ou l’administrateur vérifié.
- **Contrôle par site & validation de blocs** : vérification `siteId` via `isSiteOwner(siteId)`, validation stricte des 15 types de blocs autorisés, des clés autorisées et filtrage des URLs dangereuses (`javascript:`, `data:`, `vbscript:`, `file:`, `blob:`).
- **Séparation catalogue privé / catalogue public** :
  - `/products/{productId}` réservé au marchand propriétaire / administrateur (`costPrice`, `stock` exact interne, `lowStockThreshold`, `salesCount`, articles inactifs).
  - `/public_products/{productId}` exposé publiquement pour la vitrine (`price`, `availability`, `publicStock` optionnel, articles actifs uniquement).

### 2. Moteur de Pages & Routage URL (`src/components/StorefrontView.tsx`, `src/utils/cms.ts`, `src/App.tsx`)
- Suppression de tout repli vers une page non publiée (`|| pages[0]`).
- Tri déterministe des pages publiées selon `order` croissant.
- Page d’accueil valide garantie, vérification d’unicité et normalisation des slugs.
- Navigation URL réelle via History API (`/`, `/:slug`, `/admin`), écoute `popstate`, ouverture directe par URL, conservation de l’URL au rechargement et écran 404 propre pour les pages inexistantes ou en brouillon.
- Correction du filtre du bloc `featuredproducts` (`active && featured`) et prise en compte de `settings` (`onlyFeatured`, `categoryFilter`, `maxItems`).

### 3. Administration Fiabilisée (`src/components/OwnerDashboard.tsx`)
- Nouvelles pages créées en **brouillon par défaut** (`published: false`) afin d’éviter toute publication accidentelle.
- Définition atomique de la page d’accueil active (avec publication automatique de la cible).
- Duplication de page en brouillon avec génération d’un slug unique (`-copie`, `-copie-2`) et clonage des identifiants de blocs et sous-éléments.
- Suppression effective des pages avec confirmation intégrée (interdite tant que la page est accueil actif).
- Éditeur complet des éléments internes des blocs (`faq`, `testimonials`, `openinghours`, `imagegallery`, `categorygrid`, `blogfeed`) et des options de filtrage produits (`productgrid`, `featuredproducts`).
- Prévisualisation intégrée fidèle via `<PageRenderer>` (brouillons et modifications non enregistrées inclus) avec bascule Bureau / Tablette / Mobile.

### 4. Protection des Contenus Existants & Migration (`src/data/seedData.ts`, `src/App.tsx`)
- Le changement de modèle de boutique ne supprime jamais les pages personnalisées, les produits réels ni les historiques (`sales_records`, `stock_movements`).
- Séparation explicite des données de démonstration (`isDemo: true`) avec import opt-in et purge réversible ciblée.
- Suppression de la publication automatique de faux avis (`testimonials`) et faux horaires (`openinghours`) dans les modèles par défaut.
- Migration automatique idempotente et non destructive (`migrateExistingStoreData`) pour les boutiques déjà initialisées (`public_products`, `siteId` sur les pages, page d’accueil par défaut si absente).

### 5. Service Contact Backend Réel (`server.ts`, `src/lib/contactService.ts`, `src/components/PageRenderer.tsx`)
- Remplacement de la confirmation simulée par l’endpoint réel `POST /api/contact`.
- Validation stricte, champ piège (honeypot), délai minimal anti-bot, détection de spam par liens multiples, limitation de débit par IP (`429` + `Retry-After`) et persistance atomique côté serveur (`.data/contact-messages.json`), avec relais webhook optionnel sécurisé contre le SSRF (`CONTACT_WEBHOOK_URL`).

---

## Prochaine étape planifiée

- **Éditeur Visuel de Mise en Page (Drag-and-Drop & Redimensionnement)** : placement, réorganisation fluide et redimensionnement de grille des blocs sur le canevas de prévisualisation en temps réel.

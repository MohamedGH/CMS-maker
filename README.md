# CMS-maker — Plateforme CMS E-Commerce Multi-Boutiques

CMS-maker est une plateforme modulaire permettant de créer, personnaliser, sécuriser et exploiter plusieurs boutiques en ligne indépendantes depuis une interface d'administration unifiée.

## Architecture Principale

- **Frontend React / TypeScript / Vite / Tailwind CSS**
  - **Éditeur Visuel Drag-and-Drop (`VisualPageEditor.tsx`)** : palette de blocs (Héros, Texte enrichi, Image, Galerie, Vidéo, Grille Produits, Vedettes, Catégories, Témoignages, FAQ, Contact, Horaires, Carte, Appel à l'action, Articles), glisser-déposer natif, duplication, largeur/espacement/alignement, prévisualisation Desktop / Tablette / Mobile, gestion des brouillons vs pages publiées, métadonnées SEO et bibliothèque de blocs réutilisables.
  - **Système de Thèmes (`ThemeCustomizer.tsx`, `src/utils/themes.ts`)** : palettes de couleurs, typographies Google Fonts, espacements, rayons de bordure, style d'en-tête, templates intégrés, création de thèmes personnalisés et import/export JSON.
  - **Médiathèque Cloud (`MediaLibrary.tsx`, `src/lib/mediaStorage.ts`)** : compression WebP côté client (`<= 1600px`), upload persistant vers Firebase Storage, ajout d'URL externes sécurisées, dossiers, tags et métadonnées `altText`.
  - **Architecture Multi-Boutiques & RBAC (`TeamManager.tsx`, `src/utils/cms.ts`)** : routage multi-boutiques (`/`, `/slug`, `/s/:siteId`, `/s/:siteId/slug`, `/admin`, `/s/:siteId/admin`), isolation stricte par `siteId` dans les requêtes et `firestore.rules`, gestion d'équipe (`owner`, `manager`, `editor`) avec réclamation d'invitation par e-mail vérifié.
  - **E-Commerce & SEO (`StorefrontView.tsx`, `src/utils/seo.ts`)** : variantes produits avec delta tarifaire et stock dédié, promotions multi-coupons (`minSubtotal`), vérification autoritaire côté serveur (`/api/checkout/quote`), transactions atomiques anti-survente (`runTransaction`), Open Graph, JSON-LD Schema.org (`Store`, `Product`, `FAQPage`), `/sitemap.xml` et `/robots.txt` dynamiques.
- **Serveur Express (`server.ts`, `src/lib/commerceService.ts`, `src/lib/contactService.ts`)**
  - Calcul autoritaire des devis de commande (`POST /api/checkout/quote`).
  - Initialisation de sessions Stripe Checkout réelles (`POST /api/checkout/create-session`) lorsque `STRIPE_SECRET_KEY` est configuré, et signature HMAC (`POST /api/checkout/stripe-webhook`). En l'absence de clé Stripe, le parcours bascule explicitement vers le mode confirmation manuelle (aucun paiement simulé).
  - Formulaire de contact sécurisé (`POST /api/contact`) avec anti-honeypot, contrôle de délai minimum, anti-spam de liens, protection SSRF sur les webhooks sortants et limitation de débit distribuée via Upstash Redis REST (avec repli local atomique).

## Variables d'Environnement

Voir `.env.example` :

- `GEMINI_API_KEY` : clé API Gemini côté serveur (optionnelle pour les fonctionnalités IA).
- `APP_URL` : URL publique de l'application (sitemaps, balises canoniques, retours Stripe).
- `STRIPE_SECRET_KEY` & `STRIPE_WEBHOOK_SECRET` : identifiants Stripe serveur (optionnels).
- `ORDER_SIGNING_SECRET` : secret HMAC pour la signature des devis de commande.
- `UPSTASH_REDIS_REST_URL` & `UPSTASH_REDIS_REST_TOKEN` : stockage Redis REST pour le rate-limiting et la boîte de réception contact partagée.
- `CONTACT_WEBHOOK_URL` : webhook HTTPS sortant optionnel pour les messages de contact.

## Commandes Utiles

```bash
npm install
npm run dev       # Lance Express + Vite en développement sur le port 3000
npm run lint      # Vérification TypeScript (tsc --noEmit)
npm test          # Exécute la suite de tests (tsx --test tests/*.test.ts)
npm run build     # Compile le bundle de production (dist/)
npx eslint firestore.rules
```

## Sécurité Firestore

Les règles de `firestore.rules` séparent strictement le catalogue privé (`/products`, réservé aux rôles `owner`/`manager` et à l'administrateur) de la projection publique (`/public_products`), empêchent la lecture publique des pages en brouillon (`published == false`), isolent chaque boutique par `siteId` et valident les transitions d'état des commandes.

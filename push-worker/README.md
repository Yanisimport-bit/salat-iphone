# Salat — serveur de notifications push (gratuit)

Ce petit serveur Cloudflare Workers envoie les alertes de prière même
lorsque l'application Salat est fermée. L'offre gratuite de Cloudflare
suffit largement pour un usage personnel ou familial.

## Déploiement (une seule fois, ~10 minutes)

1. Créez un compte gratuit sur https://dash.cloudflare.com
2. Installez Wrangler : `npm install -g wrangler`, puis `wrangler login`
3. Dans ce dossier : `npm install`
4. Créez le stockage : `wrangler kv namespace create SUBS`
   puis collez l'`id` retourné dans `wrangler.toml`
5. Générez les clés VAPID : `npx web-push generate-vapid-keys`
6. Mettez la clé publique dans `wrangler.toml` (`VAPID_PUBLIC_KEY`) et
   votre e-mail dans `VAPID_SUBJECT` (`mailto:vous@exemple.com`)
7. Enregistrez la clé privée en secret :
   `wrangler secret put VAPID_PRIVATE_KEY`
8. Déployez : `wrangler deploy`
9. Dans `../index.html`, renseignez `PUSH_API_URL` avec l'URL du Worker
   (ex. `https://salat-push.votre-compte.workers.dev`) et
   `PUSH_VAPID_PUBLIC_KEY` avec la même clé publique, puis publiez.

Ensuite, dans l'app : réglages → Alertes en arrière-plan →
« Activer les notifications push ». Sur iPhone, l'app doit d'abord être
ajoutée à l'écran d'accueil (iOS 16.4 ou plus).

## Comment ça marche

- L'app envoie son abonnement push, sa position, sa méthode de calcul,
  ses ajustements et son fuseau horaire au Worker (`POST /subscribe`).
- Le Worker tourne chaque minute (cron), récupère les horaires Aladhan
  du mois (mis en cache), et envoie l'alerte à la minute exacte de
  chaque prière et de sa pré-alerte.
- Aucune donnée n'est partagée : tout reste dans votre compte Cloudflare.

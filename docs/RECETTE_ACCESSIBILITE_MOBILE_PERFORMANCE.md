# Recette mobile, accessibilité et performance — checklist

Statut : plan de test préparé ; aucune homologation réelle Android/navigateur n'est revendiquée.

## Appareils et réseaux
- Android petit écran (largeur 320–360 px) ; écran courant 390–430 px ; tablette ; ordinateur.
- Connexion rapide, 3G lente simulée, perte de réseau, reconnexion.
- Rotation portrait/paysage et zoom navigateur.

## Accessibilité et formulaires
- navigation clavier et ordre du focus ;
- libellés associés aux champs ;
- messages d'erreur et confirmations annoncés par les technologies d'assistance ;
- contraste des textes, boutons et états ;
- boutons assez grands pour le tactile ;
- aucune information transmise uniquement par la couleur ;
- double clic, bouton désactivé pendant l'envoi, reprise après erreur.

## Sécurité d'expérience
- session expirée ;
- candidat A tente d'ouvrir un ticket, paiement ou document du candidat B ;
- mode veille et ancienne URL signée ;
- paiement en attente ou rejeté ;
- ouverture de fenêtres bloquée ;
- aucune erreur serveur détaillée affichée au candidat.

## Performance
- poids total des pages et images ;
- temps d'affichage initial et navigation ;
- lecture vidéo adaptée au débit et sans téléchargement forcé ;
- absence de requêtes répétées inutiles ;
- pages de secours en cas d'indisponibilité.

## Critères de sortie
Chaque anomalie doit avoir une reproduction, un appareil/navigateur, une gravité, une correction et un test de non-régression. Aucun déploiement public avant résolution des anomalies bloquantes.

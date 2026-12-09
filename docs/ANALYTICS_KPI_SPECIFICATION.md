# Pilotage et indicateurs LS-PSYCHOPEDA

## Indicateurs raccordés dans le tableau de bord admin
- demandes de service par statut et type ;
- inscriptions par statut et formation ;
- paiements par statut, nombre en attente et total confirmé ;
- tickets d'assistance par statut ;
- prospects tracés par source et campagne.

Les valeurs sont calculées à partir des enregistrements retournés par l'API et ne doivent jamais être complétées par des estimations.

## Limites actuelles
- requêtes bornées à 5 000 lignes par table ; la pagination et les agrégations serveur doivent être ajoutées avant une volumétrie importante ;
- le taux contact → dossier → inscription → paiement nécessite un identifiant de rapprochement fiable entre les étapes ;
- les activités pédagogiques WhatsApp ne sont pas intégrées et doivent rester séparées des activités portail ;
- les exports CSV et les permissions par rôle ne sont pas encore développés.

## Contrôles
- vérifier les filtres par période, formation, service, statut et provenance ;
- limiter les données personnelles dans les exports ;
- journaliser les exports ;
- signaler explicitement les résultats incomplets ou tronqués.

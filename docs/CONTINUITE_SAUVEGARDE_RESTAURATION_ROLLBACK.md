# Continuité, sauvegarde, restauration et retour arrière

## État
Runbook préparé. Aucune sauvegarde de production ni restauration n'a été exécutée dans le cadre de cette étape.

## Règles non négociables
- Ne jamais stocker une clé secrète dans le dépôt, le navigateur ou un rapport.
- Ne pas déclarer une sauvegarde valide avant une restauration testée.
- Ne pas lancer de migration destructive sans sauvegarde, contrôle du périmètre et procédure de retour arrière.
- Conserver les sept préinscriptions historiques et tout dossier de production existant.

## Sauvegardes à couvrir
1. Base Supabase : sauvegarde gérée par le fournisseur ou export contrôlé, selon les capacités du plan actif.
2. Storage : inventaire des buckets, objets et règles d'accès ; export des objets si le fournisseur et les droits le permettent.
3. Code : archive versionnée du code, des migrations et des manifests.
4. Configuration : inventaire des noms de variables, origines, domaines et versions, sans exporter les valeurs secrètes.
5. Contenus : cours, documents, vidéos, QCM et annonces avec leur statut de publication.

## Informations à décider
- fréquence et rétention ;
- emplacement secondaire et chiffrement ;
- responsable de l'exécution et de la vérification ;
- RPO (perte maximale de données acceptable) et RTO (durée maximale d'interruption) ;
- procédure de notification et d'escalade.

## Test de restauration en TEST
- créer un jeu de données synthétiques identifié ;
- réaliser une sauvegarde/export ;
- restaurer dans un environnement de test isolé ;
- comparer schémas, nombre de lignes, contraintes, objets Storage et accès RLS ;
- vérifier le parcours candidat et les fonctions Netlify ;
- consigner les écarts, la durée et les preuves ;
- supprimer les données synthétiques après homologation.

## Retour arrière Netlify
- conserver le dernier artefact validé et son hash ;
- consigner le déploiement précédent et la configuration associée ;
- définir le déclencheur de rollback et la personne habilitée ;
- après rollback, vérifier inscription, authentification, paiement manuel, accès et documents ;
- ne jamais basculer automatiquement vers Supabase PRODUCTION depuis un build TEST.

## État des preuves
À compléter après exécution d'un véritable test de restauration et d'un exercice de rollback sur environnement de recette.

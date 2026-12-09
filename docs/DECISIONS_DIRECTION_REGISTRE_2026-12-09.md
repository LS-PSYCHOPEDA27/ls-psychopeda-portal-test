# LS-PSYCHOPEDA — Registre des décisions de Direction

Date de mise à jour : 9 décembre 2026

## Décisions explicitement confirmées

| Sujet | Décision conservée | Portée |
|---|---|---|
| Scolarité CAP Instituteur | 20 000 F CFA, payable en une fois ou en deux versements de 10 000 F CFA | Le palier 10 000 F CFA donne l'accès partiel et 20 000 F CFA l'accès complet, selon le dossier validé. |
| Inscription | 2 000 F CFA | Frais distincts de la scolarité. |
| Auscultation | 1 000 F CFA | Tarif confirmé. Délai et contenu détaillé du livrable encore à formaliser. |
| PLAN-CADENAS | 1 000 F CFA | Tarif confirmé. Délai et contenu détaillé du livrable encore à formaliser. |
| Paiement manuel | Validé comme circuit opérationnel suffisant : preuve/référence, contrôle humain, décision administrative et recalcul des droits | Ne pas bloquer le lancement du circuit manuel au seul motif que l'automatisation opérateur n'est pas homologuée. |
| Paiements automatiques | Wave, MTN MoMo et Orange Money non vérifiés / non actifs | Aucun callback ou paiement automatique ne doit être annoncé comme fonctionnel. |
| Mode veille | Suspendre les accès pédagogiques protégés et tous les téléchargements | À vérifier en recette navigateur et Storage. |
| Exercices publics | Deux essais gratuits globaux par téléphone vérifié | Le délai de correction de 180 minutes reste à confirmer pédagogiquement. |
| Historique | Préserver les 7 préinscriptions historiques | Aucune migration destructive ni réécriture de ces dossiers. |

## Décisions non retrouvées / à ne pas inventer

- Matrice détaillée des rôles administratifs et agents.
- Seuils de paiement des offres autres que la scolarité de 20 000 F CFA.
- Politique de remboursement, annulation, contestation et paiement doublé.
- Critères d'éligibilité, période, ordre d'arrivée et expiration des 15 places du Moteur d'urgence.
- Contenu exact, délai et canal de remise des livrables PLAN-CADENAS et Auscultation.
- Hébergeur vidéo, budget, politique de vidéos gratuites/payantes.
- Responsable, horaires et délai de réponse du support.
- Règles de reprise, barème, visibilité des notes et délai des devoirs/évaluations.
- Durées de conservation des données, justificatifs et journaux.
- Moment d'attribution et procédure de correction de l'identifiant LSP27.
- Validation pédagogique du délai de correction de 180 minutes.

## Mesures techniques de prudence adoptées dans la copie locale

- Les nouveaux modules vidéo et devoirs restent non publiés par défaut.
- Le Moteur d'urgence ne peut pas afficher de disponibilité fiable tant qu'une campagne active et ses critères ne sont pas configurés. Le registre des places est limité à 15 et la validation d'éligibilité est manuelle dans l'attente de la décision.
- Les demandes de remboursement/annulation sont consignées sans déclencher de remboursement ni recalcul automatique des droits.
- Les livrables de services possèdent un état de remise distinct du paiement : paiement confirmé ne signifie pas service livré.
- Les rôles non confirmés ne sont pas créés artificiellement ; le contrôle existant `admin` demeure la seule élévation administrative reconnue.

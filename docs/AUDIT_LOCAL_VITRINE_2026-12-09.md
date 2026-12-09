# Audit de la vitrine locale LS-PSYCHOPEDA — 9 décembre 2026

## Périmètre et exclusions
- Source auditée : copie locale isolée `ls-psychopeda-correction-isolee-2026-12-08`, version `2.0.2-test.1`.
- Le site public déjà publié n’a pas été ouvert, inspecté ni utilisé comme référence.
- Supabase TEST : lecture seule pendant cet audit ; aucune donnée ni migration modifiée.
- Supabase PRODUCTION : hors périmètre de cet audit local.
- Netlify : connexion au compte confirmée à 12:26 UTC ; aucun site, variable, paramètre ou déploiement modifié.

## Contrôles réalisés
- `npm run check` : contrôles syntaxiques JavaScript des scripts et 49 fonctions Netlify.
- `npm test` : 115 tests automatisés réussis, 0 échec.
- `npm run build` : configuration `preview` déconnectée générée par défaut.
- Vérification HTML : aucun identifiant dupliqué ; tous les sélecteurs DOM littéraux attendus existent ; toutes les ressources locales référencées existent.
- Vérification sécurité front : aucune clé Supabase secrète/service-role dans les fichiers `site/`; `candidate-config.js` reste déconnecté en preview.
- Les fonctions de paiement automatique restent hors du répertoire Netlify actif.

## Corrections locales appliquées
1. **Bannière de développement visible :** suppression de la ligne de commentaire « Vitrine de reprise locale… Non déployée » qui se trouvait avant le doctype et s’affichait comme du texte public ; le fichier commence maintenant par `<!DOCTYPE html>`.
2. **Navigation :** suppression du doublon « Demande d’inscription » dans le menu.
3. **Conversion / inscription :** la demande d’inscription est désormais un lien de navigation explicite et le premier CTA du hero (« Déposer ma demande d’inscription ») conduit au formulaire public `#demande-inscription`.
4. **Navigation mobile :** le bouton `menuToggle` possède maintenant `type="button"` et `aria-controls="sidebar"`, afin d’éviter tout comportement de soumission implicite et d’améliorer l’association accessible au menu.
5. **État de déploiement :** la documentation de recette a été mise à jour pour refléter la connexion Netlify confirmée et distinguer cette connexion de la création/configuration d’un site TEST, qui reste à faire.

## État des raccordements logiciels
- Demande publique / provenance prospects : code et endpoints locaux présents.
- Création/activation candidat : préinscription, OTP et approbation préparés ; Auth/SMS réel non homologué.
- Paiement manuel : dépôt privé, file admin, décision et recalcul des droits préparés ; upload Storage et décision réelle non homologués.
- Cours, leçons, documents, annonces, Premium : interfaces et endpoints préparés, RLS TEST en place ; aucun contenu de cours/leçon ou annonce publiée à ce jour.
- Exercices : OTP, quota serveur global par téléphone vérifié, soumission et correction différée préparés ; les trois QCM de départ restent brouillons, SMS/anti-abus non homologués, délai 180 min à confirmer.
- Support, devoirs, vidéos, Moteur d’urgence, ajustements de paiement, livrables et métriques : code et tables TEST préparés ; plusieurs règles opérationnelles restent à décider ou à homologuer.

## Bloqueurs de recette réelle
- Aucun compte candidat et admin de test persistant ; aucun parcours Auth/SMS réel.
- Aucun dépôt Storage réel, preuve de paiement, validation admin et contrôle d’accès complet depuis navigateur.
- Fournisseur vidéo non choisi ; aucun contenu vidéo publié.
- Devoirs : pièces jointes et barème non configurés.
- Moteur d’urgence inactif par défaut ; critères d’éligibilité, période et attribution restent à valider.
- Livrables PLAN-CADENAS/Auscultation à préciser ; les notes de remise existent, mais pas de téléchargement signé.
- Politique remboursement/annulation/contestations non validée ; pas de remboursement automatique.
- Documents légaux, identité juridique, conservation et formalités ARTCI à valider.
- Sauvegarde/restauration et rollback Netlify non testés.
- Netlify : créer un site `ls-psychopeda-test` distinct, utiliser uniquement le projet Supabase TEST, définir les variables serveur TEST et `PAYMENT_MODE=mock`, puis publier un premier preview isolé.

## Conclusion
La vitrine locale est cohérente et passe les contrôles automatiques. Les parcours logiciels sont préparés et alignés sur le projet Supabase TEST, mais l’homologation intégrée et le déploiement de recette restent à exécuter. La vitrine publiée et la production restent intactes.

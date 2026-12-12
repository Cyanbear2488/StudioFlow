# Agents de StudioFlow

Ce fichier décrit les rôles du logiciel à développer. Ne lance pas douze sessions de développement. Un rôle peut être assuré par le Skill, un contrôle déterministe ou une intervention Claude ciblée. Un seul appel Claude simultané par défaut.

## Production

| Rôle | Entrée | Livrable |
|---|---|---|
| Director | Chaîne, idée, capacités du Skill | Plan des étapes et validations |
| Researcher | Sujet, historique, références disponibles | Angle, sources consultées et incertitudes |
| Writer | Angle, langue, durée, style, scripteur de la niche | Script découpé (rôle, voix, plans), hooks, légende, vérification des chiffres |
| Critic | Script et consignes | Corrections ciblées, contradictions, répétitions |
| Producer | Script validé, voix, Skill | Scènes, fichiers source et rendu |
| Reviewer | MP4, script et règles du style | Rapport technique et éditorial |
| Publisher | Version approuvée et destinations autorisées | Métadonnées et reçus par plateforme |

## Coordination

Chaque étape lit uniquement le contexte nécessaire de la chaîne. Produire un résultat structuré avec statut, fichiers, observations, coût connu, erreurs et action suivante. Les journaux montrent les livrables et les motifs de décision utiles. Réutiliser les contrôles natifs du Skill.

Une correction sur la prononciation invalide la voix, les synchronisations concernées et le montage. Une correction de description seule conserve le MP4. Changer le rendu invalide l’approbation de publication. Limiter les corrections automatiques à deux par défaut puis demander une décision. Protéger le budget à chaque tentative.

## Contrôle qualité

Vérifier avec ffprobe et un décodage de contrôle le format, la durée, les flux attendus et la lisibilité. Examiner des images du début, du milieu, de la fin et des transitions. Signaler texte coupé, écran noir prolongé, désynchronisation et incohérences. Si les preuves manquent, marquer le contrôle « à vérifier ». Bloquer toute publication en cas de défaut critique, même avec une bonne note éditoriale.

## Analyse par chaîne

Toutes les 72 heures par défaut, si activé et si les données sont accessibles, Radar compare les résultats, Hook étudie les premières secondes, Trend repère les sujets porteurs, Analyst compare durée et horaires, Strategist propose un changement mesurable. Ne pas inventer de rétention à partir des vues.

Comme point de départ configurable, attendre six vidéos ayant au moins 48 heures avant une recommandation automatique. Comparer des vidéos d’âge similaire sur une même plateforme. Enregistrer taille de l’échantillon, hypothèse, action et date de réévaluation. Conserver les versions de stratégie et permettre le retour en arrière. Les agents ne changent jamais seuls les budgets, comptes, permissions ou limites de publication.

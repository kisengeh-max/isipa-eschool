Tu es designer UI/UX senior, spécialisé dans les applications mobiles utilisées avec une connexion Internet faible. Je joins le logo de mon établissement. Conçois l'identité visuelle et les maquettes de l'application ISIPA E-SCHOOL.

## Contexte
- Application web installable (PWA) de l'ISIPA Idiofa, un institut supérieur en République démocratique du Congo.
- Elle sert d'appui aux cours en ligne : horaires, lien vers le cours Google Meet, replays audio, messages, présences, examens.
- Utilisateurs : 3 promotions d'étudiants et des chefs de section (administrateurs).
- Contraintes fortes : téléphones Android d'entrée de gamme (écran de 360 px de large), Internet lent ou coupé, forfaits data chers. L'application fonctionne aussi hors ligne.
- Langue : français uniquement.

## Contraintes de design (obligatoires)
1. Légèreté : aucune photo, aucune illustration lourde, aucune vidéo. Uniquement des aplats de couleur, des icônes simples (style trait, type Lucide) et le logo.
2. Police : la police système du téléphone, ou au plus UNE police Google Fonts légère (2 graisses maximum). Justifie ton choix.
3. Lisibilité en plein soleil : contraste WCAG AA minimum (4,5:1 pour le texte).
4. Zones tactiles d'au moins 44 px. Gros boutons, peu de texte.
5. Mobile d'abord (360 px). L'espace chef de section doit aussi fonctionner sur un ordinateur (1280 px).
6. Un mode sombre n'est pas nécessaire.
7. Palette tirée du logo joint : une couleur principale, une couleur d'accent, et les couleurs d'état (succès, erreur, avertissement).

## Écrans à maquetter (textes exacts à conserver)

### Espace étudiant (mobile 360 px)
1. Connexion : logo, titre « ISIPA E-SCHOOL », sous-titre « Espace étudiant », champ « Nom complet », champ « Code d'accès » (format AB-1234, grand et espacé), bouton « Se connecter », bouton « Installer l'application », lien « Espace chef de section ».
2. Mes cours : nom de l'étudiant et de sa promotion en en-tête, bouton « Déconnexion », cours groupés par jour (« Aujourd'hui — lundi 14 décembre »), carte de cours (heure, intitulé, enseignant, pastille « En cours » / « Terminé »), bouton « Rejoindre le cours » (actif, inactif, déjà rejoint).
3. Bandeau hors ligne en haut de l'écran : « Hors ligne — affichage des dernières données enregistrées sur cet appareil. »
4. (Version 2) Replays : liste des cours enregistrés (parties d'environ 1 h), lecteur audio simple, bouton « Télécharger pour écouter hors ligne », section « Mes cours téléchargés » avec la place utilisée.
5. (Version 3) Messages : messages du chef de section (personnels, promotion, tous), et saisie d'un « Code de présence ».
6. (Version 4) Examen : écran verrouillé, saisie du « Code de déverrouillage », chronomètre très visible, avertissement de sortie de l'application.

### Espace chef de section (mobile ET ordinateur 1280 px)
7. Connexion : Email, Mot de passe, case « Afficher le mot de passe », bouton « Se connecter ».
8. Navigation : Tableau de bord, Étudiants, Horaires, Promotions, Chefs de section, Mon compte, Déconnexion (barre en haut sur ordinateur, à adapter sur mobile).
9. Tableau de bord : une carte par promotion (nombre d'étudiants actifs, désactivés, jamais connectés, alerte « Lien Meet manquant »), puis les cours du jour avec « 12 / 45 ont rejoint ».
10. Étudiants : onglets par promotion, recherche, boutons « Importer une liste », « + Ajouter un étudiant », « Exporter la liste », liste d'étudiants (nom, dernière connexion, statut « Désactivé »), fiche d'un étudiant avec les actions « Écrire sur WhatsApp », « Nouveau code », « Déconnecter de tous les appareils », « Désactiver », « Supprimer définitivement ».
11. Fenêtre « Codes générés » : tableau nom / code / bouton vert WhatsApp, avertissement « Ces codes ne seront plus jamais affichés », bouton « Exporter les codes ».
12. Horaires : navigation par semaine, filtre par promotion, cours par jour, boutons « + Ajouter un cours » et « Copier vers la semaine suivante ».
13. Promotions : nom et lien Google Meet de chacune des 3 promotions.

## Livrables attendus (dans cet ordre)
1. Charte graphique : palette (codes HEX et usage de chaque couleur), typographie (tailles et graisses), espacements, rayons des angles, style des boutons, champs, cartes, pastilles, bandeaux et fenêtres.
2. Maquettes des écrans 1 à 13. Les écrans 1, 2, 9 et 10 sont prioritaires.
3. Icône de l'application à partir du logo : version carrée 512 × 512 px avec une marge de sécurité de 20 % (icône « maskable » Android), et version 180 × 180 px pour iPhone.
4. Un bloc CSS prêt à coller qui remplace EXACTEMENT ces variables (garde les mêmes noms, même si « bleu » ne correspond plus à la couleur réelle) :

```css
:root {
  --bleu: ;        /* couleur principale : boutons, barre du haut, titres */
  --bleu-clair: ;  /* fond léger de la couleur principale */
  --jaune: ;       /* couleur d'accent */
  --vert: ;        /* succès, « En cours » */
  --rouge: ;       /* erreurs, suppression */
  --orange: ;      /* avertissements */
  --gris: ;        /* textes secondaires */
  --bord: ;        /* bordures */
  --fond: ;        /* fond des pages */
  --texte: ;       /* texte principal */
  --rayon: ;       /* rayon des angles des cartes */
  font-family: ;   /* police */
}
```

5. Une liste de 5 améliorations d'ergonomie maximum, adaptées au contexte (connexion faible, utilisateurs peu habitués au numérique).

Ne change pas les fonctionnalités ni les textes des boutons. Si une idée te semble utile, propose-la à part, à la fin.

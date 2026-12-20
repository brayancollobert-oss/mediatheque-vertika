# Médiathèque Vertika

Petite application de bureau (Windows) qui rassemble au même endroit toutes les vidéos Vertika : motions, reels et rushes d'escalade. On peut les parcourir par catégorie, les regarder, les télécharger et noter une demande de changement directement sur une image de la vidéo.

**+ Monter une vidéo** : on aligne dans des carrés les rushes de la bibliothèque à utiliser (avec le passage à garder, dans l'ordre voulu), on dépose son audio de voix off, sous chaque rush on écrit le passage de l'audio qui tombe dessus et sa consigne de montage, puis des consignes pour toute la vidéo. Le tout part comme une demande de montage.

Sur une vidéo sortie d'un montage, la demande de changement a un mode **Rush par rush** : chaque rush est listé avec ses passages dans la vidéo (clic pour y aller), une case pour le changement voulu et un bouton pour le remplacer par un autre clip.

L'onglet **Bruitages** contient une bibliothèque de 117 bruitages (transitions, impacts, pops, sons d'appli, montées, effets, escalade), générés par `outils/generer-bruitages.py` et libres de droits. On peut y ajouter ses propres sons (dossier `bruitages/Mes sons`, non publié). Des dossiers perso (et sous-dossiers) permettent de ranger les motions et les clips comme on veut, dans l'ordre qu'on veut, sans déplacer les fichiers. Une étoile met un son en favori : les favoris ont leur catégorie et passent en premier quand on choisit un son. Dans une demande de changement, « Ajouter un bruitage » place un son au moment affiché, avec volume et précision ; les sons placés se déclenchent pendant la lecture pour les pré-écouter.

L'onglet **GIF** range des GIF par catégories (réactions, mèmes, victoire, effort, stickers), avec favoris, recherche et ajout de ses propres GIF (dossier `gifs/Mes GIF`). Les fichiers GIF ne sont pas publiés ici : chacun met les siens dans `gifs/<catégorie>/`. Dans une demande de changement, « Ajouter un GIF » le place au moment affiché, avec durée, position et taille, et l'affiche par-dessus la vidéo pendant la lecture ; dans « Monter une vidéo », chaque rush a son bouton « + GIF ». Les aperçus animés sont faits un par un, en priorité basse.

## Ce qu'il faut

- Windows 10 ou 11
- [Node.js](https://nodejs.org) 18 ou plus récent
- [ffmpeg](https://ffmpeg.org) (ffmpeg et ffprobe dans le PATH) pour les miniatures et les aperçus

Aucune dépendance npm : pas besoin de `npm install`.

## Lancer

Double-clic sur `Lancer la médiathèque.vbs`. Le serveur local démarre en arrière-plan (port 4377) et la médiathèque s'ouvre dans une fenêtre dédiée. Le serveur s'arrête tout seul 20 minutes après la fermeture de la fenêtre.

Ou à la main :

```
node server.mjs
```

puis ouvrir http://localhost:4377

## Où il cherche les vidéos

Le dossier `mediatheque` doit être placé dans `Bureau\motion-design\`. L'application lit ensuite :

- `Bureau\motion-design\*\renders` (les motions)
- `Bureau\Reels Style A - Résultats\reels\*` et `Bureau\Reels Style C - Motion\reels\*` (les reels)
- les dossiers de rushes d'escalade de `motion-design`

Les dossiers `cache/` (miniatures, aperçus) et `demandes/` sont créés tout seuls au premier lancement.

## Droits

© Vertika. Tous droits réservés. Le code est visible pour être consulté ; il ne peut être ni modifié, ni redistribué, ni réutilisé sans l'accord écrit de Vertika.

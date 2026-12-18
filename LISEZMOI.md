# Kdoub en ligne

Une table, un lien, 4 à 6 joueurs, sur téléphone ou ordinateur. Les places vides sont jouées par l'ordinateur.

## Mettre le site en ligne (gratuit, environ 10 minutes, à faire sur un ordinateur)

1. Décompressez le zip.
2. Créez un compte sur https://github.com, puis un nouveau dépôt (New repository). Nommez-le `kdoub`, laissez-le en « Private ».
3. Dans ce dépôt, cliquez « uploading an existing file » et glissez **tout le contenu** du dossier `kdoub-site` (le dossier `public` compris, pas le dossier parent). Validez avec « Commit changes ».
4. Allez sur https://railway.com et connectez-vous avec votre compte GitHub (pas de carte bancaire).
5. New Project, puis Deploy from GitHub repo, et choisissez `kdoub`. Attendez que le bloc passe au vert.
6. Cliquez le bloc, puis Settings, Networking, Generate Domain : c'est l'adresse du jeu.

## À savoir

- Sur l'offre gratuite de Railway, le site peut s'endormir sans joueurs : le premier qui l'ouvre attend un peu.
- Les tables sont gardées en mémoire : si le site redémarre, il faut recréer une table.
- Un joueur absent est remplacé par l'ordinateur jusqu'à son retour. Un joueur trop lent (une minute) voit l'ordinateur jouer son coup.
- Le bouton « + » du lecteur ajoute un lien YouTube : toute la table écoute la même musique en même temps.

## Essayer chez soi

Avec Node.js 18 ou plus : `npm install`, `npm start`, puis http://localhost:3000. `npm test` vérifie le serveur.

three.js est inclus sous licence MIT.

# Kdoub en ligne

Une table, un lien, 4 à 6 joueurs, sur téléphone ou ordinateur. Les places vides sont jouées par l'ordinateur.

## Mettre le site en ligne (gratuit, environ 10 minutes, à faire sur un ordinateur)

1. Décompressez le zip.
2. Créez un compte sur https://github.com, puis un nouveau dépôt (New repository). Nommez-le `kdoub`, laissez-le en « Private ».
3. Dans ce dépôt, cliquez « uploading an existing file » et glissez **tout le contenu** du dossier `kdoub-site` (le dossier `public` compris, pas le dossier parent). Validez avec « Commit changes ».
4. Créez un compte sur https://render.com avec votre compte GitHub.
5. Cliquez New, puis Web Service, et choisissez le dépôt `kdoub`.
6. Vérifiez ces trois champs, puis lancez :
   - Build Command : `npm install`
   - Start Command : `npm start`
   - Instance Type : `Free`
7. Après 2 à 4 minutes, Render affiche l'adresse du site (du type `https://kdoub-xxxx.onrender.com`).

## À savoir

- Sur l'offre gratuite, le site s'endort après 15 minutes sans joueurs. Le premier qui l'ouvre attend environ une minute.
- Les tables sont gardées en mémoire : si le site redémarre, il faut recréer une table.
- Un joueur absent est remplacé par l'ordinateur jusqu'à son retour. Un joueur trop lent (une minute) voit l'ordinateur jouer son coup.
- Le bouton « + » du lecteur ajoute les musiques de chacun ; elles restent sur son appareil.

## Essayer chez soi

Avec Node.js 18 ou plus : `npm install`, `npm start`, puis http://localhost:3000. `npm test` vérifie le serveur.

three.js est inclus sous licence MIT.

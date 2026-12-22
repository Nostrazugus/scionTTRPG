# Data Scion

Une seule source pour le Codex, la fiche et le Registre : `static/data/scion-data.json`,
fabriqué depuis le Google Sheet par `npm run data` (`scripts/data-scion.mjs`).

- Le fichier est refait à chaque mise en ligne et chaque nuit par « Déployer le site ».
- `scion-version.json` donne la version et la date : le navigateur ne recharge les données que si la version change.
- Le fichier enregistré dans le dépôt sert de secours si le Sheet est illisible. Pour le rafraîchir :
  `npm run data`, ou `npm run data -- classeur.xlsx` avec un classeur téléchargé.
- GitHub suspend la mise à jour de nuit après 60 jours sans changement dans le dépôt :
  la relancer dans Actions → « Déployer le site » → « Enable workflow ».

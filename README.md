# STC Connect — STC 3.0 pour Windows et Mac

Application de bureau qui ouvre **STC 3.0 (Service Technico-Commercial)** sans passer par Chrome ou Safari.

1. Écran d'accueil avec le logo STC
2. Lecture de l'adresse du serveur dans `config.txt`
3. Connexion au serveur, puis ouverture de l'application STC dans sa propre fenêtre

## Télécharger

Onglet **Releases** du dépôt (à droite sur la page GitHub) :

| Système | Fichier |
|---|---|
| Windows (installation) | `STC-3.0-Installation-Windows-x.y.z.exe` |
| Windows (portable, sans installation) | `STC-3.0-Portable-Windows-x.y.z.exe` |
| Mac (Intel et Apple Silicon) | `STC-3.0-x.y.z-Mac.dmg` |

### Premier lancement sur Mac
L'application n'est pas signée par Apple. La première fois : **clic droit sur STC 3.0 > Ouvrir**, puis **Ouvrir**.
Si le Mac affiche « l'application est endommagée », ouvrez le Terminal et tapez :
```
xattr -cr "/Applications/STC 3.0.app"
```

### Premier lancement sur Windows
Si SmartScreen s'affiche : **Informations complémentaires > Exécuter quand même**.

## L'adresse du serveur : `config.txt`

```
serveur=http://192.168.1.10:8000
```

- **Au premier lancement**, l'application demande l'adresse et crée `config.txt` toute seule.
- **Si le serveur change d'adresse**, l'application affiche « Serveur introuvable » : tapez la nouvelle adresse puis **Enregistrer et se connecter**. Vous pouvez aussi utiliser le menu **Fichier > Changer l'adresse du serveur** (Ctrl+, / Cmd+,).
- **Pour préconfigurer un poste**, déposez un `config.txt` (voir le modèle à la racine du dépôt) :
  - Windows : à côté de `STC 3.0.exe` (dossier d'installation) ou à côté de la version portable
  - Mac : à côté de `STC 3.0.app` (par ex. dans `Applications`)
- Le menu **Fichier > Ouvrir le dossier de config.txt** montre le fichier utilisé.

Formats acceptés : `serveur=192.168.1.10:8000`, `http://192.168.1.10:8000` ou simplement `192.168.1.10:8000`. Les lignes qui commencent par `#` sont ignorées.

## Raccourcis

| Action | Windows | Mac |
|---|---|---|
| Accueil de l'application | Ctrl+Maj+H | Cmd+Maj+H |
| Actualiser | Ctrl+R | Cmd+R |
| Se reconnecter au serveur | Ctrl+Maj+R | Cmd+Maj+R |
| Changer l'adresse du serveur | Ctrl+, | Cmd+, |
| Imprimer | Ctrl+P | Cmd+P |
| Zoom | Ctrl + / Ctrl − / Ctrl 0 | Cmd + / Cmd − / Cmd 0 |
| Plein écran | F11 | Ctrl+Cmd+F |

Les liens vers d'autres sites s'ouvrent dans le navigateur habituel ; les pages du serveur STC restent dans l'application.

## Compilation

Chaque envoi sur la branche `main` lance la compilation automatique (onglet **Actions**) et publie les fichiers dans **Releases**. Pour sortir une nouvelle version, augmentez `"version"` dans `package.json`.

En local :
```
npm install
npm start            # lancer en mode test
npm run build:win    # sur un PC Windows
npm run build:mac    # sur un Mac
```

## Contenu

```
src/main.js              démarrage, lecture de config.txt, fenêtre, menus
src/splash.html          écran d'accueil (logo, connexion, saisie de l'adresse)
src/preload.js           liaison écran d'accueil <-> application
assets-src/logo.png.b64  logo STC (reconstruit automatiquement en image)
scripts/prepare-assets.js  crée le logo et l'icône avant la compilation
config.txt               modèle de fichier de configuration
.github/workflows/build.yml  compilation automatique Windows + Mac
```

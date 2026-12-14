// Reconstruit les images de l'application à partir de assets-src/ :
//  - assets/logo.png : logo affiché sur l'écran d'accueil
//  - build/icon.png  : icône de l'application (Windows et Mac), 1024 x 1024
const fs = require('fs');
const path = require('path');
const Jimp = require('jimp');

const root = path.join(__dirname, '..');
const logoPath = path.join(root, 'assets', 'logo.png');
const iconPath = path.join(root, 'build', 'icon.png');

(async () => {
  fs.mkdirSync(path.dirname(logoPath), { recursive: true });
  fs.mkdirSync(path.dirname(iconPath), { recursive: true });

  const b64 = fs.readFileSync(path.join(root, 'assets-src', 'logo.png.b64'), 'utf8').replace(/\s+/g, '');
  fs.writeFileSync(logoPath, Buffer.from(b64, 'base64'));

  // Icône : uniquement les lettres « STC » (sans le texte du dessous), sur fond blanc carré
  const logo = await Jimp.read(logoPath);
  // fond parfaitement blanc
  logo.scan(0, 0, logo.bitmap.width, logo.bitmap.height, function (x, y, i) {
    const d = this.bitmap.data;
    if (d[i] > 215 && d[i + 1] > 215 && d[i + 2] > 215) { d[i] = d[i + 1] = d[i + 2] = 255; }
  });
  const w = logo.bitmap.width;
  const h = logo.bitmap.height;
  const letters = logo.clone().crop(0, 0, w, Math.round(h * 0.80));
  const size = 1024;
  const pad = 110;
  letters.contain(size - pad * 2, size - pad * 2, Jimp.RESIZE_BICUBIC);
  const icon = new Jimp(size, size, 0xffffffff);
  icon.composite(letters, Math.round((size - letters.bitmap.width) / 2), Math.round((size - letters.bitmap.height) / 2));
  await icon.writeAsync(iconPath);

  console.log('Images STC prêtes :', path.relative(root, logoPath), '+', path.relative(root, iconPath));
})().catch((e) => { console.error(e); process.exit(1); });

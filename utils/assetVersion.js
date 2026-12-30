const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

// Hash of the site's own CSS/JS, so a deploy that changes them also changes their URLs
// and browsers don't pair new markup with a cached stylesheet.
function assetVersion(publicDir) {
    const hash = crypto.createHash('sha1');
    for (const dir of ['css', 'js']) {
        for (const file of fs.readdirSync(path.join(publicDir, dir)).sort()) {
            if (/\.(css|js)$/.test(file)) hash.update(fs.readFileSync(path.join(publicDir, dir, file)));
        }
    }
    return hash.digest('hex').slice(0, 10);
}

module.exports = assetVersion;

# Bundled libraries and fonts

These files match the published npm packages byte for byte. Each file retains its own license.

| File | Package and source file | License |
|---|---|---|
| jsQR.js | [jsqr 1.4.0](https://registry.npmjs.org/jsqr/-/jsqr-1.4.0.tgz) · dist/jsQR.js | [Apache 2.0](licenses/jsQR.txt) |
| peerjs.min.js | [peerjs 1.5.4](https://registry.npmjs.org/peerjs/-/peerjs-1.5.4.tgz) · dist/peerjs.min.js | [MIT](licenses/peerjs.txt) |
| qrcode.js | [qrcode-generator 1.4.4](https://registry.npmjs.org/qrcode-generator/-/qrcode-generator-1.4.4.tgz) · qrcode.js | [MIT](licenses/qrcode-generator.txt) |
| titan.woff2 | [@fontsource/titan-one 5.3.1](https://registry.npmjs.org/@fontsource/titan-one/-/titan-one-5.3.1.tgz) · files/titan-one-latin-400-normal.woff2 | [OFL 1.1](licenses/titan-one.txt) |
| nunito.woff2 | [@fontsource-variable/nunito 5.3.1](https://registry.npmjs.org/@fontsource-variable/nunito/-/nunito-5.3.1.tgz) · files/nunito-latin-wght-normal.woff2 | [OFL 1.1](licenses/nunito.txt) |

Run `shasum -a 256 -c vendor/SHA256SUMS` from the project root to verify the bundled files. When upgrading, check the distribution files and notices, update the checksums and run the browser tests.

The art tool (`tools/art/`) uses [Three.js 0.169.0](https://cdn.jsdelivr.net/npm/three@0.169.0/build/three.module.min.js) ([MIT](licenses/three.txt)). So does Night Heist. The egg games never load it.

// Folds the whole game into one file: dist/enso.html. Needs esbuild.
//   npm install --no-save esbuild@0.25.10
//   node tools/build.mjs
// Set SITE_URL to the address the page will live at and shared links get a picture,
// SITE_URL/card.jpg (a copy of docs/card.jpg).
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), at = (...p) => path.join(root, ...p);
const from = process.env.ESBUILD_FROM ? path.resolve(process.env.ESBUILD_FROM) : root;
const { build } = await import(pathToFileURL(createRequire(path.join(from, 'package.json')).resolve('esbuild')).href);

const js = await build({ entryPoints: [at('src/main.js')], bundle: true, minify: true, format: 'iife', target: 'es2022', write: false, legalComments: 'none', charset: 'utf8', alias: { three: at('vendor/three.module.min.js') } });
const style = await build({ entryPoints: [at('src/ui/style.css')], bundle: true, minify: true, write: false, loader: { '.woff2': 'dataurl' }, charset: 'utf8' });
const code = js.outputFiles[0].text.replace(/<\/(script)/gi, '<\\/$1').replace(/<!--/g, '<\\!--');

// Function replacers: a plain string would treat the "$&" in minified code as a pattern.
let html = await readFile(at('index.html'), 'utf8');
const swap = (re, text) => { if (!re.test(html)) throw new Error(`index.html changed: ${re} not found`); html = html.replace(re, () => text); };
swap(/<link rel="stylesheet"[^>]*>/, `<style>${style.outputFiles[0].text}</style>`);
swap(/<script type="importmap">[\s\S]*?<\/script>\n?/, '');
swap(/<script type="module" src="src\/main.js"><\/script>/, `<script>${code}</script>`);
swap(/<title>[^<]*<\/title>/, `<title>ENSŌ</title>\n<!-- ENSŌ. Includes three.js (MIT, © three.js authors), Yuji Boku and Shippori Mincho (SIL OFL 1.1). -->`);
if (process.env.SITE_URL) {
  const url = new URL(process.env.SITE_URL.replace(/\/*$/, '/')).href, about = html.match(/<meta name="description" content="([^"]*)">/)[1];
  const tags = { 'og:type': 'website', 'og:title': 'ENSŌ', 'og:description': about, 'og:url': url, 'og:image': url + 'card.jpg', 'og:image:width': '1200', 'og:image:height': '630', 'og:image:alt': 'A vermilion dragon curled into a circle around a red sun, in an ink-washed landscape' };
  swap(/(?=<\/head>)/, Object.entries(tags).map(([k, v]) => `<meta property="${k}" content="${v}">\n`).join('') + '<meta name="twitter:card" content="summary_large_image">\n');
}
await mkdir(at('dist'), { recursive: true }); await writeFile(at('dist/enso.html'), html);
console.log(`dist/enso.html  ${(Buffer.byteLength(html) / 1024).toFixed(0)} KB`);

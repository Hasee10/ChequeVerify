import { Resvg } from '@resvg/resvg-js';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
const root = new URL('../public/brand/', import.meta.url);
for (const [source, target, width] of [['emblem-dimensional-dark.svg','emblem-dimensional-dark.png',1000],['emblem-dimensional.svg','emblem-dimensional.png',1000],['emblem.svg','emblem.png',128],['favicon.svg','favicon.png',32],['wordmark.svg','wordmark.png',900],['wordmark-dark.svg','wordmark-dark.png',900]]) {
  const renderer = new Resvg(readFileSync(new URL(source, root)), {fitTo:{mode:'width',value:width}});
  writeFileSync(fileURLToPath(new URL(target, root)),renderer.render().asPng());
}
console.log('Rendered transparent publication and compatibility assets from the SVG masters.');

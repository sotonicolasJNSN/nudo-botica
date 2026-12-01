import { cp, mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join } from 'node:path';

const source = fileURLToPath(new URL('../', import.meta.url));
const destination = fileURLToPath(new URL('./.assets/', import.meta.url));
await mkdir(destination, {recursive: true});
await Promise.all([
  'images', 'styles.css', 'admin.css', 'model.js', 'cart-repository.js',
  'product-images.js', 'view.js', 'listing.js',
].map(name => cp(join(source, name), join(destination, name), {recursive: true})));

// Every product page, by address under /products/. A new product page adds
// its content file here, and the guards then check it like the others:
// src/lib/products.test.ts for a page that replays a terminal,
// src/lib/products-requests.test.ts for a page that shows requests.
import { API } from './api';
import { CLI } from './cli';
import type { ProductPage } from './types';

export const PRODUCTS: readonly ProductPage[] = [CLI, API];

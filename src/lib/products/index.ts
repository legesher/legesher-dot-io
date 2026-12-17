// Every product page, by address under /products/. A new product page adds
// its content file here, and the guards in src/lib/products.test.ts then
// check it like the others.
import { CLI } from './cli';
import { MCP } from './mcp';
import type { ProductPage } from './types';

export const PRODUCTS: readonly ProductPage[] = [CLI, MCP];

import { expect, it } from 'vitest';
import { assetsIn } from '../src/version';

it('finds the built assets of a page, and only those', () => {
  const html = '<link rel="icon" href="./icon.svg"><script type="module" crossorigin src="./assets/index-B1.js"></script><link rel="stylesheet" crossorigin href="./assets/index-A2.css">';
  expect(assetsIn(html)).toEqual(['./assets/index-A2.css', './assets/index-B1.js']);
});

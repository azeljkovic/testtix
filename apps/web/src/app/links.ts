/** Where the app's source and docs live: the About page and the footer link here. */
export const REPOSITORY_URL = 'https://github.com/azeljkovic/testtix';

/** A file in the repository's `main` branch, e.g. `docs/testing-guide.md#test-cards`. */
export function repositoryFile(path: string): string {
  return `${REPOSITORY_URL}/blob/main/${path}`;
}

/** A section of the testing guide by its heading's anchor, e.g. `test-cards`. */
export function testingGuide(anchor?: string): string {
  return repositoryFile(`docs/testing-guide.md${anchor ? `#${anchor}` : ''}`);
}

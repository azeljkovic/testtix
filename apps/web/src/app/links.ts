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

/**
 * Mailpit's login on the hosted demo. Public on purpose (shown on the About page): the demo
 * workflows set `MAILPIT_UI_AUTH` to it. A local Mailpit has no login.
 */
export const DEMO_MAILPIT_LOGIN = { username: 'testtix', password: 'testtix' } as const;

export interface ServiceLinks {
  /** Mailpit's inbox. */
  mailpit: string;
  /** The login Mailpit asks for, or null when it asks for none. */
  mailpitLogin: typeof DEMO_MAILPIT_LOGIN | null;
  /** The API's Swagger UI. */
  swaggerUi: string;
}

/**
 * Where the tools next to the app are, from the page's own address. Over HTTPS the app is the
 * hosted demo (or its local copy on `localhost`), whose edge serves `mail.` and `api.` next to it
 * (docker/demo/Caddyfile); over HTTP it runs locally, with Mailpit and the API on their default
 * ports (`MAILPIT_UI_PORT`, `PORT`).
 */
export function serviceLinks(location: Pick<Location, 'protocol' | 'hostname'>): ServiceLinks {
  const { protocol, hostname } = location;
  if (protocol === 'https:') {
    return {
      mailpit: `https://mail.${hostname}/`,
      mailpitLogin: DEMO_MAILPIT_LOGIN,
      swaggerUi: `https://api.${hostname}/docs`,
    };
  }
  return {
    mailpit: `http://${hostname}:8025/`,
    mailpitLogin: null,
    swaggerUi: `http://${hostname}:3000/docs`,
  };
}

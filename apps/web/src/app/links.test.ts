import { describe, expect, it } from 'vitest';

import { DEMO_MAILPIT_LOGIN, serviceLinks } from './links.js';

describe('serviceLinks', () => {
  it('points at the local Mailpit and API over HTTP, with no Mailpit login', () => {
    expect(serviceLinks({ protocol: 'http:', hostname: 'localhost' })).toEqual({
      mailpit: 'http://localhost:8025/',
      mailpitLogin: null,
      swaggerUi: 'http://localhost:3000/docs',
    });
  });

  it("points at the demo's mail. and api. hosts over HTTPS, with the public Mailpit login", () => {
    expect(serviceLinks({ protocol: 'https:', hostname: 'testtix.example.com' })).toEqual({
      mailpit: 'https://mail.testtix.example.com/',
      mailpitLogin: DEMO_MAILPIT_LOGIN,
      swaggerUi: 'https://api.testtix.example.com/docs',
    });
  });
});

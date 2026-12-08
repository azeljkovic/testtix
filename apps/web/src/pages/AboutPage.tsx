import { APP_NAME } from '@testtix/shared';
import type { ReactNode } from 'react';

import { REPOSITORY_URL, repositoryFile, serviceLinks, testingGuide } from '../app/links.js';
import { PageTitle } from '../layout/PageTitle.js';
import { TextLink } from '../ui/Button.js';
import { EYEBROW_CLASS, PANEL_CLASS, TEXT_LINK_CLASS } from '../ui/styles.js';

export const MAINTAINER = { name: 'Aleksandar Zeljković', url: 'https://github.com/azeljkovic' };

/** The OpenAPI spec, served by the API under `/api` on the app's own origin. */
export const OPENAPI_PATH = '/api/openapi.json';

const SECTION_CLASS = 'mt-12 flex flex-col gap-4';
const SECTION_HEADING_CLASS = 'text-2xl font-bold tracking-tight';
const LIST_CLASS = 'flex list-disc flex-col gap-2 pl-5';
const CODE_CLASS = 'font-mono text-sm break-all';
const HEAD_CELL = 'px-4 py-3 text-left font-medium';
const CELL = 'px-4 py-4 align-top';

/** What each feature lets a tester practise (`docs/idea.md`). */
const PRACTICE: { feature: ReactNode; text: string }[] = [
  {
    feature: <TextLink to="/events">Event list</TextLink>,
    text: 'Search, filters, sorting and pagination: list state in the URL, debounced input and results whose order you have to pin down.',
  },
  {
    feature: 'Seat map',
    text: 'A keyboard grid of seats with screen-reader labels: complex locators and accessibility checks.',
  },
  {
    feature: 'Seat holds',
    text: 'Seats are held for a few minutes with a countdown: control the clock instead of waiting.',
  },
  {
    feature: 'The last seat',
    text: 'Two customers want the same seat and only one gets it: race conditions and test data isolation.',
  },
  {
    feature: 'Ticket drops',
    text: 'Sales open at a set time and a waiting room lets customers in at a fixed rate: load tests and a queue under pressure.',
  },
  {
    feature: 'Checkout',
    text: 'A separate fake payment provider, orders confirmed in the background and e-tickets by email: polling instead of fixed waits, and email checks.',
  },
  {
    feature: 'Admin area',
    text: 'Venues, events and ticket releases for admins only: role-based tests and data set up through the API.',
  },
];

export function AboutPage() {
  const services = serviceLinks(window.location);

  return (
    <div className="max-w-3xl">
      <PageTitle title="About" />
      <p className={EYEBROW_CLASS}>About</p>
      <h1 className="mt-2 text-4xl font-bold tracking-tight">About {APP_NAME}</h1>
      <p className="mt-4 text-lg text-pretty text-neutral-700">
        {APP_NAME} is a ticket shop for concerts, talks and meetups that doesn’t sell anything. It
        exists so you can practise software testing on an app that behaves like a real one: UI and
        API automation, accessibility, performance and everything in between.
      </p>
      <ul className={`mt-6 ${LIST_CLASS} ${PANEL_CLASS} py-4 pr-4 pl-9`}>
        <li>The events, venues and performers are made up.</li>
        <li>No money changes hands: payments go to a fake provider that accepts test cards.</li>
        <li>Emails, such as account verification and e-tickets, go to a test mailbox.</li>
      </ul>

      <section aria-labelledby="practise-heading" className={SECTION_CLASS}>
        <h2 id="practise-heading" className={SECTION_HEADING_CLASS}>
          What you can practise
        </h2>
        <p>
          Selling tickets brings up most of the problems worth testing for. Each feature has its
          own.
        </p>
        <div className="relative overflow-x-auto border border-neutral-900 bg-white">
          <table aria-labelledby="practise-heading" className="w-full border-collapse">
            <thead className="on-dark font-mono text-xs tracking-wider uppercase">
              <tr>
                <th scope="col" className={HEAD_CELL}>
                  Feature
                </th>
                <th scope="col" className={HEAD_CELL}>
                  What you can test
                </th>
              </tr>
            </thead>
            <tbody>
              {PRACTICE.map(({ feature, text }) => (
                <tr key={text} className="border-t border-neutral-300">
                  <th scope="row" className={`${CELL} text-left font-semibold whitespace-nowrap`}>
                    {feature}
                  </th>
                  <td className={`${CELL} text-neutral-700`}>{text}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section aria-labelledby="getting-started-heading" className={SECTION_CLASS}>
        <h2 id="getting-started-heading" className={SECTION_HEADING_CLASS}>
          Getting started
        </h2>
        <ul className={LIST_CLASS}>
          <li>
            <strong>Accounts.</strong> Ready-made customer and admin accounts are listed under “Test
            accounts” on the <TextLink to="/login">log-in page</TextLink>. You can also register
            your own.
          </li>
          <li>
            <strong>Payments.</strong> Card numbers for a successful payment, a decline and lost or
            repeated webhooks are in the{' '}
            <ExternalLink href={testingGuide('test-cards')}>testing guide</ExternalLink>.
          </li>
          <li>
            <strong>Test API.</strong> Reset the data, add ready-made scenarios, log in without the
            UI and move the server clock:{' '}
            <ExternalLink href={testingGuide('test-mode')}>test mode</ExternalLink>.
          </li>
          <li>
            <strong>Emails.</strong> Every email the app sends lands in the test mailbox,{' '}
            <ExternalLink href={services.mailpit}>Mailpit</ExternalLink> (
            <code className={CODE_CLASS}>{services.mailpit}</code>
            ).{' '}
            {services.mailpitLogin ? (
              <>
                It asks for a login: username{' '}
                <code className={CODE_CLASS}>{services.mailpitLogin.username}</code>, password{' '}
                <code className={CODE_CLASS}>{services.mailpitLogin.password}</code>. Everyone
                shares it, so use your own addresses and don’t rely on mail staying there.
              </>
            ) : (
              'It needs no login.'
            )}
          </li>
          <li>
            <strong>API reference.</strong> Try every endpoint in{' '}
            <ExternalLink href={services.swaggerUi}>Swagger UI</ExternalLink> (
            <code className={CODE_CLASS}>{services.swaggerUi}</code>
            ), or read the{' '}
            <a href={OPENAPI_PATH} className={TEXT_LINK_CLASS}>
              OpenAPI spec
            </a>
            .
          </li>
        </ul>
        <p>
          The <ExternalLink href={testingGuide()}>testing guide</ExternalLink> describes how every
          page and endpoint behaves, with the accessible names to locate elements by.
        </p>
      </section>

      <section aria-labelledby="demo-heading" className={SECTION_CLASS}>
        <h2 id="demo-heading" className={SECTION_HEADING_CLASS}>
          Using the shared demo
        </h2>
        <p>The hosted demo is shared by everyone who tests on it, so:</p>
        <ul className={LIST_CLASS}>
          <li>Its data is reset every night at about 03:17 UTC.</li>
          <li>
            Resetting the data and moving the clock need a key that isn’t public. Build your data
            with <ExternalLink href={testingGuide('seed-scenarios')}>seed scenarios</ExternalLink>{' '}
            and test sessions, which only add data and don’t get in anyone else’s way.
          </li>
          <li>
            <ExternalLink href={testingGuide('rate-limits')}>Rate limits</ExternalLink> are on.
            Please don’t run load tests against it without asking first.
          </li>
        </ul>
        <p>
          Run {APP_NAME} on your own machine (see the{' '}
          <ExternalLink href={`${REPOSITORY_URL}#quick-start`}>quick start</ExternalLink>) for full
          control: resets, the clock and load tests.
        </p>
      </section>

      <section aria-labelledby="bugs-heading" className={SECTION_CLASS}>
        <h2 id="bugs-heading" className={SECTION_HEADING_CLASS}>
          Found a bug?
        </h2>
        <p>
          This version has no bugs planted on purpose: when a test disagrees with the testing guide,
          you may have found a real one. Please report it as a{' '}
          <ExternalLink href={`${REPOSITORY_URL}/issues`}>GitHub issue</ExternalLink>, with the
          steps that lead to it and, for an API error, its{' '}
          <ExternalLink href={testingGuide('request-ids')}>request ID</ExternalLink>.
        </p>
        <p>
          Found a security issue? Please don’t post it in a public issue: contact the maintainer on
          GitHub first.
        </p>
        <p>Coming later: bugs you can switch on, to practise finding them.</p>
      </section>

      <section aria-labelledby="resources-heading" className={SECTION_CLASS}>
        <h2 id="resources-heading" className={SECTION_HEADING_CLASS}>
          Resources
        </h2>
        <ul className={LIST_CLASS}>
          <li>
            <ExternalLink href={testingGuide()}>Testing guide</ExternalLink>
          </li>
          <li>
            <ExternalLink href={`${REPOSITORY_URL}#readme`}>README</ExternalLink>
          </li>
          <li>
            <ExternalLink href={REPOSITORY_URL}>Source code</ExternalLink>
          </li>
          <li>
            <ExternalLink href={repositoryFile('CHANGELOG.md')}>Changelog</ExternalLink>
          </li>
        </ul>
        <p className="font-mono text-sm text-neutral-700">Version {__APP_VERSION__}</p>
      </section>

      <section aria-labelledby="credits-heading" className={SECTION_CLASS}>
        <h2 id="credits-heading" className={SECTION_HEADING_CLASS}>
          Credits
        </h2>
        <p>
          Made by <ExternalLink href={MAINTAINER.url}>{MAINTAINER.name}</ExternalLink>. Open source
          under the <ExternalLink href={repositoryFile('LICENSE')}>MIT licence</ExternalLink>. Built
          with React, NestJS, PostgreSQL, Redis and BullMQ.
        </p>
      </section>
    </div>
  );
}

/** A link to another site (GitHub), in the same tab like every link in the app. */
function ExternalLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <a href={href} className={TEXT_LINK_CLASS}>
      {children}
    </a>
  );
}

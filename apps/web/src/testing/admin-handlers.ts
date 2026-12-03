import { http, HttpResponse } from 'msw';

import { adminEvents, adminVenues, eventSummary, page, venueSummary } from './admin-fixtures.js';
import { problemResponse } from './problems.js';

/** Default answers of the admin API: the fixtures in `./admin-fixtures.js`. */
export const adminHandlers = [
  // Filtered by `status`; every fixture event is upcoming, so `when` is ignored.
  http.get('/api/admin/events', ({ request }) => {
    const status = new URL(request.url).searchParams.get('status');
    const events = adminEvents.filter((event) => status === null || event.status === status);
    return HttpResponse.json(page(events.map(eventSummary)));
  }),
  http.get('/api/admin/events/:eventId', ({ params }) => {
    const event = adminEvents.find(({ id }) => id === params.eventId);
    return event ? HttpResponse.json(event) : problemResponse({ status: 404 });
  }),
  http.get('/api/admin/venues', () => HttpResponse.json(page(adminVenues.map(venueSummary)))),
  http.get('/api/admin/venues/:venueId', ({ params }) => {
    const venue = adminVenues.find(({ id }) => id === params.venueId);
    return venue ? HttpResponse.json(venue) : problemResponse({ status: 404 });
  }),
];

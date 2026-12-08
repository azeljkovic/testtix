import type { RouteObject } from 'react-router';

import { AdminLayout } from '../admin/AdminLayout.js';

import { RequireAuth } from '../auth/RequireAuth.js';
import { RootLayout } from '../layout/RootLayout.js';
import { AboutPage } from '../pages/AboutPage.js';
import { AccountPage } from '../pages/AccountPage.js';
import { AdminDashboardPage } from '../pages/admin/AdminDashboardPage.js';
import { AdminEventPage } from '../pages/admin/AdminEventPage.js';
import { AdminEventsPage } from '../pages/admin/AdminEventsPage.js';
import { AdminVenuesPage } from '../pages/admin/AdminVenuesPage.js';
import { EditEventPage, NewEventPage } from '../pages/admin/EventFormPage.js';
import { ReleaseBatchPage } from '../pages/admin/ReleaseBatchPage.js';
import { EditVenuePage, NewVenuePage } from '../pages/admin/VenueFormPage.js';
import { CheckoutPage } from '../pages/CheckoutPage.js';
import { ChooseSeatsPage } from '../pages/ChooseSeatsPage.js';
import { ConfirmEmailChangePage } from '../pages/ConfirmEmailChangePage.js';
import { EventDetailPage } from '../pages/EventDetailPage.js';
import { ErrorPage } from '../pages/ErrorPage.js';
import { EventsPage } from '../pages/EventsPage.js';
import { ForgotPasswordPage } from '../pages/ForgotPasswordPage.js';
import { HomePage } from '../pages/HomePage.js';
import { LoginPage } from '../pages/LoginPage.js';
import { NotFoundPage } from '../pages/NotFoundPage.js';
import { OrderPage } from '../pages/OrderPage.js';
import { OrdersPage } from '../pages/OrdersPage.js';
import { RegisterPage } from '../pages/RegisterPage.js';
import { ResetPasswordPage } from '../pages/ResetPasswordPage.js';
import { VerifyEmailPage } from '../pages/VerifyEmailPage.js';
import { WaitingRoomPage } from '../pages/WaitingRoomPage.js';

/** Route table shared by the browser router (`main.tsx`) and the memory router in tests. */
export const routes: RouteObject[] = [
  {
    element: <RootLayout />,
    children: [
      {
        // A page that fails to render shows the error page inside the layout (header, footer).
        errorElement: <ErrorPage />,
        children: [
          { index: true, element: <HomePage /> },
          { path: 'events', element: <EventsPage /> },
          { path: 'events/:slug', element: <EventDetailPage /> },
          { path: 'events/:slug/seats', element: <ChooseSeatsPage /> },
          { path: 'about', element: <AboutPage /> },
          { path: 'login', element: <LoginPage /> },
          { path: 'register', element: <RegisterPage /> },
          { path: 'forgot-password', element: <ForgotPasswordPage /> },
          // Password-reset emails link here (`RESET_PASSWORD_PATH` in apps/api); no login needed.
          { path: 'reset-password', element: <ResetPasswordPage /> },
          // The API's verification emails link here (`VERIFY_EMAIL_PATH` in apps/api).
          { path: 'verify-email', element: <VerifyEmailPage /> },
          // Email-change emails link here (`CONFIRM_EMAIL_CHANGE_PATH` in apps/api); no login needed.
          { path: 'confirm-email-change', element: <ConfirmEmailChangePage /> },
          // Logged-in users only.
          {
            element: <RequireAuth />,
            children: [
              { path: 'account', element: <AccountPage /> },
              // A ticket drop's waiting room (`waitingRoomEnabled`).
              { path: 'events/:slug/queue', element: <WaitingRoomPage /> },
              { path: 'events/:slug/checkout', element: <CheckoutPage /> },
              { path: 'orders', element: <OrdersPage /> },
              // The payment provider returns here, and the e-ticket email links here (apps/api).
              { path: 'orders/:orderId', element: <OrderPage /> },
            ],
          },
          // Admins only.
          {
            element: <RequireAuth role="ADMIN" />,
            children: [
              {
                path: 'admin',
                element: <AdminLayout />,
                children: [
                  { index: true, element: <AdminDashboardPage /> },
                  { path: 'events', element: <AdminEventsPage /> },
                  { path: 'events/new', element: <NewEventPage /> },
                  { path: 'events/:eventId', element: <AdminEventPage /> },
                  { path: 'events/:eventId/edit', element: <EditEventPage /> },
                  { path: 'events/:eventId/batches/new', element: <ReleaseBatchPage /> },
                  { path: 'venues', element: <AdminVenuesPage /> },
                  { path: 'venues/new', element: <NewVenuePage /> },
                  { path: 'venues/:venueId', element: <EditVenuePage /> },
                ],
              },
            ],
          },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];

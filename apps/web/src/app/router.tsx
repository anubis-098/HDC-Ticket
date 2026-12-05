import { createBrowserRouter } from 'react-router-dom';
import { PublicLayout } from '@/components/layout/PublicLayout';
import LandingPage from '@/pages/LandingPage';

export const router = createBrowserRouter([
  {
    path: 'it',
    lazy: async () => ({
      Component: (await import('@/components/layout/ItLayout')).default,
    }),
    children: [
      { path: 'approvals', lazy: async () => ({ Component: (await import('@/pages/ItApprovalsPage')).default }) },
      { path: 'settings', lazy: async () => ({ Component: (await import('@/pages/ItSettingsPage')).default }) },
      {
        path: 'accounts',
        lazy: async () => ({
          Component: (await import('@/pages/ItAccountsPage')).default,
        }),
      },
      {
        path: 'categories',
        lazy: async () => ({
          Component: (await import('@/pages/ItCategoriesPage')).default,
        }),
      },
      {
        path: 'profile',
        lazy: async () => ({
          Component: (await import('@/pages/ItProfilePage')).default,
        }),
      },
      {
        path: 'dashboard',
        lazy: async () => ({
          Component: (await import('@/pages/ItDashboardPage')).default,
        }),
      },
      {
        path: 'tickets',
        lazy: async () => ({
          Component: (await import('@/pages/ItTicketsPage')).default,
        }),
      },
      {
        path: 'state',
        lazy: async () => ({
          Component: (await import('@/pages/ItStatePage')).default,
        }),
      },
      {
        path: 'tickets/:id',
        lazy: async () => ({
          Component: (await import('@/pages/ItTicketDetailPage')).default,
        }),
      },
    ],
  },
  {
    Component: PublicLayout,
    children: [
      { index: true, Component: LandingPage },
      { path: 'user/profile', lazy: async () => ({ Component: (await import('@/pages/UserProfilePage')).default }) },
      ...['track', 'track/:departmentId', 'track/:departmentId/:ticketId'].map((path) => ({
        path,
        lazy: async () => ({ Component: (await import('@/pages/TrackingPage')).default }),
      })),
      {
        path: 'report/success',
        lazy: async () => ({
          Component: (await import('@/pages/TicketSuccessPage')).default,
        }),
      },
      {
        path: 'report',
        lazy: async () => ({
          Component: (await import('@/pages/TicketWizardPage')).default,
        }),
      },
      {
        path: 'it/login',
        lazy: async () => ({
          Component: (await import('@/pages/ItLoginPage')).default,
        }),
      },
      {
        path: '*',
        lazy: async () => ({
          Component: (await import('@/pages/NotFoundPage')).default,
        }),
      },
    ],
  },
]);

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { PublicLayout } from '@/components/layout/PublicLayout';
import LandingPage from './LandingPage';
import ItLoginPage from './ItLoginPage';
import TicketWizardPage from './TicketWizardPage';
import TrackingPage from './TrackingPage';
import { publicLanguageKey } from '@/app/public-language';

describe('foundation pages', () => {
  it('uses the landing language on the report and tracking routes', async () => {
    localStorage.removeItem(publicLanguageKey);
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify([{ id: 'site', name: 'CDC' }]))));
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const view = render(<QueryClientProvider client={client}>
      <MemoryRouter><Routes><Route element={<PublicLayout />}>
        <Route index element={<LandingPage />} />
        <Route path="/report" element={<TicketWizardPage />} />
        <Route path="/track" element={<TrackingPage />} />
      </Route></Routes></MemoryRouter>
    </QueryClientProvider>);
    try {
      fireEvent.click(screen.getByRole('button', { name: 'English' }));
      fireEvent.click(screen.getByRole('link', { name: 'Report an issue' }));
      expect(await screen.findByRole('heading', { name: 'Where do you work?' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Next' })).toBeInTheDocument();
      fireEvent.click(screen.getByRole('link', { name: 'CJ Logistics Help desk home' }));
      fireEvent.click(screen.getByRole('link', { name: 'Track a ticket' }));
      expect(await screen.findByRole('heading', { name: 'Select a department to track' })).toBeInTheDocument();
      expect(screen.getByLabelText('Site')).toBeInTheDocument();
      expect(document.documentElement.lang).toBe('en');
    } finally {
      view.unmount();
      client.clear();
      localStorage.removeItem(publicLanguageKey);
      vi.unstubAllGlobals();
    }
  });

  it('switches the landing page language and restores the choice on a new visit', () => {
    localStorage.removeItem(publicLanguageKey);
    const landing = <MemoryRouter><Routes><Route element={<PublicLayout />}>
      <Route index element={<LandingPage />} />
    </Route></Routes></MemoryRouter>;
    const firstVisit = render(landing);
    try {
      fireEvent.click(screen.getByRole('button', { name: 'English' }));
      expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
      expect(screen.getByRole('link', { name: 'Report an issue' })).toHaveAttribute('href', '/report');
      expect(screen.getByRole('link', { name: 'Track a ticket' })).toHaveAttribute('href', '/track');
      expect(document.documentElement.lang).toBe('en');
      firstVisit.unmount();
      render(landing);
      expect(screen.getByRole('button', { name: 'English' })).toHaveAttribute('aria-pressed', 'true');
      fireEvent.click(screen.getByRole('button', { name: 'ภาษาไทย' }));
      expect(screen.getByRole('link', { name: 'เริ่มแจ้งปัญหา' })).toBeInTheDocument();
      expect(document.documentElement.lang).toBe('th');
    } finally {
      localStorage.removeItem(publicLanguageKey);
    }
  });

  it('offers the employee report route without a login form', () => {
    render(<MemoryRouter><LandingPage /></MemoryRouter>);
    expect(screen.getByRole('link', { name: 'เริ่มแจ้งปัญหา' })).toHaveAttribute('href', '/report');
    expect(screen.queryByLabelText('รหัสผ่าน')).not.toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'ติดตามงาน' })).toHaveAttribute('href', '/track');
  });

  it('offers an active staff sign-in form', () => {
    render(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter><ItLoginPage /></MemoryRouter>
      </QueryClientProvider>,
    );
    expect(screen.getByLabelText('ชื่อผู้ใช้')).toBeEnabled();
    expect(screen.getByLabelText('รหัสผ่าน')).toBeEnabled();
    expect(screen.getByRole('button', { name: /เข้าสู่ Dashboard/ })).toBeEnabled();
  });
});

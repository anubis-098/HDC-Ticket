import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import LandingPage from './LandingPage';
import ItLoginPage from './ItLoginPage';

describe('foundation pages', () => {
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

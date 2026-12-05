import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import TicketWizardPage from '@/pages/TicketWizardPage';
import TicketSuccessPage from '@/pages/TicketSuccessPage';

const id = (n: number) =>
  `11111111-1111-4111-8111-${String(n).padStart(12, '0')}`;
const options = {
  '/sites': [
    { id: id(1), name: 'CDC' },
    { id: id(2), name: 'HDC' },
  ],
  '/business-units': [{ id: id(3), name: 'CDC Fresh Food' }],
  '/departments': [{ id: id(4), name: 'Inventory Fresh' }],
  '/categories': [
    {
      id: id(5),
      name: 'อุปกรณ์ IT Hardware & Device',
      key: 'hardware',
      parentId: null,
      sortOrder: 0,
      ticketCount: 31,
    },
    { id: id(6), name: 'อื่น ๆ', key: 'misc', parentId: null, sortOrder: 1, ticketCount: 3 },
    { id: id(9), name: 'ระบบเครือข่าย', key: 'test-network', parentId: null, sortOrder: 2, ticketCount: 15 },
    {
      id: id(7),
      name: 'คอมพิวเตอร์ / แลปท็อป',
      key: 'hardware_computer',
      parentId: id(5),
      sortOrder: 0,
    },
    {
      id: id(8),
      name: 'จำรหัสเข้าเครื่องไม่ได้',
      key: 'computer_password',
      parentId: id(7),
      sortOrder: 0,
    },
  ],
};
afterEach(() => {
  vi.unstubAllGlobals();
  sessionStorage.clear();
});

function setup(failFirst = false, contact: unknown = null) {
  const submissions: RequestInit[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init?: RequestInit) => {
      if (url.endsWith('/contacts/lookup'))
        return new Response(JSON.stringify({ contact: await contact }));
      if (init?.method === 'POST') {
        submissions.push(init);
        if (failFirst && submissions.length === 1)
          throw new TypeError('network');
        return new Response(
          JSON.stringify({
            ticketNumber: 'CJL-2026000001',
            createdAt: '2026-10-14T00:00:00Z',
          }),
          { status: 201 },
        );
      }
      const entry = Object.entries(options).find(([path]) =>
        url.split('?')[0].endsWith(path),
      );
      return new Response(JSON.stringify(entry?.[1] ?? []));
    }),
  );
  const router = createMemoryRouter(
    [
      { path: '/report', Component: TicketWizardPage },
      { path: '/report/success', Component: TicketSuccessPage },
    ],
    { initialEntries: ['/report'] },
  );
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <RouterProvider router={router} />
    </QueryClientProvider>,
  );
  return submissions;
}
async function choose(name: string) {
  fireEvent.click(await screen.findByRole('button', { name }));
  fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
}
async function reachReview() {
  await choose('CDC');
  await choose('CDC Fresh Food');
  await choose('Inventory Fresh');
  fireEvent.change(screen.getByLabelText('รหัสพนักงาน'), {
    target: { value: 'TH000000' },
  });
  fireEvent.change(screen.getByLabelText('ชื่อ–นามสกุล'), {
    target: { value: 'ผู้ทดสอบ' },
  });
  fireEvent.change(screen.getByLabelText('เบอร์โทรหรือเบอร์ภายใน'), {
    target: { value: '1234' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
  await choose('อื่น ๆ');
  fireEvent.change(screen.getByLabelText('ปัญหาที่พบ:'), {
    target: { value: 'เปิดเครื่องแล้วหน้าจอไม่แสดงผล' },
  });
  fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
}

describe('employee wizard', () => {
  it('preserves formatting, files and progress when returning from review', async () => {
    setup();
    await reachReview();
    fireEvent.click(screen.getByRole('button', { name: 'แก้ไขรายละเอียด' }));
    const input = screen.getByLabelText('ปัญหาที่พบ:') as HTMLTextAreaElement;
    input.setSelectionRange(0, input.value.length);
    fireEvent.click(screen.getByRole('button', { name: 'ตัวหนา' }));
    const files = Array.from({ length: 6 }, (_, i) => new File(['data'], `file-${i}.txt`, { type: 'text/plain' }));
    fireEvent.change(screen.getByLabelText(/แนบรูปหรือไฟล์/), { target: { files } });
    fireEvent.change(screen.getByLabelText(/แนบรูปหรือไฟล์/), { target: { files: [files[0]] } });
    expect(screen.getByRole('alert')).toHaveTextContent('แนบได้สูงสุด 6 ไฟล์');
    expect(screen.getByRole('progressbar')).toHaveAttribute('aria-valuenow', '7');
    fireEvent.click(screen.getByRole('button', { name: 'กลับไปขั้นตอนที่ 7: ตรวจสอบ' }));
    expect(screen.getByText('📎 file-5.txt')).toBeInTheDocument();
    expect(screen.getByText('เปิดเครื่องแล้วหน้าจอไม่แสดงผล').tagName).toBe('STRONG');
    fireEvent.click(screen.getByRole('button', { name: 'แก้ไขข้อมูลติดต่อ' }));
    expect(screen.getByLabelText('ชื่อ–นามสกุล')).toHaveValue('ผู้ทดสอบ');
    fireEvent.click(screen.getByRole('button', { name: 'กลับไปขั้นตอนที่ 6: รายละเอียด' }));
    expect(screen.getByLabelText('ปัญหาที่พบ:')).toHaveValue('**เปิดเครื่องแล้วหน้าจอไม่แสดงผล**');
    expect(screen.queryByLabelText('ลำดับความสำคัญของเคส')).not.toBeInTheDocument();
    expect(screen.getByText('file-5.txt')).toBeInTheDocument();
  });
  it('requires a final topic and shows its full path in details', async () => {
    setup();
    await choose('CDC');
    await choose('CDC Fresh Food');
    await choose('Inventory Fresh');
    fireEvent.change(screen.getByLabelText('รหัสพนักงาน'), {
      target: { value: 'TH000000' },
    });
    fireEvent.change(screen.getByLabelText('ชื่อ–นามสกุล'), {
      target: { value: 'ผู้ทดสอบ' },
    });
    fireEvent.change(screen.getByLabelText('เบอร์โทรหรือเบอร์ภายใน'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    expect(screen.getByRole('button', { name: 'อุปกรณ์ IT Hardware & Device' })).toHaveAttribute('data-popularity', '1');
    expect(screen.getByRole('button', { name: 'ระบบเครือข่าย' })).toHaveAttribute('data-popularity', '2');
    expect(screen.getByRole('button', { name: 'อื่น ๆ' })).toHaveAttribute('data-popularity', '3');
    fireEvent.click(
      screen.getByRole('button', { name: 'อุปกรณ์ IT Hardware & Device' }),
    );
    expect(screen.getByRole('button', { name: 'ถัดไป' })).toBeDisabled();
    fireEvent.click(
      screen.getByRole('button', { name: 'คอมพิวเตอร์ / แลปท็อป' }),
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'จำรหัสเข้าเครื่องไม่ได้' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    expect(
      screen.getByText(
        'อุปกรณ์ IT Hardware & Device / คอมพิวเตอร์ / แลปท็อป / จำรหัสเข้าเครื่องไม่ได้',
      ),
    ).toBeInTheDocument();
  });
  it('submits a ticket without a priority field', async () => {
    const submissions = setup();
    await reachReview();
    expect(screen.queryByText('ลำดับความสำคัญ')).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ส่งเรื่องแจ้งปัญหา' }));
    expect(screen.getByText('กำลังส่งเรื่องให้ทีม IT…')).toBeInTheDocument();
    expect(screen.queryByText('แจ้งปัญหาสำเร็จ')).not.toBeInTheDocument();
    await screen.findByText('แจ้งปัญหาสำเร็จ', {}, { timeout: 3000 });
    expect(JSON.parse(submissions[0].body as string)).not.toHaveProperty('priority');
  });
  it('uploads a file with the report and omits the removed title and location fields', async () => {
    const submissions = setup();
    await reachReview();
    fireEvent.click(screen.getByRole('button', { name: 'แก้ไขรายละเอียด' }));
    expect(screen.queryByLabelText('บอกปัญหาสั้น ๆ')).not.toBeInTheDocument();
    expect(screen.queryByLabelText('จุดที่ต้องการให้เข้าช่วยเหลือ')).not.toBeInTheDocument();
    const file = new File(['evidence'], 'evidence.txt', { type: 'text/plain' });
    fireEvent.change(screen.getByLabelText(/แนบรูปหรือไฟล์/), { target: { files: [file] } });
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    expect(screen.getByText('📎 evidence.txt')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'ส่งเรื่องแจ้งปัญหา' }));
    await screen.findByText('แจ้งปัญหาสำเร็จ', {}, { timeout: 3000 });
    expect(submissions[0].body).toBeInstanceOf(FormData);
    expect((submissions[0].body as FormData).get('files')).toBe(file);
  });
  it('lets the sidebar jump back to any visited step and preserves selections', async () => {
    setup();
    await choose('CDC');
    await choose('CDC Fresh Food');
    await choose('Inventory Fresh');
    fireEvent.change(screen.getByLabelText('รหัสพนักงาน'), {
      target: { value: 'TH000000' },
    });
    fireEvent.change(screen.getByLabelText('ชื่อ–นามสกุล'), {
      target: { value: 'ผู้ทดสอบ' },
    });
    fireEvent.change(screen.getByLabelText('เบอร์โทรหรือเบอร์ภายใน'), {
      target: { value: '1234' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    fireEvent.click(
      screen.getByRole('button', { name: 'กลับไปขั้นตอนที่ 2: หน่วยงาน' }),
    );
    expect(
      await screen.findByRole('heading', { name: 'คุณอยู่หน่วยงานไหน?' }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'CDC Fresh Food' }),
    ).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    expect(
      await screen.findByRole('button', { name: 'Inventory Fresh' }),
    ).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    expect(await screen.findByLabelText('ชื่อ–นามสกุล')).toHaveValue(
      'ผู้ทดสอบ',
    );
  });
  it('ignores a late lookup after the employee code changes', async () => {
    let resolve!: (value: unknown) => void;
    setup(
      false,
      new Promise((done) => {
        resolve = done;
      }),
    );
    await choose('CDC');
    await choose('CDC Fresh Food');
    await choose('Inventory Fresh');
    fireEvent.change(screen.getByLabelText('รหัสพนักงาน'), {
      target: { value: 'TH000001' },
    });
    await screen.findByText('กำลังค้นหาข้อมูลผู้ติดต่อ…');
    fireEvent.change(screen.getByLabelText('รหัสพนักงาน'), {
      target: { value: 'TH' },
    });
    resolve({ name: 'Wrong employee', phone: '4567', email: null });
    await waitFor(() =>
      expect(screen.getByLabelText('ชื่อ–นามสกุล')).toHaveValue(''),
    );
    expect(
      screen.queryByText(
        'เติมข้อมูลผู้ติดต่อแล้ว กรุณาตรวจสอบก่อนดำเนินการต่อ',
      ),
    ).not.toBeInTheDocument();
  });
  it('fills a saved contact and clears it when the employee changes', async () => {
    setup(false, {
      name: 'Saved employee',
      phone: '4567',
      email: 'saved@example.com',
    });
    await choose('CDC');
    await choose('CDC Fresh Food');
    await choose('Inventory Fresh');
    fireEvent.change(screen.getByLabelText('รหัสพนักงาน'), {
      target: { value: 'TH000001' },
    });
    await waitFor(() =>
      expect(screen.getByLabelText('ชื่อ–นามสกุล')).toHaveValue(
        'Saved employee',
      ),
    );
    expect(screen.getByLabelText('เบอร์โทรหรือเบอร์ภายใน')).toHaveValue('4567');
    fireEvent.change(screen.getByLabelText('รหัสพนักงาน'), {
      target: { value: 'TH' },
    });
    expect(screen.getByLabelText('ชื่อ–นามสกุล')).toHaveValue('');
  });
  it('shows required contact errors and clears them while editing', async () => {
    setup();
    await choose('CDC');
    await choose('CDC Fresh Food');
    await choose('Inventory Fresh');
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    expect(screen.getByText('กรุณากรอกชื่อผู้ติดต่อ')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('ชื่อ–นามสกุล'), {
      target: { value: 'ผู้ทดสอบ' },
    });
    expect(
      screen.queryByText('กรุณากรอกชื่อผู้ติดต่อ'),
    ).not.toBeInTheDocument();
  });
  it('preserves contact details when going backward and submits without login', async () => {
    const submissions = setup();
    await reachReview();
    fireEvent.click(screen.getByRole('button', { name: 'แก้ไขข้อมูลติดต่อ' }));
    expect(screen.getByLabelText('ชื่อ–นามสกุล')).toHaveValue('ผู้ทดสอบ');
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    fireEvent.click(screen.getByRole('button', { name: 'ถัดไป' }));
    fireEvent.click(screen.getByRole('button', { name: 'ส่งเรื่องแจ้งปัญหา' }));
    await screen.findByText('แจ้งปัญหาสำเร็จ', {}, { timeout: 3000 });
    expect(screen.getByText('CJL-2026000001')).toBeInTheDocument();
    expect(submissions).toHaveLength(1);
    expect(JSON.parse(submissions[0].body as string)).toMatchObject({
      departmentId: id(4),
      requesterEmail: '',
    });
  });
  it('submits on HTTP LAN without randomUUID and retries with the same valid key', async () => {
    vi.stubGlobal('crypto', { getRandomValues: crypto.getRandomValues.bind(crypto) });
    const submissions = setup(true);
    await reachReview();
    fireEvent.click(screen.getByRole('button', { name: 'ส่งเรื่องแจ้งปัญหา' }));
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'ระบบจะไม่สร้างเรื่องซ้ำ',
    );
    expect(screen.getByRole('button', { name: 'ย้อนกลับ' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'ส่งเรื่องแจ้งปัญหา' }));
    await screen.findByText('แจ้งปัญหาสำเร็จ', {}, { timeout: 3000 });
    expect(submissions[0].headers).toEqual(submissions[1].headers);
    expect((submissions[0].headers as Record<string, string>)['Idempotency-Key']).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    expect(submissions[0].body).toEqual(submissions[1].body);
  });
  it('clears the sending state if request preparation throws', async () => {
    vi.stubGlobal('crypto', { getRandomValues: () => { throw new Error('Unavailable'); } });
    const submissions = setup();
    await reachReview();
    fireEvent.click(screen.getByRole('button', { name: 'ส่งเรื่องแจ้งปัญหา' }));
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.queryByText('กำลังส่งเรื่องให้ทีม IT…')).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'ส่งเรื่องแจ้งปัญหา' })).toBeEnabled();
    expect(submissions).toHaveLength(0);
  });
  it('clears child selections when changing site', async () => {
    setup();
    await choose('CDC');
    await choose('CDC Fresh Food');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Inventory Fresh' }),
    );
    fireEvent.click(screen.getByRole('button', { name: 'ย้อนกลับ' }));
    fireEvent.click(screen.getByRole('button', { name: 'ย้อนกลับ' }));
    await choose('HDC');
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'ถัดไป' })).toBeDisabled(),
    );
  });
});

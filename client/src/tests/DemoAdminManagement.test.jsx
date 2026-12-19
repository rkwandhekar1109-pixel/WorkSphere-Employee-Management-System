import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import DemoAdminManagement from '../components/DemoAdminManagement';
import { demoAdminService } from '../services/hrService';

const mockToast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };

vi.mock('../context/ToastContext', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/hrService', () => ({
  demoAdminService: {
    getStatus: vi.fn(),
    create: vi.fn(),
    remove: vi.fn(),
  },
}));

describe('DemoAdminManagement', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows Add Demo Admin when none exists, validates inputs, and creates Demo Admin', async () => {
    const user = userEvent.setup();
    demoAdminService.getStatus.mockResolvedValue({ exists: false, demoAdmin: null });
    demoAdminService.create.mockResolvedValue({
      message: 'Demo Admin account created successfully.',
      data: {
        exists: true,
        demoAdmin: {
          _id: 'da1',
          name: 'Frigga Demo Admin',
          email: 'demo.admin@worksphere.com',
          role: 'admin',
          isActive: true,
          lastLoginAt: null,
        },
      },
    });

    render(<DemoAdminManagement />);

    const addBtn = await screen.findByRole('button', { name: /add demo admin/i });
    await user.click(addBtn);

    // Submit empty form -> shows validation errors
    await user.click(screen.getByRole('button', { name: /create demo admin/i }));
    expect(screen.getByText(/Name must be at least 2 characters/i)).toBeInTheDocument();
    expect(demoAdminService.create).not.toHaveBeenCalled();

    await user.type(screen.getByLabelText(/Full Name/i), 'Frigga Demo Admin');
    await user.type(screen.getByLabelText(/Email Address/i), 'demo.admin@worksphere.com');
    await user.type(screen.getByLabelText(/^Password/i), 'Demo@1234!');
    await user.click(screen.getByRole('button', { name: /create demo admin/i }));

    await waitFor(() => {
      expect(screen.getByText('demo.admin@worksphere.com')).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /delete demo admin/i })).toBeInTheDocument();
  });

  it('opens confirmation dialog and deletes existing Demo Admin', async () => {
    const user = userEvent.setup();
    demoAdminService.getStatus.mockResolvedValue({
      exists: true,
      demoAdmin: {
        _id: 'da1',
        name: 'Frigga Demo Admin',
        email: 'demo.admin@worksphere.com',
        role: 'admin',
        isActive: true,
        lastLoginAt: null,
      },
    });
    demoAdminService.remove.mockResolvedValue({
      message: 'Demo Admin account deleted successfully.',
      data: { exists: false, demoAdmin: null },
    });

    render(<DemoAdminManagement />);

    const delBtn = await screen.findByRole('button', { name: /delete demo admin/i });
    await user.click(delBtn);

    expect(screen.getByText(/Delete Demo Admin Account/i)).toBeInTheDocument();
    const confirmBtns = screen.getAllByRole('button', { name: /delete demo admin/i });
    await user.click(confirmBtns[confirmBtns.length - 1]);

    await waitFor(() => {
      expect(demoAdminService.remove).toHaveBeenCalledTimes(1);
    });
    expect(await screen.findByRole('button', { name: /add demo admin/i })).toBeInTheDocument();
  });
});

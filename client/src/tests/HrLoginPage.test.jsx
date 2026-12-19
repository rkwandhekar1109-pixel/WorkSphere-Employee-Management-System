import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HrLoginPage from '../pages/HrLoginPage';
import { authService } from '../services/authService';

const mockLoginHr = vi.fn();
const mockToast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };

vi.mock('../context/AuthContext', () => ({
  useAuth: () => ({
    loginHr: mockLoginHr,
    isAuthenticated: false,
  }),
}));

vi.mock('../context/ToastContext', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/authService', () => ({
  authService: {
    getDevAdminDemoCredentials: vi.fn(),
  },
}));

describe('HrLoginPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    authService.getDevAdminDemoCredentials.mockResolvedValue({
      email: 'admin@test.local',
      password: 'DemoPassword123!',
    });
  });

  it('validates empty fields before submitting', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <HrLoginPage />
      </MemoryRouter>
    );

    await user.click(screen.getByRole('button', { name: /sign in/i }));
    expect(
      screen.getByText(/Please enter your registered email or mobile number and password/i)
    ).toBeInTheDocument();
    expect(mockLoginHr).not.toHaveBeenCalled();
  });

  it('toggles password visibility when clicking eye button', async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter>
        <HrLoginPage />
      </MemoryRouter>
    );

    const pwdInput = screen.getByLabelText(/^Password$/i);
    expect(pwdInput).toHaveAttribute('type', 'password');
    await user.click(screen.getByRole('button', { name: /show password/i }));
    expect(pwdInput).toHaveAttribute('type', 'text');
  });

  it('displays login error and 429 lockout banner when server rejects', async () => {
    const user = userEvent.setup();
    mockLoginHr.mockRejectedValueOnce({
      response: {
        status: 429,
        data: {
          message: 'Too many failed attempts.',
          lockout: {
            isLocked: true,
            retryAfterSeconds: 299,
            lockoutMinutes: 5,
            lockoutLevel: 1,
            unlocksAtIST: '03:35:00 PM IST',
          },
        },
      },
    });

    render(
      <MemoryRouter>
        <HrLoginPage />
      </MemoryRouter>
    );

    await user.type(screen.getByLabelText(/Email or Mobile Number/i), 'admin@test.local');
    await user.type(screen.getByLabelText(/^Password$/i), 'WrongPass');
    await user.click(screen.getByRole('button', { name: /sign in/i }));

    await waitFor(() => {
      expect(
        screen.getByText(/Too many failed attempts\. Please try again in 04:5[89]/i)
      ).toBeInTheDocument();
    });
    expect(screen.getByRole('button', { name: /try again in 04:5[89]/i })).toBeDisabled();
  });
});

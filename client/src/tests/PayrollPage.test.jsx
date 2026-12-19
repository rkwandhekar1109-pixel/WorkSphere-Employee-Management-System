import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import PayrollPage from '../pages/PayrollPage';
import { departmentService, payrollService } from '../services/hrService';

const mockToast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };

vi.mock('../context/ToastContext', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/hrService', () => ({
  departmentService: { list: vi.fn() },
  payrollService: {
    listSalaries: vi.fn(),
    upsertSalary: vi.fn(),
    getEmployeeSalary: vi.fn(),
    listPayrolls: vi.fn(),
    generate: vi.fn(),
    updatePayrollStatus: vi.fn(),
    getReports: vi.fn(),
    exportCsv: vi.fn(),
  },
}));

describe('PayrollPage', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    departmentService.list.mockResolvedValue([{ _id: 'd1', name: 'Engineering' }]);
    payrollService.listSalaries.mockResolvedValue({
      items: [
        {
          employee: {
            _id: 'emp1',
            employeeId: 'EMP-001',
            fullName: 'Aarav Sharma',
            designation: 'Software Engineer',
            department: { _id: 'd1', name: 'Engineering' },
          },
          salary: null,
        },
      ],
      summary: {
        totalEmployees: 1,
        configuredCount: 0,
        unconfiguredCount: 1,
        totalMonthlyGross: 0,
        totalMonthlyNet: 0,
      },
    });
  });

  it('calculates gross and net salary live and validates negative salary or excessive deductions', async () => {
    const user = userEvent.setup();
    render(<PayrollPage />);

    const addSalaryBtn = await screen.findByRole(
      'button',
      { name: /add salary/i },
      { timeout: 4000 }
    );
    await user.click(addSalaryBtn);

    const basicInput = screen.getByLabelText(/Basic Salary/i);
    const hraInput = screen.getByLabelText(/HRA/i);
    const otherInput = screen.getByLabelText(/Other Allowances/i);
    const bonusInput = screen.getByLabelText(/Bonus \/ Incentives/i);
    const deductionsInput = screen.getByLabelText(/Deductions/i);

    await user.clear(basicInput);
    await user.type(basicInput, '50000');
    await user.clear(hraInput);
    await user.type(hraInput, '10000');
    await user.clear(otherInput);
    await user.type(otherInput, '5000');
    await user.clear(bonusInput);
    await user.type(bonusInput, '2000');
    await user.clear(deductionsInput);
    await user.type(deductionsInput, '3000');

    expect(screen.getByText('₹67,000.00')).toBeInTheDocument();
    expect(screen.getByText('₹64,000.00')).toBeInTheDocument();

    // Negative basic salary blocked
    fireEvent.change(basicInput, { target: { value: '-100' } });
    fireEvent.submit(document.getElementById('salary-form'));
    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Please enter a valid non-negative basic salary.');
    });

    // Deductions exceeding gross blocked
    fireEvent.change(basicInput, { target: { value: '10000' } });
    fireEvent.change(hraInput, { target: { value: '0' } });
    fireEvent.change(otherInput, { target: { value: '0' } });
    fireEvent.change(bonusInput, { target: { value: '0' } });
    fireEvent.change(deductionsInput, { target: { value: '15000' } });
    fireEvent.submit(document.getElementById('salary-form'));

    await waitFor(() => {
      expect(mockToast.error).toHaveBeenCalledWith('Total deductions cannot exceed gross salary.');
    });
    expect(payrollService.upsertSalary).not.toHaveBeenCalled();
  });
});

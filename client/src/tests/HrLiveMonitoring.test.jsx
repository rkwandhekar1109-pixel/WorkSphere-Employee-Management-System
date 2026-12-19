import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import HrLiveMonitoring from '../components/HrLiveMonitoring';
import { dashboardService, departmentService, employeeService } from '../services/hrService';

const mockToast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };

vi.mock('../context/ToastContext', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/hrService', () => ({
  departmentService: { list: vi.fn() },
  employeeService: { list: vi.fn() },
  dashboardService: {
    getLiveMonitoring: vi.fn(),
    exportLiveMonitoringCsv: vi.fn(),
  },
}));

describe('HrLiveMonitoring', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    departmentService.list.mockResolvedValue([]);
    employeeService.list.mockResolvedValue({ data: [] });
  });

  it('shows loading spinner initially then renders employee live statuses and holiday banner', async () => {
    dashboardService.getLiveMonitoring.mockResolvedValue({
      serverTime: '2026-12-19T06:00:00.000Z',
      cutoffTime: '11:00 AM',
      singleDayMeta: {
        isWeeklyOff: true,
        isPaidHoliday: false,
        holiday: null,
      },
      cards: {
        totalEmployees: 2,
        presentToday: 0,
        absentToday: 0,
        currentlyWorking: 0,
        currentlyOnBreak: 0,
        checkedOut: 0,
        onApprovedLeave: 0,
        weeklyHolidays: 2,
        notCheckedIn: 0,
      },
      rows: [
        {
          rowId: 'r1',
          displayDate: '19-12-2026',
          employee: {
            _id: 'e1',
            employeeId: 'EMP-001',
            fullName: 'Aarav Sharma',
            department: { name: 'Engineering' },
          },
          liveStatus: 'Holiday',
          sessionState: 'Not Started',
          breaks: [],
        },
      ],
    });

    render(<HrLiveMonitoring />);
    expect(screen.getByText(/Loading live monitoring table/i)).toBeInTheDocument();

    await waitFor(() => {
      expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();
    });
    expect(screen.getByText(/Weekly Off \(Saturday \/ Sunday\)/i)).toBeInTheDocument();
  });

  it('renders empty state when no employees match filter', async () => {
    dashboardService.getLiveMonitoring.mockResolvedValue({
      serverTime: '2026-12-18T06:00:00.000Z',
      cards: { totalEmployees: 0 },
      rows: [],
    });

    render(<HrLiveMonitoring />);

    expect(
      await screen.findByText(/No employee records match your current filters/i)
    ).toBeInTheDocument();
  });
});

import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import AttendanceTracker from '../components/AttendanceTracker';
import { attendanceService } from '../services/hrService';

const mockToast = {
  success: vi.fn(),
  error: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
};

vi.mock('../context/ToastContext', () => ({
  useToast: () => mockToast,
}));

vi.mock('../services/hrService', () => ({
  attendanceService: {
    getToday: vi.fn(),
    checkIn: vi.fn(),
    startBreak: vi.fn(),
    resumeWork: vi.fn(),
    checkOut: vi.fn(),
  },
}));

describe('AttendanceTracker', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows CHECK IN before check-in and transitions through Break, Resume, and Check Out', async () => {
    const user = userEvent.setup();

    attendanceService.getToday.mockResolvedValue({
      serverTime: '2026-12-18T04:00:00.000Z',
      hasEmployeeProfile: true,
      sessionState: 'Not Started',
      record: null,
      dayMeta: { isPaidHoliday: false, isWeeklyOff: false },
    });

    attendanceService.checkIn.mockResolvedValue({
      message: 'Checked in successfully.',
      data: {
        serverTime: '2026-12-18T04:01:00.000Z',
        hasEmployeeProfile: true,
        sessionState: 'Working',
        record: {
          status: 'Present',
          sessionState: 'Working',
          checkInAt: '2026-12-18T04:01:00.000Z',
          breaks: [],
        },
        dayMeta: { isPaidHoliday: false, isWeeklyOff: false },
      },
    });

    attendanceService.startBreak.mockResolvedValue({
      message: 'Break started.',
      data: {
        serverTime: '2026-12-18T06:00:00.000Z',
        hasEmployeeProfile: true,
        sessionState: 'On Break',
        record: {
          status: 'Present',
          sessionState: 'On Break',
          checkInAt: '2026-12-18T04:01:00.000Z',
          breaks: [{ startTime: '2026-12-18T06:00:00.000Z', endTime: null }],
        },
        dayMeta: { isPaidHoliday: false, isWeeklyOff: false },
      },
    });

    attendanceService.resumeWork.mockResolvedValue({
      message: 'Work resumed.',
      data: {
        serverTime: '2026-12-18T06:15:00.000Z',
        hasEmployeeProfile: true,
        sessionState: 'Working',
        record: {
          status: 'Present',
          sessionState: 'Working',
          checkInAt: '2026-12-18T04:01:00.000Z',
          breaks: [
            {
              startTime: '2026-12-18T06:00:00.000Z',
              endTime: '2026-12-18T06:15:00.000Z',
              durationSeconds: 900,
            },
          ],
        },
        dayMeta: { isPaidHoliday: false, isWeeklyOff: false },
      },
    });

    attendanceService.checkOut.mockResolvedValue({
      message: 'Checked out successfully.',
      data: {
        serverTime: '2026-12-18T12:30:00.000Z',
        hasEmployeeProfile: true,
        sessionState: 'Completed',
        record: {
          status: 'Present',
          sessionState: 'Completed',
          checkInAt: '2026-12-18T04:01:00.000Z',
          checkOutAt: '2026-12-18T12:30:00.000Z',
          breaks: [
            {
              startTime: '2026-12-18T06:00:00.000Z',
              endTime: '2026-12-18T06:15:00.000Z',
              durationSeconds: 900,
            },
          ],
        },
        dayMeta: { isPaidHoliday: false, isWeeklyOff: false },
      },
    });

    render(<AttendanceTracker />);

    const checkInBtn = await screen.findByRole('button', { name: /check in/i });
    await user.click(checkInBtn);

    const breakBtn = await screen.findByRole('button', { name: /^break$/i });
    expect(screen.getByRole('button', { name: /check out/i })).toBeInTheDocument();
    await user.click(breakBtn);

    const resumeBtn = await screen.findByRole('button', { name: /^resume$/i });
    expect(screen.getByRole('button', { name: /check out/i })).toBeInTheDocument();
    await user.click(resumeBtn);

    const checkOutBtn = await screen.findByRole('button', { name: /check out/i });
    await user.click(checkOutBtn);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Attendance Completed/i })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: /check in/i })).not.toBeInTheDocument();
  });

  it('displays OFF banner and hides check-in button on a holiday / weekly off', async () => {
    attendanceService.getToday.mockResolvedValue({
      serverTime: '2026-12-19T04:00:00.000Z',
      hasEmployeeProfile: true,
      sessionState: 'Not Started',
      record: null,
      dayMeta: { isPaidHoliday: false, isWeeklyOff: true },
    });

    render(<AttendanceTracker />);

    expect(await screen.findByText(/WEEKLY OFF \(Saturday \/ Sunday\)/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /check in/i })).not.toBeInTheDocument();
  });
});

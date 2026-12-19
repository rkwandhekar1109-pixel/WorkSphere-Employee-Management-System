import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import DataTable from '../components/DataTable';

const columns = [
  { key: 'name', label: 'Employee Name' },
  { key: 'role', label: 'Role' },
];

describe('DataTable', () => {
  it('renders empty state when data is empty', () => {
    render(
      <DataTable
        columns={columns}
        data={[]}
        emptyTitle="No attendance records found"
        emptyDescription="Adjust the filters."
      />
    );

    expect(screen.getByText('No attendance records found')).toBeInTheDocument();
    expect(screen.getByText('Adjust the filters.')).toBeInTheDocument();
  });

  it('renders rows and handles pagination navigation', async () => {
    const user = userEvent.setup();
    const onPageChange = vi.fn();

    render(
      <DataTable
        columns={columns}
        data={[
          { _id: '1', name: 'Aarav Sharma', role: 'Developer' },
          { _id: '2', name: 'Priya Nair', role: 'Designer' },
        ]}
        pagination={{ page: 1, limit: 2, total: 5, totalPages: 3 }}
        onPageChange={onPageChange}
      />
    );

    expect(screen.getByText('Aarav Sharma')).toBeInTheDocument();
    expect(screen.getByText('Priya Nair')).toBeInTheDocument();
    expect(screen.getByText('Page 1 of 3')).toBeInTheDocument();

    const prevBtn = screen.getByRole('button', { name: /prev/i });
    const nextBtn = screen.getByRole('button', { name: /next/i });

    expect(prevBtn).toBeDisabled();
    expect(nextBtn).toBeEnabled();

    await user.click(nextBtn);
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

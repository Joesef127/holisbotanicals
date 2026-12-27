import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import AdminTableView from '../../components/admin/AdminTableView';

describe('AdminTableView', () => {
  const sampleRows = [
    { id: 105, name: 'Ada Obi', email: 'ada@example.com', state: 'Lagos' },
    { id: 208, name: 'Chidi Eze', email: 'chidi@example.com', state: 'Abuja' },
  ];

  it('hides the database id column and renders frontend serial numbers from startIndex', () => {
    const onToggleSelect = vi.fn();
    const { rerender } = render(
      <AdminTableView
        rows={sampleRows}
        selected={new Set()}
        allSelected={false}
        onToggleSelect={onToggleSelect}
        onToggleSelectAll={vi.fn()}
      />,
    );

    // Header has '#' and data columns, but not 'id'
    expect(screen.getByRole('columnheader', { name: '#' })).toBeInTheDocument();
    expect(screen.queryByRole('columnheader', { name: /^id$/i })).not.toBeInTheDocument();

    // Database IDs should not appear anywhere in cells
    expect(screen.queryByText('105')).not.toBeInTheDocument();
    expect(screen.queryByText('208')).not.toBeInTheDocument();

    // Page 1 serial numbers: 1, 2
    expect(screen.getByText('1')).toBeInTheDocument();
    expect(screen.getByText('2')).toBeInTheDocument();

    // Clicking checkbox still passes real DB id to onToggleSelect
    const checkboxes = screen.getAllByRole('checkbox');
    fireEvent.click(checkboxes[1]);
    expect(onToggleSelect).toHaveBeenCalledWith(105);
    fireEvent.click(checkboxes[2]);
    expect(onToggleSelect).toHaveBeenCalledWith(208);

    // Page 2 with startIndex=10 renders 11, 12
    rerender(
      <AdminTableView
        rows={sampleRows}
        selected={new Set()}
        allSelected={false}
        startIndex={10}
        onToggleSelect={onToggleSelect}
        onToggleSelectAll={vi.fn()}
      />,
    );
    expect(screen.getByText('11')).toBeInTheDocument();
    expect(screen.getByText('12')).toBeInTheDocument();
  });
});

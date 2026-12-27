import React from 'react';

interface AdminTableViewProps {
  rows: Record<string, unknown>[];
  selected: Set<number>;
  allSelected: boolean;
  startIndex?: number;
  onToggleSelect: (id: number) => void;
  onToggleSelectAll: () => void;
}

const AdminTableView: React.FC<AdminTableViewProps> = ({
  rows, selected, allSelected, startIndex = 0, onToggleSelect, onToggleSelectAll,
}) => {
  const columns = rows.length > 0 ? Object.keys(rows[0]).filter((key) => key !== 'id') : [];

  return (
    <div className="overflow-x-auto rounded-xl border border-border">
      <table className="w-full text-xs md:text-sm text-left">
        <thead className="bg-surface border-b border-border">
          <tr>
            <th className="px-4 py-3 w-10">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={onToggleSelectAll}
                className="rounded border-border accent-primary cursor-pointer"
              />
            </th>
            <th className="px-4 py-3 font-medium text-text whitespace-nowrap w-12">
              #
            </th>
            {columns.map((key) => (
              <th key={key} className="px-4 py-3 font-medium text-text capitalize whitespace-nowrap">
                {key.replace(/_/g, ' ')}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, i) => {
            const id = row.id as number;
            const isSelected = selected.has(id);
            return (
              <tr
                key={id ?? startIndex + i}
                className={`border-b border-border last:border-0 transition-colors ${
                  isSelected ? 'bg-primary/5' : 'hover:bg-surface/50'
                }`}
              >
                <td className="px-4 py-3">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => onToggleSelect(id)}
                    className="rounded border-border accent-primary cursor-pointer"
                  />
                </td>
                <td className="px-4 py-3 text-text-muted font-medium tabular-nums">
                  {startIndex + i + 1}
                </td>
                {columns.map((colKey) => {
                  const val = row[colKey];
                  return (
                    <td key={colKey} className="px-4 py-3 text-text-muted max-w-xs truncate">
                      {val == null ? '—' : String(val)}
                    </td>
                  );
                })}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};

export default AdminTableView;

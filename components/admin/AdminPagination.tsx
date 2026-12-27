import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { PAGE_SIZE_OPTIONS } from './adminTypes';

interface AdminPaginationProps {
  page: number;
  totalPages: number;
  totalItems: number;
  pageSize: number;
  pageSizeOptions?: readonly number[];
  itemLabel?: string;
  selectedCount?: number;
  totalUnfiltered?: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: number) => void;
}

function getPageNumbers(current: number, total: number): Array<number | 'ellipsis'> {
  if (total <= 7) {
    return Array.from({ length: total }, (_, i) => i + 1);
  }
  const pages: Array<number | 'ellipsis'> = [1];
  const start = Math.max(2, current - 1);
  const end = Math.min(total - 1, current + 1);

  if (start > 2) pages.push('ellipsis');
  for (let p = start; p <= end; p++) pages.push(p);
  if (end < total - 1) pages.push('ellipsis');

  pages.push(total);
  return pages;
}

const AdminPagination: React.FC<AdminPaginationProps> = ({
  page,
  totalPages,
  totalItems,
  pageSize,
  pageSizeOptions = PAGE_SIZE_OPTIONS,
  itemLabel = 'records',
  selectedCount,
  totalUnfiltered,
  onPageChange,
  onPageSizeChange,
}) => {
  if (totalItems === 0) return null;

  const safeTotalPages = Math.max(1, totalPages);
  const safePage = Math.min(Math.max(1, page), safeTotalPages);
  const start = (safePage - 1) * pageSize + 1;
  const end = Math.min(safePage * pageSize, totalItems);
  const pageNumbers = getPageNumbers(safePage, safeTotalPages);

  return (
    <div className="mt-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between text-xs text-text-muted">
      {/* Range summary + page size selector */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <span>
          Showing <strong className="text-text">{start.toLocaleString()}</strong>–
          <strong className="text-text">{end.toLocaleString()}</strong> of{' '}
          <strong className="text-text">{totalItems.toLocaleString()}</strong> {itemLabel}
          {totalUnfiltered != null && totalUnfiltered !== totalItems && (
            <> (filtered from {totalUnfiltered.toLocaleString()})</>
          )}
          {selectedCount != null && selectedCount > 0 && (
            <> · {selectedCount} selected</>
          )}
        </span>

        <label className="inline-flex items-center gap-1.5">
          <span>Show</span>
          <select
            aria-label="Items per page"
            value={pageSize}
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="px-2 py-1 rounded-lg border border-border bg-white text-text text-xs font-medium focus:outline-none focus:ring-2 focus:ring-primary/25 focus:border-primary cursor-pointer"
          >
            {pageSizeOptions.map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
          <span>per page</span>
        </label>
      </div>

      {/* Page navigation */}
      <div className="flex items-center gap-1.5">
        <button
          type="button"
          disabled={safePage <= 1}
          onClick={() => onPageChange(Math.max(1, safePage - 1))}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-white text-text hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          <ChevronLeft className="w-4 h-4" />
          Prev
        </button>

        <span className="sm:hidden px-2 text-text-muted whitespace-nowrap">
          Page <strong className="text-text">{safePage}</strong> of{' '}
          <strong className="text-text">{safeTotalPages}</strong>
        </span>

        <div className="hidden sm:flex items-center gap-1">
          {pageNumbers.map((entry, idx) =>
            entry === 'ellipsis' ? (
              <span key={`ellipsis-${idx}`} className="px-1.5 text-text-muted select-none">
                …
              </span>
            ) : (
              <button
                key={entry}
                type="button"
                aria-current={entry === safePage ? 'page' : undefined}
                onClick={() => onPageChange(entry)}
                className={`min-w-8 px-2 py-1.5 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                  entry === safePage
                    ? 'bg-primary text-white border-primary'
                    : 'bg-white text-text border-border hover:border-primary/40 hover:text-primary'
                }`}
              >
                {entry}
              </button>
            ),
          )}
        </div>

        <button
          type="button"
          disabled={safePage >= safeTotalPages}
          onClick={() => onPageChange(Math.min(safeTotalPages, safePage + 1))}
          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border bg-white text-text hover:border-primary/40 hover:text-primary transition-colors disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer"
        >
          Next
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};

export default AdminPagination;

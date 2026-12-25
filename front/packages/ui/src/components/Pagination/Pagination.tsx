'use client';

import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import './Pagination.css';

export interface PaginationProps {
  currentPage: number;
  totalPages: number;
  onPageChange: (page: number) => void;
  className?: string;
}

export const Pagination: React.FC<PaginationProps> = ({
  currentPage,
  totalPages,
  onPageChange,
  className = '',
}) => {
  if (totalPages <= 1) return null;

  const pages: (number | string)[] = [];
  for (let i = 1; i <= totalPages; i++) {
    if (
      i === 1 ||
      i === totalPages ||
      (i >= currentPage - 1 && i <= currentPage + 1)
    ) {
      pages.push(i);
    } else if (pages[pages.length - 1] !== '...') {
      pages.push('...');
    }
  }

  return (
    <nav className={`ui-pagination ${className}`} aria-label="Səhifələmə">
      <button
        type="button"
        onClick={() => onPageChange(currentPage - 1)}
        disabled={currentPage === 1}
        className="ui-pagination-btn"
        aria-label="Əvvəlki səhifə"
      >
        <ChevronLeft size={18} strokeWidth={1.75} />
      </button>

      {pages.map((page, idx) =>
        typeof page === 'number' ? (
          <button
            key={idx}
            type="button"
            onClick={() => onPageChange(page)}
            className={`ui-pagination-btn ${currentPage === page ? 'ui-pagination-active' : ''}`}
            aria-current={currentPage === page ? 'page' : undefined}
          >
            {page}
          </button>
        ) : (
          <span key={idx} className="ui-pagination-ellipsis">
            {page}
          </span>
        )
      )}

      <button
        type="button"
        onClick={() => onPageChange(currentPage + 1)}
        disabled={currentPage === totalPages}
        className="ui-pagination-btn"
        aria-label="Növbəti səhifə"
      >
        <ChevronRight size={18} strokeWidth={1.75} />
      </button>
    </nav>
  );
};

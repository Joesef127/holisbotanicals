import { describe, it, expect, beforeEach, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import React from 'react';
import { AppProvider } from '../../context/AppContext';
import Results from '../../pages/Results';
import { QuizSeverity } from '../../types';

const MOCK_PROSTANONE_PACKAGES = [
  { id: 'starter', name: 'Starter Pack', containers: 1, price: 15000, description: '1 Pack' },
  { id: 'most-valuable', name: 'Most Valuable Package', containers: 3, price: 39000, originalPrice: 45000, description: '3 Packs', badge: 'RECOMMENDED' },
  { id: 'loyalty', name: 'Loyalty Pack', containers: 9, price: 115000, originalPrice: 135000, description: '9 Packs', badge: 'BEST VALUE' },
];

beforeEach(() => {
  global.fetch = vi.fn().mockResolvedValue({
    ok: true,
    json: async () => MOCK_PROSTANONE_PACKAGES,
  });
});

function renderResults(score: number, severity: QuizSeverity) {
  render(
    <AppProvider initialQuizResult={{ score, severity, answers: {} }}>
      <MemoryRouter initialEntries={['/results']}>
        <Routes>
          <Route path="/results" element={<Results />} />
          <Route path="/quiz" element={<div>Quiz Page</div>} />
        </Routes>
      </MemoryRouter>
    </AppProvider>,
  );
}

function renderResultsNoQuiz() {
  render(
    <AppProvider>
      <MemoryRouter initialEntries={['/results']}>
        <Routes>
          <Route path="/results" element={<Results />} />
          <Route path="/quiz" element={<div>Quiz Page</div>} />
        </Routes>
      </MemoryRouter>
    </AppProvider>,
  );
}

describe('Results page', () => {
  it('redirects to /quiz when quizResult is null', () => {
    renderResultsNoQuiz();
    expect(screen.getByText('Quiz Page')).toBeInTheDocument();
  });

  it('displays MILD severity label and live recommended package', async () => {
    renderResults(5, QuizSeverity.MILD);
    expect(screen.getByText('MILD')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Starter Pack')).toBeInTheDocument();
    });
  });

  it('displays MODERATE severity label and live recommended package', async () => {
    renderResults(12, QuizSeverity.MODERATE);
    expect(screen.getByText('MODERATE')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Most Valuable Package')).toBeInTheDocument();
    });
  });

  it('displays SEVERE severity label and live recommended package', async () => {
    renderResults(25, QuizSeverity.SEVERE);
    expect(screen.getByText('SEVERE')).toBeInTheDocument();
    await waitFor(() => {
      expect(screen.getByText('Loyalty Pack')).toBeInTheDocument();
    });
  });
});

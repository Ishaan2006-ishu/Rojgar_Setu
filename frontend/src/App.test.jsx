import { cleanup, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { authApi } from './api/auth.js';
import { workerProfileApi } from './api/profiles.js';
import App from './App.jsx';

describe('application capability routes', () => {
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
    window.history.replaceState({}, '', '/');
    vi.restoreAllMocks();
  });

  it.each([
    ['/employer/jobs', ['worker']],
    ['/applications', ['employer']],
  ])('redirects users without route capability from %s', async (path, capabilities) => {
    window.history.replaceState({}, '', path);
    window.sessionStorage.setItem('rojgar-setu-access-token', 'test-token');
    vi.spyOn(authApi, 'currentUser').mockResolvedValue({
      user: {
        name: 'Test user',
        email: 'test@example.com',
        capabilities,
      },
    });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /Welcome, Test user/ })).toBeInTheDocument();
    });
  });

  it('lets an authenticated user create a worker profile before gaining worker access', async () => {
    window.history.replaceState({}, '', '/profiles/worker');
    window.sessionStorage.setItem('rojgar-setu-access-token', 'test-token');
    vi.spyOn(authApi, 'currentUser').mockResolvedValue({
      user: {
        name: 'Test user',
        email: 'test@example.com',
        capabilities: ['employer'],
      },
    });
    vi.spyOn(workerProfileApi, 'get').mockRejectedValue({ response: { status: 404 } });

    render(<App />);

    await waitFor(() => {
      expect(screen.getByRole('heading', { name: 'Create your worker profile' })).toBeInTheDocument();
    });
  });
});

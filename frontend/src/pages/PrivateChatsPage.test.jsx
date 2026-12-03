import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PrivateChatsPage from './PrivateChatsPage.jsx';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  getConversations: vi.fn(),
  getConversation: vi.fn(),
  getConversationMessages: vi.fn(),
  sendConversationMessage: vi.fn(),
}));

vi.mock('../auth/useAuth.js', () => ({ useAuth: mocks.useAuth }));
vi.mock('../services/conversations.js', () => ({
  getConversations: mocks.getConversations,
  getConversation: mocks.getConversation,
  getConversationMessages: mocks.getConversationMessages,
  sendConversationMessage: mocks.sendConversationMessage,
}));

const conversation = {
  _id: 'conversation-1',
  employerUserId: { _id: 'employer-1', name: 'Local Employer' },
  workerUserId: { _id: 'worker-1', name: 'Sam Worker' },
  requirementId: { title: 'Garden maintenance' },
  lastMessagePreview: 'Can you start Monday?',
  lastMessageAt: '2026-03-01T10:00:00.000Z',
};

function renderChat() {
  return render(
    <MemoryRouter initialEntries={['/chats/conversation-1']}>
      <Routes>
        <Route path="/chats" element={<PrivateChatsPage />} />
        <Route path="/chats/:conversationId" element={<PrivateChatsPage />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  mocks.useAuth.mockReturnValue({
    token: 'chat-test-token',
    user: { id: 'worker-1', name: 'Sam Worker' },
  });
  mocks.getConversations.mockResolvedValue([conversation]);
  mocks.getConversation.mockResolvedValue(conversation);
  mocks.getConversationMessages.mockResolvedValue({
    items: [{
      _id: 'message-1',
      senderId: { _id: 'employer-1', name: 'Local Employer' },
      content: 'Can you start Monday?',
      createdAt: '2026-03-01T10:00:00.000Z',
    }],
    hasMore: false,
  });
});

describe('PrivateChatsPage', () => {
  it('loads the private conversation and sends an authenticated message', async () => {
    mocks.sendConversationMessage.mockResolvedValue({
      _id: 'message-2',
      senderId: { _id: 'worker-1', name: 'Sam Worker' },
      content: 'Yes, I can start Monday.',
      createdAt: '2026-03-01T10:02:00.000Z',
    });
    renderChat();

    await screen.findAllByText('Local Employer');
    expect(screen.getAllByText('Can you start Monday?').length).toBeGreaterThanOrEqual(2);
    fireEvent.change(screen.getByRole('textbox', { name: 'Message' }), {
      target: { value: '  Yes, I can start Monday.  ' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Send message' }));

    await waitFor(() => {
      expect(mocks.sendConversationMessage).toHaveBeenCalledWith(
        'chat-test-token',
        'conversation-1',
        'Yes, I can start Monday.',
      );
    });
    expect(await screen.findByText('Yes, I can start Monday.')).toBeInTheDocument();
  });

  it('shows an empty state when the user has no conversations', async () => {
    mocks.getConversations.mockResolvedValue([]);
    render(
      <MemoryRouter initialEntries={['/chats']}>
        <Routes><Route path="/chats" element={<PrivateChatsPage />} /></Routes>
      </MemoryRouter>,
    );
    expect(await screen.findByText('No conversations yet')).toBeInTheDocument();
  });
});

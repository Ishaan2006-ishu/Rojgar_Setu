import { useEffect, useMemo, useRef, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, MessageSquareText, Send } from 'lucide-react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import {
  createChatSocket,
  createConversation,
  listConversations,
  listMessages,
} from '../services/chat.js';

const EMPTY_MESSAGES = [];

function recordId(record) {
  return record && typeof record === 'object' ? record._id ?? record.id : record;
}

function nameOf(conversation, userId) {
  const isEmployer = String(recordId(conversation.employerId)) === String(userId);
  const other = isEmployer ? conversation.workerId : conversation.employerId;
  return other?.name ?? 'Participant';
}

function profileOf(conversation, userId) {
  const isEmployer = String(recordId(conversation.employerId)) === String(userId);
  return isEmployer ? conversation.workerProfileId : conversation.employerProfileId;
}

function profileSummary(profile) {
  return profile?.occupation
    ?? profile?.businessCategory
    ?? [profile?.location?.area, profile?.location?.city].filter(Boolean).join(', ');
}

function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' }).format(date);
}

function formatPreviewTime(value) {
  if (!value) return '';
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ''
    : new Intl.DateTimeFormat(undefined, { dateStyle: 'short', timeStyle: 'short' }).format(date);
}

function messageId(message) {
  return String(message?._id ?? message?.id ?? '');
}

function upsertMessage(current, message) {
  if (current.some((item) => messageId(item) === messageId(message))) return current;
  return [...current, message];
}

function updateConversationPreview(current, conversationId, message) {
  return current
    .map((item) => (
      String(recordId(item)) === String(conversationId)
        ? {
          ...item,
          lastMessage: message.content,
          lastMessageAt: message.createdAt,
          updatedAt: message.createdAt,
        }
        : item
    ))
    .sort(
      (left, right) =>
        new Date(right.lastMessageAt ?? right.updatedAt)
        - new Date(left.lastMessageAt ?? left.updatedAt),
    );
}

function mergeConversations(current, incoming) {
  const conversationsById = new Map(
    incoming.map((conversation) => [String(recordId(conversation)), conversation]),
  );
  current.forEach((conversation) => {
    conversationsById.set(String(recordId(conversation)), conversation);
  });
  return [...conversationsById.values()].sort(
    (left, right) =>
      new Date(right.lastMessageAt ?? right.updatedAt)
      - new Date(left.lastMessageAt ?? left.updatedAt),
  );
}

export default function ChatPage() {
  const { token, user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const [conversations, setConversations] = useState([]);
  const [selectedId, setSelectedId] = useState('');
  const [messageState, setMessageState] = useState({
    conversationId: '',
    status: 'idle',
    items: [],
  });
  const [listState, setListState] = useState({ key: '', status: 'loading' });
  const [listReloadKey, setListReloadKey] = useState(0);
  const [messageReloadKey, setMessageReloadKey] = useState(0);
  const [socketStatus, setSocketStatus] = useState('connecting');
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const endOfMessagesRef = useRef(null);
  const socketRef = useRef(null);
  const startRequestRef = useRef('');
  const selectedConversation = conversations.find(
    (conversation) => String(recordId(conversation)) === String(selectedId),
  );
  const contextType = searchParams.get('contextType');
  const contextId = searchParams.get('contextId');
  const startKey = contextType && contextId ? `${contextType}:${contextId}` : '';
  const listRequestKey = `${token}:${listReloadKey}`;
  const listStatus = listState.key === listRequestKey ? listState.status : 'loading';
  const messageStatus = messageState.conversationId === selectedId
    ? messageState.status
    : selectedId ? 'loading' : 'idle';
  const messages = messageState.conversationId === selectedId
    ? messageState.items
    : EMPTY_MESSAGES;

  useEffect(() => {
    let active = true;
    listConversations(token)
      .then((items) => {
        if (!active) return;
        setConversations((current) => mergeConversations(current, items));
        setSelectedId((current) => current || String(recordId(items[0]) ?? ''));
        setListState({ key: listRequestKey, status: 'ready' });
      })
      .catch((requestError) => {
        if (!active) return;
        setError(getApiErrorMessage(requestError));
        setListState({ key: listRequestKey, status: 'error' });
      });
    return () => {
      active = false;
    };
  }, [listReloadKey, listRequestKey, token]);

  useEffect(() => {
    if (!startKey || startRequestRef.current === startKey) return undefined;
    let active = true;
    startRequestRef.current = startKey;
    setError('');
    createConversation(token, contextType, contextId)
      .then((conversation) => {
        if (!active) return;
        setConversations((current) => mergeConversations(current, [conversation]));
        setSelectedId(String(recordId(conversation)));
        navigate('/chat', { replace: true });
      })
      .catch((requestError) => {
        if (!active) return;
        startRequestRef.current = '';
        setError(getApiErrorMessage(requestError));
      });
    return () => {
      active = false;
    };
  }, [contextId, contextType, navigate, startKey, token]);

  useEffect(() => {
    if (!selectedId) return undefined;

    let active = true;
    listMessages(token, selectedId)
      .then((items) => {
        if (active) {
          setMessageState((current) => {
            const existing = current.conversationId === selectedId ? current.items : [];
            return {
              conversationId: selectedId,
              status: 'ready',
              items: items.reduce(upsertMessage, existing),
            };
          });
        }
      })
      .catch((requestError) => {
        if (active) {
          setError(getApiErrorMessage(requestError));
          setMessageState({ conversationId: selectedId, status: 'error', items: [] });
        }
      });

    const socket = createChatSocket(token);
    socketRef.current = socket;
    const joinRoom = () => {
      setSocketStatus('connecting');
      socket.emit('conversation:join', { conversationId: selectedId }, (response) => {
        if (response?.success) {
          setSocketStatus('connected');
          setError('');
          listMessages(token, selectedId)
            .then((items) => {
              setMessageState((current) => ({
                conversationId: selectedId,
                status: 'ready',
                items: items.reduce(
                  upsertMessage,
                  current.conversationId === selectedId ? current.items : [],
                ),
              }));
            })
            .catch((requestError) => {
              setError(getApiErrorMessage(requestError));
            });
        } else {
          setSocketStatus('disconnected');
          setError(response?.error?.message ?? 'Could not join this conversation.');
        }
      });
    };
    const handleMessage = (message) => {
      if (String(recordId(message.conversationId)) === String(selectedId)) {
        setMessageState((current) => ({
          conversationId: selectedId,
          status: current.conversationId === selectedId ? current.status : 'ready',
          items: upsertMessage(
            current.conversationId === selectedId ? current.items : [],
            message,
          ),
        }));
        setConversations((current) =>
          updateConversationPreview(current, selectedId, message));
      }
    };
    const handleSocketError = (socketError) => {
      setError(socketError?.message ?? 'Chat connection error. Reconnecting…');
    };
    socket.on('connect', joinRoom);
    socket.on('disconnect', () => setSocketStatus('disconnected'));
    socket.on('connect_error', handleSocketError);
    socket.on('chat:error', handleSocketError);
    socket.on('message:new', handleMessage);
    socket.io.on('reconnect_attempt', () => setSocketStatus('connecting'));

    return () => {
      active = false;
      if (socketRef.current === socket) socketRef.current = null;
      socket.disconnect();
    };
  }, [messageReloadKey, selectedId, token]);

  useEffect(() => {
    endOfMessagesRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages]);

  const activeCounterpartName = useMemo(
    () => (selectedConversation ? nameOf(selectedConversation, user.id) : ''),
    [selectedConversation, user.id],
  );

  async function sendMessage(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || !selectedId || isSending || socketStatus !== 'connected') return;

    setIsSending(true);
    setError('');
    const socket = socketRef.current;
    if (!socket?.connected) {
      setIsSending(false);
      setSocketStatus('disconnected');
      setError('Chat is reconnecting. Please wait before sending.');
      return;
    }
    socket.timeout(10000).emit(
      'message:send',
      { conversationId: selectedId, content },
      (timeoutError, response) => {
        if (timeoutError) {
          setError('Message could not be confirmed. Check your connection and try again.');
          setIsSending(false);
          return;
        }
        if (response?.success) {
          setMessageState((current) => ({
            conversationId: selectedId,
            status: 'ready',
            items: upsertMessage(
              current.conversationId === selectedId ? current.items : [],
              response.data,
            ),
          }));
          setDraft('');
          setConversations((current) =>
            updateConversationPreview(current, selectedId, response.data));
        } else {
          setError(response?.error?.message ?? 'Message could not be sent.');
        }
        setIsSending(false);
      },
    );
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link className="brand dashboard-brand" to="/dashboard">
          <span className="brand-mark"><BriefcaseBusiness size={20} /></span>
          <span className="brand-name">Rojgar Setu</span>
        </Link>
        <nav className="job-nav" aria-label="Chat navigation">
          <Link to="/dashboard"><ArrowLeft size={15} /> Dashboard</Link>
        </nav>
      </header>
      <section className="chat-page-content">
        <div className="chat-page-heading">
          <div>
            <p className="form-eyebrow">Private messages</p>
            <h1>Conversations</h1>
          </div>
          <span className={`chat-connection-status chat-status-${socketStatus}`} role="status">
            {selectedId ? `Socket ${socketStatus}` : 'Select a conversation'}
          </span>
        </div>
        {error && <div className="chat-error" role="alert">{error}</div>}

        <div className="chat-layout">
          <aside className="chat-sidebar" aria-label="Your conversations">
            <h2>Recent conversations</h2>
            {listStatus === 'loading' && <p className="chat-state">Loading conversations…</p>}
            {listStatus === 'error' && (
              <button
                className="profile-secondary-button"
                type="button"
                onClick={() => setListReloadKey((key) => key + 1)}
              >
                Try again
              </button>
            )}
            {listStatus === 'ready' && conversations.length === 0 && !startKey && (
              <p className="chat-state">Accepted applications, invitations, and hiring offers will appear here.</p>
            )}
            {conversations.map((conversation) => {
              const id = String(recordId(conversation));
              const counterpartName = nameOf(conversation, user.id);
              return (
                <button
                  aria-current={id === selectedId ? 'true' : undefined}
                  className={`chat-conversation-item ${id === selectedId ? 'is-selected' : ''}`}
                  key={id}
                  onClick={() => {
                    setSelectedId(id);
                    setError('');
                  }}
                  type="button"
                >
                  <span className="chat-avatar">{counterpartName.slice(0, 1).toUpperCase()}</span>
                  <span className="chat-conversation-copy">
                    <strong>{counterpartName}</strong>
                    <span>{conversation.jobId?.title ?? 'Hiring conversation'}</span>
                    <span className="chat-preview">{conversation.lastMessage || 'No messages yet'}</span>
                  </span>
                  <time>{formatPreviewTime(conversation.lastMessageAt ?? conversation.updatedAt)}</time>
                </button>
              );
            })}
          </aside>

          <section aria-label="Conversation messages" className="chat-panel">
            {!selectedConversation && (
              <div className="chat-empty-panel">
                <MessageSquareText size={30} />
                <h2>{startKey ? 'Starting conversation…' : 'Choose a conversation'}</h2>
                <p>Messages are private and available to the employer and worker in this hiring context.</p>
              </div>
            )}
            {selectedConversation && (
              <>
                <header className="chat-panel-heading">
                  <span className="chat-avatar">{activeCounterpartName.slice(0, 1).toUpperCase()}</span>
                  <div>
                    <h2>{activeCounterpartName}</h2>
                    <p>
                      {selectedConversation.jobId?.title ?? 'Hiring conversation'}
                      {profileSummary(profileOf(selectedConversation, user.id))
                        ? ` · ${profileSummary(profileOf(selectedConversation, user.id))}`
                        : ''}
                    </p>
                  </div>
                </header>
                <div aria-live="polite" className="chat-messages">
                  {messageStatus === 'loading' && <p className="chat-state">Loading messages…</p>}
                  {messageStatus === 'error' && (
                    <div className="chat-state">
                      <p>Messages could not be loaded.</p>
                      <button
                        className="profile-secondary-button"
                        onClick={() => {
                          setMessageState({
                            conversationId: selectedId,
                            status: 'loading',
                            items: [],
                          });
                          setMessageReloadKey((key) => key + 1);
                        }}
                        type="button"
                      >
                        Try again
                      </button>
                    </div>
                  )}
                  {messageStatus === 'ready' && messages.length === 0 && (
                    <p className="chat-state">No messages yet. Send the first message to get started.</p>
                  )}
                  {messages.map((message) => {
                    const ownMessage = String(recordId(message.senderId)) === String(user.id);
                    return (
                      <article
                        className={`chat-message ${ownMessage ? 'chat-message-own' : ''}`}
                        key={messageId(message)}
                      >
                        <div className="chat-message-meta">
                          <strong>{ownMessage ? 'You' : message.senderId?.name ?? activeCounterpartName}</strong>
                          <time>{formatTime(message.createdAt)}</time>
                        </div>
                        <p>{message.content}</p>
                      </article>
                    );
                  })}
                  <div ref={endOfMessagesRef} />
                </div>
                <form className="chat-compose" onSubmit={sendMessage}>
                  <label className="sr-only" htmlFor="chat-message-input">Message</label>
                  <textarea
                    id="chat-message-input"
                    maxLength={4000}
                    onChange={(event) => setDraft(event.target.value)}
                    placeholder="Write a message…"
                    rows={2}
                    value={draft}
                  />
                  <button
                    aria-label="Send message"
                    className="submit-button"
                    disabled={!draft.trim() || isSending || socketStatus !== 'connected'}
                    type="submit"
                  >
                    <Send size={17} />
                    <span>{isSending ? 'Sending…' : 'Send'}</span>
                  </button>
                </form>
              </>
            )}
          </section>
        </div>
      </section>
    </main>
  );
}

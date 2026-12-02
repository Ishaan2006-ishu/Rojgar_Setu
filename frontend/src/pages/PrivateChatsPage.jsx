import { useEffect, useRef, useState } from 'react';
import { ArrowLeft, BriefcaseBusiness, MessageCircle, Send } from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';
import {
  getConversation,
  getConversationMessages,
  getConversations,
  sendConversationMessage,
} from '../services/conversations.js';

const POLL_INTERVAL_MS = 5000;
const CONVERSATION_POLL_INTERVAL_MS = 15000;

function idOf(value) {
  return value?._id ?? value?.id ?? value;
}

function counterpart(conversation, userId) {
  const isEmployer = String(idOf(conversation.employerUserId)) === String(userId);
  return isEmployer ? conversation.workerUserId : conversation.employerUserId;
}

function initials(name = '') {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase() || '?';
}

function timeLabel(value, includeDate = false) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  return new Intl.DateTimeFormat(
    undefined,
    includeDate ? { dateStyle: 'medium', timeStyle: 'short' } : { hour: 'numeric', minute: '2-digit' },
  ).format(date);
}

function mergeMessages(current, incoming) {
  const byId = new Map(current.map((message) => [String(message._id), message]));
  for (const message of incoming) byId.set(String(message._id), message);
  return [...byId.values()].sort(
    (left, right) => new Date(left.createdAt) - new Date(right.createdAt),
  );
}

function ConversationList({
  conversations,
  userId,
  selectedId,
  onSelect,
  loading,
  error,
  onRetry,
  isHiddenOnMobile,
}) {
  const { t } = useLanguage();
  return (
    <aside className={`w-full shrink-0 border-r border-[#e3ebe5] bg-white md:w-80 ${isHiddenOnMobile ? 'hidden md:block' : ''}`}>
      <div className="border-b border-[#e5ece7] p-5">
        <p className="form-eyebrow">{t('chat.privateMessages', 'Private messages')}</p>
        <h1 className="m-0 text-xl font-bold text-[#18372e]">{t('chat.conversations', 'Conversations')}</h1>
      </div>
      {loading && <p className="p-5 text-sm text-[#71817a]" role="status">{t('chat.loadingConversations', 'Loading conversations…')}</p>}
      {error && (
        <div className="p-5 text-sm text-[#9b3434]" role="alert">
          <p>{error}</p>
          <button type="button" className="profile-secondary-button" onClick={onRetry}>{t('chat.tryAgain', 'Try again')}</button>
        </div>
      )}
      {!loading && !error && conversations.length === 0 && (
        <div className="p-6 text-center">
          <MessageCircle className="mx-auto text-[#458568]" size={28} aria-hidden="true" />
          <p className="mt-3 text-sm font-semibold text-[#365248]">{t('chat.noConversations', 'No conversations yet')}</p>
          <p className="text-sm leading-6 text-[#71817a]">
            {t('chat.conversationAvailable', 'A private chat becomes available when an application or hiring offer is accepted.')}
          </p>
        </div>
      )}
      <nav aria-label={t('chat.conversations', 'Conversations')} className="divide-y divide-[#edf1ee]">
        {conversations.map((conversation) => {
          const other = counterpart(conversation, userId);
          const conversationId = idOf(conversation);
          const title = conversation.hiringId?.title
            ?? conversation.requirementId?.title
            ?? t('chat.workConversation', 'Work conversation');
          return (
            <button
              key={conversationId}
              type="button"
              onClick={() => onSelect(conversationId)}
              aria-current={String(selectedId) === String(conversationId) ? 'page' : undefined}
              className={`flex w-full items-center gap-3 p-4 text-left transition-colors hover:bg-[#f5f8f6] ${
                String(selectedId) === String(conversationId) ? 'bg-[#eef7f0]' : 'bg-white'
              }`}
            >
              <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-[#d9efe0] text-sm font-bold text-[#176345]">
                {initials(other?.name)}
              </span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-bold text-[#244238]">{other?.name ?? t('chat.participant', 'Participant')}</span>
                <span className="mt-0.5 block truncate text-xs text-[#71817a]">{title}</span>
                <span className="mt-1 block truncate text-xs text-[#53675d]">
                  {conversation.lastMessagePreview || t('chat.noMessages', 'No messages yet')}
                </span>
              </span>
              <span className="shrink-0 text-[11px] text-[#829087]">
                {timeLabel(conversation.lastMessageAt ?? conversation.updatedAt)}
              </span>
            </button>
          );
        })}
      </nav>
    </aside>
  );
}

export default function PrivateChatsPage() {
  const { token, user } = useAuth();
  const { t } = useLanguage();
  const { conversationId } = useParams();
  const navigate = useNavigate();
  const userId = user?.id ?? user?._id;
  const [conversations, setConversations] = useState([]);
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState('');
  const [chatState, setChatState] = useState({
    conversationId: null,
    conversation: null,
    messages: [],
    hasMore: false,
    loading: false,
    error: '',
  });
  const [draft, setDraft] = useState('');
  const [isSending, setIsSending] = useState(false);
  const [chatReloadKey, setChatReloadKey] = useState(0);
  const messageEndRef = useRef(null);
  const hasLoadedChat = String(chatState.conversationId) === String(conversationId);
  const activeConversation = hasLoadedChat ? chatState.conversation : null;
  const messages = hasLoadedChat ? chatState.messages : [];
  const hasMore = hasLoadedChat && chatState.hasMore;
  const messageLoading = hasLoadedChat ? chatState.loading : Boolean(conversationId);
  const messageError = hasLoadedChat ? chatState.error : '';

  async function refreshConversationList() {
    setListError('');
    try {
      setConversations(await getConversations(token));
    } catch (error) {
      setListError(getApiErrorMessage(error));
    } finally {
      setListLoading(false);
    }
  }

  useEffect(() => {
    let active = true;
    const refresh = async () => {
      try {
        const result = await getConversations(token);
        if (active) {
          setConversations(result);
          setListError('');
        }
      } catch (error) {
        if (active) setListError(getApiErrorMessage(error));
      } finally {
        if (active) setListLoading(false);
      }
    };
    refresh();
    const intervalId = window.setInterval(refresh, CONVERSATION_POLL_INTERVAL_MS);
    return () => {
      active = false;
      window.clearInterval(intervalId);
    };
  }, [token]);

  useEffect(() => {
    if (!conversationId) return undefined;

    let active = true;
    let intervalId;

    async function loadInitial() {
      try {
        const [conversation, page] = await Promise.all([
          getConversation(token, conversationId),
          getConversationMessages(token, conversationId),
        ]);
        if (!active) return;
        setChatState({
          conversationId,
          conversation,
          messages: page.items,
          hasMore: page.hasMore,
          loading: false,
          error: '',
        });
        return true;
      } catch (error) {
        if (active) {
          setChatState({
            conversationId,
            conversation: null,
            messages: [],
            hasMore: false,
            loading: false,
            error: getApiErrorMessage(error),
          });
        }
        return false;
      }
    }

    async function pollMessages() {
      try {
        const page = await getConversationMessages(token, conversationId);
        if (active) {
          setChatState((current) => current.conversationId === conversationId
            ? {
              ...current,
              messages: mergeMessages(current.messages, page.items),
              hasMore: page.hasMore,
              error: '',
            }
            : current);
        }
      } catch (error) {
        if (active) {
          setChatState((current) => current.conversationId === conversationId
            ? { ...current, error: getApiErrorMessage(error) }
            : current);
        }
      }
    }

    loadInitial().then((loaded) => {
      if (active && loaded) intervalId = window.setInterval(pollMessages, POLL_INTERVAL_MS);
    });
    return () => {
      active = false;
      if (intervalId) window.clearInterval(intervalId);
    };
  }, [chatReloadKey, conversationId, token]);

  useEffect(() => {
    messageEndRef.current?.scrollIntoView?.({ behavior: 'smooth' });
  }, [messages.length]);

  async function loadEarlierMessages() {
    if (!messages.length || messageLoading) return;
    setChatState((current) => ({ ...current, loading: true, error: '' }));
    try {
      const page = await getConversationMessages(token, conversationId, {
        before: messages[0]._id,
      });
      setChatState((current) => ({
        ...current,
        messages: mergeMessages(page.items, current.messages),
        hasMore: page.hasMore,
      }));
    } catch (error) {
      setChatState((current) => ({ ...current, error: getApiErrorMessage(error) }));
    } finally {
      setChatState((current) => ({ ...current, loading: false }));
    }
  }

  function retryConversation() {
    setChatState((current) => current.conversationId === conversationId
      ? { ...current, loading: true, error: '' }
      : current);
    setChatReloadKey((current) => current + 1);
  }

  async function submitMessage(event) {
    event.preventDefault();
    const content = draft.trim();
    if (!content || isSending || !conversationId) return;
    setIsSending(true);
    setChatState((current) => (
      current.conversationId === conversationId ? { ...current, error: '' } : current
    ));
    try {
      const message = await sendConversationMessage(token, conversationId, content);
      setChatState((current) => current.conversationId === conversationId
        ? { ...current, messages: mergeMessages(current.messages, [message]) }
        : current);
      setDraft('');
      await refreshConversationList();
    } catch (error) {
      setChatState((current) => (
        current.conversationId === conversationId
          ? { ...current, error: getApiErrorMessage(error) }
          : current
      ));
    } finally {
      setIsSending(false);
    }
  }

  const otherParticipant = activeConversation
    ? counterpart(activeConversation, userId)
    : null;
  const jobTitle = activeConversation?.hiringId?.title
    ?? activeConversation?.requirementId?.title
    ?? t('chat.workConversation', 'Work conversation');

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link className="brand dashboard-brand" to="/dashboard">
          <span className="brand-mark"><BriefcaseBusiness size={20} strokeWidth={2.2} /></span>
          <span className="brand-name">Rojgar Setu</span>
        </Link>
        <nav className="job-nav" aria-label={t('chat.privateChatNavigation', 'Private chat navigation')}>
          <Link to="/dashboard">{t('chat.dashboard', 'Dashboard')}</Link>
          <Link aria-current="page" to="/chats">{t('navigation.messages', 'Messages')}</Link>
        </nav>
      </header>
      <section className="profile-content job-content">
        <Link className="profile-back-link" to="/dashboard">
          <ArrowLeft size={15} aria-hidden="true" /> {t('chat.dashboard', 'Dashboard')}
        </Link>
        <div className="mt-4 flex h-[min(74vh,760px)] min-h-[440px] overflow-hidden rounded-2xl border border-[#e3ebe5] bg-white shadow-sm">
          <ConversationList
            conversations={conversations}
            userId={userId}
            selectedId={conversationId}
            onSelect={(id) => navigate(`/chats/${id}`)}
            loading={listLoading}
            error={listError}
            onRetry={refreshConversationList}
            isHiddenOnMobile={Boolean(conversationId)}
          />

          <section className={`flex min-w-0 flex-1 flex-col ${!conversationId ? 'hidden md:flex' : ''}`}>
            {!conversationId ? (
              <div className="grid flex-1 place-items-center p-8 text-center">
                <div>
                  <MessageCircle className="mx-auto text-[#458568]" size={36} aria-hidden="true" />
                  <h2 className="mt-4 text-lg font-bold text-[#244238]">{t('chat.chooseConversation', 'Choose a conversation')}</h2>
                  <p className="max-w-sm text-sm leading-6 text-[#71817a]">
                    {t('chat.acceptedChatDescription', 'Accepted applications and hiring agreements open a private conversation between the participants.')}
                  </p>
                </div>
              </div>
            ) : messageLoading && !activeConversation ? (
              <p className="m-6 text-sm text-[#71817a]" role="status">{t('chat.loadingConversation', 'Loading conversation…')}</p>
            ) : messageError && !activeConversation ? (
              <div className="m-6 rounded-xl border border-[#f1c8c0] bg-[#fff7f5] p-4 text-sm text-[#8d352d]" role="alert">
                <p>{messageError}</p>
                <button
                  type="button"
                  className="profile-secondary-button"
                  onClick={() => navigate('/chats')}
                >
                  {t('chat.backToConversations', 'Back to conversations')}
                </button>
                <button
                  type="button"
                  className="profile-secondary-button ml-2"
                  onClick={retryConversation}
                >
                  {t('chat.retry', 'Retry')}
                </button>
              </div>
            ) : (
              <>
                <header className="flex items-center gap-3 border-b border-[#e5ece7] p-4 sm:p-5">
                  <button
                    type="button"
                    className="profile-secondary-button !w-10 !min-w-10 !px-0 md:hidden"
                    onClick={() => navigate('/chats')}
                    aria-label={t('chat.backToConversationsLabel', 'Back to conversations')}
                  >
                    <ArrowLeft size={17} />
                  </button>
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#d9efe0] text-sm font-bold text-[#176345]">
                    {initials(otherParticipant?.name)}
                  </span>
                  <span className="min-w-0">
                    <span className="block truncate font-bold text-[#244238]">{otherParticipant?.name ?? 'Participant'}</span>
                    <span className="block truncate text-xs text-[#71817a]">{jobTitle}</span>
                  </span>
                </header>

                <div className="flex-1 space-y-3 overflow-y-auto bg-[#f7faf8] p-4 sm:p-6">
                  {messageError && (
                    <p className="rounded-lg bg-[#fff7f5] p-3 text-sm text-[#8d352d]" role="alert">{messageError}</p>
                  )}
                  {hasMore && (
                    <div className="text-center">
                      <button
                        type="button"
                        className="profile-secondary-button"
                        disabled={messageLoading}
                        onClick={loadEarlierMessages}
                      >
                        {t('chat.loadEarlier', 'Load earlier messages')}
                      </button>
                    </div>
                  )}
                  {!messageLoading && messages.length === 0 && (
                    <p className="py-12 text-center text-sm text-[#71817a]">
                      {t('chat.noMessagesToStart', 'No messages yet. Send a message to start the conversation.')}
                    </p>
                  )}
                  {messages.map((message) => {
                    const isSent = String(idOf(message.senderId)) === String(userId);
                    return (
                      <article
                        key={message._id}
                        className={`flex ${isSent ? 'justify-end' : 'justify-start'}`}
                      >
                        <div className={`max-w-[85%] rounded-2xl px-4 py-3 shadow-sm sm:max-w-[70%] ${
                          isSent
                            ? 'rounded-br-md bg-[#176345] text-white'
                            : 'rounded-bl-md border border-[#e3ebe5] bg-white text-[#244238]'
                        }`}>
                          <p className="m-0 whitespace-pre-wrap break-words text-sm leading-6">{message.content}</p>
                          <time
                            className={`mt-1 block text-right text-[11px] ${isSent ? 'text-[#d3ebdc]' : 'text-[#829087]'}`}
                            dateTime={message.createdAt}
                          >
                            {timeLabel(message.createdAt, true)}
                          </time>
                        </div>
                      </article>
                    );
                  })}
                  <div ref={messageEndRef} />
                </div>

                <form className="flex items-end gap-2 border-t border-[#e5ece7] bg-white p-3 sm:p-4" onSubmit={submitMessage}>
                  <label className="sr-only" htmlFor="private-chat-message">{t('chat.message', 'Message')}</label>
                  <textarea
                    id="private-chat-message"
                    className="min-h-11 max-h-32 flex-1 resize-y rounded-xl border border-[#dce5df] px-3 py-2.5 text-sm text-[#18372e] outline-none focus:border-[#4c9a73] focus:ring-2 focus:ring-[#4c9a73]/15"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    maxLength={2000}
                    placeholder={t('chat.writeMessage', 'Write a message…')}
                    rows={1}
                  />
                  <button
                    type="submit"
                    className="submit-button !min-h-11 !w-11 !min-w-11 !px-0"
                    aria-label={t('chat.sendMessage', 'Send message')}
                    disabled={isSending || !draft.trim()}
                  >
                    <Send size={17} aria-hidden="true" />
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

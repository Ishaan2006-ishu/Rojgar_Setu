import { Link } from 'react-router-dom';
import { MessageSquareText } from 'lucide-react';
import { useLanguage } from '../../i18n/useLanguage.js';

export default function StartChatLink({ contextType, contextId }) {
  const { t } = useLanguage();
  if (!contextId) return null;
  const query = new URLSearchParams({ contextType, contextId });

  return (
    <Link
      className="profile-secondary-button"
      to={`/chat?${query.toString()}`}
    >
      <MessageSquareText size={16} aria-hidden="true" />
      {t('navigation.messages', 'Message')}
    </Link>
  );
}

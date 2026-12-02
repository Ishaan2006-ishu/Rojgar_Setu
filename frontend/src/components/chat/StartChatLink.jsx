import { Link } from 'react-router-dom';
import { MessageSquareText } from 'lucide-react';

export default function StartChatLink({ contextType, contextId }) {
  if (!contextId) return null;
  const query = new URLSearchParams({ contextType, contextId });

  return (
    <Link
      className="profile-secondary-button"
      to={`/chat?${query.toString()}`}
    >
      <MessageSquareText size={16} aria-hidden="true" />
      Message
    </Link>
  );
}

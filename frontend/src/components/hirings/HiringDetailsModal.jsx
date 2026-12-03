import { useEffect, useId, useRef, useState } from 'react';
import { MessageCircle, X } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../../api/auth.js';
import { formatCompensation } from '../../services/hirings.js';
import { openHiringConversation } from '../../services/conversations.js';
import { useLanguage } from '../../i18n/useLanguage.js';
import { HiringStatusBadge } from '../status/HiringStatusBadge.jsx';
import { HiringNegotiation } from './HiringNegotiation.jsx';
import { HiringPaymentSection } from './HiringPaymentSection.jsx';
import { EmployerWorkVerification } from './EmployerWorkVerification.jsx';

function counterpartFor(hiring, role, t) {
  if (role === 'employer') {
    const worker = hiring.workerId;
    return {
      label: t('hirings.worker', 'Worker'),
      name: worker?.userId?.name ?? worker?.displayName ?? worker?.name ?? t('hirings.worker', 'Worker'),
      occupation: worker?.occupation,
      experience: worker?.experienceYears,
      location: [worker?.location?.area, worker?.location?.city].filter(Boolean).join(', '),
      skills: worker?.skills,
    };
  }

  const employer = hiring.employerId;
  return {
    label: t('hirings.employer', 'Employer'),
    name: employer?.displayName
      ?? employer?.companyName
      ?? employer?.name
      ?? t('hirings.employer', 'Employer'),
    occupation: employer?.businessCategory,
    experience: undefined,
    location: [employer?.location?.area, employer?.location?.city].filter(Boolean).join(', '),
  };
}

function formatDate(value, t, includeTime = false) {
  if (!value) return t('hirings.notSpecified', 'Not specified');
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return t('hirings.notSpecified', 'Not specified');
  return new Intl.DateTimeFormat(
    undefined,
    includeTime
      ? { dateStyle: 'medium', timeStyle: 'short' }
      : { dateStyle: 'medium' },
  ).format(date);
}

function Detail({ label, children }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-[#71817a]">{label}</dt>
      <dd className="mt-1 break-words text-sm leading-6 text-[#28443a]">{children}</dd>
    </div>
  );
}

export function HiringDetailsModal({ isOpen, hiring, role, token, onUpdated, onClose }) {
  const { t } = useLanguage();
  const titleId = useId();
  const navigate = useNavigate();
  const [chatError, setChatError] = useState('');
  const [isOpeningChat, setIsOpeningChat] = useState(false);
  const chatOpeningRef = useRef(false);

  useEffect(() => {
    if (!isOpen) return undefined;
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen || !hiring) return null;

  const counterpart = counterpartFor(hiring, role, t);
  const canChat = ['Accepted', 'Active', 'Completed', 'Cancelled'].includes(hiring.status);

  async function openChat() {
    if (chatOpeningRef.current) return;
    chatOpeningRef.current = true;
    setChatError('');
    setIsOpeningChat(true);
    try {
      const conversation = await openHiringConversation(token, hiring._id ?? hiring.id);
      navigate(`/chats/${conversation._id}`);
    } catch (error) {
      setChatError(getApiErrorMessage(error));
    } finally {
      chatOpeningRef.current = false;
      setIsOpeningChat(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-[100] flex items-end justify-center bg-[#103b31]/55 p-2 sm:items-center sm:p-6"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="max-h-[94vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-[#e3ebe5] bg-white p-5 shadow-2xl sm:max-h-[90vh] sm:p-8"
      >
        <header className="flex items-start justify-between gap-4">
          <div>
            <p className="form-eyebrow">{t('hirings.agreementTitle', 'Hiring agreement')}</p>
            <h2 id={titleId} className="m-0 text-xl font-bold tracking-tight text-[#18372e] sm:text-2xl">
              {hiring.title || t('hirings.agreementTitle', 'Hiring agreement')}
            </h2>
          </div>
          <button
            type="button"
            aria-label={t('hirings.closeDetails', 'Close hiring details')}
            className="profile-secondary-button !w-10 !min-w-10 !px-0"
            onClick={onClose}
          >
            <X size={18} />
          </button>
        </header>

        <div className="mt-5 flex flex-wrap items-center gap-3">
          <HiringStatusBadge status={hiring.status} />
          <p className="m-0 text-sm font-semibold text-[#176345]">
            {formatCompensation(hiring.compensationAmount, hiring.compensationType)}
          </p>
        </div>

        <section className="mt-6 rounded-xl border border-[#e5ece7] p-4 sm:p-5">
          <h3 className="m-0 text-sm font-bold text-[#244238]">
            {t('hirings.counterpartDetails', '{{role}} details').replace('{{role}}', counterpart.label)}
          </h3>
          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Detail label={t('applications.name', 'Name')}>{counterpart.name}</Detail>
            {counterpart.occupation && (
            <Detail label={role === 'employer'
              ? t('hirings.occupation', 'Occupation')
              : t('hirings.businessCategory', 'Business category')}>
                {counterpart.occupation}
              </Detail>
            )}
            {counterpart.experience !== undefined && (
            <Detail label={t('hirings.experience', 'Experience')}>
              {counterpart.experience} {t('common.years', 'years')}
            </Detail>
            )}
          {counterpart.location && <Detail label={t('hirings.location', 'Location')}>{counterpart.location}</Detail>}
          {counterpart.skills?.length > 0 && (
            <Detail label={t('hirings.skills', 'Skills')}>{counterpart.skills.join(', ')}</Detail>
            )}
          </dl>
        </section>

        <section className="mt-4 rounded-xl border border-[#e5ece7] p-4 sm:p-5">
          <h3 className="m-0 text-sm font-bold text-[#244238]">{t('hirings.agreementDetails', 'Agreement details')}</h3>
          <dl className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Detail label={t('jobs.compensation', 'Compensation')}>
              {formatCompensation(hiring.compensationAmount, hiring.compensationType)}
            </Detail>
            <Detail label={t('hirings.workDuration', 'Work duration')}>{hiring.workDuration || t('hirings.notSpecified', 'Not specified')}</Detail>
            <Detail label={t('hirings.workingHours', 'Working hours')}>{hiring.workingHours || t('hirings.notSpecified', 'Not specified')}</Detail>
            <Detail label={t('hirings.weeklyOff', 'Weekly off')}>{hiring.weeklyOff || t('hirings.notSpecified', 'Not specified')}</Detail>
            <Detail label={t('hirings.startDate', 'Start date')}>{formatDate(hiring.startDate, t)}</Detail>
            <Detail label={t('hirings.endDate', 'End date')}>{formatDate(hiring.endDate, t)}</Detail>
            <div className="sm:col-span-2">
              <Detail label={t('hirings.agreedTerms', 'Agreed terms')}>{hiring.terms || t('hirings.noAdditionalTerms', 'No additional terms')}</Detail>
            </div>
            {hiring.agreementFinalized && (
              <div className="sm:col-span-2">
                <Detail label={t('hirings.finalAgreement', 'Final agreement')}>
                  {t('hirings.finalized', 'Finalized')} · {formatCompensation(
                    hiring.finalAgreedAmount,
                    hiring.finalCompensationType,
                  )}
                </Detail>
              </div>
            )}
            <Detail label={t('hirings.created', 'Created')}>{formatDate(hiring.createdAt, t, true)}</Detail>
            <Detail label={t('hirings.lastUpdated', 'Last updated')}>{formatDate(hiring.updatedAt, t, true)}</Detail>
          </dl>
        </section>

        <EmployerWorkVerification
          hiring={hiring}
          role={role}
          token={token}
          onUpdated={onUpdated}
        />

        {hiring.agreementFinalized && (
          <HiringPaymentSection
            key={hiring._id ?? hiring.id}
            hiring={hiring}
            role={role}
            token={token}
          />
        )}

        <HiringNegotiation
          hiring={hiring}
          role={role}
          token={token}
          onUpdated={onUpdated}
        />

        {canChat && (
          <div className="mt-4">
            {chatError && <p className="mb-3 text-sm text-[#9b3434]" role="alert">{chatError}</p>}
            <button
              type="button"
              className="submit-button"
              onClick={openChat}
              disabled={isOpeningChat}
            >
              <MessageCircle size={16} aria-hidden="true" />
              {isOpeningChat
                ? t('hirings.openingChat', 'Opening chat…')
                : t('hirings.chat', 'Open private chat')}
            </button>
          </div>
        )}

        <div className="mt-6 flex justify-end">
          <button className="profile-secondary-button" type="button" onClick={onClose}>
            {t('common.close', 'Close')}
          </button>
        </div>
      </section>
    </div>
  );
}

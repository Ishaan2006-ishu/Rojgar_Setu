import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getApiErrorMessage } from '../api/auth.js';
import { getWorker } from '../api/discovery.js';
import { useAuth } from '../auth/useAuth.js';
import WorkerCard from '../components/WorkerCard.jsx';
import { useLanguage } from '../i18n/useLanguage.js';
import { jobsApi } from '../services/jobs.js';
import { invitationsApi } from '../services/invitations.js';

const weekdayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function WorkerDetail() {
  const { id } = useParams();
  const { token, user } = useAuth();
  const { t } = useLanguage();
  const hasEmployerCapability = user?.capabilities?.includes('employer') ?? false;
  const [worker, setWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [workerReloadKey, setWorkerReloadKey] = useState(0);
  const [requirements, setRequirements] = useState([]);
  const [requirementsStatus, setRequirementsStatus] = useState(hasEmployerCapability ? 'loading' : 'idle');
  const [requirementsReloadKey, setRequirementsReloadKey] = useState(0);
  const [selectedRequirementId, setSelectedRequirementId] = useState('');
  const [invitationMessage, setInvitationMessage] = useState('');
  const [invitationState, setInvitationState] = useState('idle');
  const [invitationError, setInvitationError] = useState('');
  const invitationInProgressRef = useRef(false);

  useEffect(() => {
    if (!hasEmployerCapability) return undefined;
    let active = true;
    jobsApi.listMine(token, { page: 1, limit: 50 })
      .then((response) => {
        if (!active) return;
        if (!Array.isArray(response?.data)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        setRequirements(response.data.filter((requirement) => requirement.status === 'open'));
        setRequirementsStatus('ready');
      })
      .catch((requestError) => {
        if (!active) return;
        setInvitationError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
          ? requestError.message
          : getApiErrorMessage(requestError));
        setRequirementsStatus('error');
      });
    return () => { active = false; };
  }, [hasEmployerCapability, requirementsReloadKey, t, token]);

  useEffect(() => {
    let active = true;
    async function fetchWorker() {
      setLoading(true);
      setError('');
      try {
        const data = await getWorker(token, id);
        if (!data?.worker || typeof data.worker !== 'object' || Array.isArray(data.worker)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        if (active) setWorker(data.worker);
      } catch (requestError) {
        if (active) {
          setError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
            ? requestError.message
            : getApiErrorMessage(requestError));
        }
      } finally {
        if (active) setLoading(false);
      }
    }
    if (id) fetchWorker();
    return () => { active = false; };
  }, [id, t, token, workerReloadKey]);

  async function sendInvitation(event) {
    event.preventDefault();
    if (
      invitationInProgressRef.current
      || !selectedRequirementId
      || invitationState === 'sending'
    ) return;
    invitationInProgressRef.current = true;
    setInvitationState('sending');
    setInvitationError('');
    try {
      const message = invitationMessage.trim();
      await invitationsApi.send(token, selectedRequirementId, {
        workerProfileId: id,
        ...(message && { message }),
      });
      setInvitationState('sent');
      setInvitationMessage('');
    } catch (requestError) {
      setInvitationError(getApiErrorMessage(requestError));
      setInvitationState('error');
    } finally {
      invitationInProgressRef.current = false;
    }
  }

  if (loading) {
    return <main className="dashboard-page worker-detail-page" role="status">{t('discovery.workerLoading', 'Loading worker…')}</main>;
  }
  if (error) {
    return (
      <main className="dashboard-page worker-detail-page">
        <Link to="/discovery" className="profile-back-link">
          <ArrowLeft size={16} /> {t('discovery.backToDiscovery', 'Back to discovery')}
        </Link>
        <p className="form-alert" role="alert">{error}</p>
        <button
          className="profile-secondary-button"
          type="button"
          onClick={() => {
            setLoading(true);
            setWorkerReloadKey((key) => key + 1);
          }}
        >
          {t('common.retry', 'Try again')}
        </button>
      </main>
    );
  }
  if (!worker) {
    return (
      <main className="dashboard-page worker-detail-page">
        <Link to="/discovery" className="profile-back-link">
          <ArrowLeft size={16} /> {t('discovery.backToDiscovery', 'Back to discovery')}
        </Link>
        <p>{t('discovery.workerNotFound', 'Worker not found.')}</p>
      </main>
    );
  }

  return (
    <main className="dashboard-page worker-detail-page">
      <Link to="/discovery" className="profile-back-link">
        <ArrowLeft size={16} /> {t('discovery.backToDiscovery', 'Back to discovery')}
      </Link>
      <h1>
        {t('discovery.workerDetails', '{{occupation}} details')
          .replace('{{occupation}}', worker.occupation || t('roles.worker', 'Worker'))}
      </h1>
      <WorkerCard worker={worker} />
      {hasEmployerCapability && (
        <section className="detail-section" aria-labelledby="invite-worker-title">
          <h2 id="invite-worker-title">{t('invitations.inviteWorker', 'Invite worker')}</h2>
          {requirementsStatus === 'loading' && (
            <p role="status">{t('invitations.loadingRequirements', 'Loading your open jobs…')}</p>
          )}
          {requirementsStatus === 'error' && (
            <div className="form-alert" role="alert">
              <span>{invitationError}</span>
              <button
                className="profile-secondary-button"
                type="button"
                onClick={() => {
                  setRequirementsStatus('loading');
                  setInvitationError('');
                  setRequirementsReloadKey((key) => key + 1);
                }}
              >
                {t('common.retry', 'Try again')}
              </button>
            </div>
          )}
          {requirementsStatus === 'ready' && requirements.length === 0 && (
            <p>
              {t('invitations.noOpenRequirements', 'Post an open job before inviting this worker.')}
              {' '}
              <Link to="/jobs/new">{t('navigation.postJob', 'Post a job')}</Link>
            </p>
          )}
          {requirementsStatus === 'ready' && requirements.length > 0 && (
            <form className="profile-form" onSubmit={sendInvitation}>
              <label className="profile-field" htmlFor="invitation-requirement">
                <span>{t('invitations.selectRequirement', 'Job requirement')}</span>
                <select
                  id="invitation-requirement"
                  required
                  value={selectedRequirementId}
                  onChange={(event) => {
                    setSelectedRequirementId(event.target.value);
                    setInvitationState('idle');
                    setInvitationError('');
                  }}
                  disabled={invitationState === 'sending'}
                >
                  <option value="">{t('invitations.chooseRequirement', 'Choose a job requirement')}</option>
                  {requirements.map((requirement) => (
                    <option key={requirement._id ?? requirement.id} value={requirement._id ?? requirement.id}>
                      {requirement.title}
                    </option>
                  ))}
                </select>
              </label>
              <label className="profile-field" htmlFor="invitation-message">
                <span>{t('invitations.invitationMessage', 'Invitation message (optional)')}</span>
                <textarea
                  id="invitation-message"
                  maxLength={500}
                  value={invitationMessage}
                  onChange={(event) => setInvitationMessage(event.target.value)}
                  placeholder={t('invitations.invitationMessagePlaceholder', 'Add a short message for the worker')}
                  disabled={invitationState === 'sending'}
                  rows={3}
                />
              </label>
              {invitationError && <p className="form-alert" role="alert">{invitationError}</p>}
              {invitationState === 'sent' && (
                <p className="form-alert success" role="status">{t('invitations.invitationSent', 'Invitation sent successfully.')}</p>
              )}
              <button className="submit-button" type="submit" disabled={!selectedRequirementId || invitationState === 'sending' || invitationState === 'sent'}>
                {invitationState === 'sending'
                  ? t('invitations.sendingInvitation', 'Sending invitation…')
                  : t('invitations.sendInvitation', 'Send invitation')}
              </button>
            </form>
          )}
        </section>
      )}
      <section className="detail-section">
        <h3>{t('profile.availability', 'Availability')}</h3>
        {worker.availability && worker.availability.length ? (
          <ul>
            {worker.availability.map((slot) => (
              <li key={`${slot.dayOfWeek}-${slot.start}-${slot.end}`}>
                {t(`days.${weekdayKeys[slot.dayOfWeek]}`, weekdays[slot.dayOfWeek])}: {slot.start} – {slot.end}
              </li>
            ))}
          </ul>
        ) : (
          <p>{t('discovery.noAvailability', 'No availability set.')}</p>
        )}
        <h3>{t('profile.bio', 'Bio')}</h3>
        <p>{worker.bio || t('discovery.noBio', 'No bio provided.')}</p>
      </section>
    </main>
  );
}

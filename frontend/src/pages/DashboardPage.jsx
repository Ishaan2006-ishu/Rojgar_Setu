import { useEffect, useState } from 'react';
import {
  ArrowRight,
  BriefcaseBusiness,
  LogOut,
  MessageCircle,
  Search,
  UserRound,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';
import {
  RecommendedJobCard,
  RecommendationSection,
} from '../components/recommendations/RecommendationComponents.jsx';
import { useLanguage } from '../i18n/useLanguage.js';
import { getMatchedJobs } from '../services/matching.js';

function RecommendedJobsDashboardSection({ token }) {
  const { t } = useLanguage();
  const [jobs, setJobs] = useState([]);
  const [status, setStatus] = useState('loading');
  const [error, setError] = useState('');
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let active = true;
    getMatchedJobs(token, { page: 1, limit: 3 })
      .then((response) => {
        if (!Array.isArray(response?.data)) {
          throw new Error(t('states.incompleteList', 'The list response was incomplete. Please try again.'));
        }
        if (!active) return;
        const sortedJobs = [...response.data].sort((left, right) =>
          Number(right.match?.score ?? 0) - Number(left.match?.score ?? 0));
        setJobs(sortedJobs);
        setError('');
        setStatus('ready');
      })
      .catch((requestError) => {
        if (!active) return;
        setJobs([]);
        setError(requestError.message === t('states.incompleteList', 'The list response was incomplete. Please try again.')
          ? requestError.message
          : getApiErrorMessage(requestError));
        setStatus('error');
      });
    return () => { active = false; };
  }, [reloadKey, t, token]);

  useEffect(() => {
    const refreshOnFocus = () => {
      setStatus('loading');
      setReloadKey((key) => key + 1);
    };
    window.addEventListener('focus', refreshOnFocus);
    return () => window.removeEventListener('focus', refreshOnFocus);
  }, []);

  return (
    <RecommendationSection
      title={t('matching.recommendations', 'Recommended jobs')}
      description={t('matching.dashboardRecommendationsDescription', 'A few opportunities picked for your profile.')}
      status={status}
      loadingText={t('matching.loadingRecommendations', 'Loading recommendations…')}
      error={error}
      emptyText={t('matching.noRecommendations', 'No job recommendations yet. Complete your worker profile and check back.')}
      onRetry={() => {
        setStatus('loading');
        setReloadKey((key) => key + 1);
      }}
    >
      {status === 'ready' && jobs.length > 0 && (
        <>
          <div className="job-list-grid recommendation-grid">
            {jobs.map((job) => (
              <RecommendedJobCard key={job._id ?? job.id} job={job} />
            ))}
          </div>
          <Link className="profile-secondary-button mt-5" to="/jobs/recommended">
            {t('matching.viewAllRecommendations', 'View all recommendations')}
          </Link>
        </>
      )}
    </RecommendationSection>
  );
}

export function DashboardPage() {
  const { t } = useLanguage();
  const { logout, token, user } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState('');
  const [isLoggingOut, setIsLoggingOut] = useState(false);

  async function handleLogout() {
    setError('');
    setIsLoggingOut(true);
    try {
      await logout();
      navigate('/login', { replace: true });
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setIsLoggingOut(false);
    }
  }

  return (
    <main className="dashboard-page">
      <header className="dashboard-header">
        <Link className="brand dashboard-brand" to="/dashboard">
          <span className="brand-mark">
            <BriefcaseBusiness size={20} strokeWidth={2.2} />
          </span>
          <span className="brand-name">Rojgar Setu</span>
        </Link>
        <div className="dashboard-actions">
          <span className="dashboard-user">{user.email}</span>
          <button
            className="logout-button"
            disabled={isLoggingOut}
            onClick={handleLogout}
            type="button"
          >
            <LogOut size={16} />
            {isLoggingOut ? t('auth.signingOut', 'Signing out…') : t('navigation.signOut', 'Sign out')}
          </button>
        </div>
      </header>
      <section className="dashboard-content">
        <p className="form-eyebrow">{t('dashboard.yourAccount', 'Your account')}</p>
        <h1>{t('dashboard.welcome', 'Welcome, {{name}}').replace('{{name}}', user.name)}</h1>
        <p className="dashboard-description">
          {t('dashboard.description', 'You’re signed in and ready to connect with your local community.')}
        </p>
        <ul aria-label={t('dashboard.capabilities', 'Your account capabilities')} className="capability-list">
          {user.capabilities.map((capability) => (
            <li key={capability}>{t(`roles.${capability}`, capability)}</li>
          ))}
        </ul>
        {error && (
          <div className="form-alert" role="alert">
            <span>{error}</span>
          </div>
        )}
        {user.capabilities.includes('worker') && <RecommendedJobsDashboardSection token={token} />}
        <div className="profile-entry-grid">
          <Link className="dashboard-card profile-entry-card" to="/chats">
            <span className="dashboard-card-icon"><MessageCircle size={21} /></span>
            <div>
              <h2>{t('dashboard.privateMessages', 'Private messages')}</h2>
              <p>{t('dashboard.continueConversations', 'Continue conversations with employers and workers.')}</p>
            </div>
            <ArrowRight aria-hidden="true" size={18} />
          </Link>
          <Link className="dashboard-card profile-entry-card" to="/jobs">
            <span className="dashboard-card-icon"><Search size={21} /></span>
            <div>
              <h2>{t('dashboard.browseJobs', 'Browse jobs')}</h2>
              <p>{t('dashboard.exploreOpportunities', 'Explore open work opportunities near you.')}</p>
            </div>
            <ArrowRight aria-hidden="true" size={18} />
          </Link>
          {user.capabilities.includes('worker') && (
            <>
              <Link className="dashboard-card profile-entry-card" to="/jobs/discover">
                <span className="dashboard-card-icon"><Search size={21} /></span>
                <div>
                  <h2>{t('jobs.discoverJobs', 'Discover jobs')}</h2>
                  <p>{t('jobs.discoverJobsDescription', 'Search open requirements by occupation, location, or keywords.')}</p>
                </div>
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <Link className="dashboard-card profile-entry-card" to="/jobs/recommended">
                <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
                <div>
                  <h2>{t('matching.recommendations', 'Recommended jobs')}</h2>
                  <p>{t('matching.recommendationsDescription', 'Open jobs ranked by how well they match your profile.')}</p>
                </div>
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
            </>
          )}
          {user.capabilities.includes('worker') && (
            <Link className="dashboard-card profile-entry-card" to="/applications">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>{t('dashboard.myApplications', 'My applications')}</h2>
                <p>{t('dashboard.trackApplications', 'Track submitted applications and their status.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('worker') && (
            <Link className="dashboard-card profile-entry-card" to="/invitations">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>{t('dashboard.myInvitations', 'My invitations')}</h2>
                <p>{t('dashboard.reviewInvitations', 'Review and respond to employer invitations.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/jobs/new">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>{t('dashboard.postAJob', 'Post a job')}</h2>
                <p>{t('dashboard.shareRequirement', 'Share a work requirement with local workers.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/employer/jobs">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>{t('dashboard.myPostedJobs', 'My posted jobs')}</h2>
                <p>{t('dashboard.manageRequirements', 'Edit or close requirements you have posted.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/employer/jobs">
              <span className="dashboard-card-icon"><UserRound size={21} /></span>
              <div>
                <h2>{t('matching.matchedWorkers', 'Recommended workers')}</h2>
                <p>{t('matching.dashboardWorkersDescription', 'See workers matched to each of your open job postings.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/employer/applications">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>{t('dashboard.receivedApplications', 'Received applications')}</h2>
                <p>{t('dashboard.reviewApplicants', 'Review applicants for your posted jobs.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/employer/invitations">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>{t('dashboard.sentInvitations', 'Sent invitations')}</h2>
                <p>{t('dashboard.trackInvitations', 'Track responses to the workers you invited.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('worker') && (
            <Link className="dashboard-card profile-entry-card" to="/profiles/worker">
              <span className="dashboard-card-icon"><UserRound size={21} /></span>
              <div>
                <h2>{t('dashboard.workerProfile', 'Worker profile')}</h2>
                <p>{t('dashboard.showcaseSkills', 'Showcase your skills, location, and availability.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/profiles/employer">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>{t('dashboard.employerProfile', 'Employer profile')}</h2>
                <p>{t('dashboard.hiringNeeds', 'Tell local workers about your hiring needs.')}</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <>
              <Link className="dashboard-card profile-entry-card" to="/discovery">
                <span className="dashboard-card-icon"><UserRound size={21} /></span>
                <div>
                  <h2>{t('dashboard.findWorkers', 'Find workers')}</h2>
                  <p>{t('dashboard.searchProfiles', 'Search local worker profiles by skills and availability.')}</p>
                </div>
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <Link className="dashboard-card profile-entry-card" to="/employer/hirings">
                <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
                <div>
                  <h2>{t('dashboard.hiringAgreements', 'Hiring & Agreements')}</h2>
                  <p>{t('dashboard.manageAgreements', 'Manage hiring offers and active work agreements.')}</p>
                </div>
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
            </>
          )}
          {user.capabilities.includes('worker') && (
            <>
              <Link className="dashboard-card profile-entry-card" to="/hirings">
                <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
                <div>
                  <h2>{t('dashboard.myHiringOffers', 'My Hiring Offers & Agreements')}</h2>
                  <p>{t('dashboard.reviewOffers', 'Review offers and track your active agreements.')}</p>
                </div>
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
            </>
          )}
        </div>
      </section>
    </main>
  );
}

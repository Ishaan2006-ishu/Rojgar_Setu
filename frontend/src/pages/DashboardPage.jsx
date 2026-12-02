import { useState } from 'react';
import {
  ArrowRight,
  BriefcaseBusiness,
  LogOut,
  MessageSquareText,
  Search,
  UserRound,
} from 'lucide-react';
import { Link, useNavigate } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { useAuth } from '../auth/useAuth.js';

export function DashboardPage() {
  const { logout, user } = useAuth();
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
            {isLoggingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </div>
      </header>
      <section className="dashboard-content">
        <p className="form-eyebrow">Your account</p>
        <h1>Welcome, {user.name}</h1>
        <p className="dashboard-description">
          You’re signed in and ready to connect with your local community.
        </p>
        <ul aria-label="Your account capabilities" className="capability-list">
          {user.capabilities.map((capability) => (
            <li key={capability}>{capability}</li>
          ))}
        </ul>
        {error && (
          <div className="form-alert" role="alert">
            <span>{error}</span>
          </div>
        )}
        <div className="profile-entry-grid">
          <Link className="dashboard-card profile-entry-card" to="/chat">
            <span className="dashboard-card-icon"><MessageSquareText size={21} /></span>
            <div>
              <h2>Messages</h2>
              <p>Continue private conversations with employers and workers.</p>
            </div>
            <ArrowRight aria-hidden="true" size={18} />
          </Link>
          <Link className="dashboard-card profile-entry-card" to="/jobs">
            <span className="dashboard-card-icon"><Search size={21} /></span>
            <div>
              <h2>Browse jobs</h2>
              <p>Explore open work opportunities near you.</p>
            </div>
            <ArrowRight aria-hidden="true" size={18} />
          </Link>
          {user.capabilities.includes('worker') && (
            <Link className="dashboard-card profile-entry-card" to="/applications">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>My applications</h2>
                <p>Track submitted applications and their status.</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('worker') && (
            <Link className="dashboard-card profile-entry-card" to="/invitations">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>My invitations</h2>
                <p>Review and respond to employer invitations.</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/jobs/new">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>Post a job</h2>
                <p>Share a work requirement with local workers.</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/employer/jobs">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>My posted jobs</h2>
                <p>Edit or close requirements you have posted.</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/employer/applications">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>Received applications</h2>
                <p>Review applicants for your posted jobs.</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/employer/invitations">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>Sent invitations</h2>
                <p>Track responses to the workers you invited.</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('worker') && (
            <Link className="dashboard-card profile-entry-card" to="/profiles/worker">
              <span className="dashboard-card-icon"><UserRound size={21} /></span>
              <div>
                <h2>Worker profile</h2>
                <p>Showcase your skills, location, and availability.</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <Link className="dashboard-card profile-entry-card" to="/profiles/employer">
              <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
              <div>
                <h2>Employer profile</h2>
                <p>Tell local workers about your hiring needs.</p>
              </div>
              <ArrowRight aria-hidden="true" size={18} />
            </Link>
          )}
          {user.capabilities.includes('employer') && (
            <>
              <Link className="dashboard-card profile-entry-card" to="/discovery">
                <span className="dashboard-card-icon"><UserRound size={21} /></span>
                <div>
                  <h2>Find workers</h2>
                  <p>Search local worker profiles by skills and availability.</p>
                </div>
                <ArrowRight aria-hidden="true" size={18} />
              </Link>
              <Link className="dashboard-card profile-entry-card" to="/employer/hirings">
                <span className="dashboard-card-icon"><BriefcaseBusiness size={21} /></span>
                <div>
                  <h2>Hiring &amp; Agreements</h2>
                  <p>Manage hiring offers and active work agreements.</p>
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
                  <h2>My Hiring Offers &amp; Agreements</h2>
                  <p>Review offers and track your active agreements.</p>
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

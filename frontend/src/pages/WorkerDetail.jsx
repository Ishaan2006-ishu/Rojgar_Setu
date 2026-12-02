import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { getApiErrorMessage } from '../api/auth.js';
import { getWorker } from '../api/discovery.js';
import { useAuth } from '../auth/useAuth.js';
import WorkerCard from '../components/WorkerCard.jsx';
import { useLanguage } from '../i18n/useLanguage.js';

const weekdayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default function WorkerDetail() {
  const { id } = useParams();
  const { token } = useAuth();
  const { t } = useLanguage();
  const [worker, setWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    async function fetchWorker() {
      setLoading(true);
      setError('');
      try {
        const data = await getWorker(token, id);
        setWorker(data.worker);
      } catch (requestError) {
        setError(getApiErrorMessage(requestError));
      } finally {
        setLoading(false);
      }
    }
    if (id) fetchWorker();
  }, [id, token]);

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

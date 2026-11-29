import React, { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { Clock3, BriefcaseBusiness, UserRound, MapPin, ArrowLeft } from 'lucide-react';
import { getWorker } from '../api/discovery.js';
import { useAuth } from '../auth/useAuth.js';
import WorkerCard from '../components/WorkerCard.jsx';

export default function WorkerDetail() {
  const { id } = useParams();
  const { token } = useAuth();
  const [worker, setWorker] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const fetchWorker = async () => {
      setLoading(true);
      try {
        const data = await getWorker(token, id);
        setWorker(data.worker || data);
      } catch (e) {
        setError(e.message || 'Failed to load worker');
      } finally {
        setLoading(false);
      }
    };
    if (id) fetchWorker();
  }, [id, token]);

  if (loading) return <p>Loading worker…</p>;
  if (error) return <div className="error-alert">{error}</div>;
  if (!worker) return <p>Worker not found.</p>;

  const location = worker.location || {};
  const locationLabel = [location.area, location.city].filter(Boolean).join(' · ') || 'Location not set';

  return (
    <main className="dashboard-page worker-detail-page">
      <Link to="/discovery" className="back-link">
        <ArrowLeft size={16} /> Back to discovery
      </Link>
      <h1>{worker.occupation || 'Worker'} Details</h1>
      <WorkerCard worker={worker} />
      <section className="detail-section">
        <h3>Availability</h3>
        {worker.availability && worker.availability.length ? (
          <ul>
            {worker.availability.map((slot, idx) => (
              <li key={idx}>
                Day {slot.dayOfWeek}: {slot.start} – {slot.end}
              </li>
            ))}
          </ul>
        ) : (
          <p>No availability set.</p>
        )}
        <h3>Bio</h3>
        <p>{worker.bio || 'No bio provided.'}</p>
      </section>
    </main>
  );
}

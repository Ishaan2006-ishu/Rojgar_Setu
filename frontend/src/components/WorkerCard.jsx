import { Clock3, BriefcaseBusiness, MapPin } from 'lucide-react';

const weekdays = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export default function WorkerCard({ worker }) {
  const location = worker.location || {};
  const locationLabel = [location.area, location.city].filter(Boolean).join(' · ') || 'Location not set';
  const availability = [...new Set(
    (worker.availability || []).map((slot) => weekdays[slot.dayOfWeek]).filter(Boolean),
  )];

  return (
    <div className="worker-card">
      <h3>{worker.occupation || 'No occupation'}</h3>
      <p className="skills">{(worker.skills || []).join(', ')}</p>
      <p className="experience">
        <Clock3 size={14} /> {worker.experienceYears ?? 0} years
      </p>
      <p className="location">
        <MapPin size={14} /> {locationLabel}
      </p>
      <p className="worker-availability">
        <Clock3 size={14} /> {availability.length ? availability.join(', ') : 'Availability not set'}
      </p>
      <p className="compensation">
        <BriefcaseBusiness size={14} />
        {worker.expectedCompensation
          ? `${worker.expectedCompensation.currency || 'INR'} ${worker.expectedCompensation.min ?? 0}–${worker.expectedCompensation.max ?? 0} / ${worker.expectedCompensation.unit || 'day'}`
          : 'Compensation not set'}
      </p>
    </div>
  );
}

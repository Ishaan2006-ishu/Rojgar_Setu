import React from 'react';
import { Clock3, BriefcaseBusiness, UserRound, MapPin } from 'lucide-react';

export default function WorkerCard({ worker }) {
  // worker is already filtered to exclude private fields
  const location = worker.location || {};
  const locationLabel = [location.area, location.city].filter(Boolean).join(' · ') || 'Location not set';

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
      <p className="compensation">
        <BriefcaseBusiness size={14} />
        {worker.expectedCompensation
          ? `${worker.expectedCompensation.currency || 'INR'} ${worker.expectedCompensation.min ?? 0}–${worker.expectedCompensation.max ?? 0} / ${worker.expectedCompensation.unit || 'day'}`
          : 'Compensation not set'}
      </p>
    </div>
  );
}

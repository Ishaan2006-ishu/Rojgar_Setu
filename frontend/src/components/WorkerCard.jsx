import { Clock3, BriefcaseBusiness, MapPin } from 'lucide-react';
import { useLanguage } from '../i18n/useLanguage.js';

export default function WorkerCard({ worker }) {
  const { t } = useLanguage();
  const weekdays = [
    t('days.sunShort', 'Sun'),
    t('days.monShort', 'Mon'),
    t('days.tueShort', 'Tue'),
    t('days.wedShort', 'Wed'),
    t('days.thuShort', 'Thu'),
    t('days.friShort', 'Fri'),
    t('days.satShort', 'Sat'),
  ];
  const location = worker.location || {};
  const locationLabel = [location.area, location.city].filter(Boolean).join(' · ') || t('discovery.locationNotSet', 'Location not set');
  const availability = [...new Set(
    (worker.availability || []).map((slot) => weekdays[slot.dayOfWeek]).filter(Boolean),
  )];

  return (
    <div className="worker-card">
      <h3>{worker.occupation || t('discovery.noOccupation', 'No occupation')}</h3>
      <p className="skills">{(worker.skills || []).join(', ')}</p>
      <p className="experience">
      <Clock3 size={14} /> {worker.experienceYears ?? 0} {t('common.years', 'years')}
      </p>
      <p className="location">
        <MapPin size={14} /> {locationLabel}
      </p>
      <p className="worker-availability">
        <Clock3 size={14} /> {availability.length ? availability.join(', ') : t('discovery.availabilityNotSet', 'Availability not set')}
      </p>
      <p className="compensation">
        <BriefcaseBusiness size={14} />
        {worker.expectedCompensation
          ? `${worker.expectedCompensation.currency || 'INR'} ${worker.expectedCompensation.min ?? 0}–${worker.expectedCompensation.max ?? 0} / ${worker.expectedCompensation.unit || 'day'}`
          : t('discovery.compensationNotSet', 'Compensation not set')}
      </p>
    </div>
  );
}

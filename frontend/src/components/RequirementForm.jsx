import { useState } from 'react';
import { LoaderCircle, MapPin } from 'lucide-react';
import { getApiErrorMessage } from '../api/auth.js';
import { useLanguage } from '../i18n/useLanguage.js';

const pricingOptions = [
  ['fixed', 'jobs.fixed'],
  ['open_to_offers', 'jobs.openToOffers'],
  ['negotiable', 'jobs.negotiable'],
];

const workTypeOptions = [
  ['permanent', 'jobs.permanent'],
  ['part_time', 'jobs.partTime'],
  ['on_demand', 'jobs.onDemand'],
  ['short_term', 'jobs.shortTerm'],
];

const emptyForm = {
  title: '',
  description: '',
  occupation: '',
  requiredSkills: '',
  workType: 'permanent',
  area: '',
  city: '',
  address: '',
  longitude: '',
  latitude: '',
  startAt: '',
  durationHours: '',
  vacanciesTotal: '1',
  method: 'fixed',
  amount: '',
  currency: 'INR',
  unit: 'per_job',
};

function localDateTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

function formFromRequirement(requirement) {
  if (!requirement) return emptyForm;
  return {
    title: requirement.title ?? '',
    description: requirement.description ?? '',
    occupation: requirement.occupation ?? '',
    requiredSkills: (requirement.requiredSkills ?? []).join(', '),
    workType: requirement.workType ?? 'permanent',
    area: requirement.workLocation?.area ?? '',
    city: requirement.workLocation?.city ?? '',
    address: requirement.workLocation?.address ?? '',
    longitude: requirement.workLocation?.coordinates?.[0] ?? '',
    latitude: requirement.workLocation?.coordinates?.[1] ?? '',
    startAt: localDateTime(requirement.schedule?.startAt),
    durationHours: requirement.schedule?.durationHours ?? '',
    vacanciesTotal: String(requirement.vacanciesTotal ?? 1),
    method: requirement.pricing?.method ?? 'fixed',
    amount: requirement.pricing?.amount ?? '',
    currency: requirement.pricing?.currency ?? 'INR',
    unit: requirement.pricing?.unit ?? 'per_job',
  };
}

function validateForm(form) {
  if (form.title.trim().length < 3 || form.title.trim().length > 120) {
    return 'Job title must be between 3 and 120 characters.';
  }
  if (!form.occupation.trim() || form.occupation.trim().length > 80) {
    return 'Enter an occupation of no more than 80 characters.';
  }
  if (form.description.length > 2000) return 'Description must be 2000 characters or fewer.';
  if (!form.area.trim() || form.area.trim().length > 200) {
    return 'Enter a work area of no more than 200 characters.';
  }
  if (form.city.length > 200 || form.address.length > 200) {
    return 'City and address must be 200 characters or fewer.';
  }

  const hasLongitude = form.longitude !== '';
  const hasLatitude = form.latitude !== '';
  if (hasLongitude !== hasLatitude) return 'Enter both longitude and latitude, or leave both blank.';
  if (hasLongitude) {
    const longitude = Number(form.longitude);
    const latitude = Number(form.latitude);
    if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
      return 'Longitude must be between -180 and 180.';
    }
    if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
      return 'Latitude must be between -90 and 90.';
    }
  }

  const startAt = new Date(form.startAt);
  if (!form.startAt || Number.isNaN(startAt.getTime())) return 'Choose a valid work date and time.';
  if (startAt.getTime() < Date.now()) return 'Work date and time must be in the future.';

  const duration = Number(form.durationHours);
  if (!form.durationHours || !Number.isFinite(duration) || duration < 0.5 || duration > 720) {
    return 'Duration must be between 0.5 and 720 hours.';
  }
  const vacancies = Number(form.vacanciesTotal);
  if (!Number.isInteger(vacancies) || vacancies < 1 || vacancies > 1000) {
    return 'Vacancies must be a whole number between 1 and 1000.';
  }

  const skills = form.requiredSkills.split(',').map((skill) => skill.trim()).filter(Boolean);
  if (skills.length > 20 || skills.some((skill) => skill.length > 50)) {
    return 'Add up to 20 skills, with no skill longer than 50 characters.';
  }
  if (!/^[A-Za-z]{3}$/.test(form.currency.trim())) {
    return 'Currency must be a 3-letter ISO currency code.';
  }

  if (form.method === 'fixed') {
    const amount = Number(form.amount);
    if (!form.amount || !Number.isFinite(amount) || amount <= 0 || amount > 10000000) {
      return 'Fixed pricing requires an amount greater than 0 and no more than 10,000,000.';
    }
  } else if (form.amount !== '') {
    const amount = Number(form.amount);
    if (!Number.isFinite(amount) || amount < 0 || amount > 10000000) {
      return 'Compensation must be between 0 and 10,000,000.';
    }
  }
  return '';
}

const validationTranslationKeys = {
  'Job title must be between 3 and 120 characters.': 'validation.jobTitle',
  'Enter an occupation of no more than 80 characters.': 'validation.occupation',
  'Description must be 2000 characters or fewer.': 'validation.descriptionLength',
  'Enter a work area of no more than 200 characters.': 'validation.workArea',
  'City and address must be 200 characters or fewer.': 'validation.cityAddress',
  'Enter both longitude and latitude, or leave both blank.': 'validation.coordinates',
  'Longitude must be between -180 and 180.': 'validation.longitude',
  'Latitude must be between -90 and 90.': 'validation.latitude',
  'Choose a valid work date and time.': 'validation.workDate',
  'Work date and time must be in the future.': 'validation.workDateFuture',
  'Duration must be between 0.5 and 720 hours.': 'validation.duration',
  'Vacancies must be a whole number between 1 and 1000.': 'validation.vacancies',
  'Add up to 20 skills, with no skill longer than 50 characters.': 'validation.skills',
  'Currency must be a 3-letter ISO currency code.': 'validation.currency',
  'Fixed pricing requires an amount greater than 0 and no more than 10,000,000.': 'validation.fixedPricing',
  'Compensation must be between 0 and 10,000,000.': 'validation.compensationRange',
};

function backendErrorMessage(error) {
  const details = error.response?.data?.error?.details;
  if (Array.isArray(details) && details.length) {
    return `${getApiErrorMessage(error)} ${details.map(({ field, message }) => `${field}: ${message}`).join(' ')}`;
  }
  return getApiErrorMessage(error);
}

export function RequirementForm({ requirement, onSave, onCancel }) {
  const { t } = useLanguage();
  const [form, setForm] = useState(() => formFromRequirement(requirement));
  const [error, setError] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isLocating, setIsLocating] = useState(false);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function locateWork() {
    if (!navigator.geolocation) {
      setError(t('jobs.locateUnavailable', 'Location access is not available in this browser.'));
      return;
    }
    setError('');
    setIsLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setForm((current) => ({
          ...current,
          longitude: String(coords.longitude),
          latitude: String(coords.latitude),
        }));
        setIsLocating(false);
      },
      (locationError) => {
        setError(locationError.message || t('jobs.locateFailure', 'Could not determine your location. Enter coordinates manually.'));
        setIsLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const validationMessage = validateForm(form);
    if (validationMessage) {
      setError(t(validationTranslationKeys[validationMessage], validationMessage));
      return;
    }

    const skills = [...new Map(
      form.requiredSkills.split(',').map((skill) => skill.trim()).filter(Boolean)
        .map((skill) => [skill.toLowerCase(), skill]),
    ).values()];
    const pricing = {
      method: form.method,
      currency: form.currency.trim().toUpperCase() || 'INR',
      unit: form.unit,
    };
    if (form.amount !== '' && form.method !== 'open_to_offers') {
      pricing.amount = Number(form.amount);
    }

    const payload = {
      title: form.title.trim(),
      description: form.description.trim(),
      occupation: form.occupation.trim(),
      requiredSkills: skills,
      workType: form.workType,
      workLocation: {
        area: form.area.trim(),
        ...(form.city.trim() && { city: form.city.trim() }),
        ...(form.address.trim() && { address: form.address.trim() }),
        ...(form.longitude !== '' && {
          coordinates: [Number(form.longitude), Number(form.latitude)],
        }),
      },
      schedule: {
        startAt: new Date(form.startAt).toISOString(),
        durationHours: Number(form.durationHours),
      },
      vacanciesTotal: Number(form.vacanciesTotal),
      pricing,
    };

    setIsSaving(true);
    try {
      await onSave(payload);
    } catch (requestError) {
      setError(backendErrorMessage(requestError));
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form className="job-form" onSubmit={handleSubmit} noValidate>
      {error && <div className="form-alert" role="alert">{error}</div>}
      <div className="job-field-grid">
        <label className="profile-field job-field-wide" htmlFor="job-title">
          <span>{t('jobs.jobTitle', 'Job title')}</span>
          <input id="job-title" name="title" value={form.title} onChange={handleChange} maxLength="120" required />
        </label>
        <label className="profile-field" htmlFor="job-occupation">
          <span>{t('jobs.occupation', 'Occupation')}</span>
          <input id="job-occupation" name="occupation" value={form.occupation} onChange={handleChange} maxLength="80" required placeholder={t('discovery.occupationPlaceholder', 'e.g. Electrician')} />
        </label>
        <label className="profile-field" htmlFor="job-skills">
          <span>{t('jobs.requiredSkills', 'Required skills')} <small>({t('jobs.commaSeparated', 'comma-separated')})</small></span>
          <input id="job-skills" name="requiredSkills" value={form.requiredSkills} onChange={handleChange} placeholder={t('jobs.skillsPlaceholder', 'e.g. Wiring, safety')} />
        </label>
        <label className="profile-field" htmlFor="job-work-type">
          <span>{t('jobs.workType', 'Work type')}</span>
          <select id="job-work-type" name="workType" value={form.workType} onChange={handleChange} required>
            {workTypeOptions.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
          </select>
        </label>
        <label className="profile-field job-field-wide" htmlFor="job-description">
          <span>{t('jobs.description', 'Description')}</span>
          <textarea id="job-description" name="description" rows="4" maxLength="2000" value={form.description} onChange={handleChange} />
        </label>
      </div>

      <fieldset className="profile-section">
        <legend>{t('jobs.workLocation', 'Work location')}</legend>
        <div className="job-field-grid">
          <label className="profile-field" htmlFor="job-area">
            <span>{t('jobs.area', 'Area')}</span>
            <input id="job-area" name="area" value={form.area} onChange={handleChange} maxLength="200" required />
          </label>
          <label className="profile-field" htmlFor="job-city">
            <span>{t('jobs.city', 'City')} <small>({t('common.optional', 'optional')})</small></span>
            <input id="job-city" name="city" value={form.city} onChange={handleChange} maxLength="200" />
          </label>
          <label className="profile-field job-field-wide" htmlFor="job-address">
            <span>{t('jobs.address', 'Address')} <small>({t('common.optional', 'optional')})</small></span>
            <input id="job-address" name="address" value={form.address} onChange={handleChange} maxLength="200" />
          </label>
          <label className="profile-field" htmlFor="job-longitude">
            <span>{t('profile.longitude', 'Longitude')} <small>({t('common.optional', 'optional')})</small></span>
            <input id="job-longitude" name="longitude" type="number" step="any" min="-180" max="180" value={form.longitude} onChange={handleChange} />
          </label>
          <label className="profile-field" htmlFor="job-latitude">
            <span>{t('profile.latitude', 'Latitude')} <small>({t('common.optional', 'optional')})</small></span>
            <input id="job-latitude" name="latitude" type="number" step="any" min="-90" max="90" value={form.latitude} onChange={handleChange} />
          </label>
        </div>
        <button className="profile-secondary-button" type="button" onClick={locateWork} disabled={isLocating}>
          {isLocating ? <LoaderCircle className="job-spinner" size={16} /> : <MapPin size={16} />}
          {isLocating ? t('profile.findingLocation', 'Finding location…') : t('jobs.useMyLocation', 'Use my location')}
        </button>
      </fieldset>

      <fieldset className="profile-section">
        <legend>{t('jobs.scheduleAndVacancies', 'Schedule and vacancies')}</legend>
        <div className="job-field-grid">
          <label className="profile-field" htmlFor="job-start">
            <span>{t('jobs.workDateTime', 'Work date and time')}</span>
            <input id="job-start" name="startAt" type="datetime-local" value={form.startAt} onChange={handleChange} required />
          </label>
          <label className="profile-field" htmlFor="job-duration">
            <span>{t('jobs.durationHours', 'Duration (hours)')}</span>
            <input id="job-duration" name="durationHours" type="number" step="0.5" min="0.5" max="720" value={form.durationHours} onChange={handleChange} required />
          </label>
          <label className="profile-field" htmlFor="job-vacancies">
            <span>{t('jobs.totalVacancies', 'Total vacancies')}</span>
            <input id="job-vacancies" name="vacanciesTotal" type="number" step="1" min="1" max="1000" value={form.vacanciesTotal} onChange={handleChange} required />
          </label>
        </div>
      </fieldset>

      <fieldset className="profile-section">
        <legend>{t('jobs.compensation', 'Compensation')}</legend>
        <div className="job-field-grid">
          <label className="profile-field" htmlFor="job-pricing-method">
            <span>{t('jobs.pricingType', 'Pricing type')}</span>
            <select id="job-pricing-method" name="method" value={form.method} onChange={handleChange}>
              {pricingOptions.map(([value, key]) => <option key={value} value={value}>{t(key)}</option>)}
            </select>
          </label>
          {form.method !== 'open_to_offers' && (
            <label className="profile-field" htmlFor="job-amount">
              <span>{t('jobs.compensationAmount', 'Compensation amount')} {form.method === 'fixed' ? '' : <small>({t('common.optional', 'optional')})</small>}</span>
              <input id="job-amount" name="amount" type="number" step="any" min={form.method === 'fixed' ? '0.01' : '0'} max="10000000" value={form.amount} onChange={handleChange} required={form.method === 'fixed'} />
            </label>
          )}
          <label className="profile-field" htmlFor="job-currency">
            <span>{t('profile.currency', 'Currency')}</span>
            <input id="job-currency" name="currency" value={form.currency} onChange={handleChange} maxLength="3" />
          </label>
          <label className="profile-field" htmlFor="job-unit">
            <span>{t('profile.rateUnit', 'Rate unit')}</span>
            <select id="job-unit" name="unit" value={form.unit} onChange={handleChange}>
              <option value="per_job">{t('profile.perJob', 'Per job')}</option>
              <option value="per_hour">{t('profile.perHour', 'Per hour')}</option>
              <option value="per_day">{t('profile.perDay', 'Per day')}</option>
              <option value="per_month">{t('profile.perMonth', 'Per month')}</option>
            </select>
          </label>
        </div>
      </fieldset>

      <div className="profile-form-actions">
        {onCancel && <button className="profile-secondary-button" type="button" onClick={onCancel}>{t('common.cancel', 'Cancel')}</button>}
        <button className="submit-button" type="submit" disabled={isSaving}>
          {isSaving && <LoaderCircle className="job-spinner" size={17} />}
          {isSaving
            ? t('jobs.saving', 'Saving…')
            : requirement ? t('jobs.saveChanges', 'Save changes') : t('jobs.post', 'Post job')}
        </button>
      </div>
    </form>
  );
}

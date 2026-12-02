import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  BriefcaseBusiness,
  CheckCircle2,
  Clock3,
  MapPin,
  Plus,
  Save,
  UserRound,
  X,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { getApiErrorMessage } from '../api/auth.js';
import { employerProfileApi, workerProfileApi } from '../api/profiles.js';
import { useAuth } from '../auth/useAuth.js';
import { useLanguage } from '../i18n/useLanguage.js';

const emptyWorker = {
  occupation: '',
  skills: '',
  experienceYears: '0',
  compensationMin: '0',
  compensationMax: '0',
  currency: 'INR',
  compensationUnit: 'day',
  longitude: '',
  latitude: '',
  area: '',
  city: '',
  preferredRadiusKm: '10',
  availability: [],
  bio: '',
  profileStatus: 'active',
};

const emptyEmployer = {
  employerType: 'individual',
  displayName: '',
  businessCategory: '',
  description: '',
  longitude: '',
  latitude: '',
  area: '',
  city: '',
  status: 'active',
};

const weekdays = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const weekdayKeys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

function weekdayLabel(t, index) {
  return t(`days.${weekdayKeys[index]}`, weekdays[index]);
}

function workerFormFromProfile(profile) {
  return {
    ...emptyWorker,
    occupation: profile?.occupation ?? '',
    skills: (profile?.skills ?? []).join(', '),
    experienceYears: String(profile?.experienceYears ?? 0),
    compensationMin: String(profile?.expectedCompensation?.min ?? 0),
    compensationMax: String(profile?.expectedCompensation?.max ?? 0),
    currency: profile?.expectedCompensation?.currency ?? 'INR',
    compensationUnit: profile?.expectedCompensation?.unit ?? 'day',
    longitude: String(profile?.location?.coordinates?.[0] ?? ''),
    latitude: String(profile?.location?.coordinates?.[1] ?? ''),
    area: profile?.location?.area ?? '',
    city: profile?.location?.city ?? '',
    preferredRadiusKm: String(profile?.preferredRadiusKm ?? 10),
    availability: profile?.availability ?? [],
    bio: profile?.bio ?? '',
    profileStatus: profile?.profileStatus ?? 'active',
  };
}

function employerFormFromProfile(profile) {
  return {
    ...emptyEmployer,
    employerType: profile?.employerType ?? 'individual',
    displayName: profile?.displayName ?? '',
    businessCategory: profile?.businessCategory ?? '',
    description: profile?.description ?? '',
    longitude: profile?.location?.coordinates?.[0] ?? '',
    latitude: profile?.location?.coordinates?.[1] ?? '',
    area: profile?.location?.area ?? '',
    city: profile?.location?.city ?? '',
    status: profile?.status ?? 'active',
  };
}

function coordinateError(form, optional) {
  const longitude = form.longitude === '' ? null : Number(form.longitude);
  const latitude = form.latitude === '' ? null : Number(form.latitude);
  if (optional && longitude === null && latitude === null) return '';
  if (longitude === null || latitude === null) {
    return 'Enter both longitude and latitude.';
  }
  if (!Number.isFinite(longitude) || longitude < -180 || longitude > 180) {
    return 'Longitude must be between -180 and 180.';
  }
  if (!Number.isFinite(latitude) || latitude < -90 || latitude > 90) {
    return 'Latitude must be between -90 and 90.';
  }
  return '';
}

function workerPayload(form) {
  const location = {
    type: 'Point',
    coordinates: [Number(form.longitude), Number(form.latitude)],
  };
  if (form.area.trim()) location.area = form.area.trim();
  if (form.city.trim()) location.city = form.city.trim();
  return {
    occupation: form.occupation.trim(),
    skills: form.skills.split(',').map((skill) => skill.trim()).filter(Boolean),
    experienceYears: Number(form.experienceYears),
    expectedCompensation: {
      min: Number(form.compensationMin),
      max: Number(form.compensationMax),
      currency: form.currency.trim() || 'INR',
      unit: form.compensationUnit,
    },
    location,
    preferredRadiusKm: Number(form.preferredRadiusKm),
    availability: form.availability.map(({ dayOfWeek, start, end }) => ({
      dayOfWeek: Number(dayOfWeek),
      start,
      end,
    })),
    bio: form.bio,
    profileStatus: form.profileStatus,
  };
}

function employerPayload(form) {
  const payload = {
    employerType: form.employerType,
    displayName: form.displayName.trim(),
    description: form.description,
    status: form.status,
  };
  if (form.businessCategory.trim()) {
    payload.businessCategory = form.businessCategory.trim();
  }
  const location = { type: 'Point' };
  if (form.longitude !== '' && form.latitude !== '') {
    location.coordinates = [Number(form.longitude), Number(form.latitude)];
  }
  if (form.area.trim()) location.area = form.area.trim();
  if (form.city.trim()) location.city = form.city.trim();
  if (Object.keys(location).length > 1) payload.location = location;
  return payload;
}

function Field({ label, name, onChange, type = 'text', value, ...props }) {
  return (
    <label className="profile-field" htmlFor={name}>
      <span>{label}</span>
      <input
        id={name}
        name={name}
        onChange={onChange}
        type={type}
        value={value}
        {...props}
      />
    </label>
  );
}

function SelectField({ label, name, onChange, options, value }) {
  return (
    <label className="profile-field" htmlFor={name}>
      <span>{label}</span>
      <select id={name} name={name} onChange={onChange} value={value}>
        {options.map(([option, text]) => (
          <option key={option} value={option}>{text}</option>
        ))}
      </select>
    </label>
  );
}

function LocationFields({ form, onChange, onGeolocation, optional = false, locating }) {
  const { t } = useLanguage();
  return (
    <fieldset className="profile-section">
      <legend>{t('profile.location', 'Location')}</legend>
      <div className="profile-field-grid">
        <Field
          label={t('profile.longitude', 'Longitude')}
          name="longitude"
          onChange={onChange}
          type="number"
          value={form.longitude}
          min="-180"
          max="180"
          step="any"
          required={!optional}
        />
        <Field
          label={t('profile.latitude', 'Latitude')}
          name="latitude"
          onChange={onChange}
          type="number"
          value={form.latitude}
          min="-90"
          max="90"
          step="any"
          required={!optional}
        />
        <Field label={t('profile.areaOptional', 'Area (optional)')} name="area" onChange={onChange} value={form.area} />
        <Field label={t('profile.cityOptional', 'City (optional)')} name="city" onChange={onChange} value={form.city} />
      </div>
      <button
        className="profile-secondary-button"
        disabled={locating}
        onClick={onGeolocation}
        type="button"
      >
        <MapPin size={16} />
        {locating ? t('profile.findingLocation', 'Finding location…') : t('profile.useCurrentLocation', 'Use current location')}
      </button>
    </fieldset>
  );
}

function WorkerForm({ form, onChange, setForm, onGeolocation, locating }) {
  const { t } = useLanguage();
  const updateSchedule = (index, field, value) => {
    setForm((current) => ({
      ...current,
      availability: current.availability.map((slot, slotIndex) =>
        slotIndex === index ? { ...slot, [field]: value } : slot,
      ),
    }));
  };

  return (
    <>
      <div className="profile-field-grid">
        <Field label={t('jobs.occupation', 'Occupation')} name="occupation" onChange={onChange} value={form.occupation} required />
        <Field
          label={t('profile.skillsCommaSeparated', 'Skills (comma-separated)')}
          name="skills"
          onChange={onChange}
          value={form.skills}
          placeholder={t('profile.skillsPlaceholder', 'e.g. Carpentry, Painting')}
          required
        />
        <Field
          label={t('profile.yearsExperience', 'Years of experience')}
          name="experienceYears"
          onChange={onChange}
          type="number"
          value={form.experienceYears}
          min="0"
          step="any"
        />
        <Field
          label={t('profile.preferredRadius', 'Preferred radius (km)')}
          name="preferredRadiusKm"
          onChange={onChange}
          type="number"
          value={form.preferredRadiusKm}
          min="1"
          step="any"
        />
      </div>
      <fieldset className="profile-section">
        <legend>{t('profile.expectedCompensation', 'Expected compensation')}</legend>
        <div className="profile-field-grid profile-field-grid-3">
          <Field label={t('profile.minimum', 'Minimum')} name="compensationMin" onChange={onChange} type="number" value={form.compensationMin} min="0" step="any" />
          <Field label={t('profile.maximum', 'Maximum')} name="compensationMax" onChange={onChange} type="number" value={form.compensationMax} min="0" step="any" />
          <Field label={t('profile.currency', 'Currency')} name="currency" onChange={onChange} value={form.currency} required />
          <SelectField
            label={t('profile.rateUnit', 'Rate unit')}
            name="compensationUnit"
            onChange={onChange}
            value={form.compensationUnit}
            options={[
              ['hour', t('profile.perHour', 'Per hour')],
              ['day', t('profile.perDay', 'Per day')],
              ['month', t('profile.perMonth', 'Per month')],
              ['job', t('profile.perJob', 'Per job')],
            ]}
          />
        </div>
      </fieldset>
      <LocationFields form={form} onChange={onChange} onGeolocation={onGeolocation} locating={locating} />
      <fieldset className="profile-section">
        <legend>{t('profile.availability', 'Availability')}</legend>
        <div className="schedule-list">
          {form.availability.map((slot, index) => (
            <div className="schedule-row" key={`${index}-${slot.dayOfWeek}`}>
              <SelectField
                label={t('profile.day', 'Day')}
                name={`day-${index}`}
                onChange={(event) => updateSchedule(index, 'dayOfWeek', event.target.value)}
                value={String(slot.dayOfWeek)}
                options={weekdays.map((_, dayIndex) => [String(dayIndex), weekdayLabel(t, dayIndex)])}
              />
              <Field
                label={t('profile.from', 'From')}
                name={`start-${index}`}
                onChange={(event) => updateSchedule(index, 'start', event.target.value)}
                type="time"
                value={slot.start}
                required
              />
              <Field
                label={t('profile.to', 'To')}
                name={`end-${index}`}
                onChange={(event) => updateSchedule(index, 'end', event.target.value)}
                type="time"
                value={slot.end}
                required
              />
              <button
                aria-label={t('profile.removeAvailability', 'Remove {{day}} availability')
                  .replace('{{day}}', weekdayLabel(t, slot.dayOfWeek))}
                className="icon-button remove-slot"
                onClick={() =>
                  setForm((current) => ({
                    ...current,
                    availability: current.availability.filter((_, slotIndex) => slotIndex !== index),
                  }))
                }
                type="button"
              >
                <X size={17} />
              </button>
            </div>
          ))}
        </div>
        <button
          className="profile-secondary-button"
          onClick={() =>
            setForm((current) => ({
              ...current,
              availability: [...current.availability, { dayOfWeek: 1, start: '09:00', end: '17:00' }],
            }))
          }
          type="button"
        >
          <Plus size={16} /> {t('profile.addTimeSlot', 'Add time slot')}
        </button>
      </fieldset>
      <label className="profile-field" htmlFor="bio">
        <span>{t('profile.bio', 'Bio')} <small>({form.bio.length}/500)</small></span>
        <textarea id="bio" name="bio" onChange={onChange} value={form.bio} maxLength="500" rows="4" />
      </label>
      <SelectField
        label={t('profile.profileStatus', 'Profile status')}
        name="profileStatus"
        onChange={onChange}
        value={form.profileStatus}
        options={['draft', 'active', 'paused'].map((status) => [status, t(`profile.${status}`, status)])}
      />
    </>
  );
}

function EmployerForm({ form, onChange, onGeolocation, locating }) {
  const { t } = useLanguage();
  return (
    <>
      <div className="profile-field-grid">
        <SelectField
          label={t('profile.employerType', 'Employer type')}
          name="employerType"
          onChange={onChange}
          value={form.employerType}
          options={[
            ['individual', t('profile.individual', 'Individual')],
            ['business', t('profile.business', 'Business')],
          ]}
        />
        <Field label={t('profile.displayName', 'Display name')} name="displayName" onChange={onChange} value={form.displayName} required />
        <Field label={t('profile.businessCategoryOptional', 'Business category (optional)')} name="businessCategory" onChange={onChange} value={form.businessCategory} />
      </div>
      <label className="profile-field" htmlFor="description">
        <span>{t('profile.description', 'Description')} <small>({form.description.length}/500)</small></span>
        <textarea id="description" name="description" onChange={onChange} value={form.description} maxLength="500" rows="4" />
      </label>
      <LocationFields form={form} onChange={onChange} onGeolocation={onGeolocation} locating={locating} optional />
      <SelectField
        label={t('profile.employerStatus', 'Employer status')}
        name="status"
        onChange={onChange}
        value={form.status}
        options={['active', 'paused'].map((status) => [status, t(`profile.${status}`, status)])}
      />
    </>
  );
}

function ProfileView({ kind, profile, onEdit }) {
  const { t } = useLanguage();
  const isWorker = kind === 'worker';
  const location = profile?.location ?? {};
  const profileStatus = isWorker ? profile?.profileStatus : profile?.status;
  return (
    <article className="profile-card">
      <div className="profile-card-heading">
        <span className="profile-icon">{isWorker ? <UserRound size={23} /> : <BriefcaseBusiness size={23} />}</span>
        <div>
          <p className="form-eyebrow">{t(`profile.${profileStatus}`, profileStatus)}</p>
          <h2>{isWorker ? profile?.occupation : profile?.displayName}</h2>
        </div>
        <button className="profile-secondary-button edit-profile-button" onClick={onEdit} type="button">{t('profile.editProfile', 'Edit profile')}</button>
      </div>
      <div className="profile-details">
        {isWorker ? (
          <>
            <ProfileDetail label={t('profile.skills', 'Skills')} value={(profile?.skills ?? []).join(', ')} />
            <ProfileDetail label={t('profile.experience', 'Experience')} value={`${profile?.experienceYears ?? 0} ${t('common.years', 'years')}`} />
            <ProfileDetail
              label={t('profile.expectedCompensation', 'Expected compensation')}
              value={profile?.expectedCompensation
                ? `${profile.expectedCompensation.currency ?? 'INR'} ${profile.expectedCompensation.min ?? 0}–${profile.expectedCompensation.max ?? 0} / ${profile.expectedCompensation.unit === 'day' ? t('profile.day', 'day') : profile.expectedCompensation.unit ?? t('profile.day', 'day')}`
                : t('common.notSpecified', 'Not specified')}
            />
            <ProfileDetail label={t('profile.preferredRadiusLabel', 'Preferred radius')} value={`${profile?.preferredRadiusKm ?? 10} km`} />
            <ProfileDetail label={t('profile.bio', 'Bio')} value={profile?.bio || t('profile.noBio', 'No bio added')} />
            <ProfileDetail
              label={t('profile.availability', 'Availability')}
              value={profile?.availability?.length
                ? profile.availability.map((slot) => `${weekdayLabel(t, slot.dayOfWeek)} ${slot.start ?? ''}–${slot.end ?? ''}`).join(', ')
                : t('common.notSpecified', 'Not specified')}
            />
          </>
        ) : (
          <>
            <ProfileDetail label={t('profile.employerType', 'Employer type')} value={t(`profile.${profile?.employerType}`, profile?.employerType)} />
            <ProfileDetail label={t('profile.employerCategory', 'Business category')} value={profile?.businessCategory || t('common.notSpecified', 'Not specified')} />
            <ProfileDetail label={t('profile.description', 'Description')} value={profile?.description || t('profile.noDescription', 'No description added')} />
          </>
        )}
        <ProfileDetail
          label={t('profile.location', 'Location')}
          value={[
            location?.area,
            location?.city,
            location?.coordinates?.join(', '),
          ].filter(Boolean).join(' · ') || t('common.notSpecified', 'Not specified')}
        />
      </div>
    </article>
  );
}

function ProfileDetail({ label, value }) {
  return (
    <div className="profile-detail">
      <span>{label}</span>
      <p>{value}</p>
    </div>
  );
}

function ProfileAlert({ children, success = false }) {
  return (
    <div className={`form-alert${success ? ' success' : ''}`} role={success ? 'status' : 'alert'}>
      {success ? <CheckCircle2 size={17} /> : <MapPin size={17} />}
      <span>{children}</span>
    </div>
  );
}

const profileValidationKeys = {
  'Occupation is required.': 'validation.profileOccupation',
  'Add at least one skill.': 'validation.profileSkills',
  'Experience must be a non-negative number.': 'validation.profileExperience',
  'Enter a valid compensation range (maximum must be at least minimum).': 'validation.profileCompensation',
  'Preferred radius must be at least 1 km.': 'validation.profileRadius',
  'Enter both longitude and latitude.': 'validation.profileCoordinates',
  'Longitude must be between -180 and 180.': 'validation.longitude',
  'Latitude must be between -90 and 90.': 'validation.latitude',
  'Each availability time slot must have a valid start time before its end time.': 'validation.profileAvailability',
  'Display name is required.': 'validation.profileDisplayName',
};

export function ProfilePage({ kind }) {
  return <ProfilePageContent key={kind} kind={kind} />;
}

function ProfilePageContent({ kind }) {
  const { t } = useLanguage();
  const { token, user, refreshUser } = useAuth();
  const isWorker = kind === 'worker';
  const title = isWorker
    ? t('profile.worker', 'Worker profile')
    : t('profile.employer', 'Employer profile');
  const apiClient = isWorker ? workerProfileApi : employerProfileApi;
  const initialForm = isWorker ? emptyWorker : emptyEmployer;
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState(initialForm);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [locating, setLocating] = useState(false);
  const [error, setError] = useState(null);
  const [success, setSuccess] = useState(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let active = true;
    apiClient.get(token)
      .then((result) => {
        if (!active) return;
        setProfile(result);
        setForm(isWorker ? workerFormFromProfile(result) : employerFormFromProfile(result));
      })
      .catch((requestError) => {
        if (!active) return;
        if (requestError.response?.status === 404) {
          setProfile(null);
          setForm(initialForm);
          setEditing(true);
          return;
        }
        setError(getApiErrorMessage(requestError));
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, [apiClient, initialForm, isWorker, loadAttempt, token]);

  function updateField(event) {
    const { name, value } = event.target;
    setForm((current) => ({ ...current, [name]: value }));
  }

  function useCurrentLocation() {
    setError('');
    if (!navigator.geolocation) {
      setError(t('profile.useLocationError', 'Location access is not available in this browser.'));
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setForm((current) => ({
          ...current,
          longitude: String(coords.longitude),
          latitude: String(coords.latitude),
        }));
        setLocating(false);
      },
      (locationError) => {
        setError(locationError.message || t('profile.locationError', 'Could not get your current location.'));
        setLocating(false);
      },
      { enableHighAccuracy: false, timeout: 10000 },
    );
  }

  function validateForm() {
    if (isWorker) {
      if (!form.occupation.trim()) return 'Occupation is required.';
      if (!form.skills.split(',').some((skill) => skill.trim())) return 'Add at least one skill.';
      const experience = Number(form.experienceYears);
      const minimum = Number(form.compensationMin);
      const maximum = Number(form.compensationMax);
      const radius = Number(form.preferredRadiusKm);
      if (!Number.isFinite(experience) || experience < 0) return 'Experience must be a non-negative number.';
      if (!Number.isFinite(minimum) || minimum < 0 || !Number.isFinite(maximum) || maximum < minimum) {
        return 'Enter a valid compensation range (maximum must be at least minimum).';
      }
      if (!Number.isFinite(radius) || radius < 1) return 'Preferred radius must be at least 1 km.';
      const locationMessage = coordinateError(form, false);
      if (locationMessage) return locationMessage;
      if (form.availability.some((slot) => !slot.start || !slot.end || slot.start >= slot.end)) {
        return 'Each availability time slot must have a valid start time before its end time.';
      }
    } else {
      if (!form.displayName.trim()) return 'Display name is required.';
      const locationMessage = coordinateError(form, true);
      if (locationMessage) return locationMessage;
    }
    return '';
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setSuccess('');
    const validationMessage = validateForm();
    if (validationMessage) {
      setError(t(profileValidationKeys[validationMessage], validationMessage));
      return;
    }
    setSubmitting(true);
    try {
      const payload = isWorker ? workerPayload(form) : employerPayload(form);
      const updatedProfile = profile
        ? await apiClient.update(token, payload)
        : await apiClient.create(token, payload);
      setProfile(updatedProfile);
      setForm(isWorker ? workerFormFromProfile(updatedProfile) : employerFormFromProfile(updatedProfile));
      setEditing(false);
      if (!profile && refreshUser) {
        try {
          await refreshUser();
        } catch (refreshError) {
          setError(`${t('profile.accessRefreshError', 'Profile saved, but your access could not be updated. Reload the page to continue.')} ${getApiErrorMessage(refreshError)}`);
        }
      }
      setSuccess(t('profile.saved', '{{profile}} saved successfully.')
        .replace('{{profile}}', title));
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
    } finally {
      setSubmitting(false);
    }
  }

  function cancelEdit() {
    if (profile) {
      setForm(isWorker ? workerFormFromProfile(profile) : employerFormFromProfile(profile));
      setEditing(false);
    }
    setError('');
  }

  return (
    <main className="dashboard-page profile-page">
      <header className="dashboard-header">
        <Link className="brand dashboard-brand" to="/dashboard">
          <span className="brand-mark"><BriefcaseBusiness size={20} strokeWidth={2.2} /></span>
          <span className="brand-name">Rojgar Setu</span>
        </Link>
        <div className="profile-header-user">{user.email}</div>
      </header>
      <section className="profile-content">
        <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={16} /> {t('navigation.dashboard', 'Dashboard')}</Link>
        <div className="profile-title-row">
          <div>
            <p className="form-eyebrow">{t('profile.yourProfile', 'Your profile')}</p>
            <h1>{title}</h1>
            <p className="dashboard-description">
              {isWorker
                ? t('profile.workerDescription', 'Help local employers learn about your skills and availability.')
                : t('profile.employerDescription', 'Share your details with local workers and build trusted connections.')}
            </p>
          </div>
          <div className="profile-switcher" aria-label={t('profile.switchType', 'Profile type')}>
            <Link className={isWorker ? 'selected' : ''} to="/profiles/worker">{t('roles.worker', 'Worker')}</Link>
            <Link className={!isWorker ? 'selected' : ''} to="/profiles/employer">{t('roles.employer', 'Employer')}</Link>
          </div>
        </div>
        {error && <ProfileAlert>{error}</ProfileAlert>}
        {success && <ProfileAlert success>{success}</ProfileAlert>}
        {loading ? (
          <div className="profile-skeleton" aria-label={t('profile.loadingProfile', 'Loading profile')} role="status">
            <span /><span /><span />
          </div>
        ) : !editing && !profile ? (
          <div className="profile-load-error">
            <p>{t('profile.loadProfileError', 'We couldn’t load your profile.')}</p>
            <button
              className="profile-secondary-button"
              onClick={() => {
                setError('');
                setLoading(true);
                setLoadAttempt((attempt) => attempt + 1);
              }}
              type="button"
            >
              {t('common.retry', 'Try again')}
            </button>
          </div>
        ) : !editing && profile ? (
          <ProfileView kind={kind} profile={profile} onEdit={() => { setError(''); setSuccess(''); setEditing(true); }} />
        ) : (
          <form className="profile-form" noValidate onSubmit={handleSubmit}>
            <div className="profile-form-heading">
              <h2>{profile
                ? t('profile.editDetails', 'Edit your details')
                : isWorker ? t('profile.createWorker', 'Create your worker profile') : t('profile.createEmployer', 'Create your employer profile')}</h2>
              <p>{t('profile.fieldsSaved', 'Fields are saved to your account and can be changed later.')}</p>
            </div>
            {isWorker ? (
              <WorkerForm
                form={form}
                onChange={updateField}
                setForm={setForm}
                onGeolocation={useCurrentLocation}
                locating={locating}
              />
            ) : (
              <EmployerForm
                form={form}
                onChange={updateField}
                onGeolocation={useCurrentLocation}
                locating={locating}
              />
            )}
            <div className="profile-form-actions">
              {profile && (
                <button className="profile-secondary-button" onClick={cancelEdit} type="button">{t('common.cancel', 'Cancel')}</button>
              )}
              <button className="submit-button" disabled={submitting} type="submit">
                <Save size={17} /> {submitting
                  ? t('jobs.saving', 'Saving…')
                  : profile ? t('profile.saveChanges', 'Save changes') : t('profile.createProfile', 'Create profile')}
              </button>
            </div>
          </form>
        )}
        <p className="profile-account-note"><Clock3 size={15} /> {t('profile.signedInAs', 'Signed in as')} {user.email}</p>
      </section>
    </main>
  );
}

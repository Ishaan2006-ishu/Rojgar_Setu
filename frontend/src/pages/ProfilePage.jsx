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
  return (
    <fieldset className="profile-section">
      <legend>Location</legend>
      <div className="profile-field-grid">
        <Field
          label="Longitude"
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
          label="Latitude"
          name="latitude"
          onChange={onChange}
          type="number"
          value={form.latitude}
          min="-90"
          max="90"
          step="any"
          required={!optional}
        />
        <Field label="Area (optional)" name="area" onChange={onChange} value={form.area} />
        <Field label="City (optional)" name="city" onChange={onChange} value={form.city} />
      </div>
      <button
        className="profile-secondary-button"
        disabled={locating}
        onClick={onGeolocation}
        type="button"
      >
        <MapPin size={16} />
        {locating ? 'Finding location…' : 'Use current location'}
      </button>
    </fieldset>
  );
}

function WorkerForm({ form, onChange, setForm, onGeolocation, locating }) {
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
        <Field label="Occupation" name="occupation" onChange={onChange} value={form.occupation} required />
        <Field
          label="Skills (comma-separated)"
          name="skills"
          onChange={onChange}
          value={form.skills}
          placeholder="e.g. Carpentry, Painting"
          required
        />
        <Field
          label="Years of experience"
          name="experienceYears"
          onChange={onChange}
          type="number"
          value={form.experienceYears}
          min="0"
          step="any"
        />
        <Field
          label="Preferred radius (km)"
          name="preferredRadiusKm"
          onChange={onChange}
          type="number"
          value={form.preferredRadiusKm}
          min="1"
          step="any"
        />
      </div>
      <fieldset className="profile-section">
        <legend>Expected compensation</legend>
        <div className="profile-field-grid profile-field-grid-3">
          <Field label="Minimum" name="compensationMin" onChange={onChange} type="number" value={form.compensationMin} min="0" step="any" />
          <Field label="Maximum" name="compensationMax" onChange={onChange} type="number" value={form.compensationMax} min="0" step="any" />
          <Field label="Currency" name="currency" onChange={onChange} value={form.currency} required />
          <SelectField
            label="Rate unit"
            name="compensationUnit"
            onChange={onChange}
            value={form.compensationUnit}
            options={['hour', 'day', 'month', 'job'].map((unit) => [unit, `Per ${unit}`])}
          />
        </div>
      </fieldset>
      <LocationFields form={form} onChange={onChange} onGeolocation={onGeolocation} locating={locating} />
      <fieldset className="profile-section">
        <legend>Availability</legend>
        <div className="schedule-list">
          {form.availability.map((slot, index) => (
            <div className="schedule-row" key={`${index}-${slot.dayOfWeek}`}>
              <SelectField
                label="Day"
                name={`day-${index}`}
                onChange={(event) => updateSchedule(index, 'dayOfWeek', event.target.value)}
                value={String(slot.dayOfWeek)}
                options={weekdays.map((day, dayIndex) => [String(dayIndex), day])}
              />
              <Field
                label="From"
                name={`start-${index}`}
                onChange={(event) => updateSchedule(index, 'start', event.target.value)}
                type="time"
                value={slot.start}
                required
              />
              <Field
                label="To"
                name={`end-${index}`}
                onChange={(event) => updateSchedule(index, 'end', event.target.value)}
                type="time"
                value={slot.end}
                required
              />
              <button
                aria-label={`Remove ${weekdays[slot.dayOfWeek]} availability`}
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
          <Plus size={16} /> Add time slot
        </button>
      </fieldset>
      <label className="profile-field" htmlFor="bio">
        <span>Bio <small>({form.bio.length}/500)</small></span>
        <textarea id="bio" name="bio" onChange={onChange} value={form.bio} maxLength="500" rows="4" />
      </label>
      <SelectField
        label="Profile status"
        name="profileStatus"
        onChange={onChange}
        value={form.profileStatus}
        options={['draft', 'active', 'paused'].map((status) => [status, status[0].toUpperCase() + status.slice(1)])}
      />
    </>
  );
}

function EmployerForm({ form, onChange, onGeolocation, locating }) {
  return (
    <>
      <div className="profile-field-grid">
        <SelectField
          label="Employer type"
          name="employerType"
          onChange={onChange}
          value={form.employerType}
          options={[['individual', 'Individual'], ['business', 'Business']]}
        />
        <Field label="Display name" name="displayName" onChange={onChange} value={form.displayName} required />
        <Field label="Business category (optional)" name="businessCategory" onChange={onChange} value={form.businessCategory} />
      </div>
      <label className="profile-field" htmlFor="description">
        <span>Description <small>({form.description.length}/500)</small></span>
        <textarea id="description" name="description" onChange={onChange} value={form.description} maxLength="500" rows="4" />
      </label>
      <LocationFields form={form} onChange={onChange} onGeolocation={onGeolocation} locating={locating} optional />
      <SelectField
        label="Employer status"
        name="status"
        onChange={onChange}
        value={form.status}
        options={['active', 'paused'].map((status) => [status, status[0].toUpperCase() + status.slice(1)])}
      />
    </>
  );
}

function ProfileView({ kind, profile, onEdit }) {
  const isWorker = kind === 'worker';
  const location = profile?.location ?? {};
  return (
    <article className="profile-card">
      <div className="profile-card-heading">
        <span className="profile-icon">{isWorker ? <UserRound size={23} /> : <BriefcaseBusiness size={23} />}</span>
        <div>
          <p className="form-eyebrow">{isWorker ? profile?.profileStatus : profile?.status}</p>
          <h2>{isWorker ? profile?.occupation : profile?.displayName}</h2>
        </div>
        <button className="profile-secondary-button edit-profile-button" onClick={onEdit} type="button">Edit profile</button>
      </div>
      <div className="profile-details">
        {isWorker ? (
          <>
            <ProfileDetail label="Skills" value={(profile?.skills ?? []).join(', ')} />
            <ProfileDetail label="Experience" value={`${profile?.experienceYears ?? 0} years`} />
            <ProfileDetail
              label="Expected compensation"
              value={profile?.expectedCompensation
                ? `${profile.expectedCompensation.currency ?? 'INR'} ${profile.expectedCompensation.min ?? 0}–${profile.expectedCompensation.max ?? 0} / ${profile.expectedCompensation.unit ?? 'day'}`
                : 'Not specified'}
            />
            <ProfileDetail label="Preferred radius" value={`${profile?.preferredRadiusKm ?? 10} km`} />
            <ProfileDetail label="Bio" value={profile?.bio || 'No bio added'} />
            <ProfileDetail
              label="Availability"
              value={profile?.availability?.length
                ? profile.availability.map((slot) => `${weekdays[slot.dayOfWeek] ?? 'Day'} ${slot.start ?? ''}–${slot.end ?? ''}`).join(', ')
                : 'Not specified'}
            />
          </>
        ) : (
          <>
            <ProfileDetail label="Employer type" value={profile?.employerType} />
            <ProfileDetail label="Business category" value={profile?.businessCategory || 'Not specified'} />
            <ProfileDetail label="Description" value={profile?.description || 'No description added'} />
          </>
        )}
        <ProfileDetail
          label="Location"
          value={[
            location?.area,
            location?.city,
            location?.coordinates?.join(', '),
          ].filter(Boolean).join(' · ') || 'Not specified'}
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

export function ProfilePage({ kind }) {
  return <ProfilePageContent key={kind} kind={kind} />;
}

function ProfilePageContent({ kind }) {
  const { token, user } = useAuth();
  const isWorker = kind === 'worker';
  const title = isWorker ? 'Worker profile' : 'Employer profile';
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
      setError('Location access is not available in this browser.');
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
        setError(locationError.message || 'Could not get your current location.');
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
      setError(validationMessage);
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
      setSuccess(`${title} saved successfully.`);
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
        <Link className="profile-back-link" to="/dashboard"><ArrowLeft size={16} /> Dashboard</Link>
        <div className="profile-title-row">
          <div>
            <p className="form-eyebrow">Your profile</p>
            <h1>{title}</h1>
            <p className="dashboard-description">
              {isWorker ? 'Help local employers learn about your skills and availability.' : 'Share your details with local workers and build trusted connections.'}
            </p>
          </div>
          <div className="profile-switcher" aria-label="Profile type">
            <Link className={isWorker ? 'selected' : ''} to="/profiles/worker">Worker</Link>
            <Link className={!isWorker ? 'selected' : ''} to="/profiles/employer">Employer</Link>
          </div>
        </div>
        {error && <ProfileAlert>{error}</ProfileAlert>}
        {success && <ProfileAlert success>{success}</ProfileAlert>}
        {loading ? (
          <div className="profile-skeleton" aria-label="Loading profile" role="status">
            <span /><span /><span />
          </div>
        ) : !editing && !profile ? (
          <div className="profile-load-error">
            <p>We couldn’t load your profile.</p>
            <button
              className="profile-secondary-button"
              onClick={() => {
                setError('');
                setLoading(true);
                setLoadAttempt((attempt) => attempt + 1);
              }}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : !editing && profile ? (
          <ProfileView kind={kind} profile={profile} onEdit={() => { setError(''); setSuccess(''); setEditing(true); }} />
        ) : (
          <form className="profile-form" noValidate onSubmit={handleSubmit}>
            <div className="profile-form-heading">
              <h2>{profile ? 'Edit your details' : `Create your ${isWorker ? 'worker' : 'employer'} profile`}</h2>
              <p>Fields are saved to your account and can be changed later.</p>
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
                <button className="profile-secondary-button" onClick={cancelEdit} type="button">Cancel</button>
              )}
              <button className="submit-button" disabled={submitting} type="submit">
                <Save size={17} /> {submitting ? 'Saving…' : profile ? 'Save changes' : 'Create profile'}
              </button>
            </div>
          </form>
        )}
        <p className="profile-account-note"><Clock3 size={15} /> Signed in as {user.email}</p>
      </section>
    </main>
  );
}

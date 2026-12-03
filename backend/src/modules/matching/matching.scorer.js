const DEFAULT_WEIGHTS = Object.freeze({
  occupation: 30,
  skills: 30,
  location: 20,
  experience: 10,
  availability: 10,
});

const normalize = (value) =>
  typeof value === 'string' ? value.trim().toLocaleLowerCase() : '';

function overlapScore(workerSkills, requiredSkills) {
  if (!Array.isArray(requiredSkills) || requiredSkills.length === 0) return null;
  if (!Array.isArray(workerSkills)) return 0;

  const skills = new Set(workerSkills.map(normalize).filter(Boolean));
  const required = [...new Set(requiredSkills.map(normalize).filter(Boolean))];
  if (required.length === 0) return null;
  return required.filter((skill) => skills.has(skill)).length / required.length;
}

function locationScore(workerLocation, jobLocation, radiusKm) {
  const workerCoordinates = workerLocation?.coordinates;
  const jobCoordinates = jobLocation?.coordinates;
  if (
    Array.isArray(workerCoordinates) && workerCoordinates.length === 2 &&
    workerCoordinates.every(Number.isFinite) &&
    Array.isArray(jobCoordinates) && jobCoordinates.length === 2 &&
    jobCoordinates.every(Number.isFinite) &&
    Number.isFinite(radiusKm) && radiusKm > 0
  ) {
    const toRadians = (degrees) => (degrees * Math.PI) / 180;
    const [workerLongitude, workerLatitude] = workerCoordinates;
    const [jobLongitude, jobLatitude] = jobCoordinates;
    const latitudeDelta = toRadians(jobLatitude - workerLatitude);
    const longitudeDelta = toRadians(jobLongitude - workerLongitude);
    const haversine =
      Math.sin(latitudeDelta / 2) ** 2 +
      Math.cos(toRadians(workerLatitude)) * Math.cos(toRadians(jobLatitude)) *
      Math.sin(longitudeDelta / 2) ** 2;
    const distanceKm = 6371 * 2 * Math.atan2(Math.sqrt(haversine), Math.sqrt(1 - haversine));
    return distanceKm <= radiusKm ? Math.max(0, 1 - distanceKm / radiusKm) : 0;
  }

  const workerCity = normalize(workerLocation?.city);
  const jobCity = normalize(jobLocation?.city);
  const workerArea = normalize(workerLocation?.area);
  const jobArea = normalize(jobLocation?.area);

  if (workerCity && jobCity) {
    if (workerCity !== jobCity) return 0;
    if (workerArea && jobArea && workerArea === jobArea) return 1;
    return 0.75;
  }
  if (workerArea && jobArea) return workerArea === jobArea ? 1 : null;
  return null;
}

function experienceScore(experienceYears, requiredExperienceYears) {
  if (!Number.isFinite(experienceYears) || !Number.isFinite(requiredExperienceYears)) {
    return null;
  }
  if (requiredExperienceYears <= 0) return 1;
  return Math.min(1, Math.max(0, experienceYears / requiredExperienceYears));
}

function availabilityScore(workerAvailability, jobSchedule) {
  if (!Array.isArray(workerAvailability) || workerAvailability.length === 0) return null;
  const startAt = jobSchedule?.startAt ? new Date(jobSchedule.startAt) : null;
  if (!startAt || Number.isNaN(startAt.getTime())) return null;

  const dayOfWeek = startAt.getUTCDay();
  const startTime = startAt.toISOString().slice(11, 16);
  const endAt = jobSchedule?.endAt ? new Date(jobSchedule.endAt) : null;
  const endTime = endAt && !Number.isNaN(endAt.getTime())
    ? endAt.toISOString().slice(11, 16)
    : null;
  const sameDay = workerAvailability.filter((slot) => slot?.dayOfWeek === dayOfWeek);
  if (!sameDay.length) return 0;
  return sameDay.some((slot) =>
    typeof slot.start === 'string' && typeof slot.end === 'string' &&
    slot.start <= startTime && (!endTime || slot.end >= endTime),
  ) ? 1 : 0;
}

/**
 * Score a worker against a job/requirement using the current matching weights.
 * Missing optional dimensions are omitted and the remaining weights normalized.
 */
export function scoreWorkerForJob(worker, job, weights = DEFAULT_WEIGHTS) {
  const occupation = normalize(worker?.occupation);
  const jobOccupation = normalize(job?.occupation);
  if (!occupation || !jobOccupation) {
    return { score: 0, reasons: ['occupation_data_missing'], dimensions: {} };
  }

  const dimensions = {
    occupation: occupation === jobOccupation ? 1 : 0,
    skills: overlapScore(worker?.skills, job?.requiredSkills),
    location: locationScore(
      worker?.location,
      job?.workLocation ?? job?.location,
      worker?.preferredRadiusKm,
    ),
    experience: experienceScore(
      worker?.experienceYears,
      job?.requiredExperienceYears ?? job?.experienceYears,
    ),
    availability: availabilityScore(worker?.availability, job?.schedule),
  };

  let weightedTotal = 0;
  let availableWeight = 0;
  for (const [dimension, value] of Object.entries(dimensions)) {
    const weight = weights[dimension];
    if (value !== null && Number.isFinite(weight) && weight > 0) {
      weightedTotal += value * weight;
      availableWeight += weight;
    }
  }

  const reasons = Object.entries(dimensions)
    .filter(([, value]) => value !== null && value > 0)
    .map(([dimension]) => `${dimension}_match`);

  return {
    score: availableWeight ? Math.round((weightedTotal / availableWeight) * 100) : 0,
    reasons,
    dimensions,
  };
}

export { DEFAULT_WEIGHTS as MATCHING_WEIGHTS };

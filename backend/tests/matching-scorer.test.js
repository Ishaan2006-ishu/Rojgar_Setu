import assert from 'node:assert/strict';
import test from 'node:test';
import { MATCHING_WEIGHTS, scoreWorkerForJob } from '../src/modules/matching/matching.scorer.js';

test('matching score applies weighted occupation and skill dimensions', () => {
  const result = scoreWorkerForJob(
    { occupation: 'Electrician', skills: ['Wiring'] },
    { occupation: ' electrician ', requiredSkills: ['Wiring', 'Repairs'] },
  );

  assert.equal(result.score, 75);
  assert.deepEqual(result.reasons, ['occupation_match', 'skills_match']);
  assert.deepEqual(result.dimensions, {
    occupation: 1,
    skills: 0.5,
    location: null,
    experience: null,
    availability: null,
  });
  assert.equal(Object.values(MATCHING_WEIGHTS).reduce((sum, weight) => sum + weight, 0), 100);
});

test('missing optional dimensions are omitted from the score', () => {
  const result = scoreWorkerForJob(
    { occupation: 'Driver' },
    { occupation: 'Driver' },
  );

  assert.equal(result.score, 100);
  assert.deepEqual(result.reasons, ['occupation_match']);
});

test('missing required occupation does not create a misleading match', () => {
  const result = scoreWorkerForJob(
    { skills: ['Wiring'], experienceYears: 10 },
    { occupation: 'Electrician', requiredSkills: ['Wiring'] },
  );

  assert.equal(result.score, 0);
  assert.deepEqual(result.reasons, ['occupation_data_missing']);
});

test('skills are case-insensitive, deduplicated, and mismatches score zero', () => {
  assert.equal(
    scoreWorkerForJob(
      { occupation: 'Cook', skills: ['Knife skills', 'knife skills'] },
      { occupation: 'Cook', requiredSkills: ['KNIFE SKILLS'] },
    ).score,
    100,
  );
  assert.equal(
    scoreWorkerForJob(
      { occupation: 'Cook', skills: ['Baking'] },
      { occupation: 'Cook', requiredSkills: ['Knife skills'] },
    ).score,
    50,
  );
});

test('available location, experience, and schedule contribute their configured weights', () => {
  const result = scoreWorkerForJob(
    {
      occupation: 'Painter', skills: ['Painting'], experienceYears: 1,
      location: { city: 'Delhi', area: 'Central' }, preferredRadiusKm: 10,
      availability: [{ dayOfWeek: 6, start: '09:00', end: '18:00' }],
    },
    {
      occupation: 'Painter', requiredSkills: ['Painting'], requiredExperienceYears: 2,
      workLocation: { city: 'Delhi', area: 'Central' },
      schedule: { startAt: '2027-01-02T10:00:00.000Z', endAt: '2027-01-02T12:00:00.000Z' },
    },
  );

  assert.equal(result.score, 95);
  assert.deepEqual(result.reasons, [
    'occupation_match', 'skills_match', 'location_match', 'experience_match',
    'availability_match',
  ]);
  assert.equal(result.dimensions.experience, 0.5);
});

test('coordinate location scoring respects the worker preferred radius', () => {
  const worker = {
    occupation: 'Driver',
    preferredRadiusKm: 10,
    location: { coordinates: [77.209, 28.6139] },
  };
  const nearJob = {
    occupation: 'Driver',
    workLocation: { coordinates: [77.209, 28.6139] },
  };
  const farJob = {
    occupation: 'Driver',
    workLocation: { coordinates: [78.5, 28.6139] },
  };

  assert.equal(scoreWorkerForJob(worker, nearJob).dimensions.location, 1);
  assert.equal(scoreWorkerForJob(worker, farJob).dimensions.location, 0);
});

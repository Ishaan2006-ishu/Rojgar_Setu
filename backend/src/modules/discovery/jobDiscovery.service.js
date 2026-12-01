import { REQUIREMENT_STATUS } from '../requirements/requirement.constants.js';
import Requirement from '../requirements/requirement.model.js';

const publicRequirementFields = [
  'title',
  'description',
  'occupation',
  'requiredSkills',
  'workType',
  'workLocation.area',
  'workLocation.city',
  'schedule.startAt',
  'schedule.endAt',
  'schedule.durationHours',
  'vacanciesTotal',
  'vacanciesFilled',
  'pricing.method',
  'pricing.amount',
  'pricing.currency',
  'pricing.unit',
  'status',
  'createdAt',
].join(' ');

const newestFirst = { createdAt: -1, _id: -1 };

function escapeRegex(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function availableRequirementFilter() {
  return {
    status: REQUIREMENT_STATUS.OPEN,
    vacanciesFilled: { $exists: true },
    vacanciesTotal: { $exists: true },
    $expr: {
      $lt: ['$vacanciesFilled', '$vacanciesTotal'],
    },
  };
}

function buildFilter(filters) {
  const filter = availableRequirementFilter();
  const andConditions = [];

  if (filters.occupation) {
    filter.occupation = {
      $regex: escapeRegex(filters.occupation),
      $options: 'i',
    };
  }

  if (filters.skills) {
    filter.requiredSkills = {
      $all: filters.skills.map(
        (skill) => new RegExp(`^${escapeRegex(skill)}$`, 'i'),
      ),
    };
  }

  if (filters.workType) {
    filter.workType = filters.workType;
  }

  if (filters.location) {
    const location = {
      $regex: escapeRegex(filters.location),
      $options: 'i',
    };
    andConditions.push({
      $or: [
        { 'workLocation.area': location },
        { 'workLocation.city': location },
      ],
    });
  }

  if (filters.lat !== undefined && filters.lng !== undefined) {
    filter.workLocation = {
      $geoWithin: {
        $centerSphere: [
          [filters.lng, filters.lat],
          filters.radiusKm / 6378.1,
        ],
      },
    };
    filter['workLocation.coordinates'] = { $exists: true };
  }

  if (filters.compensationUnit) {
    filter['pricing.unit'] = filters.compensationUnit;
  }
  if (filters.compensationCurrency) {
    filter['pricing.currency'] = filters.compensationCurrency;
  }
  if (
    filters.minCompensation !== undefined ||
    filters.maxCompensation !== undefined
  ) {
    filter['pricing.amount'] = {};
    if (filters.minCompensation !== undefined) {
      filter['pricing.amount'].$gte = filters.minCompensation;
    }
    if (filters.maxCompensation !== undefined) {
      filter['pricing.amount'].$lte = filters.maxCompensation;
    }
  }

  if (filters.keyword) {
    const keyword = {
      $regex: escapeRegex(filters.keyword),
      $options: 'i',
    };
    andConditions.push({
      $or: [{ title: keyword }, { description: keyword }],
    });
  }

  if (andConditions.length) {
    filter.$and = andConditions;
  }

  return filter;
}

function toPublicRequirement(requirement) {
  return {
    _id: String(requirement._id),
    title: requirement.title,
    description: requirement.description,
    occupation: requirement.occupation,
    requiredSkills: requirement.requiredSkills,
    workType: requirement.workType,
    workLocation: {
      ...(requirement.workLocation?.area && {
        area: requirement.workLocation.area,
      }),
      ...(requirement.workLocation?.city && {
        city: requirement.workLocation.city,
      }),
    },
    schedule: {
      startAt: requirement.schedule.startAt,
      ...(requirement.schedule.endAt && {
        endAt: requirement.schedule.endAt,
      }),
      ...(requirement.schedule.durationHours !== undefined && {
        durationHours: requirement.schedule.durationHours,
      }),
    },
    vacanciesTotal: requirement.vacanciesTotal,
    vacanciesFilled: requirement.vacanciesFilled ?? 0,
    pricing: {
      method: requirement.pricing.method,
      ...(requirement.pricing.amount !== undefined &&
        requirement.pricing.amount !== null && {
          amount: requirement.pricing.amount,
        }),
      currency: requirement.pricing.currency,
      unit: requirement.pricing.unit,
    },
    status: requirement.status,
    createdAt: requirement.createdAt,
  };
}

export async function listDiscoverableJobs(filters) {
  const filter = buildFilter(filters);
  const skip = (filters.page - 1) * filters.limit;

  const [total, requirements] = await Promise.all([
    Requirement.countDocuments(filter),
    Requirement.find(filter)
      .select(publicRequirementFields)
      .sort(newestFirst)
      .skip(skip)
      .limit(filters.limit)
      .lean(),
  ]);

  return {
    data: requirements.map(toPublicRequirement),
    meta: {
      page: filters.page,
      limit: filters.limit,
      total,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
}

export async function getDiscoverableJob(id) {
  const requirement = await Requirement.findOne({
    _id: id,
    ...availableRequirementFilter(),
  })
    .select(publicRequirementFields)
    .lean();

  return requirement ? toPublicRequirement(requirement) : null;
}

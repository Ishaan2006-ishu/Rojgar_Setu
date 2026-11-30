import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Search, X } from 'lucide-react';
import { getApiErrorMessage } from '../api/auth.js';
import { searchWorkers } from '../api/discovery.js';
import { useAuth } from '../auth/useAuth.js';
import WorkerCard from '../components/WorkerCard.jsx';

const pageSize = 10;

const emptyFilters = {
  occupation: '',
  skills: '',
  location: '',
  minExperience: '',
  maxExperience: '',
  availability: '',
};

export default function WorkerDiscovery() {
  const { token, user } = useAuth();
  const isEmployer = user?.capabilities?.includes('employer');
  const [filters, setFilters] = useState(emptyFilters);
  const [workers, setWorkers] = useState([]);
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchWorkers = useCallback(async (pageNumber, activeFilters) => {
    setLoading(true);
    setError('');
    try {
      const params = Object.fromEntries(
        Object.entries(activeFilters)
          .map(([key, value]) => [key, value.trim()])
          .filter(([, value]) => value !== ''),
      );
      const data = await searchWorkers(token, {
        ...params,
        page: pageNumber,
        limit: pageSize,
      });
      setWorkers(data.workers);
      setTotal(data.total);
      setPage(data.page);
    } catch (requestError) {
      setError(getApiErrorMessage(requestError));
      setWorkers([]);
      setTotal(0);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (!isEmployer) return undefined;

    let active = true;
    async function loadInitialWorkers() {
      try {
        const data = await searchWorkers(token, { page: 1, limit: pageSize });
        if (active) {
          setWorkers(data.workers);
          setTotal(data.total);
          setPage(data.page);
        }
      } catch (requestError) {
        if (active) {
          setError(getApiErrorMessage(requestError));
          setWorkers([]);
          setTotal(0);
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    loadInitialWorkers();
    return () => {
      active = false;
    };
  }, [isEmployer, token]);

  function handleFilterChange(event) {
    const { name, value } = event.target;
    setFilters((current) => ({ ...current, [name]: value }));
  }

  function handleSearch(event) {
    event.preventDefault();
    fetchWorkers(1, filters);
  }

  function clearFilters() {
    setFilters(emptyFilters);
    fetchWorkers(1, emptyFilters);
  }

  if (!isEmployer) {
    return (
      <main className="dashboard-page discovery-page">
        <h1>Worker discovery</h1>
        <p role="alert">Worker discovery is available to employer accounts.</p>
        <Link to="/dashboard">Back to dashboard</Link>
      </main>
    );
  }

  const totalPages = Math.ceil(total / pageSize);

  return (
    <main className="dashboard-page discovery-page">
      <div className="discovery-heading">
        <div>
          <p className="form-eyebrow">Local talent</p>
          <h1>Find workers</h1>
          <p>Discover workers by skills, experience, location, and availability.</p>
        </div>
        <Link className="profile-back-link" to="/dashboard">Back to dashboard</Link>
      </div>

      <form onSubmit={handleSearch} className="discovery-filters">
        <label className="discovery-field">
          Occupation
          <input
            name="occupation"
            value={filters.occupation}
            onChange={handleFilterChange}
            placeholder="e.g. Electrician"
          />
        </label>
        <label className="discovery-field">
          Skills
          <input
            name="skills"
            value={filters.skills}
            onChange={handleFilterChange}
            placeholder="Comma-separated skills"
          />
        </label>
        <label className="discovery-field">
          Location
          <input
            name="location"
            value={filters.location}
            onChange={handleFilterChange}
            placeholder="City or area"
          />
        </label>
        <label className="discovery-field">
          Minimum experience (years)
          <input
            name="minExperience"
            value={filters.minExperience}
            onChange={handleFilterChange}
            type="number"
            min="0"
            max="100"
            step="any"
          />
        </label>
        <label className="discovery-field">
          Maximum experience (years)
          <input
            name="maxExperience"
            value={filters.maxExperience}
            onChange={handleFilterChange}
            type="number"
            min="0"
            max="100"
            step="any"
          />
        </label>
        <label className="discovery-field">
          Availability day (0-6) or range (0-6)
          <input
            name="availability"
            value={filters.availability}
            onChange={handleFilterChange}
            placeholder="e.g. 1 or 1-5"
          />
        </label>
        <div className="discovery-filter-actions">
          <button type="button" className="profile-secondary-button" onClick={clearFilters}>
            <X size={15} /> Clear filters
          </button>
          <button type="submit" className="discovery-search-button" disabled={loading}>
            <Search size={16} /> Search workers
          </button>
        </div>
      </form>

      {error && (
        <div className="form-alert" role="alert">
          <span>{error}</span>
          <button type="button" className="profile-secondary-button" onClick={() => fetchWorkers(page, filters)}>
            Try again
          </button>
        </div>
      )}
      {loading && <p className="discovery-status" role="status">Loading workers…</p>}
      {!loading && !error && workers.length === 0 && (
        <p className="discovery-status" role="status">No workers match these filters. Try broadening your search.</p>
      )}
      {!loading && workers.length > 0 && (
        <>
          <p className="discovery-result-count">{total} worker{total === 1 ? '' : 's'} found</p>
          <div className="worker-list">
            {workers.map((worker) => (
              <Link
                key={worker._id}
                className="worker-card-link"
                to={`/discovery/${worker._id}`}
              >
                <WorkerCard worker={worker} />
              </Link>
            ))}
          </div>
          {totalPages > 1 && (
            <nav className="discovery-pagination" aria-label="Worker results pages">
              <button
                type="button"
                className="profile-secondary-button"
                disabled={page <= 1 || loading}
                onClick={() => fetchWorkers(page - 1, filters)}
              >
                Previous
              </button>
              <span>Page {page} of {totalPages}</span>
              <button
                type="button"
                className="profile-secondary-button"
                disabled={page >= totalPages || loading}
                onClick={() => fetchWorkers(page + 1, filters)}
              >
                Next
              </button>
            </nav>
          )}
        </>
      )}
    </main>
  );
}

import React, { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Search, X } from "lucide-react";
import { searchWorkers } from "../api/discovery.js";
import { useAuth } from "../auth/useAuth.js";
import WorkerCard from "../components/WorkerCard.jsx";

// Simple filter component – can be expanded later
function FilterBar({ onChange }) {
  const handleChange = (e) => {
    const { name, value } = e.target;
    onChange((prev) => ({ ...prev, [name]: value }));
  };

  return (
    <div className="filter-bar">
      <input name="occupation" placeholder="Occupation" onChange={handleChange} />
      <input name="skills" placeholder="Skills (comma separated)" onChange={handleChange} />
      <input name="location" placeholder="Location (city or area)" onChange={handleChange} />
      <input name="minExperience" placeholder="Min experience" type="number" onChange={handleChange} />
      <input name="maxExperience" placeholder="Max experience" type="number" onChange={handleChange} />
      <input name="availability" placeholder="Availability (day 0-6 or 0-6)" onChange={handleChange} />
      <button type="button" onClick={() => onChange({})} className="clear-filters">
        <X size={14} /> Clear
      </button>
      <button type="submit" className="search-btn">
        <Search size={14} /> Search
      </button>
    </div>
  );
}

export default function WorkerDiscovery() {
  const { token } = useAuth();
  const [filters, setFilters] = useState({});
  const [workers, setWorkers] = useState([]);
  const [page, setPage] = useState(1);
  const [limit] = useState(10);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchWorkers = async (pageNum = 1) => {
    setLoading(true);
    setError("");
    try {
      const params = { ...filters, page: pageNum, limit };
      const data = await searchWorkers(token, params);
      setWorkers(data.workers);
      setTotal(data.total);
      setPage(pageNum);
    } catch (e) {
      setError(e.message || "Failed to load workers");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchWorkers(1);
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    fetchWorkers(1);
  };

  const totalPages = Math.ceil(total / limit);

  return (
    <main className="dashboard-page discovery-page">
      <h1>Find Workers</h1>
      {error && <div className="error-alert">{error}</div>}
      <form onSubmit={handleSearch} className="discovery-filters">
        <FilterBar onChange={setFilters} />
      </form>
      {loading && <p>Loading workers…</p>}
      {!loading && workers.length === 0 && <p>No workers match the criteria.</p>}
      <div className="worker-list">
        {workers.map((w) => (
          <Link key={w._id} to={`/workers/${w._id}`}>
            <WorkerCard worker={w} />
          </Link>
        ))}
      </div>
      {totalPages > 1 && (
        <div className="pagination">
          <button disabled={page <= 1} onClick={() => fetchWorkers(page - 1)}>
            Prev
          </button>
          <span>
            Page {page} of {totalPages}
          </span>
          <button disabled={page >= totalPages} onClick={() => fetchWorkers(page + 1)}>
            Next
          </button>
        </div>
      )}
    </main>
  );
}

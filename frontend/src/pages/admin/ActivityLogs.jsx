import { useCallback, useEffect, useState } from "react";

import {
    Activity,
    Users,
    CalendarDays,
    Search,
    RefreshCw,
    Filter,
    Clock,
    UserRound,
    Monitor,
    ChevronLeft,
    ChevronRight
} from "lucide-react";

import API from "../../services/api";

import "./ActivityLogs.css";


function ActivityLogs() {

    const [summary, setSummary] = useState({
        total_activities: 0,
        today_activities: 0,
        users_with_activities: 0
    });

    const [activities, setActivities] = useState([]);

    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [error, setError] = useState("");

    // Filters
    const [search, setSearch] = useState("");
    const [userId, setUserId] = useState("");
    const [action, setAction] = useState("");
    const [entityType, setEntityType] = useState("");
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");
    const [sortOrder, setSortOrder] = useState("desc");

    // Pagination
    const [page, setPage] = useState(0);
    const [limit] = useState(10);
    const [total, setTotal] = useState(0);

    const [showFilters, setShowFilters] = useState(false);


    // ==========================================
    // FETCH SUMMARY
    // ==========================================

    const fetchSummary = useCallback(async () => {

        try {

            const response = await API.get("/activity-logs/summary");

            setSummary({
                total_activities: response.data?.total_activities ?? 0,
                today_activities: response.data?.today_activities ?? 0,
                users_with_activities: response.data?.users_with_activities ?? 0
            });

        } catch (err) {

            console.error("Activity summary error:", err);

        }

    }, []);


    // ==========================================
    // FETCH ACTIVITY LOGS
    // ==========================================

    const fetchActivities = useCallback(async (showLoader = true) => {

        try {

            if (showLoader) {
                setLoading(true);
            }

            setRefreshing(true);
            setError("");

            const params = {
                skip: page * limit,
                limit,
                sort_order: sortOrder
            };

            if (search.trim()) {
                params.search = search.trim();
            }

            if (userId) {
                params.user_id = userId;
            }

            if (action) {
                params.action = action;
            }

            if (entityType) {
                params.entity_type = entityType;
            }

            if (startDate) {
                params.start_date = startDate;
            }

            if (endDate) {
                params.end_date = endDate;
            }

            const response = await API.get("/activity-logs/", {
                params
            });

            const data = response.data;

            setActivities(
                Array.isArray(data?.activities)
                    ? data.activities
                    : []
            );

            setTotal(Number(data?.total ?? 0));

        } catch (err) {

            console.error("Activity logs error:", err);

            setActivities([]);
            setTotal(0);

            setError(
                err.response?.data?.detail ||
                "Unable to load activity logs. Please try again."
            );

        } finally {

            setLoading(false);
            setRefreshing(false);

        }

    }, [
        page,
        limit,
        sortOrder,
        search,
        userId,
        action,
        entityType,
        startDate,
        endDate
    ]);


    // ==========================================
    // INITIAL LOAD AND FILTER CHANGES
    // ==========================================

    useEffect(() => {

        fetchSummary();

    }, [fetchSummary]);


    useEffect(() => {

        fetchActivities();

    }, [fetchActivities]);


    // ==========================================
    // REFRESH
    // ==========================================

    const handleRefresh = () => {

        fetchSummary();
        fetchActivities(false);

    };


    // ==========================================
    // CLEAR FILTERS
    // ==========================================

    const clearFilters = () => {

        setSearch("");
        setUserId("");
        setAction("");
        setEntityType("");
        setStartDate("");
        setEndDate("");
        setSortOrder("desc");
        setPage(0);

    };


    // ==========================================
    // FORMAT DATE
    // ==========================================

    const formatDate = (value) => {

        if (!value) return "—";

        const date = new Date(value);

        if (Number.isNaN(date.getTime())) {
            return "—";
        }

        return date.toLocaleString("en-IN", {
            timeZone: "Asia/Kolkata",
            day: "2-digit",
            month: "short",
            year: "numeric",
            hour: "2-digit",
            minute: "2-digit",
            hour12: true
        });

    };


    // ==========================================
    // ACTION BADGE
    // ==========================================

    const getActionClass = (value) => {

        const actionValue = String(value || "").toLowerCase();

        if (
            actionValue.includes("create") ||
            actionValue.includes("added") ||
            actionValue.includes("registered")
        ) {
            return "activity-badge create";
        }

        if (
            actionValue.includes("update") ||
            actionValue.includes("edit")
        ) {
            return "activity-badge update";
        }

        if (
            actionValue.includes("delete") ||
            actionValue.includes("removed")
        ) {
            return "activity-badge delete";
        }

        if (
            actionValue.includes("login") ||
            actionValue.includes("logout")
        ) {
            return "activity-badge login";
        }

        if (
            actionValue.includes("payment") ||
            actionValue.includes("fee")
        ) {
            return "activity-badge payment";
        }

        return "activity-badge default";

    };


    // ==========================================
    // UNIQUE FILTER OPTIONS
    // ==========================================

    const actionOptions = [
        ...new Set(
            activities
                .map((item) => item.action)
                .filter(Boolean)
        )
    ];

    const entityOptions = [
        ...new Set(
            activities
                .map((item) => item.entity_type)
                .filter(Boolean)
        )
    ];

    const userOptions = [
        ...new Map(
            activities
                .filter((item) => item.user_id)
                .map((item) => [
                    item.user_id,
                    {
                        id: item.user_id,
                        name: item.user_name || item.user_email || "Unknown User"
                    }
                ])
        ).values()
    ];


    // ==========================================
    // PAGINATION
    // ==========================================

    const totalPages = Math.ceil(total / limit);

    const firstRecord = total === 0
        ? 0
        : page * limit + 1;

    const lastRecord = Math.min(
        (page + 1) * limit,
        total
    );


    // ==========================================
    // RENDER
    // ==========================================

    return (

        <div className="activity-logs-page">

            {/* PAGE HEADER */}

            <div className="activity-logs-header">

                <div className="activity-logs-title">

                    <div className="activity-logs-title-icon">
                        <Activity size={23} />
                    </div>

                    <div>
                        <h1>Activity Logs</h1>

                        <p>
                            Monitor and review activities performed in your system.
                        </p>
                    </div>

                </div>


                <button
                    className="activity-refresh-btn"
                    onClick={handleRefresh}
                    disabled={refreshing}
                >

                    <RefreshCw
                        size={17}
                        className={refreshing ? "activity-spinning" : ""}
                    />

                    {refreshing ? "Refreshing..." : "Refresh"}

                </button>

            </div>


            {/* SUMMARY CARDS */}

            <div className="activity-summary-grid">

                <div className="activity-summary-card">

                    <div className="activity-summary-icon blue">
                        <Activity size={22} />
                    </div>

                    <div>
                        <p>Total Activities</p>
                        <h2>{summary.total_activities}</h2>
                        <span>All recorded activities</span>
                    </div>

                </div>


                <div className="activity-summary-card">

                    <div className="activity-summary-icon green">
                        <CalendarDays size={22} />
                    </div>

                    <div>
                        <p>Today's Activities</p>
                        <h2>{summary.today_activities}</h2>
                        <span>Activities recorded today</span>
                    </div>

                </div>


                <div className="activity-summary-card">

                    <div className="activity-summary-icon purple">
                        <Users size={22} />
                    </div>

                    <div>
                        <p>Active Users</p>
                        <h2>{summary.users_with_activities}</h2>
                        <span>Users with recorded activities</span>
                    </div>

                </div>

            </div>


            {/* ACTIVITY TABLE SECTION */}

            <div className="activity-logs-container">

                {/* TABLE HEADING */}

                <div className="activity-table-heading">

                    <div>
                        <h2>System Activities</h2>

                        <p>
                            View and filter recorded system activities.
                        </p>
                    </div>

                </div>


                {/* SEARCH, FILTER AND SORT */}

                <div className="activity-toolbar">

                    <div className="activity-search-box">

                        <Search size={18} />

                        <input
                            type="text"
                            placeholder="Search user, action or description..."
                            value={search}
                            onChange={(e) => {
                                setSearch(e.target.value);
                                setPage(0);
                            }}
                        />

                    </div>


                    <div className="activity-toolbar-actions">

                        <button
                            className={`activity-filter-toggle ${
                                showFilters ? "active" : ""
                            }`}
                            onClick={() => setShowFilters((prev) => !prev)}
                        >

                            <Filter size={16} />
                            Filters

                        </button>


                        <select
                            value={sortOrder}
                            onChange={(e) => {
                                setSortOrder(e.target.value);
                                setPage(0);
                            }}
                            aria-label="Sort activities"
                        >

                            <option value="desc">Newest First</option>
                            <option value="asc">Oldest First</option>

                        </select>

                    </div>

                </div>


                {/* FILTERS */}

                {showFilters && (

                    <div className="activity-filters">

                        <div className="activity-filter-field">

                            <label>Activity Type</label>

                            <select
                                value={action}
                                onChange={(e) => {
                                    setAction(e.target.value);
                                    setPage(0);
                                }}
                            >

                                <option value="">All Activities</option>

                                {actionOptions.map((item) => (

                                    <option key={item} value={item}>
                                        {item}
                                    </option>

                                ))}

                            </select>

                        </div>


                        <div className="activity-filter-field">

                            <label>Entity Type</label>

                            <select
                                value={entityType}
                                onChange={(e) => {
                                    setEntityType(e.target.value);
                                    setPage(0);
                                }}
                            >

                                <option value="">All Entities</option>

                                {entityOptions.map((item) => (

                                    <option key={item} value={item}>
                                        {item}
                                    </option>

                                ))}

                            </select>

                        </div>


                        <div className="activity-filter-field">

                            <label>User</label>

                            <select
                                value={userId}
                                onChange={(e) => {
                                    setUserId(e.target.value);
                                    setPage(0);
                                }}
                            >

                                <option value="">All Users</option>

                                {userOptions.map((item) => (

                                    <option key={item.id} value={item.id}>
                                        {item.name}
                                    </option>

                                ))}

                            </select>

                        </div>


                        <div className="activity-filter-field">

                            <label>Start Date</label>

                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => {
                                    setStartDate(e.target.value);
                                    setPage(0);
                                }}
                            />

                        </div>


                        <div className="activity-filter-field">

                            <label>End Date</label>

                            <input
                                type="date"
                                value={endDate}
                                min={startDate || undefined}
                                onChange={(e) => {
                                    setEndDate(e.target.value);
                                    setPage(0);
                                }}
                            />

                        </div>


                        <button
                            className="activity-clear-btn"
                            onClick={clearFilters}
                        >
                            Clear Filters
                        </button>

                    </div>

                )}


                {/* ERROR */}

                {error && (

                    <div className="activity-error">
                        {error}
                    </div>

                )}


                {/* TABLE */}

                <div className="activity-table-wrapper">

                    <table className="activity-table">

                        <thead>

                            <tr>
                                <th>User</th>
                                <th>Action</th>
                                <th>Description</th>
                                <th>Entity</th>
                                <th>IP Address</th>
                                <th>Date & Time</th>
                            </tr>

                        </thead>


                        <tbody>

                            {loading ? (

                                <tr>
                                    <td colSpan="6">

                                        <div className="activity-loading">
                                            <div className="activity-loader" />
                                            <p>Loading activities...</p>
                                        </div>

                                    </td>
                                </tr>

                            ) : activities.length === 0 ? (

                                <tr>
                                    <td colSpan="6">

                                        <div className="activity-empty">

                                            <Activity size={38} />

                                            <h3>No Activities Found</h3>

                                            <p>
                                                No activity records match your current filters.
                                            </p>

                                        </div>

                                    </td>
                                </tr>

                            ) : (

                                activities.map((item) => (

                                    <tr key={item.id}>

                                        <td>

                                            <div className="activity-user-cell">

                                                <div className="activity-user-avatar">
                                                    <UserRound size={18} />
                                                </div>

                                                <div>

                                                    <strong>
                                                        {item.user_name || "Unknown User"}
                                                    </strong>

                                                    <span>
                                                        {item.user_email || "User account unavailable"}
                                                    </span>

                                                    {item.user_role && (
                                                        <small>{item.user_role}</small>
                                                    )}

                                                </div>

                                            </div>

                                        </td>


                                        <td>
                                            <span className={getActionClass(item.action)}>
                                                {item.action || "Unknown"}
                                            </span>
                                        </td>


                                        <td>
                                            <div className="activity-description">
                                                {item.description || "No description"}
                                            </div>
                                        </td>


                                        <td>

                                            <div className="activity-entity">

                                                <Monitor size={15} />

                                                <span>
                                                    {item.entity_type || "—"}

                                                    {item.entity_id
                                                        ? ` #${item.entity_id}`
                                                        : ""}
                                                </span>

                                            </div>

                                        </td>


                                        <td>
                                            <span className="activity-ip">
                                                {item.ip_address || "—"}
                                            </span>
                                        </td>


                                        <td>

                                            <div className="activity-date-cell">

                                                <Clock size={15} />

                                                <span>
                                                    {formatDate(item.created_at)}
                                                </span>

                                            </div>

                                        </td>

                                    </tr>

                                ))

                            )}

                        </tbody>

                    </table>

                </div>


                {/* PAGINATION */}

                <div className="activity-pagination">

                    <p>
                        Showing <strong>{firstRecord}</strong> to{" "}
                        <strong>{lastRecord}</strong> of{" "}
                        <strong>{total}</strong> activities
                    </p>


                    <div className="activity-pagination-controls">

                        <button
                            disabled={page === 0 || loading}
                            onClick={() => setPage((prev) => Math.max(0, prev - 1))}
                            aria-label="Previous page"
                        >
                            <ChevronLeft size={18} />
                        </button>


                        <span>
                            Page {totalPages === 0 ? 0 : page + 1} of {totalPages}
                        </span>


                        <button
                            disabled={page + 1 >= totalPages || loading}
                            onClick={() => setPage((prev) => prev + 1)}
                            aria-label="Next page"
                        >
                            <ChevronRight size={18} />
                        </button>

                    </div>

                </div>

            </div>

        </div>

    );

}

export default ActivityLogs;

import { useCallback, useEffect, useMemo, useState } from "react";

import {
    Bell,
    BellRing,
    CheckCircle,
    CheckCheck,
    Trash2,
    RefreshCw,
    Search,
    CalendarDays,
    Info,
    AlertTriangle,
    Filter,
    Inbox
} from "lucide-react";

import API from "../../services/api";

import "./Notifications.css";


function formatDate(value) {

    if (!value) return "—";

    const date = new Date(value);

    if (Number.isNaN(date.getTime())) return "—";

    return date.toLocaleString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit"
    });

}


function getNotificationIcon(type) {

    switch ((type || "").toLowerCase()) {

        case "urgent":
        case "alert":
            return AlertTriangle;

        case "announcement":
            return BellRing;

        case "reminder":
            return CalendarDays;

        default:
            return Info;

    }

}


function getErrorMessage(err) {

    return (
        err.response?.data?.detail ||
        err.response?.data?.message ||
        err.message ||
        "Something went wrong."
    );

}


function Notifications() {

    const [notifications, setNotifications] = useState([]);

    const [activeFilter, setActiveFilter] = useState("All");

    const [search, setSearch] = useState("");

    const [loading, setLoading] = useState(true);

    const [processingId, setProcessingId] = useState(null);

    const [markingAll, setMarkingAll] = useState(false);

    const [error, setError] = useState("");

    const [success, setSuccess] = useState("");


    // =====================================
    // FETCH NOTIFICATIONS
    // =====================================

    const fetchNotifications = useCallback(async () => {

        setLoading(true);

        setError("");

        try {

            const response = await API.get(
                "/notifications/my"
            );

            if (!Array.isArray(response.data)) {

                throw new Error(
                    "Invalid notification data received."
                );

            }

            setNotifications(response.data);

        } catch (err) {

            console.error(
                "NOTIFICATION ERROR:",
                err
            );

            setNotifications([]);

            setError(getErrorMessage(err));

        } finally {

            setLoading(false);

        }

    }, []);


    // =====================================
    // INITIAL FETCH
    // =====================================

    useEffect(() => {

        fetchNotifications();

    }, [fetchNotifications]);


    // =====================================
    // NOTIFICATION STATISTICS
    // =====================================

    const statistics = useMemo(() => {

        const unread = notifications.filter(
            item => !item.is_read
        ).length;

        const read = notifications.length - unread;

        return {
            total: notifications.length,
            unread,
            read
        };

    }, [notifications]);


    // =====================================
    // FILTER AND SEARCH
    // =====================================

    const filteredNotifications = useMemo(() => {

        const searchValue = search.toLowerCase();

        return notifications.filter(notification => {

            const matchesSearch = (

                (notification.title || "")
                    .toLowerCase()
                    .includes(searchValue) ||

                (notification.message || "")
                    .toLowerCase()
                    .includes(searchValue) ||

                (notification.notification_type || "")
                    .toLowerCase()
                    .includes(searchValue)

            );

            const matchesFilter = (

                activeFilter === "All" ||

                (
                    activeFilter === "Unread" &&
                    !notification.is_read
                ) ||

                (
                    activeFilter === "Read" &&
                    notification.is_read
                )

            );

            return matchesSearch && matchesFilter;

        });

    }, [
        notifications,
        search,
        activeFilter
    ]);


    // =====================================
    // MARK SINGLE NOTIFICATION AS READ
    // =====================================

    const markAsRead = async (notificationId) => {

        setProcessingId(notificationId);

        setError("");

        setSuccess("");

        try {

            await API.patch(
                `/notifications/my/${notificationId}/read`
            );

            setNotifications(previous =>

                previous.map(notification =>

                    notification.id === notificationId

                        ? {
                            ...notification,
                            is_read: true
                        }

                        : notification

                )

            );

            setSuccess(
                "Notification marked as read."
            );

        } catch (err) {

            setError(getErrorMessage(err));

        } finally {

            setProcessingId(null);

        }

    };


    // =====================================
    // MARK ALL AS READ
    // =====================================

    const markAllAsRead = async () => {

        if (statistics.unread === 0) return;

        setMarkingAll(true);

        setError("");

        setSuccess("");

        try {

            await API.patch(
                "/notifications/my/read-all"
            );

            setNotifications(previous =>

                previous.map(notification => ({
                    ...notification,
                    is_read: true
                }))

            );

            setSuccess(
                "All notifications marked as read."
            );

        } catch (err) {

            setError(getErrorMessage(err));

        } finally {

            setMarkingAll(false);

        }

    };


    // =====================================
    // DELETE NOTIFICATION
    // =====================================

    const deleteNotification = async (notificationId) => {

        setProcessingId(notificationId);

        setError("");

        setSuccess("");

        try {

            await API.delete(
                `/notifications/my/${notificationId}`
            );

            setNotifications(previous =>

                previous.filter(
                    notification => notification.id !== notificationId
                )

            );

            setSuccess(
                "Notification deleted successfully."
            );

        } catch (err) {

            setError(getErrorMessage(err));

        } finally {

            setProcessingId(null);

        }

    };


    // =====================================
    // MAIN RENDER
    // =====================================

    return (

        <div className="teacher-notifications-page">


            {/* PAGE HEADER */}

            <div className="notifications-page-header">

                <div>

                    <h2>Notifications</h2>

                    <p>
                        Stay updated with important announcements and messages.
                    </p>

                </div>


                <button
                    className="notifications-refresh-button"
                    onClick={fetchNotifications}
                    disabled={loading}
                >

                    <RefreshCw
                        size={17}
                        className={loading ? "notification-spin" : ""}
                    />

                    Refresh

                </button>

            </div>


            {/* STATISTICS */}

            <div className="notifications-stats-grid">


                <div className="notification-stat-card">

                    <div className="notification-stat-icon total">

                        <Bell size={22} />

                    </div>

                    <div>

                        <span>Total Notifications</span>

                        <h3>
                            {loading ? "..." : statistics.total}
                        </h3>

                    </div>

                </div>


                <div className="notification-stat-card">

                    <div className="notification-stat-icon unread">

                        <BellRing size={22} />

                    </div>

                    <div>

                        <span>Unread</span>

                        <h3>
                            {loading ? "..." : statistics.unread}
                        </h3>

                    </div>

                </div>


                <div className="notification-stat-card">

                    <div className="notification-stat-icon read">

                        <CheckCircle size={22} />

                    </div>

                    <div>

                        <span>Read</span>

                        <h3>
                            {loading ? "..." : statistics.read}
                        </h3>

                    </div>

                </div>

            </div>


            {/* ALERT MESSAGES */}

            {error && (

                <div className="notification-alert error">

                    <AlertTriangle size={18} />

                    {error}

                </div>

            )}


            {success && (

                <div className="notification-alert success">

                    <CheckCircle size={18} />

                    {success}

                </div>

            )}


            {/* NOTIFICATIONS PANEL */}

            <div className="notifications-panel">


                {/* PANEL HEADER */}

                <div className="notifications-panel-header">

                    <div>

                        <div className="notifications-heading">

                            <Bell size={19} />

                            <h3>My Notifications</h3>

                        </div>

                        <span>
                            {statistics.unread} unread notifications
                        </span>

                    </div>


                    <button
                        className="notifications-mark-all"
                        onClick={markAllAsRead}
                        disabled={
                            markingAll ||
                            loading ||
                            statistics.unread === 0
                        }
                    >

                        {markingAll ? (

                            <RefreshCw
                                size={16}
                                className="notification-spin"
                            />

                        ) : (

                            <CheckCheck size={16} />

                        )}

                        Mark All as Read

                    </button>

                </div>


                {/* SEARCH AND FILTER */}

                <div className="notifications-controls">


                    <div className="notifications-search">

                        <Search size={18} />

                        <input
                            type="text"
                            placeholder="Search notifications..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />

                    </div>


                    <div className="notifications-filter">

                        <Filter size={17} />

                        {["All", "Unread", "Read"].map(filter => (

                            <button
                                key={filter}
                                className={
                                    activeFilter === filter
                                        ? "active"
                                        : ""
                                }
                                onClick={() => setActiveFilter(filter)}
                            >

                                {filter}

                                {filter === "Unread" && (
                                    <span>
                                        {statistics.unread}
                                    </span>
                                )}

                            </button>

                        ))}

                    </div>

                </div>


                {/* NOTIFICATION LIST */}

                <div className="notifications-list">


                    {loading ? (

                        <div className="notifications-empty">

                            <RefreshCw
                                size={28}
                                className="notification-spin"
                            />

                            Loading notifications...

                        </div>

                    ) : filteredNotifications.length === 0 ? (

                        <div className="notifications-empty">

                            <Inbox size={35} />

                            <strong>
                                No notifications found
                            </strong>

                            <span>
                                You're all caught up or no notifications match your filter.
                            </span>

                        </div>

                    ) : (

                        filteredNotifications.map(notification => {

                            const Icon = getNotificationIcon(
                                notification.notification_type
                            );

                            const isProcessing =
                                processingId === notification.id;

                            return (

                                <div
                                    className={`notification-item ${
                                        notification.is_read
                                            ? "read"
                                            : "unread"
                                    }`}
                                    key={notification.id}
                                >


                                    {/* ICON */}

                                    <div className="notification-item-icon">

                                        <Icon size={21} />

                                    </div>


                                    {/* CONTENT */}

                                    <div className="notification-item-content">


                                        <div className="notification-item-title">

                                            <h4>
                                                {notification.title}
                                            </h4>

                                            {!notification.is_read && (

                                                <span className="notification-new">
                                                    New
                                                </span>

                                            )}

                                        </div>


                                        <p>
                                            {notification.message}
                                        </p>


                                        <div className="notification-item-meta">

                                            <span className="notification-type">

                                                {notification.notification_type}

                                            </span>

                                            <span>

                                                <CalendarDays size={13} />

                                                {formatDate(notification.created_at)}

                                            </span>

                                        </div>


                                    </div>


                                    {/* ACTIONS */}

                                    <div className="notification-item-actions">


                                        {!notification.is_read && (

                                            <button
                                                className="notification-read-button"
                                                onClick={() => markAsRead(notification.id)}
                                                disabled={isProcessing}
                                                title="Mark as read"
                                            >

                                                <CheckCircle size={17} />

                                                <span>Mark Read</span>

                                            </button>

                                        )}


                                        <button
                                            className="notification-delete-button"
                                            onClick={() => deleteNotification(notification.id)}
                                            disabled={isProcessing}
                                            title="Delete notification"
                                        >

                                            {isProcessing ? (

                                                <RefreshCw
                                                    size={17}
                                                    className="notification-spin"
                                                />

                                            ) : (

                                                <Trash2 size={17} />

                                            )}

                                        </button>


                                    </div>


                                </div>

                            );

                        })

                    )}

                </div>


            </div>


        </div>

    );

}

export default Notifications;

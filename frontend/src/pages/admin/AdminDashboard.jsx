import { useCallback, useEffect, useRef, useState } from "react";

import {
    GraduationCap,
    LayoutDashboard,
    Users,
    BookOpen,
    Armchair,
    UserRound,
    Wallet,
    Activity,
    FileText,
    FileSpreadsheet,
    Settings,
    Sun,
    Moon,
    LogOut,
    Search,
    Menu,
    X,
    TrendingUp,
    CalendarDays,
    Clock,
    ChartNoAxesCombined,
    Award
} from "lucide-react";

import ProfileSettings from "./ProfileSettings";
import Students from "./Students";
import Subjects from "./Subjects";
import Teachers from "./Teachers";
import AttendanceReports from "./AttendanceReports";
import StudentExcel from "./StudentExcel";
import Fees from "./Fees";
import FeePaymentReports from "./FeePaymentReports";
import Timetable from "./Timetable";
import Examinations from "./Examinations";
import Results from "./Results";
import Documents from "./Documents";
import ActivityLogs from "./ActivityLogs";

import Courses from "../../components/courses/Courses";
import CourseSeats from "../../components/courses/CourseSeats";

import API, { API_ORIGIN } from "../../services/api";

import "./AdminDashboard.css";


// ==========================================
// PROFILE IMAGE URL
// ==========================================

const getAdminProfileImage = (path) => {
    if (typeof path !== "string") return "";
    if (/^https?:\/\//i.test(path)) return path;
    return path.startsWith("/uploads/") ? `${API_ORIGIN}${path}` : "";
};

function persistUser(data) {
    const { profile_image, ...safeUser } = data;
    localStorage.setItem("user", JSON.stringify(safeUser));
}

function AdminAvatar({ src, name }) {
    const [failed, setFailed] = useState(false);
    if (!src || failed) return name?.charAt(0).toUpperCase() || "A";
    return <img src={src} alt="Admin Profile" referrerPolicy="no-referrer"
        onError={() => setFailed(true)} />;
}


// ==========================================
// FORMAT ACTIVITY DATE
// ==========================================

const formatActivityDate = (value) => {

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
// ACTIVITY BADGE CLASS
// ==========================================

const getActivityBadgeClass = (action) => {

    const value = String(action || "").toLowerCase();

    if (
        value.includes("create") ||
        value.includes("added") ||
        value.includes("registered")
    ) {
        return "dashboard-activity-badge create";
    }

    if (
        value.includes("update") ||
        value.includes("edit")
    ) {
        return "dashboard-activity-badge update";
    }

    if (
        value.includes("delete") ||
        value.includes("removed")
    ) {
        return "dashboard-activity-badge delete";
    }

    if (
        value.includes("login") ||
        value.includes("logout")
    ) {
        return "dashboard-activity-badge login";
    }

    if (
        value.includes("payment") ||
        value.includes("fee")
    ) {
        return "dashboard-activity-badge payment";
    }

    return "dashboard-activity-badge default";

};


function AdminDashboard() {

    const [darkMode, setDarkMode] = useState(() => {
        return localStorage.getItem("sms_dark_mode") === "true";
    });

    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [activePage, setActivePage] = useState("Dashboard");

    const [totalStudents, setTotalStudents] = useState(0);
    const [totalTeachers, setTotalTeachers] = useState(0);
    const [activeCourses, setActiveCourses] = useState(0);
    const [availableSeats, setAvailableSeats] = useState(0);

    const [user, setUser] = useState(() => {
        try {
            const { profile_image, ...stored } = JSON.parse(localStorage.getItem("user") || "{}");
            return stored;
        } catch { return {}; }
    });
    const profileRevision = useRef(0);

    useEffect(() => {
        let active = true;
        let pending = false;
        const refreshProfile = async () => {
            if (pending) return;
            pending = true;
            const revision = profileRevision.current;
            try {
                const { data } = await API.get("/auth/me");
                if (active && revision === profileRevision.current) {
                    setUser(data);
                    persistUser(data);
                }
            } catch {
                // Keep the last successful profile on transient errors.
            } finally { pending = false; }
        };
        refreshProfile();
        const timer = window.setInterval(refreshProfile, 600000);
        window.addEventListener("focus", refreshProfile);
        return () => {
            active = false;
            window.clearInterval(timer);
            window.removeEventListener("focus", refreshProfile);
        };
    }, []);

    // Recent activities
    const [recentActivities, setRecentActivities] = useState([]);
    const [activitiesLoading, setActivitiesLoading] = useState(true);
    const [activitiesError, setActivitiesError] = useState("");


    // ==========================================
    // DARK MODE
    // ==========================================

    useEffect(() => {

        localStorage.setItem("sms_dark_mode", String(darkMode));

        document.documentElement.setAttribute(
            "data-theme",
            darkMode ? "dark" : "light"
        );

    }, [darkMode]);


    // ==========================================
    // FETCH TOTAL STUDENTS
    // ==========================================

    const fetchTotalStudents = useCallback(async () => {

        try {

            const response = await API.get("/students/");

            const students = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];

            setTotalStudents(students.length);

        } catch (error) {

            console.error("Error fetching total students:", error);

        }

    }, []);


    // ==========================================
    // FETCH TOTAL TEACHERS
    // ==========================================

    const fetchTotalTeachers = useCallback(async () => {

        try {

            const response = await API.get("/teachers/");

            const teachers = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];

            setTotalTeachers(teachers.length);

        } catch (error) {

            console.error("Error fetching total teachers:", error);

        }

    }, []);


    // ==========================================
    // FETCH DASHBOARD STATISTICS
    // ==========================================

    const fetchDashboardStats = useCallback(async () => {

        try {

            const response = await API.get("/courses/");

            const courses = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];

            const activeCoursesList = courses.filter(
                (course) => course.is_active === true
            );

            setActiveCourses(activeCoursesList.length);

            setAvailableSeats(
                activeCoursesList.reduce(
                    (total, course) =>
                        total + Number(course.available_seats ?? 0),
                    0
                )
            );

        } catch (error) {

            console.error("Error fetching dashboard statistics:", error);

        }

    }, []);


    // ==========================================
    // FETCH RECENT ACTIVITIES
    // ==========================================

    const fetchRecentActivities = useCallback(async () => {

        try {

            setActivitiesLoading(true);
            setActivitiesError("");

            const response = await API.get("/activity-logs/", {
                params: {
                    skip: 0,
                    limit: 5,
                    sort_order: "desc"
                }
            });

            const data = response.data;

            setRecentActivities(
                Array.isArray(data?.activities)
                    ? data.activities
                    : []
            );

        } catch (error) {

            console.error("Error fetching recent activities:", error);

            setRecentActivities([]);

            setActivitiesError(
                error.response?.data?.detail ||
                "Unable to load recent activities."
            );

        } finally {

            setActivitiesLoading(false);

        }

    }, []);


    // ==========================================
    // INITIAL DATA FETCH
    // ==========================================

    useEffect(() => {

        fetchTotalStudents();
        fetchTotalTeachers();
        fetchDashboardStats();
        fetchRecentActivities();

    }, [
        fetchTotalStudents,
        fetchTotalTeachers,
        fetchDashboardStats,
        fetchRecentActivities
    ]);


    // ==========================================
    // SIDEBAR MENU
    // ==========================================

    const menuItems = [
        {
            heading: "MAIN MENU",
            items: [
                { name: "Dashboard", icon: LayoutDashboard },
                { name: "Students", icon: Users },
                { name: "Student Records Management", icon: FileSpreadsheet },
                { name: "Courses", icon: BookOpen },
                { name: "Subjects", icon: BookOpen },
                { name: "Course Seats", icon: Armchair },
                { name: "Teachers", icon: UserRound },
                { name: "Attendance Reports", icon: CalendarDays },
                { name: "Timetable Management", icon: Clock },
                { name: "Examination Management", icon: FileText },
                { name: "Results Management", icon: Award },
                { name: "Fees", icon: Wallet },
                { name: "Fee Payment Reports", icon: ChartNoAxesCombined },
                { name: "Activity Logs", icon: Activity },
                { name: "Documents", icon: FileText }
            ]
        },
        {
            heading: "SETTINGS",
            items: [
                { name: "Profile Settings", icon: Settings }
            ]
        }
    ];


    // ==========================================
    // DASHBOARD STATISTICS CARDS
    // ==========================================

    const stats = [
        {
            title: "Total Students",
            value: String(totalStudents),
            icon: Users,
            color: "blue",
            description: "Registered students"
        },
        {
            title: "Total Teachers",
            value: String(totalTeachers),
            icon: UserRound,
            color: "purple",
            description: "Registered teachers"
        },
        {
            title: "Active Courses",
            value: String(activeCourses),
            icon: BookOpen,
            color: "green",
            description: "Currently available"
        },
        {
            title: "Available Seats",
            value: String(availableSeats),
            icon: Armchair,
            color: "orange",
            description: "Seats remaining"
        }
    ];


    // ==========================================
    // LOGOUT
    // ==========================================

    const handleLogout = () => {

        localStorage.removeItem("access_token");
        localStorage.removeItem("user");

        window.location.reload();

    };


    // ==========================================
    // PROFILE SETTINGS
    // ==========================================

    const openProfile = () => {

        setActivePage("Profile Settings");
        setSidebarOpen(false);

    };


    const handleProfileUpdated = (updatedUser) => {
        profileRevision.current += 1;
        setUser(updatedUser);
        persistUser(updatedUser);
    };


    // ==========================================
    // RENDER
    // ==========================================

    return (

        <div className={`admin-dashboard ${darkMode ? "dark" : ""}`}>

            {sidebarOpen && (

                <div
                    className="admin-overlay"
                    onClick={() => setSidebarOpen(false)}
                />

            )}


            {/* ==================================
                SIDEBAR
            ================================== */}

            <aside className={`admin-sidebar ${sidebarOpen ? "open" : ""}`}>

                <div className="admin-sidebar-logo">

                    <div className="admin-logo-icon">
                        <GraduationCap size={27} />
                    </div>

                    <div>
                        <h2>SMS PORTAL</h2>
                        <span>Administration</span>
                    </div>

                    <button
                        className="admin-close-sidebar"
                        onClick={() => setSidebarOpen(false)}
                        aria-label="Close sidebar"
                    >
                        <X size={20} />
                    </button>

                </div>


                <nav className="admin-sidebar-navigation">

                    {menuItems.map((section) => (

                        <div
                            className="admin-menu-section"
                            key={section.heading}
                        >

                            <p className="admin-menu-heading">
                                {section.heading}
                            </p>

                            {section.items.map((item) => {

                                const Icon = item.icon;

                                return (

                                    <button
                                        key={item.name}
                                        className={`admin-menu-link ${
                                            activePage === item.name
                                                ? "active"
                                                : ""
                                        }`}
                                        onClick={() => {
                                            setActivePage(item.name);
                                            setSidebarOpen(false);
                                        }}
                                    >

                                        <Icon size={19} />

                                        <span>{item.name}</span>

                                    </button>

                                );

                            })}

                        </div>

                    ))}

                </nav>


                <div className="admin-sidebar-bottom">

                    <div className="admin-sidebar-footer">

                        <GraduationCap size={19} />

                        <div>
                            <strong>Student Management</strong>
                            <span>System Version 1.0</span>
                        </div>

                    </div>

                </div>

            </aside>


            {/* ==================================
                MAIN CONTENT
            ================================== */}

            <main className="admin-main-content">


                {/* ==================================
                    NAVBAR
                ================================== */}

                <header className="admin-navbar">

                    <div className="admin-navbar-left">

                        <button
                            className="admin-mobile-menu"
                            onClick={() => setSidebarOpen(true)}
                            aria-label="Open sidebar"
                        >
                            <Menu size={22} />
                        </button>

                        <div>
                            <h2>{activePage}</h2>
                            <p>Administration / {activePage}</p>
                        </div>

                    </div>


                    <div className="admin-navbar-right">

                        <div className="admin-search">

                            <Search size={17} />

                            <input
                                type="text"
                                placeholder="Search students, courses, teachers..."
                                aria-label="Global search"
                            />

                        </div>


                        <button
                            className="admin-theme-button"
                            onClick={() => setDarkMode((prev) => !prev)}
                            title="Toggle theme"
                            aria-label="Toggle theme"
                        >

                            {darkMode
                                ? <Sun size={19} />
                                : <Moon size={19} />
                            }

                        </button>


                        {/* ADMIN PROFILE */}

                        <button
                            type="button"
                            className="admin-user-profile admin-profile-clickable"
                            onClick={openProfile}
                            title="Open Profile Settings"
                            aria-label="Open Admin Profile Settings"
                        >

                            <div className="admin-user-avatar">

                                <AdminAvatar
                                    key={getAdminProfileImage(user.profile_image)}
                                    src={getAdminProfileImage(user.profile_image)}
                                    name={user.name}
                                />

                            </div>


                            <div className="admin-user-info">

                                <strong>
                                    {user.name || "Administrator"}
                                </strong>

                                <span>Administrator</span>

                            </div>

                        </button>


                        <button
                            className="admin-logout-button"
                            onClick={handleLogout}
                            title="Logout"
                        >

                            <LogOut size={17} />
                            <span>Logout</span>

                        </button>

                    </div>

                </header>


                {/* ==================================
                    PAGE CONTENT
                ================================== */}

                <section className="admin-dashboard-body">


                    {/* ==================================
                        DASHBOARD
                    ================================== */}

                    {activePage === "Dashboard" ? (

                        <>

                            {/* WELCOME SECTION */}

                            <div className="admin-welcome-section">

                                <div>

                                    <h1>
                                        Welcome back, {user.name || "Admin"}!
                                    </h1>

                                    <p>
                                        Here's what's happening in your college today.
                                    </p>

                                </div>


                                <div className="admin-date">

                                    <CalendarDays size={17} />

                                    {new Date().toLocaleDateString("en-IN", {
                                        day: "2-digit",
                                        month: "long",
                                        year: "numeric"
                                    })}

                                </div>

                            </div>


                            {/* STATISTICS */}

                            <div className="admin-stats-grid">

                                {stats.map((stat) => {

                                    const Icon = stat.icon;

                                    return (

                                        <div
                                            className="admin-stat-card"
                                            key={stat.title}
                                        >

                                            <div className="admin-stat-top">

                                                <div
                                                    className={`admin-stat-icon ${stat.color}`}
                                                >
                                                    <Icon size={23} />
                                                </div>

                                                <span className="admin-stat-indicator">
                                                    <TrendingUp size={13} />
                                                    Overview
                                                </span>

                                            </div>

                                            <h3>{stat.value}</h3>
                                            <h4>{stat.title}</h4>
                                            <p>{stat.description}</p>

                                        </div>

                                    );

                                })}

                            </div>


                            {/* DASHBOARD PANELS */}

                            <div className="admin-dashboard-grid">


                                {/* RECENT ACTIVITIES */}

                                <div className="admin-panel">

                                    <div className="admin-panel-header">

                                        <div>
                                            <h3>Recent Activities</h3>
                                            <p>Latest activities in your college</p>
                                        </div>

                                        <Activity size={20} />

                                    </div>


                                    {activitiesLoading ? (

                                        <div className="admin-empty-state">
                                            <Activity size={35} />
                                            <h4>Loading activities...</h4>
                                        </div>

                                    ) : activitiesError ? (

                                        <div className="admin-empty-state">
                                            <Activity size={35} />
                                            <h4>Unable to load activities</h4>
                                            <p>{activitiesError}</p>

                                            <button
                                                type="button"
                                                onClick={fetchRecentActivities}
                                                className="dashboard-activity-retry"
                                            >
                                                Try Again
                                            </button>
                                        </div>

                                    ) : recentActivities.length === 0 ? (

                                        <div className="admin-empty-state">
                                            <Activity size={35} />
                                            <h4>No activities yet</h4>
                                            <p>
                                                Recent system activities will appear here.
                                            </p>
                                        </div>

                                    ) : (

                                        <div className="dashboard-recent-activities">

                                            {recentActivities.map((item) => (

                                                <div
                                                    className="dashboard-activity-item"
                                                    key={item.id}
                                                >

                                                    <div className="dashboard-activity-icon">
                                                        <Activity size={17} />
                                                    </div>

                                                    <div className="dashboard-activity-content">

                                                        <div className="dashboard-activity-top">

                                                            <strong>
                                                                {item.user_name || "System"}
                                                            </strong>

                                                            <span className={getActivityBadgeClass(item.action)}>
                                                                {item.action || "Activity"}
                                                            </span>

                                                        </div>

                                                        <p>
                                                            {item.description || "No description available."}
                                                        </p>

                                                        <small>
                                                            {formatActivityDate(item.created_at)}
                                                        </small>

                                                    </div>

                                                </div>

                                            ))}

                                        </div>

                                    )}

                                </div>


                                {/* QUICK OVERVIEW */}

                                <div className="admin-panel">

                                    <div className="admin-panel-header">

                                        <div>
                                            <h3>Quick Overview</h3>
                                            <p>System information</p>
                                        </div>

                                        <Clock size={20} />

                                    </div>


                                    <div className="admin-overview-list">

                                        <div>
                                            <span>System Status</span>

                                            <strong className="admin-status-active">
                                                Active
                                            </strong>
                                        </div>

                                        <div>
                                            <span>Logged-in User</span>
                                            <strong>{user.name || "Admin"}</strong>
                                        </div>

                                        <div>
                                            <span>Account Role</span>
                                            <strong>Administrator</strong>
                                        </div>

                                        <div>
                                            <span>Portal</span>
                                            <strong>SMS Portal</strong>
                                        </div>

                                    </div>

                                </div>

                            </div>

                        </>


                    ) : activePage === "Students" ? (

                        <Students
                            onStudentsChange={fetchTotalStudents}
                        />


                    ) : activePage === "Student Records Management" ? (

                        <StudentExcel />


                    ) : activePage === "Courses" ? (

                        <Courses
                            onCoursesChange={setActiveCourses}
                            onAvailableSeatsChange={setAvailableSeats}
                        />


                    ) : activePage === "Subjects" ? (

                        <Subjects />


                    ) : activePage === "Teachers" ? (

                        <Teachers
                            onTeachersChange={fetchTotalTeachers}
                        />


                    ) : activePage === "Attendance Reports" ? (

                        <AttendanceReports />


                    ) : activePage === "Course Seats" ? (

                        <CourseSeats />


                    ) : activePage === "Timetable Management" ? (

                        <Timetable />


                    ) : activePage === "Examination Management" ? (

                        <Examinations />


                    ) : activePage === "Results Management" ? (

                        <Results />


                    ) : activePage === "Fees" ? (

                        <Fees />


                    ) : activePage === "Fee Payment Reports" ? (

                        <FeePaymentReports />


                    ) : activePage === "Activity Logs" ? (

                        <ActivityLogs />


                    ) : activePage === "Documents" ? (

                        <Documents />


                    ) : activePage === "Profile Settings" ? (

                        <ProfileSettings
                            onProfileUpdated={handleProfileUpdated}
                        />


                    ) : (

                        <div className="admin-placeholder-page">

                            <div>
                                <GraduationCap size={38} />
                            </div>

                            <h2>{activePage}</h2>

                            <p>
                                The {activePage} management module will be developed next.
                            </p>

                        </div>

                    )}

                </section>

            </main>

        </div>

    );

}

export default AdminDashboard;

import { useState, useEffect } from "react";

import {
    LayoutDashboard,
    Users,
    ClipboardCheck,
    CalendarDays,
    BookOpen,
    GraduationCap,
    Bell,
    User,
    LogOut,
    Menu,
    X,
    Moon,
    Sun,
    School
} from "lucide-react";

import API from "../../services/api";

import ProfileSettings from "./ProfileSettings";
import MyStudents from "./MyStudents";
import MarkAttendance from "./MarkAttendance";
import AttendanceHistory from "./AttendanceHistory";
import Examinations from "./Examinations";
import Results from "./Results";
import Notifications from "./Notifications";

import "./TeacherDashboard.css";


// =====================================
// HELPER: NORMALIZE API LIST RESPONSE
// =====================================

function normalizeList(data) {

    if (Array.isArray(data)) {
        return data;
    }

    if (!data || typeof data !== "object") {
        return [];
    }

    const possibleKeys = [
        "timetable",
        "data",
        "items",
        "results",
        "records"
    ];

    for (const key of possibleKeys) {

        if (Array.isArray(data[key])) {
            return data[key];
        }

    }

    return [];

}


// =====================================
// HELPER: GET API ERROR
// =====================================

function getApiError(error) {

    return (
        error?.response?.data?.detail ||
        error?.response?.data?.message ||
        error?.message ||
        "Something went wrong"
    );

}


// =====================================
// GET STORED USER SAFELY
// =====================================

function getStoredUser() {

    try {

        return JSON.parse(
            localStorage.getItem("user") || "{}"
        );

    } catch {

        return {};

    }

}


function TeacherDashboard() {

    const [activePage, setActivePage] = useState("Dashboard");

    const [user, setUser] = useState(getStoredUser);

    const [darkMode, setDarkMode] = useState(
        localStorage.getItem("sms_dark_mode") === "true"
    );

    const [sidebarOpen, setSidebarOpen] = useState(false);


    // =====================================
    // DASHBOARD DATA STATES
    // =====================================

    const [timetable, setTimetable] = useState([]);

    const [attendance, setAttendance] = useState([]);

    const [assignmentStats, setAssignmentStats] = useState({
        total_subjects: 0,
        total_courses: 0
    });

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState("");


    // =====================================
    // DASHBOARD STATISTICS
    // =====================================

    const myLectures = timetable.length;

    const assignedSubjects = assignmentStats.total_subjects;

    const assignedCourses = assignmentStats.total_courses;

    const attendanceRecords = attendance.length;


    // =====================================
    // PROFILE IMAGE URL
    // =====================================

    const profileImage =
        typeof user.profile_image === "string"
            ? user.profile_image
            : null;

    const profileImageUrl = profileImage
        ? (
            profileImage.startsWith("http")
                ? profileImage
                : `http://127.0.0.1:8000${profileImage}`
        )
        : null;


    // =====================================
    // TEACHER MENU
    // =====================================

    const menuItems = [
        { title: "Dashboard", icon: LayoutDashboard },
        { title: "My Students", icon: Users },
        { title: "Mark Attendance", icon: ClipboardCheck },
        { title: "Attendance History", icon: CalendarDays },
        { title: "Examinations", icon: BookOpen },
        { title: "Results", icon: GraduationCap },
        { title: "Notifications", icon: Bell },
        { title: "Profile Settings", icon: User }
    ];


    // =====================================
    // FETCH TEACHER DATA
    // =====================================

    const fetchDashboardData = async () => {

        setLoading(true);
        setError("");

        const results = await Promise.allSettled([

            // 0: Teacher timetable
            API.get("/timetable/teacher/my"),

            // 1: Teacher attendance
            API.get("/attendance/my"),

            // 2: Teacher profile
            API.get("/auth/me"),

            // 3: Teacher assignments and latest profile image
            API.get("/teachers/me/assignments")

        ]);

        const errors = [];


        // =====================================
        // TIMETABLE DATA
        // =====================================

        if (results[0].status === "fulfilled") {

            const responseData = results[0].value.data;

            console.log(
                "TIMETABLE API RESPONSE:",
                responseData
            );

            const timetableRecords = normalizeList(responseData);

            console.log(
                "NORMALIZED TIMETABLE:",
                timetableRecords
            );

            setTimetable(timetableRecords);

        } else {

            console.error(
                "TIMETABLE ERROR:",
                results[0].reason
            );

            setTimetable([]);

            errors.push(
                "Timetable: " + getApiError(results[0].reason)
            );

        }


        // =====================================
        // ATTENDANCE DATA
        // =====================================

        if (results[1].status === "fulfilled") {

            const responseData = results[1].value.data;

            console.log(
                "ATTENDANCE API RESPONSE:",
                responseData
            );

            setAttendance(
                normalizeList(responseData)
            );

        } else {

            console.error(
                "ATTENDANCE ERROR:",
                results[1].reason
            );

            setAttendance([]);

            errors.push(
                "Attendance: " + getApiError(results[1].reason)
            );

        }


        // =====================================
        // PROFILE DATA
        // =====================================

        if (results[2].status === "fulfilled") {

            const responseData = results[2].value.data;

            console.log(
                "PROFILE API RESPONSE:",
                responseData
            );

            const profileData =
                responseData?.user ??
                responseData?.data ??
                responseData;

            const previousUser = getStoredUser();

            const updatedUser = {
                ...previousUser,
                ...profileData
            };

            localStorage.setItem(
                "user",
                JSON.stringify(updatedUser)
            );

            setUser(updatedUser);

        } else {

            console.error(
                "PROFILE ERROR:",
                results[2].reason
            );

            errors.push(
                "Profile: " + getApiError(results[2].reason)
            );

        }


        // =====================================
        // ASSIGNED SUBJECTS, COURSES AND IMAGE
        // =====================================

        if (results[3].status === "fulfilled") {

            const data = results[3].value.data;

            console.log(
                "TEACHER ASSIGNMENTS:",
                data
            );

            // Update assignment counts

            setAssignmentStats({

                total_subjects: Number(
                    data?.total_subjects ?? 0
                ),

                total_courses: Number(
                    data?.total_courses ?? 0
                )

            });

            // Update the latest Admin-uploaded image

            const previousUser = getStoredUser();

            const updatedUser = {
                ...previousUser,
                profile_image: data?.profile_image ?? null
            };

            localStorage.setItem(
                "user",
                JSON.stringify(updatedUser)
            );

            setUser(updatedUser);

        } else {

            console.error(
                "ASSIGNMENT ERROR:",
                results[3].reason
            );

            setAssignmentStats({
                total_subjects: 0,
                total_courses: 0
            });

            errors.push(
                "Assignments: " + getApiError(results[3].reason)
            );

        }


        // =====================================
        // ERROR HANDLING
        // =====================================

        if (errors.length > 0) {

            setError(errors.join(" | "));

        }

        setLoading(false);

    };


    // =====================================
    // INITIAL DATA FETCH
    // =====================================

    useEffect(() => {

        fetchDashboardData();

    }, []);


    // =====================================
    // DARK MODE
    // =====================================

    const toggleDarkMode = () => {

        const newMode = !darkMode;

        setDarkMode(newMode);

        localStorage.setItem(
            "sms_dark_mode",
            String(newMode)
        );

    };


    // =====================================
    // OPEN PROFILE SETTINGS
    // =====================================

    const openProfileSettings = () => {

        setActivePage("Profile Settings");

        setSidebarOpen(false);

    };


    // =====================================
    // LOGOUT
    // =====================================

    const handleLogout = () => {

        localStorage.removeItem("access_token");

        localStorage.removeItem("user");

        window.location.reload();

    };


    // =====================================
    // PAGE CONTENT
    // =====================================

    const renderPage = () => {

        switch (activePage) {


            // =====================================
            // DASHBOARD
            // =====================================

            case "Dashboard":

                return (

                    <div className="teacher-page">


                        {/* WELCOME SECTION */}

                        <div className="teacher-welcome-section">

                            <div>

                                <h2>
                                    Welcome back, {user.name || "Teacher"}!
                                </h2>

                                <p>
                                    Here's an overview of your teaching activities.
                                </p>

                            </div>


                            <div className="teacher-date">

                                {new Date().toLocaleDateString("en-IN", {
                                    day: "2-digit",
                                    month: "long",
                                    year: "numeric"
                                })}

                            </div>

                        </div>


                        {/* ERROR MESSAGE */}

                        {error && (

                            <div className="teacher-error">

                                {error}

                            </div>

                        )}


                        {/* STATISTICS */}

                        <div className="teacher-stats-grid">


                            {/* MY LECTURES */}

                            <div className="teacher-stat-card">

                                <div className="teacher-stat-icon">
                                    <CalendarDays size={23} />
                                </div>

                                <div>

                                    <span>My Lectures</span>

                                    <h3>
                                        {loading ? "..." : myLectures}
                                    </h3>

                                </div>

                            </div>


                            {/* ASSIGNED SUBJECTS */}

                            <div className="teacher-stat-card">

                                <div className="teacher-stat-icon">
                                    <BookOpen size={23} />
                                </div>

                                <div>

                                    <span>Assigned Subjects</span>

                                    <h3>
                                        {loading ? "..." : assignedSubjects}
                                    </h3>

                                </div>

                            </div>


                            {/* ASSIGNED COURSES */}

                            <div className="teacher-stat-card">

                                <div className="teacher-stat-icon">
                                    <School size={23} />
                                </div>

                                <div>

                                    <span>Assigned Courses</span>

                                    <h3>
                                        {loading ? "..." : assignedCourses}
                                    </h3>

                                </div>

                            </div>


                            {/* ATTENDANCE RECORDS */}

                            <div className="teacher-stat-card">

                                <div className="teacher-stat-icon">
                                    <ClipboardCheck size={23} />
                                </div>

                                <div>

                                    <span>Attendance Records</span>

                                    <h3>
                                        {loading ? "..." : attendanceRecords}
                                    </h3>

                                </div>

                            </div>


                        </div>


                        {/* TIMETABLE PANEL */}

                        <div className="teacher-dashboard-grid">

                            <div className="teacher-panel">


                                <div className="teacher-panel-heading">

                                    <h3>My Timetable</h3>

                                </div>


                                {loading ? (

                                    <p>Loading timetable...</p>

                                ) : timetable.length === 0 ? (

                                    <p>
                                        No active timetable assignments found.
                                    </p>

                                ) : (

                                    <div className="teacher-table-wrapper">

                                        <table className="teacher-table">

                                            <thead>

                                                <tr>
                                                    <th>Day</th>
                                                    <th>Lecture</th>
                                                    <th>Course</th>
                                                    <th>Subject</th>
                                                    <th>Time</th>
                                                </tr>

                                            </thead>


                                            <tbody>

                                                {timetable.map((item, index) => (

                                                    <tr key={item.id ?? index}>

                                                        <td>
                                                            {item.day_of_week || "-"}
                                                        </td>

                                                        <td>
                                                            {item.lecture_number ?? "-"}
                                                        </td>

                                                        <td>
                                                            {
                                                                item.course?.name ||
                                                                item.course_name ||
                                                                "-"
                                                            }
                                                        </td>

                                                        <td>
                                                            {
                                                                item.subject?.name ||
                                                                item.subject_name ||
                                                                "-"
                                                            }
                                                        </td>

                                                        <td>
                                                            {item.start_time || "-"} - {item.end_time || "-"}
                                                        </td>

                                                    </tr>

                                                ))}

                                            </tbody>

                                        </table>

                                    </div>

                                )}

                            </div>

                        </div>

                    </div>

                );


            // =====================================
            // MY STUDENTS
            // =====================================

            case "My Students":

                return <MyStudents />;


            // =====================================
            // MARK ATTENDANCE
            // =====================================

            case "Mark Attendance":

                return <MarkAttendance />;


            // =====================================
            // ATTENDANCE HISTORY
            // =====================================

            case "Attendance History":

                return <AttendanceHistory />;


            // =====================================
            // EXAMINATIONS
            // =====================================

            case "Examinations":

                return <Examinations />;


            // =====================================
            // RESULTS
            // =====================================

            case "Results":

                return <Results />;


            // =====================================
            // NOTIFICATIONS
            // =====================================

            case "Notifications":

                return <Notifications />;


            // =====================================
            // PROFILE SETTINGS
            // =====================================

            case "Profile Settings":

                return (

                    <ProfileSettings
                        onProfileUpdated={(updatedProfile) => {

                            setUser(previousUser => {

                                const updatedUser = {
                                    ...previousUser,
                                    ...updatedProfile
                                };

                                localStorage.setItem(
                                    "user",
                                    JSON.stringify(updatedUser)
                                );

                                return updatedUser;

                            });

                        }}
                    />

                );


            // =====================================
            // OTHER PAGES
            // =====================================

            default:

                return (

                    <div className="teacher-page">

                        <h2>{activePage}</h2>

                        <p>
                            This section will be implemented in the next steps.
                        </p>

                    </div>

                );

        }

    };


    // =====================================
    // MAIN RENDER
    // =====================================

    return (

        <div className={`teacher-dashboard ${darkMode ? "dark" : ""}`}>


            {/* MOBILE OVERLAY */}

            {sidebarOpen && (

                <div
                    className="teacher-sidebar-overlay"
                    onClick={() => setSidebarOpen(false)}
                />

            )}


            {/* SIDEBAR */}

            <aside className={`teacher-sidebar ${sidebarOpen ? "open" : ""}`}>


                {/* LOGO */}

                <div className="teacher-sidebar-logo">

                    <div className="teacher-logo-icon">
                        <GraduationCap size={25} />
                    </div>

                    <div>
                        <h2>SMS</h2>
                        <span>Teacher Portal</span>
                    </div>

                    <button
                        className="teacher-close-sidebar"
                        onClick={() => setSidebarOpen(false)}
                    >
                        <X size={20} />
                    </button>

                </div>


                {/* MENU */}

                <div className="teacher-menu-section">

                    <span className="teacher-menu-label">
                        MAIN MENU
                    </span>


                    {menuItems.map((item) => {

                        const Icon = item.icon;

                        return (

                            <button
                                key={item.title}
                                className={`teacher-menu-link ${
                                    activePage === item.title ? "active" : ""
                                }`}
                                onClick={() => {

                                    setActivePage(item.title);

                                    setSidebarOpen(false);

                                }}
                            >

                                <Icon size={19} />

                                <span>{item.title}</span>

                            </button>

                        );

                    })}

                </div>

            </aside>


            {/* MAIN CONTENT */}

            <main className="teacher-main-content">


                {/* NAVBAR */}

                <header className="teacher-navbar">


                    <div className="teacher-navbar-left">

                        <button
                            className="teacher-mobile-menu"
                            onClick={() => setSidebarOpen(true)}
                        >
                            <Menu size={23} />
                        </button>


                        <div>

                            <h3>{activePage}</h3>

                            <span>Teacher Portal</span>

                        </div>

                    </div>


                    <div className="teacher-navbar-right">


                        {/* THEME BUTTON */}

                        <button
                            className="teacher-theme-button"
                            onClick={toggleDarkMode}
                            title="Toggle theme"
                        >

                            {darkMode
                                ? <Sun size={19} />
                                : <Moon size={19} />
                            }

                        </button>


                        {/* TEACHER PROFILE */}

                        <button
                            type="button"
                            className="teacher-user-profile"
                            onClick={openProfileSettings}
                            title="Open Profile Settings"
                        >

                            <div className="teacher-user-avatar">

                                {profileImageUrl ? (

                                    <img
                                        src={profileImageUrl}
                                        alt="Teacher Profile"
                                        key={profileImageUrl}
                                    />

                                ) : (

                                    user.name?.charAt(0).toUpperCase() || "T"

                                )}

                            </div>


                            <div className="teacher-user-info">

                                <strong>
                                    {user.name || "Teacher"}
                                </strong>

                                <span>Teacher</span>

                            </div>

                        </button>


                        {/* LOGOUT */}

                        <button
                            className="teacher-navbar-logout"
                            onClick={handleLogout}
                            title="Logout"
                        >

                            <LogOut size={18} />

                            <span>Logout</span>

                        </button>

                    </div>

                </header>


                {/* PAGE BODY */}

                <section className="teacher-dashboard-body">

                    {renderPage()}

                </section>

            </main>

        </div>

    );

}

export default TeacherDashboard;

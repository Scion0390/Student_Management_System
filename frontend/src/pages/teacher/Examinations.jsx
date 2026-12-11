
import { useCallback, useEffect, useMemo, useState } from "react";

import {
    BookOpen,
    GraduationCap,
    CalendarDays,
    Clock,
    MapPin,
    Users,
    Search,
    RefreshCw,
    Eye,
    EyeOff,
    CheckCircle,
    AlertCircle,
    ClipboardList,
    Filter
} from "lucide-react";

import API from "../../services/api";

import "./Examinations.css";


function getList(data) {
    return Array.isArray(data) ? data : [];
}


function getToday() {
    const now = new Date();

    const year = now.getFullYear();
    const month = String(now.getMonth() + 1).padStart(2, "0");
    const day = String(now.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
}


function formatDate(value) {

    if (!value) return "—";

    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "long",
        year: "numeric"
    });

}


function formatTime(value) {

    if (!value) return "—";

    const match = String(value).match(
        /^(\d{1,2}):(\d{2})/
    );

    if (!match) return value;

    const hours = Number(match[1]);
    const minutes = Number(match[2]);

    const suffix = hours >= 12 ? "PM" : "AM";
    const formattedHours = hours % 12 || 12;

    return `${formattedHours}:${String(minutes).padStart(2, "0")} ${suffix}`;

}


function getExamStatus(exam) {

    const today = getToday();

    const examDate = String(exam.exam_date);

    if (examDate > today) {
        return "Upcoming";
    }

    if (examDate < today) {
        return "Completed";
    }

    const endTime = String(exam.end_time || "");

    const match = endTime.match(/^(\d{1,2}):(\d{2})/);

    if (!match) {
        return "Today";
    }

    const endMinutes =
        Number(match[1]) * 60 + Number(match[2]);

    const now = new Date();

    const currentMinutes =
        now.getHours() * 60 + now.getMinutes();

    return currentMinutes > endMinutes
        ? "Completed"
        : "Today";

}


function Examinations() {

    const [examinations, setExaminations] = useState([]);

    const [search, setSearch] = useState("");

    const [statusFilter, setStatusFilter] = useState("All");

    const [courseFilter, setCourseFilter] = useState("All");

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState("");

    const [selectedExam, setSelectedExam] = useState(null);

    const [students, setStudents] = useState([]);

    const [studentsLoading, setStudentsLoading] = useState(false);

    const [studentError, setStudentError] = useState("");


    // =====================================
    // FETCH TEACHER EXAMINATIONS
    // =====================================

    const fetchExaminations = useCallback(async () => {

        setLoading(true);

        setError("");

        try {

            const response = await API.get(
                "/examinations/teacher/my-exams"
            );

            const data = getList(response.data);

            setExaminations(data);

            if (
                selectedExam &&
                !data.some(
                    exam => exam.id === selectedExam.id
                )
            ) {

                setSelectedExam(null);
                setStudents([]);

            }

        } catch (err) {

            console.error(
                "EXAMINATIONS ERROR:",
                err
            );

            setExaminations([]);

            setError(
                err.response?.data?.detail ||
                err.response?.data?.message ||
                "Unable to load examinations."
            );

        } finally {

            setLoading(false);

        }

    }, [selectedExam]);


    // =====================================
    // INITIAL FETCH
    // =====================================

    useEffect(() => {

        fetchExaminations();

    }, [fetchExaminations]);


    // =====================================
    // COURSE FILTER OPTIONS
    // =====================================

    const courses = useMemo(() => {

        return [
            "All",
            ...new Set(
                examinations.map(exam => exam.course_name).filter(Boolean)
            )
        ];

    }, [examinations]);


    // =====================================
    // EXAMINATION STATISTICS
    // =====================================

    const statistics = useMemo(() => {

        return {

            total: examinations.length,

            upcoming: examinations.filter(
                exam => getExamStatus(exam) === "Upcoming"
            ).length,

            today: examinations.filter(
                exam => getExamStatus(exam) === "Today"
            ).length,

            completed: examinations.filter(
                exam => getExamStatus(exam) === "Completed"
            ).length

        };

    }, [examinations]);


    // =====================================
    // SEARCH AND FILTER
    // =====================================

    const filteredExaminations = useMemo(() => {

        return examinations.filter(exam => {

            const searchValue = search.toLowerCase();

            const matchesSearch = (

                (exam.exam_name || "").toLowerCase().includes(searchValue) ||

                (exam.course_name || "").toLowerCase().includes(searchValue) ||

                (exam.subject_name || "").toLowerCase().includes(searchValue) ||

                String(exam.semester).includes(searchValue)

            );

            const matchesCourse =
                courseFilter === "All" ||
                exam.course_name === courseFilter;

            const status = getExamStatus(exam);

            const matchesStatus =
                statusFilter === "All" ||
                status === statusFilter;

            return (
                matchesSearch &&
                matchesCourse &&
                matchesStatus
            );

        });

    }, [
        examinations,
        search,
        courseFilter,
        statusFilter
    ]);


    // =====================================
    // FETCH STUDENTS FOR AN EXAMINATION
    // =====================================

    const viewStudents = async (exam) => {

        // CLOSE CURRENT EXAM

        if (selectedExam?.id === exam.id) {

            setSelectedExam(null);

            setStudents([]);

            setStudentError("");

            return;

        }


        setSelectedExam(exam);

        setStudents([]);

        setStudentError("");

        setStudentsLoading(true);


        try {

            if (
                exam.course_id == null ||
                exam.subject_id == null
            ) {

                throw new Error(
                    "Course ID or Subject ID is missing from the examination response."
                );

            }

            const response = await API.get(
                "/attendance/students",
                {
                    params: {
                        course_id: exam.course_id,
                        subject_id: exam.subject_id
                    }
                }
            );

            setStudents(
                getList(response.data)
            );

        } catch (err) {

            console.error(
                "EXAM STUDENTS ERROR:",
                err
            );

            setStudents([]);

            setStudentError(
                err.response?.data?.detail ||
                err.response?.data?.message ||
                err.message ||
                "Unable to load examination students."
            );

        } finally {

            setStudentsLoading(false);

        }

    };


    // =====================================
    // MAIN RENDER
    // =====================================

    return (

        <div className="examinations-page">


            {/* PAGE HEADER */}

            <div className="examinations-header">

                <div>

                    <h2>My Examinations</h2>

                    <p>
                        View examination schedules and eligible students.
                    </p>

                </div>


                <button
                    className="examinations-refresh"
                    onClick={fetchExaminations}
                    disabled={loading}
                >

                    <RefreshCw
                        size={17}
                        className={
                            loading ? "exam-spin" : ""
                        }
                    />

                    Refresh

                </button>

            </div>


            {/* STATISTICS */}

            <div className="examinations-stats">


                <div className="exam-stat-card">

                    <div className="exam-stat-icon total">
                        <ClipboardList size={22} />
                    </div>

                    <div>

                        <span>Total Examinations</span>

                        <h3>
                            {loading ? "..." : statistics.total}
                        </h3>

                    </div>

                </div>


                <div className="exam-stat-card">

                    <div className="exam-stat-icon upcoming">
                        <CalendarDays size={22} />
                    </div>

                    <div>

                        <span>Upcoming</span>

                        <h3>{statistics.upcoming}</h3>

                    </div>

                </div>


                <div className="exam-stat-card">

                    <div className="exam-stat-icon today">
                        <Clock size={22} />
                    </div>

                    <div>

                        <span>Today</span>

                        <h3>{statistics.today}</h3>

                    </div>

                </div>


                <div className="exam-stat-card">

                    <div className="exam-stat-icon completed">
                        <CheckCircle size={22} />
                    </div>

                    <div>

                        <span>Completed</span>

                        <h3>{statistics.completed}</h3>

                    </div>

                </div>

            </div>


            {/* ERROR */}

            {error && (

                <div className="exam-alert error">

                    <AlertCircle size={18} />

                    {error}

                </div>

            )}


            {/* FILTER PANEL */}

            <div className="examinations-filter-panel">

                <div className="exam-filter-heading">

                    <div>

                        <Filter size={18} />

                        <h3>Find Examinations</h3>

                    </div>

                </div>


                <div className="exam-filter-controls">


                    {/* SEARCH */}

                    <div className="exam-search">

                        <Search size={18} />

                        <input
                            type="text"
                            placeholder="Search exam, subject or course..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />

                    </div>


                    {/* COURSE FILTER */}

                    <select
                        value={courseFilter}
                        onChange={e => setCourseFilter(e.target.value)}
                    >

                        {courses.map(course => (

                            <option
                                key={course}
                                value={course}
                            >

                                {course === "All" ? "All Courses" : course}

                            </option>

                        ))}

                    </select>


                    {/* STATUS FILTER */}

                    <select
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                    >

                        <option value="All">All Status</option>

                        <option value="Upcoming">Upcoming</option>

                        <option value="Today">Today</option>

                        <option value="Completed">Completed</option>

                    </select>

                </div>

            </div>


            {/* EXAMINATION LIST */}

            <div className="examinations-list-panel">


                <div className="examinations-list-heading">

                    <div>

                        <h3>Examination Schedule</h3>

                        <span>
                            {loading
                                ? "Loading examinations..."
                                : `${filteredExaminations.length} examinations found`
                            }
                        </span>

                    </div>

                </div>


                {loading ? (

                    <div className="exam-empty-state">

                        <RefreshCw
                            size={28}
                            className="exam-spin"
                        />

                        <span>Loading examinations...</span>

                    </div>

                ) : filteredExaminations.length === 0 ? (

                    <div className="exam-empty-state">

                        <BookOpen size={35} />

                        <strong>No examinations found</strong>

                        <span>
                            No examinations match your selected filters.
                        </span>

                    </div>

                ) : (

                    <div className="examinations-list">


                        {filteredExaminations.map(exam => {

                            const status = getExamStatus(exam);

                            const isExpanded =
                                selectedExam?.id === exam.id;

                            return (

                                <div
                                    className={`examination-card ${
                                        isExpanded ? "expanded" : ""
                                    }`}
                                    key={exam.id}
                                >


                                    {/* EXAM CARD HEADER */}

                                    <div className="exam-card-header">

                                        <div className="exam-card-main">

                                            <div className="exam-card-icon">

                                                <BookOpen size={22} />

                                            </div>

                                            <div>

                                                <h3>
                                                    {exam.exam_name}
                                                </h3>

                                                <span>
                                                    Semester {exam.semester}
                                                </span>

                                            </div>

                                        </div>


                                        <span
                                            className={`exam-status ${status.toLowerCase()}`}
                                        >
                                            {status}
                                        </span>

                                    </div>


                                    {/* EXAM DETAILS */}

                                    <div className="exam-details-grid">


                                        <div className="exam-detail-item">

                                            <GraduationCap size={17} />

                                            <div>

                                                <span>Course</span>

                                                <strong>
                                                    {exam.course_name}
                                                </strong>

                                            </div>

                                        </div>


                                        <div className="exam-detail-item">

                                            <BookOpen size={17} />

                                            <div>

                                                <span>Subject</span>

                                                <strong>
                                                    {exam.subject_name}
                                                </strong>

                                            </div>

                                        </div>


                                        <div className="exam-detail-item">

                                            <CalendarDays size={17} />

                                            <div>

                                                <span>Exam Date</span>

                                                <strong>
                                                    {formatDate(exam.exam_date)}
                                                </strong>

                                            </div>

                                        </div>


                                        <div className="exam-detail-item">

                                            <Clock size={17} />

                                            <div>

                                                <span>Exam Time</span>

                                                <strong>

                                                    {formatTime(exam.start_time)}
                                                    {" - "}
                                                    {formatTime(exam.end_time)}

                                                </strong>

                                            </div>

                                        </div>


                                        <div className="exam-detail-item">

                                            <MapPin size={17} />

                                            <div>

                                                <span>Room</span>

                                                <strong>
                                                    {exam.room_number || "—"}
                                                </strong>

                                            </div>

                                        </div>


                                        <div className="exam-detail-item">

                                            <ClipboardList size={17} />

                                            <div>

                                                <span>Total Marks</span>

                                                <strong>
                                                    {exam.total_marks}
                                                </strong>

                                            </div>

                                        </div>


                                        <div className="exam-detail-item">

                                            <CheckCircle size={17} />

                                            <div>

                                                <span>Passing Marks</span>

                                                <strong>
                                                    {exam.passing_marks}
                                                </strong>

                                            </div>

                                        </div>


                                    </div>


                                    {/* VIEW STUDENTS BUTTON */}

                                    <div className="exam-card-footer">

                                        <button
                                            className="exam-view-students"
                                            onClick={() => viewStudents(exam)}
                                        >

                                            {isExpanded ? (

                                                <>
                                                    <EyeOff size={17} />
                                                    Hide Students
                                                </>

                                            ) : (

                                                <>
                                                    <Users size={17} />
                                                    View Students
                                                </>

                                            )}

                                        </button>

                                    </div>


                                    {/* STUDENT SECTION */}

                                    {isExpanded && (

                                        <div className="exam-students-section">


                                            <div className="exam-students-heading">

                                                <div>

                                                    <h4>Eligible Students</h4>

                                                    <span>
                                                        {studentsLoading
                                                            ? "Loading..."
                                                            : `${students.length} students enrolled`
                                                        }
                                                    </span>

                                                </div>

                                            </div>


                                            {studentsLoading ? (

                                                <div className="exam-student-empty">

                                                    <RefreshCw
                                                        size={23}
                                                        className="exam-spin"
                                                    />

                                                    Loading students...

                                                </div>

                                            ) : studentError ? (

                                                <div className="exam-alert error">

                                                    <AlertCircle size={17} />

                                                    {studentError}

                                                </div>

                                            ) : students.length === 0 ? (

                                                <div className="exam-student-empty">

                                                    <Users size={27} />

                                                    No eligible students found.

                                                </div>

                                            ) : (

                                                <div className="exam-students-table-wrapper">

                                                    <table className="exam-students-table">

                                                        <thead>

                                                            <tr>

                                                                <th>#</th>
                                                                <th>Student</th>
                                                                <th>Email</th>
                                                                <th>Phone</th>

                                                            </tr>

                                                        </thead>

                                                        <tbody>

                                                            {students.map((student, index) => (

                                                                <tr key={student.student_id}>

                                                                    <td>
                                                                        {index + 1}
                                                                    </td>

                                                                    <td>

                                                                        <div className="exam-student-name">

                                                                            <div className="exam-student-avatar">

                                                                                {student.name
                                                                                    ?.charAt(0)
                                                                                    .toUpperCase() || "S"
                                                                                }

                                                                            </div>

                                                                            <div>

                                                                                <strong>
                                                                                    {student.name}
                                                                                </strong>

                                                                                <span>
                                                                                    ID: {student.student_id}
                                                                                </span>

                                                                            </div>

                                                                        </div>

                                                                    </td>

                                                                    <td>
                                                                        {student.email || "—"}
                                                                    </td>

                                                                    <td>
                                                                        {student.phone || "—"}
                                                                    </td>

                                                                </tr>

                                                            ))}

                                                        </tbody>

                                                    </table>

                                                </div>

                                            )}

                                        </div>

                                    )}

                                </div>

                            );

                        })}

                    </div>

                )}

            </div>

        </div>

    );

}

export default Examinations;

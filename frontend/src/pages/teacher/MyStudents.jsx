
import { useCallback, useEffect, useMemo, useState } from "react";

import {
    Users,
    Search,
    RefreshCw,
    BookOpen,
    Mail,
    Phone,
    GraduationCap,
    BookMarked
} from "lucide-react";

import API, { API_ORIGIN } from "../../services/api";

import "./MyStudents.css";


const STUDENTS_ENDPOINT = "/students/teacher/my";


// Resolve private signed URLs and legacy backend paths.
function getImageUrl(path) {
    if (typeof path !== "string") return null;
    if (/^https?:\/\//i.test(path)) return path;
    if (path.startsWith("/uploads/")) return `${API_ORIGIN.replace(/\/+$/, "")}${path}`;
    return null;
}

function StudentAvatar({ path, name }) {
    const src = getImageUrl(path);
    const [failed, setFailed] = useState(false);

    useEffect(() => { setFailed(false); }, [src]);

    return (
        <div className="my-student-avatar" style={{ overflow: "hidden" }}>
            {src && !failed ? (
                <img src={src} alt={name} referrerPolicy="no-referrer"
                    onError={() => setFailed(true)}
                    style={{ width: "100%", height: "100%", objectFit: "cover", borderRadius: "inherit" }} />
            ) : (name.charAt(0).toUpperCase() || "?")}
        </div>
    );
}

// =====================================
// GET STUDENT NAME
// =====================================

function getStudentName(student) {

    return (
        student.name ||
        student.full_name ||
        "Unnamed Student"
    );

}


// =====================================
// GET COURSE NAME
// =====================================

function getCourseName(student) {

    if (typeof student.course === "string") {
        return student.course;
    }

    return (
        student.course_name ||
        student.course?.name ||
        student.course?.title ||
        "Unassigned"
    );

}


// =====================================
// GET SUBJECT NAME
// =====================================

function getSubjectName(subject) {

    if (
        typeof subject === "string" ||
        typeof subject === "number"
    ) {
        return String(subject).trim();
    }

    if (subject && typeof subject === "object") {

        return (
            subject.name ||
            subject.subject_name ||
            subject.subjectName ||
            subject.title ||
            subject.label ||
            ""
        ).toString().trim();

    }

    return "";

}


// =====================================
// GET STUDENT SUBJECTS
// =====================================

function getStudentSubjects(student) {

    const subjectFields = [
        student.subjects,
        student.subject,
        student.subject_name,
        student.subjectName,
        student.enrolled_subjects,
        student.enrolledSubjects,
        student.course_subject,
        student.course_subjects
    ];

    const subjects = subjectFields
        .flatMap((value) => {

            if (
                value === null ||
                value === undefined
            ) {
                return [];
            }

            return Array.isArray(value)
                ? value
                : [value];

        })
        .map(getSubjectName)
        .filter(Boolean);

    return [...new Set(subjects)];

}


// =====================================
// MAIN COMPONENT
// =====================================

function MyStudents() {

    const [students, setStudents] = useState([]);

    const [search, setSearch] = useState("");

    const [selectedCourse, setSelectedCourse] = useState(
        "All Courses"
    );

    const [selectedSubject, setSelectedSubject] = useState(
        "All Subjects"
    );

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState("");


    // =====================================
    // FETCH TEACHER STUDENTS
    // =====================================

    const fetchStudents = useCallback(async (background = false) => {
        const silent = background === true;

        if (!silent) setLoading(true);

        if (!silent) setError("");

        try {

            const response = await API.get(
                STUDENTS_ENDPOINT
            );

            const data = response.data;

            const studentList = Array.isArray(data)
                ? data
                : (
                    data?.students ||
                    data?.items ||
                    data?.results ||
                    data?.data ||
                    []
                );

            if (!Array.isArray(studentList)) {

                throw new Error(
                    "Invalid student data received from server."
                );

            }

            setStudents(studentList);
            setError("");

        } catch (err) {

            console.error(
                "TEACHER STUDENTS ERROR:",
                err
            );

            if (silent) return;

            setStudents([]);

            setError(
                err.response?.data?.detail ||
                err.response?.data?.message ||
                err.message ||
                "Unable to load students."
            );

        } finally {

            if (!silent) setLoading(false);

        }

    }, []);


    // =====================================
    // INITIAL DATA FETCH
    // =====================================

    useEffect(() => {

        fetchStudents();
        const refresh = () => fetchStudents(true);
        const onVisible = () => {
            if (document.visibilityState === "visible") refresh();
        };
        const timer = window.setInterval(refresh, 10 * 60 * 1000);
        document.addEventListener("visibilitychange", onVisible);
        return () => {
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisible);
        };
    }, [fetchStudents]);


    // =====================================
    // GET UNIQUE COURSES
    // =====================================

    const courses = useMemo(() => {

        const uniqueCourses = [
            ...new Set(
                students.map(getCourseName)
            )
        ];

        return [
            "All Courses",
            ...uniqueCourses
        ];

    }, [students]);


    // =====================================
    // GET SUBJECTS OF SELECTED COURSE
    // =====================================

    const subjects = useMemo(() => {

        const courseStudents = students.filter((student) => {

            return (
                selectedCourse === "All Courses" ||
                getCourseName(student) === selectedCourse
            );

        });

        const uniqueSubjects = [
            ...new Set(
                courseStudents.flatMap(getStudentSubjects)
            )
        ].sort((a, b) => a.localeCompare(b));

        return uniqueSubjects;

    }, [students, selectedCourse]);


    // =====================================
    // HANDLE COURSE CHANGE
    // =====================================

    const handleCourseChange = (e) => {

        setSelectedCourse(e.target.value);

        // Reset subject when course changes
        setSelectedSubject("All Subjects");

    };


    // =====================================
    // SEARCH, COURSE AND SUBJECT FILTER
    // =====================================

    const filteredStudents = useMemo(() => {

        return students.filter((student) => {

            const name = getStudentName(
                student
            ).toLowerCase();

            const email = (
                student.email || ""
            ).toLowerCase();

            const studentId = String(
                student.id || student.uuid || ""
            ).toLowerCase();

            const course = getCourseName(student);

            const studentSubjects = getStudentSubjects(
                student
            );

            const searchValue = search.toLowerCase().trim();


            // SEARCH FILTER

            const matchesSearch = (
                name.includes(searchValue) ||
                email.includes(searchValue) ||
                studentId.includes(searchValue) ||
                studentSubjects.some((subject) =>
                    subject.toLowerCase().includes(searchValue)
                )
            );


            // COURSE FILTER

            const matchesCourse = (
                selectedCourse === "All Courses" ||
                course === selectedCourse
            );


            // SUBJECT FILTER

            const matchesSubject = (
                selectedSubject === "All Subjects" ||
                studentSubjects.includes(selectedSubject)
            );


            return (
                matchesSearch &&
                matchesCourse &&
                matchesSubject
            );

        });

    }, [
        students,
        search,
        selectedCourse,
        selectedSubject
    ]);


    // =====================================
    // RESET FILTERS
    // =====================================

    const resetFilters = () => {

        setSearch("");

        setSelectedCourse("All Courses");

        setSelectedSubject("All Subjects");

    };


    // =====================================
    // MAIN RENDER
    // =====================================

    return (

        <div className="my-students-page">


            {/* =====================================
                PAGE HEADER
            ===================================== */}

            <div className="my-students-header">

                <div>

                    <h2>My Students</h2>

                    <p>
                        View students enrolled in your assigned subjects.
                    </p>

                </div>


                <button
                    className="my-students-refresh"
                    onClick={() => fetchStudents()}
                    disabled={loading}
                    type="button"
                >

                    <RefreshCw
                        size={17}
                        className={
                            loading
                                ? "refresh-spinning"
                                : ""
                        }
                    />

                    Refresh

                </button>

            </div>


            {/* =====================================
                STATISTICS
            ===================================== */}

            <div className="my-students-stats">


                {/* TOTAL STUDENTS */}

                <div className="my-students-stat-card">

                    <div className="my-students-stat-icon">

                        <Users size={23} />

                    </div>

                    <div>

                        <span>Total Students</span>

                        <h3>
                            {loading ? "..." : students.length}
                        </h3>

                    </div>

                </div>


                {/* COURSES */}

                <div className="my-students-stat-card">

                    <div className="my-students-stat-icon">

                        <BookOpen size={23} />

                    </div>

                    <div>

                        <span>Courses Represented</span>

                        <h3>
                            {loading
                                ? "..."
                                : Math.max(0, courses.length - 1)
                            }
                        </h3>

                    </div>

                </div>


            </div>


            {/* =====================================
                STUDENT DIRECTORY
            ===================================== */}

            <div className="my-students-panel">


                {/* PANEL HEADER */}

                <div className="my-students-panel-heading">

                    <div>

                        <h3>Student Directory</h3>

                        <span>

                            {loading
                                ? "Loading students..."
                                : `${filteredStudents.length} students found`
                            }

                        </span>

                    </div>

                </div>


                {/* =====================================
                    SEARCH AND FILTERS
                ===================================== */}

                <div className="my-students-controls">


                    {/* SEARCH */}

                    <div className="my-students-search">

                        <Search size={19} />

                        <input
                            type="text"
                            placeholder="Search name, email, ID or subject..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />

                    </div>


                    {/* COURSE FILTER */}

                    <select
                        value={selectedCourse}
                        onChange={handleCourseChange}
                        aria-label="Filter by course"
                        disabled={loading}
                    >

                        {courses.map((course) => (

                            <option
                                key={course}
                                value={course}
                            >
                                {course}
                            </option>

                        ))}

                    </select>


                    {/* SUBJECT FILTER */}

                    <select
                        value={selectedSubject}
                        onChange={(e) =>
                            setSelectedSubject(e.target.value)
                        }
                        aria-label="Filter by subject"
                        disabled={loading || subjects.length === 0}
                    >

                        <option value="All Subjects">
                            All Subjects
                        </option>

                        {subjects.map((subject) => (

                            <option
                                key={subject}
                                value={subject}
                            >
                                {subject}
                            </option>

                        ))}

                    </select>


                    {/* RESET FILTERS */}

                    <button
                        type="button"
                        className="my-students-reset"
                        onClick={resetFilters}
                        disabled={loading}
                    >

                        Reset

                    </button>


                </div>


                {/* =====================================
                    ERROR MESSAGE
                ===================================== */}

                {error && (

                    <div className="my-students-error">

                        {error}

                    </div>

                )}


                {/* =====================================
                    STUDENT TABLE
                ===================================== */}

                <div className="my-students-table-wrapper">

                    <table className="my-students-table">


                        <thead>

                            <tr>

                                <th>#</th>

                                <th>Student</th>

                                <th>Student ID</th>

                                <th>Email</th>

                                <th>Phone</th>

                                <th>Course</th>

                                <th>Subjects</th>

                            </tr>

                        </thead>


                        <tbody>


                            {/* LOADING */}

                            {loading ? (

                                <tr>

                                    <td
                                        colSpan="7"
                                        className="my-students-empty"
                                    >

                                        Loading students...

                                    </td>

                                </tr>

                            )


                            /* ERROR */

                            : error ? (

                                <tr>

                                    <td
                                        colSpan="7"
                                        className="my-students-empty"
                                    >

                                        Could not load student records.

                                    </td>

                                </tr>

                            )


                            /* EMPTY STATE */

                            : filteredStudents.length === 0 ? (

                                <tr>

                                    <td
                                        colSpan="7"
                                        className="my-students-empty"
                                    >

                                        <Users size={32} />

                                        <strong>
                                            No students found
                                        </strong>

                                        <span>
                                            Try changing your search or course/subject filter.
                                        </span>

                                    </td>

                                </tr>

                            )


                            /* STUDENT DATA */

                            : (

                                filteredStudents.map((student, index) => {

                                    const studentName = getStudentName(
                                        student
                                    );

                                    const studentId = (
                                        student.id ??
                                        student.uuid ??
                                        "—"
                                    );

                                    const email = (
                                        student.email ||
                                        "—"
                                    );

                                    const phone = (
                                        student.phone ||
                                        "—"
                                    );

                                    const courseName = getCourseName(
                                        student
                                    );

                                    const studentSubjects = getStudentSubjects(
                                        student
                                    );

                                    return (

                                        <tr
                                            key={
                                                student.id ??
                                                student.uuid ??
                                                `${studentName}-${index}`
                                            }
                                        >

                                            {/* NUMBER */}

                                            <td>
                                                {index + 1}
                                            </td>


                                            {/* STUDENT NAME */}

                                            <td>

                                                <div className="my-student-name">

                                                    <StudentAvatar path={student.profile_image} name={studentName} />

                                                    <strong>
                                                        {studentName}
                                                    </strong>

                                                </div>

                                            </td>


                                            {/* STUDENT ID */}

                                            <td>
                                                {studentId}
                                            </td>


                                            {/* EMAIL */}

                                            <td>

                                                <span className="my-student-contact">

                                                    <Mail size={14} />

                                                    {email}

                                                </span>

                                            </td>


                                            {/* PHONE */}

                                            <td>

                                                <span className="my-student-contact">

                                                    <Phone size={14} />

                                                    {phone}

                                                </span>

                                            </td>


                                            {/* COURSE */}

                                            <td>

                                                <span className="my-student-course">

                                                    <GraduationCap size={15} />

                                                    {courseName}

                                                </span>

                                            </td>


                                            {/* SUBJECTS */}

                                            <td>

                                                <div className="my-student-subjects">

                                                    {studentSubjects.length > 0 ? (

                                                        studentSubjects.map((subject) => (

                                                            <span
                                                                className="my-student-subject"
                                                                key={subject}
                                                            >

                                                                <BookMarked size={13} />

                                                                {subject}

                                                            </span>

                                                        ))

                                                    ) : (

                                                        <span className="my-student-no-subject">
                                                            —
                                                        </span>

                                                    )}

                                                </div>

                                            </td>


                                        </tr>

                                    );

                                })

                            )}


                        </tbody>

                    </table>

                </div>


            </div>


        </div>

    );

}

export default MyStudents;

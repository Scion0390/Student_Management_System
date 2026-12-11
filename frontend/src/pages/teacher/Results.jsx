
import { useCallback, useEffect, useMemo, useState } from "react";

import {
    Search,
    RefreshCw,
    GraduationCap,
    ClipboardList,
    CheckCircle,
    XCircle,
    TrendingUp,
    BookOpen,
    Filter,
    Award
} from "lucide-react";

import API from "../../services/api";

import "./Results.css";


function formatPercentage(value) {
    return `${Number(value || 0).toFixed(2)}%`;
}


function formatMarks(value) {
    return Number(value || 0).toString();
}


function formatDate(value) {

    if (!value) return "—";

    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });

}


function Results() {

    const [records, setRecords] = useState([]);

    const [search, setSearch] = useState("");

    const [courseFilter, setCourseFilter] = useState("all");
    const [subjectFilter, setSubjectFilter] = useState("all");
    const [examFilter, setExamFilter] = useState("all");

    const [statusFilter, setStatusFilter] = useState("all");

    const [loading, setLoading] = useState(true);

    const [error, setError] = useState("");


    // =====================================
    // FETCH PUBLISHED TEACHER RESULTS
    // =====================================

    const fetchResults = useCallback(async () => {

        setLoading(true);

        setError("");

        try {

            const response = await API.get(
                "/results/teacher/my"
            );

            const data = response.data;

            if (!Array.isArray(data)) {
                throw new Error("Invalid result data received.");
            }

            // EXTRA FRONTEND CHECK:
            // DISPLAY PUBLISHED RESULTS ONLY

            const publishedResults = data.filter(
                record => record.is_published === true
            );

            setRecords(publishedResults);

        } catch (err) {

            console.error(
                "TEACHER RESULTS ERROR:",
                err
            );

            setRecords([]);

            setError(
                err.response?.data?.detail ||
                err.response?.data?.message ||
                err.message ||
                "Unable to load results."
            );

        } finally {

            setLoading(false);

        }

    }, []);


    // =====================================
    // INITIAL FETCH
    // =====================================

    useEffect(() => {

        fetchResults();

    }, [fetchResults]);


    // =====================================
    // COURSE OPTIONS
    // =====================================

    const courses = useMemo(() => {

        const map = new Map();

        records.forEach(record => {

            if (record.course_id != null) {

                map.set(String(record.course_id), {
                    id: String(record.course_id),
                    name: record.course_name
                });

            }

        });

        return Array.from(map.values());

    }, [records]);


    // =====================================
    // SUBJECT OPTIONS
    // =====================================

    const subjects = useMemo(() => {

        const map = new Map();

        records.forEach(record => {

            const matchesCourse =
                courseFilter === "all" ||
                String(record.course_id) === courseFilter;

            if (
                matchesCourse &&
                record.subject_id != null
            ) {

                map.set(String(record.subject_id), {
                    id: String(record.subject_id),
                    name: record.subject_name
                });

            }

        });

        return Array.from(map.values());

    }, [records, courseFilter]);


    // =====================================
    // EXAMINATION OPTIONS
    // =====================================

    const examinations = useMemo(() => {

        const map = new Map();

        records.forEach(record => {

            const matchesCourse =
                courseFilter === "all" ||
                String(record.course_id) === courseFilter;

            const matchesSubject =
                subjectFilter === "all" ||
                String(record.subject_id) === subjectFilter;

            if (
                matchesCourse &&
                matchesSubject &&
                record.exam_id != null
            ) {

                map.set(String(record.exam_id), {
                    id: String(record.exam_id),
                    name: record.exam_name
                });

            }

        });

        return Array.from(map.values());

    }, [records, courseFilter, subjectFilter]);


    // =====================================
    // FILTER RESULTS
    // =====================================

    const filteredRecords = useMemo(() => {

        const searchValue = search.toLowerCase();

        return records.filter(record => {

            const studentName = (
                record.student_name || ""
            ).toLowerCase();

            const studentId = String(
                record.student_id || ""
            ).toLowerCase();

            const examName = (
                record.exam_name || ""
            ).toLowerCase();

            const courseName = (
                record.course_name || ""
            ).toLowerCase();

            const subjectName = (
                record.subject_name || ""
            ).toLowerCase();

            const matchesSearch = (

                studentName.includes(searchValue) ||
                studentId.includes(searchValue) ||
                examName.includes(searchValue) ||
                courseName.includes(searchValue) ||
                subjectName.includes(searchValue)

            );

            const matchesCourse =
                courseFilter === "all" ||
                String(record.course_id) === courseFilter;

            const matchesSubject =
                subjectFilter === "all" ||
                String(record.subject_id) === subjectFilter;

            const matchesExam =
                examFilter === "all" ||
                String(record.exam_id) === examFilter;

            const matchesStatus =
                statusFilter === "all" ||
                record.status === statusFilter;

            return (
                matchesSearch &&
                matchesCourse &&
                matchesSubject &&
                matchesExam &&
                matchesStatus
            );

        });

    }, [
        records,
        search,
        courseFilter,
        subjectFilter,
        examFilter,
        statusFilter
    ]);


    // =====================================
    // RESULT STATISTICS
    // =====================================

    const statistics = useMemo(() => {

        const total = filteredRecords.length;

        const passed = filteredRecords.filter(
            record => record.status === "Pass"
        ).length;

        const failed = filteredRecords.filter(
            record => record.status === "Fail"
        ).length;

        const average = total > 0
            ? filteredRecords.reduce(
                (sum, record) =>
                    sum + Number(record.percentage || 0),
                0
            ) / total
            : 0;

        return {

            total,

            passed,

            failed,

            average,

            published: total

        };

    }, [filteredRecords]);


    // =====================================
    // CLEAR FILTERS
    // =====================================

    const clearFilters = () => {

        setSearch("");

        setCourseFilter("all");
        setSubjectFilter("all");
        setExamFilter("all");

        setStatusFilter("all");

    };


    // =====================================
    // MAIN RENDER
    // =====================================

    return (

        <div className="teacher-results-page">


            {/* PAGE HEADER */}

            <div className="results-page-header">

                <div>

                    <h2>My Students' Results</h2>

                    <p>
                        View published examination results for your assigned courses and subjects.
                    </p>

                </div>


                <button
                    className="results-refresh-button"
                    onClick={fetchResults}
                    disabled={loading}
                >

                    <RefreshCw
                        size={17}
                        className={loading ? "results-spin" : ""}
                    />

                    Refresh

                </button>

            </div>


            {/* PUBLISHED RESULTS INFORMATION */}

            <div className="results-published-notice">

                <CheckCircle size={18} />

                <span>
                    You are viewing published results only.
                </span>

            </div>


            {/* STATISTICS */}

            <div className="results-stats-grid">


                {/* TOTAL RESULTS */}

                <div className="results-stat-card">

                    <div className="results-stat-icon total">

                        <ClipboardList size={22} />

                    </div>

                    <div>

                        <span>Total Results</span>

                        <h3>
                            {loading ? "..." : statistics.total}
                        </h3>

                    </div>

                </div>


                {/* PASSED */}

                <div className="results-stat-card">

                    <div className="results-stat-icon pass">

                        <CheckCircle size={22} />

                    </div>

                    <div>

                        <span>Passed</span>

                        <h3>{statistics.passed}</h3>

                    </div>

                </div>


                {/* FAILED */}

                <div className="results-stat-card">

                    <div className="results-stat-icon fail">

                        <XCircle size={22} />

                    </div>

                    <div>

                        <span>Failed</span>

                        <h3>{statistics.failed}</h3>

                    </div>

                </div>


                {/* AVERAGE */}

                <div className="results-stat-card">

                    <div className="results-stat-icon average">

                        <TrendingUp size={22} />

                    </div>

                    <div>

                        <span>Average Percentage</span>

                        <h3>
                            {loading
                                ? "..."
                                : formatPercentage(statistics.average)
                            }
                        </h3>

                    </div>

                </div>


                {/* PUBLISHED */}

                <div className="results-stat-card">

                    <div className="results-stat-icon published">

                        <Award size={22} />

                    </div>

                    <div>

                        <span>Published Results</span>

                        <h3>{loading ? "..." : statistics.published}</h3>

                    </div>

                </div>


            </div>


            {/* ERROR */}

            {error && (

                <div className="results-alert">

                    <XCircle size={18} />

                    {error}

                </div>

            )}


            {/* FILTER PANEL */}

            <div className="results-filter-panel">


                <div className="results-filter-heading">

                    <div>

                        <Filter size={18} />

                        <h3>Filter Results</h3>

                    </div>


                    <button
                        onClick={clearFilters}
                        className="results-clear-button"
                    >

                        Clear Filters

                    </button>

                </div>


                <div className="results-filter-grid">


                    {/* SEARCH */}

                    <div className="results-search">

                        <Search size={18} />

                        <input
                            type="text"
                            placeholder="Search student, exam or subject..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />

                    </div>


                    {/* COURSE */}

                    <select
                        value={courseFilter}
                        onChange={e => {

                            setCourseFilter(e.target.value);

                            setSubjectFilter("all");

                            setExamFilter("all");

                        }}
                    >

                        <option value="all">
                            All Courses
                        </option>

                        {courses.map(course => (

                            <option
                                key={course.id}
                                value={course.id}
                            >
                                {course.name}
                            </option>

                        ))}

                    </select>


                    {/* SUBJECT */}

                    <select
                        value={subjectFilter}
                        onChange={e => {

                            setSubjectFilter(e.target.value);

                            setExamFilter("all");

                        }}
                    >

                        <option value="all">
                            All Subjects
                        </option>

                        {subjects.map(subject => (

                            <option
                                key={subject.id}
                                value={subject.id}
                            >
                                {subject.name}
                            </option>

                        ))}

                    </select>


                    {/* EXAMINATION */}

                    <select
                        value={examFilter}
                        onChange={e => setExamFilter(e.target.value)}
                    >

                        <option value="all">
                            All Examinations
                        </option>

                        {examinations.map(exam => (

                            <option
                                key={exam.id}
                                value={exam.id}
                            >
                                {exam.name}
                            </option>

                        ))}

                    </select>


                    {/* PASS / FAIL */}

                    <select
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                    >

                        <option value="all">
                            All Results
                        </option>

                        <option value="Pass">
                            Pass
                        </option>

                        <option value="Fail">
                            Fail
                        </option>

                    </select>


                </div>

            </div>


            {/* RESULTS TABLE */}

            <div className="results-table-panel">


                <div className="results-table-heading">

                    <div>

                        <h3>Published Student Results</h3>

                        <span>
                            {loading
                                ? "Loading results..."
                                : `${filteredRecords.length} results found`
                            }
                        </span>

                    </div>

                </div>


                <div className="results-table-wrapper">

                    <table className="results-table">


                        <thead>

                            <tr>

                                <th>#</th>

                                <th>Student</th>

                                <th>Examination</th>

                                <th>Course</th>

                                <th>Subject</th>

                                <th>Semester</th>

                                <th>Exam Date</th>

                                <th>Marks</th>

                                <th>Percentage</th>

                                <th>Grade</th>

                                <th>Result</th>

                                <th>Publication</th>

                            </tr>

                        </thead>


                        <tbody>


                            {/* LOADING */}

                            {loading ? (

                                <tr>

                                    <td
                                        colSpan="12"
                                        className="results-empty"
                                    >

                                        Loading results...

                                    </td>

                                </tr>

                            )


                            /* EMPTY RESULTS */

                            : filteredRecords.length === 0 ? (

                                <tr>

                                    <td
                                        colSpan="12"
                                        className="results-empty"
                                    >

                                        <GraduationCap size={32} />

                                        <strong>
                                            No published results found
                                        </strong>

                                        <span>
                                            Results will appear here after the administrator publishes them.
                                        </span>

                                    </td>

                                </tr>

                            )


                            /* RESULT RECORDS */

                            : (

                                filteredRecords.map((record, index) => (

                                    <tr key={record.id}>


                                        {/* NUMBER */}

                                        <td>
                                            {index + 1}
                                        </td>


                                        {/* STUDENT */}

                                        <td>

                                            <div className="result-student">

                                                <div className="result-avatar">

                                                    {record.student_name
                                                        ?.charAt(0)
                                                        .toUpperCase() || "S"
                                                    }

                                                </div>

                                                <div>

                                                    <strong>
                                                        {record.student_name}
                                                    </strong>

                                                    <span>
                                                        ID: {record.student_id}
                                                    </span>

                                                </div>

                                            </div>

                                        </td>


                                        {/* EXAMINATION */}

                                        <td>
                                            {record.exam_name}
                                        </td>


                                        {/* COURSE */}

                                        <td>
                                            {record.course_name}
                                        </td>


                                        {/* SUBJECT */}

                                        <td>

                                            <span className="result-subject">

                                                <BookOpen size={14} />

                                                {record.subject_name}

                                            </span>

                                        </td>


                                        {/* SEMESTER */}

                                        <td>
                                            {record.semester ?? "—"}
                                        </td>


                                        {/* EXAM DATE */}

                                        <td>
                                            {formatDate(record.exam_date)}
                                        </td>


                                        {/* MARKS */}

                                        <td className="result-marks">

                                            {formatMarks(record.marks_obtained)}

                                            {" / "}

                                            {formatMarks(record.total_marks)}

                                        </td>


                                        {/* PERCENTAGE */}

                                        <td className="result-percentage">

                                            {formatPercentage(record.percentage)}

                                        </td>


                                        {/* GRADE */}

                                        <td>

                                            <span className="result-grade">

                                                {record.grade || "—"}

                                            </span>

                                        </td>


                                        {/* RESULT */}

                                        <td>

                                            <span
                                                className={`result-status ${
                                                    record.status?.toLowerCase()
                                                }`}
                                            >

                                                {record.status}

                                            </span>

                                        </td>


                                        {/* PUBLICATION */}

                                        <td>

                                            <span className="result-publication published">

                                                <CheckCircle size={13} />

                                                Published

                                            </span>

                                        </td>


                                    </tr>

                                ))

                            )}


                        </tbody>

                    </table>

                </div>

            </div>


        </div>

    );

}

export default Results;

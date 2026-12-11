
import { useCallback, useEffect, useMemo, useState } from "react";

import {
    Search,
    RefreshCw,
    CalendarDays,
    ClipboardList,
    CheckCircle,
    XCircle,
    Clock,
    Users,
    BookOpen,
    GraduationCap,
    Edit,
    Save,
    X,
    Filter
} from "lucide-react";

import API from "../../services/api";

import "./AttendanceHistory.css";


const STATUS_OPTIONS = [
    "Present",
    "Absent",
    "Late",
    "Leave"
];


function getList(data) {
    if (Array.isArray(data)) return data;

    return (
        data?.items ||
        data?.results ||
        data?.students ||
        data?.data ||
        []
    );
}


function getDateLabel(value) {

    if (!value) return "—";

    const date = new Date(`${value}T00:00:00`);

    if (Number.isNaN(date.getTime())) return value;

    return date.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}


function getStatusClass(status) {
    return (status || "").toLowerCase();
}


function AttendanceHistory() {

    const [records, setRecords] = useState([]);
    const [students, setStudents] = useState([]);
    const [timetable, setTimetable] = useState([]);

    const [search, setSearch] = useState("");

    const [courseFilter, setCourseFilter] = useState("all");
    const [subjectFilter, setSubjectFilter] = useState("all");
    const [statusFilter, setStatusFilter] = useState("all");

    const [fromDate, setFromDate] = useState("");
    const [toDate, setToDate] = useState("");

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [editingId, setEditingId] = useState(null);
    const [draftStatus, setDraftStatus] = useState("Present");
    const [draftRemarks, setDraftRemarks] = useState("");


    // =====================================
    // FETCH ATTENDANCE AND LOOKUP DATA
    // =====================================

    const fetchHistory = useCallback(async () => {

        setLoading(true);
        setError("");
        setSuccess("");

        try {

            const results = await Promise.allSettled([

                API.get("/attendance/my"),

                API.get("/students/teacher/my"),

                API.get("/timetable/teacher/my")

            ]);

            // ATTENDANCE IS REQUIRED

            if (results[0].status === "rejected") {
                throw results[0].reason;
            }

            setRecords(getList(results[0].value.data));

            // STUDENT DETAILS

            if (results[1].status === "fulfilled") {

                setStudents(
                    getList(results[1].value.data)
                );

            } else {

                console.error(
                    "STUDENT LOOKUP ERROR:",
                    results[1].reason
                );

                setStudents([]);

            }

            // TIMETABLE DETAILS

            if (results[2].status === "fulfilled") {

                setTimetable(
                    getList(results[2].value.data)
                );

            } else {

                console.error(
                    "TIMETABLE LOOKUP ERROR:",
                    results[2].reason
                );

                setTimetable([]);

            }

        } catch (err) {

            console.error(
                "ATTENDANCE HISTORY ERROR:",
                err
            );

            setRecords([]);

            setError(
                err.response?.data?.detail ||
                err.response?.data?.message ||
                err.message ||
                "Unable to load attendance history."
            );

        } finally {

            setLoading(false);

        }

    }, []);


    // =====================================
    // INITIAL FETCH
    // =====================================

    useEffect(() => {

        fetchHistory();

    }, [fetchHistory]);


    // =====================================
    // LOOKUP MAPS
    // =====================================

    const studentMap = useMemo(() => {

        return new Map(
            students.map(student => [
                Number(student.id),
                student
            ])
        );

    }, [students]);


    const timetableMap = useMemo(() => {

        return new Map(
            timetable.map(item => [
                Number(item.id),
                item
            ])
        );

    }, [timetable]);


    // =====================================
    // COURSE FILTER OPTIONS
    // =====================================

    const courseOptions = useMemo(() => {

        const map = new Map();

        timetable.forEach(item => {

            const id = item.course_id ?? item.course?.id;

            const name =
                item.course?.name ||
                item.course_name ||
                (id != null ? `Course ${id}` : "");

            if (id != null) {
                map.set(String(id), name);
            }

        });

        return Array.from(map, ([id, name]) => ({
            id,
            name
        }));

    }, [timetable]);


    // =====================================
    // SUBJECT FILTER OPTIONS
    // =====================================

    const subjectOptions = useMemo(() => {

        const map = new Map();

        timetable.forEach(item => {

            const courseId = String(
                item.course_id ?? item.course?.id ?? ""
            );

            const id = item.subject_id ?? item.subject?.id;

            const name =
                item.subject?.name ||
                item.subject_name ||
                (id != null ? `Subject ${id}` : "");

            if (
                id != null &&
                (
                    courseFilter === "all" ||
                    courseFilter === courseId
                )
            ) {

                map.set(String(id), name);

            }

        });

        return Array.from(map, ([id, name]) => ({
            id,
            name
        }));

    }, [timetable, courseFilter]);


    // =====================================
    // ENRICH ATTENDANCE RECORDS
    // =====================================

    const enrichedRecords = useMemo(() => {

        return records.map(record => {

            const student = studentMap.get(
                Number(record.student_id)
            );

            const lecture = timetableMap.get(
                Number(record.timetable_id)
            );

            return {

                ...record,

                student_name:
                    student?.name ||
                    `Student #${record.student_id}`,

                student_email:
                    student?.email || "—",

                course_id:
                    lecture?.course_id ??
                    lecture?.course?.id ??
                    student?.course_id ??
                    null,

                course_name:
                    lecture?.course?.name ||
                    lecture?.course_name ||
                    student?.course_name ||
                    "—",

                subject_id:
                    record.subject_id ??
                    lecture?.subject_id ??
                    null,

                subject_name:
                    lecture?.subject?.name ||
                    lecture?.subject_name ||
                    `Subject #${record.subject_id}`,

                lecture_number:
                    lecture?.lecture_number ??
                    "—"

            };

        });

    }, [records, studentMap, timetableMap]);


    // =====================================
    // FILTER ATTENDANCE RECORDS
    // =====================================

    const filteredRecords = useMemo(() => {

        const searchValue = search.toLowerCase();

        return enrichedRecords
            .filter(record => {

                const studentId = String(
                    record.student_id || ""
                );

                const matchesSearch = (

                    record.student_name.toLowerCase().includes(searchValue) ||

                    record.student_email.toLowerCase().includes(searchValue) ||

                    studentId.toLowerCase().includes(searchValue)

                );

                const matchesCourse = (
                    courseFilter === "all" ||
                    String(record.course_id) === courseFilter
                );

                const matchesSubject = (
                    subjectFilter === "all" ||
                    String(record.subject_id) === subjectFilter
                );

                const matchesStatus = (
                    statusFilter === "all" ||
                    record.status === statusFilter
                );

                const date = String(
                    record.attendance_date
                );

                const matchesFromDate = (
                    !fromDate || date >= fromDate
                );

                const matchesToDate = (
                    !toDate || date <= toDate
                );

                return (
                    matchesSearch &&
                    matchesCourse &&
                    matchesSubject &&
                    matchesStatus &&
                    matchesFromDate &&
                    matchesToDate
                );

            })
            .sort((a, b) => {

                const dateComparison = String(
                    b.attendance_date
                ).localeCompare(String(a.attendance_date));

                if (dateComparison !== 0) {
                    return dateComparison;
                }

                return Number(b.id) - Number(a.id);

            });

    }, [
        enrichedRecords,
        search,
        courseFilter,
        subjectFilter,
        statusFilter,
        fromDate,
        toDate
    ]);


    // =====================================
    // STATISTICS
    // =====================================

    const statistics = useMemo(() => {

        return {

            total: filteredRecords.length,

            present: filteredRecords.filter(
                item => item.status === "Present"
            ).length,

            absent: filteredRecords.filter(
                item => item.status === "Absent"
            ).length,

            late: filteredRecords.filter(
                item => item.status === "Late"
            ).length,

            leave: filteredRecords.filter(
                item => item.status === "Leave"
            ).length

        };

    }, [filteredRecords]);


    // =====================================
    // CLEAR FILTERS
    // =====================================

    const clearFilters = () => {

        setSearch("");

        setCourseFilter("all");
        setSubjectFilter("all");
        setStatusFilter("all");

        setFromDate("");
        setToDate("");

    };


    // =====================================
    // EDIT ATTENDANCE
    // =====================================

    const startEditing = (record) => {

        setEditingId(record.id);

        setDraftStatus(record.status);

        setDraftRemarks(record.remarks || "");

        setError("");

        setSuccess("");

    };


    // =====================================
    // CANCEL EDIT
    // =====================================

    const cancelEditing = () => {

        setEditingId(null);

        setDraftStatus("Present");

        setDraftRemarks("");

    };


    // =====================================
    // SAVE ATTENDANCE UPDATE
    // =====================================

    const saveAttendance = async (attendanceId) => {

        if (!STATUS_OPTIONS.includes(draftStatus)) {

            setError("Please select a valid attendance status.");

            return;

        }

        if (draftRemarks.length > 255) {

            setError("Remarks cannot exceed 255 characters.");

            return;

        }

        setSaving(true);

        setError("");
        setSuccess("");

        try {

            const response = await API.put(
                `/attendance/${attendanceId}`,
                {
                    status: draftStatus,
                    remarks: draftRemarks.trim() || null
                }
            );

            const updatedRecord = response.data;

            setRecords(previous =>

                previous.map(record =>

                    record.id === attendanceId

                        ? {
                            ...record,
                            ...updatedRecord
                        }

                        : record

                )

            );

            setEditingId(null);

            setSuccess(
                "Attendance record updated successfully."
            );

        } catch (err) {

            console.error(
                "UPDATE ATTENDANCE ERROR:",
                err
            );

            setError(
                err.response?.data?.detail ||
                err.response?.data?.message ||
                "Unable to update attendance."
            );

        } finally {

            setSaving(false);

        }

    };


    // =====================================
    // MAIN RENDER
    // =====================================

    return (

        <div className="attendance-history-page">


            {/* PAGE HEADER */}

            <div className="attendance-history-header">

                <div>

                    <h2>Attendance History</h2>

                    <p>
                        View, filter and manage your student attendance records.
                    </p>

                </div>

                <button
                    className="history-refresh-button"
                    onClick={fetchHistory}
                    disabled={loading}
                >

                    <RefreshCw
                        size={17}
                        className={loading ? "history-spin" : ""}
                    />

                    Refresh

                </button>

            </div>


            {/* STATISTICS */}

            <div className="history-stats-grid">

                <div className="history-stat-card">

                    <div className="history-stat-icon total">
                        <ClipboardList size={22} />
                    </div>

                    <div>
                        <span>Total Records</span>
                        <h3>{loading ? "..." : statistics.total}</h3>
                    </div>

                </div>


                <div className="history-stat-card">

                    <div className="history-stat-icon present">
                        <CheckCircle size={22} />
                    </div>

                    <div>
                        <span>Present</span>
                        <h3>{statistics.present}</h3>
                    </div>

                </div>


                <div className="history-stat-card">

                    <div className="history-stat-icon absent">
                        <XCircle size={22} />
                    </div>

                    <div>
                        <span>Absent</span>
                        <h3>{statistics.absent}</h3>
                    </div>

                </div>


                <div className="history-stat-card">

                    <div className="history-stat-icon late">
                        <Clock size={22} />
                    </div>

                    <div>
                        <span>Late</span>
                        <h3>{statistics.late}</h3>
                    </div>

                </div>


                <div className="history-stat-card">

                    <div className="history-stat-icon leave">
                        <CalendarDays size={22} />
                    </div>

                    <div>
                        <span>Leave</span>
                        <h3>{statistics.leave}</h3>
                    </div>

                </div>

            </div>


            {/* FILTER PANEL */}

            <div className="history-filter-panel">

                <div className="history-filter-heading">

                    <div>

                        <Filter size={19} />

                        <h3>Filter Records</h3>

                    </div>

                    <button
                        className="history-clear-button"
                        onClick={clearFilters}
                    >
                        Clear Filters
                    </button>

                </div>


                <div className="history-filter-grid">


                    {/* SEARCH */}

                    <div className="history-search">

                        <Search size={18} />

                        <input
                            type="text"
                            placeholder="Search student..."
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

                        }}
                    >

                        <option value="all">All Courses</option>

                        {courseOptions.map(course => (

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
                        onChange={e => setSubjectFilter(e.target.value)}
                    >

                        <option value="all">All Subjects</option>

                        {subjectOptions.map(subject => (

                            <option
                                key={subject.id}
                                value={subject.id}
                            >
                                {subject.name}
                            </option>

                        ))}

                    </select>


                    {/* STATUS */}

                    <select
                        value={statusFilter}
                        onChange={e => setStatusFilter(e.target.value)}
                    >

                        <option value="all">All Status</option>

                        {STATUS_OPTIONS.map(status => (

                            <option key={status} value={status}>
                                {status}
                            </option>

                        ))}

                    </select>


                    {/* FROM DATE */}

                    <div className="history-date-filter">

                        <label>From</label>

                        <input
                            type="date"
                            value={fromDate}
                            max={toDate || undefined}
                            onChange={e => setFromDate(e.target.value)}
                        />

                    </div>


                    {/* TO DATE */}

                    <div className="history-date-filter">

                        <label>To</label>

                        <input
                            type="date"
                            value={toDate}
                            min={fromDate || undefined}
                            onChange={e => setToDate(e.target.value)}
                        />

                    </div>


                </div>

            </div>


            {/* ALERT MESSAGES */}

            {error && (

                <div className="history-alert error">

                    <XCircle size={18} />

                    {error}

                </div>

            )}


            {success && (

                <div className="history-alert success">

                    <CheckCircle size={18} />

                    {success}

                </div>

            )}


            {/* ATTENDANCE TABLE */}

            <div className="history-table-panel">


                <div className="history-table-heading">

                    <div>

                        <h3>Attendance Records</h3>

                        <span>
                            {loading
                                ? "Loading records..."
                                : `${filteredRecords.length} records found`
                            }
                        </span>

                    </div>

                </div>


                <div className="history-table-wrapper">

                    <table className="history-table">

                        <thead>

                            <tr>

                                <th>#</th>

                                <th>Date</th>

                                <th>Student</th>

                                <th>Course</th>

                                <th>Subject</th>

                                <th>Lecture</th>

                                <th>Status</th>

                                <th>Remarks</th>

                                <th>Action</th>

                            </tr>

                        </thead>


                        <tbody>

                            {loading ? (

                                <tr>

                                    <td colSpan="9" className="history-empty">

                                        <RefreshCw className="history-spin" />

                                        Loading attendance records...

                                    </td>

                                </tr>

                            ) : filteredRecords.length === 0 ? (

                                <tr>

                                    <td colSpan="9" className="history-empty">

                                        <ClipboardList size={32} />

                                        <strong>No attendance records found</strong>

                                        <span>
                                            Try changing your filters or search.
                                        </span>

                                    </td>

                                </tr>

                            ) : (

                                filteredRecords.map((record, index) => (

                                    <tr key={record.id}>

                                        <td>
                                            {index + 1}
                                        </td>


                                        <td>
                                            {getDateLabel(record.attendance_date)}
                                        </td>


                                        <td>

                                            <div className="history-student">

                                                <div className="history-avatar">

                                                    {record.student_name
                                                        .charAt(0)
                                                        .toUpperCase()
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


                                        <td>
                                            {record.course_name}
                                        </td>


                                        <td>

                                            <span className="history-subject">

                                                <BookOpen size={14} />

                                                {record.subject_name}

                                            </span>

                                        </td>


                                        <td>
                                            {record.lecture_number}
                                        </td>


                                        {/* STATUS */}

                                        <td>

                                            {editingId === record.id ? (

                                                <select
                                                    className="history-edit-select"
                                                    value={draftStatus}
                                                    onChange={e => setDraftStatus(e.target.value)}
                                                >

                                                    {STATUS_OPTIONS.map(status => (

                                                        <option
                                                            key={status}
                                                            value={status}
                                                        >
                                                            {status}
                                                        </option>

                                                    ))}

                                                </select>

                                            ) : (

                                                <span
                                                    className={`history-status ${getStatusClass(record.status)}`}
                                                >
                                                    {record.status}
                                                </span>

                                            )}

                                        </td>


                                        {/* REMARKS */}

                                        <td>

                                            {editingId === record.id ? (

                                                <input
                                                    className="history-edit-remarks"
                                                    type="text"
                                                    maxLength={255}
                                                    value={draftRemarks}
                                                    onChange={e => setDraftRemarks(e.target.value)}
                                                    placeholder="Remarks"
                                                />

                                            ) : (

                                                record.remarks || "—"

                                            )}

                                        </td>


                                        {/* ACTION */}

                                        <td>

                                            {editingId === record.id ? (

                                                <div className="history-actions">

                                                    <button
                                                        className="history-save-button"
                                                        onClick={() => saveAttendance(record.id)}
                                                        disabled={saving}
                                                        title="Save changes"
                                                    >

                                                        {saving
                                                            ? <RefreshCw size={16} className="history-spin" />
                                                            : <Save size={16} />
                                                        }

                                                    </button>


                                                    <button
                                                        className="history-cancel-button"
                                                        onClick={cancelEditing}
                                                        disabled={saving}
                                                        title="Cancel"
                                                    >

                                                        <X size={16} />

                                                    </button>

                                                </div>

                                            ) : (

                                                <button
                                                    className="history-edit-button"
                                                    onClick={() => startEditing(record)}
                                                    title="Edit attendance"
                                                >

                                                    <Edit size={16} />

                                                </button>

                                            )}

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

export default AttendanceHistory;


import {
    useCallback,
    useEffect,
    useMemo,
    useState
} from "react";

import {
    ClipboardCheck,
    Users,
    CheckCircle,
    XCircle,
    Clock,
    CalendarDays,
    RefreshCw,
    Save,
    BookOpen,
    GraduationCap,
    AlertCircle
} from "lucide-react";

import API from "../../services/api";

import "./MarkAttendance.css";


const STATUS_OPTIONS = [
    "Present",
    "Absent",
    "Late",
    "Leave"
];


const getToday = () => {
    const today = new Date();

    const year = today.getFullYear();
    const month = String(today.getMonth() + 1).padStart(2, "0");
    const day = String(today.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};


function getErrorMessage(error) {
    const detail = error.response?.data?.detail;

    if (Array.isArray(detail)) {
        return detail.map(item => item.msg).join(", ");
    }

    return (
        detail ||
        error.response?.data?.message ||
        error.message ||
        "Something went wrong."
    );
}


function MarkAttendance() {

    const [timetable, setTimetable] = useState([]);

    const [selectedTimetableId, setSelectedTimetableId] = useState("");

    const [attendanceDate, setAttendanceDate] = useState(getToday());

    const [students, setStudents] = useState([]);

    const [timetableLoading, setTimetableLoading] = useState(true);

    const [loadingStudents, setLoadingStudents] = useState(false);

    const [saving, setSaving] = useState(false);

    const [error, setError] = useState("");

    const [success, setSuccess] = useState("");


    // =====================================
    // SELECTED TIMETABLE
    // =====================================

    const selectedTimetable = useMemo(() => {

        return timetable.find(
            item => String(item.id) === String(selectedTimetableId)
        );

    }, [timetable, selectedTimetableId]);


    // =====================================
    // VALIDATE SELECTED DATE
    // =====================================

    const dateMatchesTimetable = useMemo(() => {

        if (!selectedTimetable || !attendanceDate) {
            return false;
        }

        const selectedDate = new Date(
            `${attendanceDate}T12:00:00`
        );

        const selectedDay = selectedDate.toLocaleDateString(
            "en-US",
            { weekday: "long" }
        );

        return (
            selectedDay.toLowerCase() ===
            String(selectedTimetable.day_of_week || "")
                .trim()
                .toLowerCase()
        );

    }, [selectedTimetable, attendanceDate]);


    // =====================================
    // FETCH TEACHER TIMETABLE
    // =====================================

    const fetchTimetable = useCallback(async () => {

        setTimetableLoading(true);

        setError("");

        try {

            const response = await API.get(
                "/timetable/teacher/my"
            );

            const data = response.data;

            const list = Array.isArray(data)
                ? data
                : data?.items || data?.data || [];

            if (!Array.isArray(list)) {
                throw new Error("Invalid timetable data received.");
            }

            setTimetable(list);

            setSelectedTimetableId(current => {

                const currentExists = list.some(
                    item => String(item.id) === String(current)
                );

                if (currentExists) {
                    return current;
                }

                return list.length
                    ? String(list[0].id)
                    : "";

            });

        } catch (err) {

            console.error("TIMETABLE ERROR:", err);

            setTimetable([]);

            setSelectedTimetableId("");

            setError(getErrorMessage(err));

        } finally {

            setTimetableLoading(false);

        }

    }, []);


    // =====================================
    // INITIAL TIMETABLE FETCH
    // =====================================

    useEffect(() => {

        fetchTimetable();

    }, [fetchTimetable]);


    // =====================================
    // FETCH STUDENTS FOR SELECTED LECTURE
    // =====================================

    const fetchLectureStudents = useCallback(async () => {

        if (!selectedTimetableId || !dateMatchesTimetable) {

            setStudents([]);

            setLoadingStudents(false);

            return;

        }

        setLoadingStudents(true);

        setError("");

        setSuccess("");

        setStudents([]);

        try {

            const [studentsResponse, historyResponse] = await Promise.all([

                API.get(
                    `/attendance/timetable/${selectedTimetableId}/students`,
                    {
                        params: {
                            attendance_date: attendanceDate
                        }
                    }
                ),

                API.get(
                    "/attendance/my",
                    {
                        params: {
                            attendance_date: attendanceDate,
                            timetable_id: selectedTimetableId
                        }
                    }
                )

            ]);


            const lectureStudents = studentsResponse.data;

            const attendanceHistory = historyResponse.data;


            if (!Array.isArray(lectureStudents)) {
                throw new Error("Invalid student data received.");
            }


            const historyByStudent = new Map(

                (
                    Array.isArray(attendanceHistory)
                        ? attendanceHistory
                        : []
                ).map(record => [
                    Number(record.student_id),
                    record
                ])

            );


            const formattedStudents = lectureStudents.map(student => {

                const existingRecord = historyByStudent.get(
                    Number(student.student_id)
                );

                const currentStatus = (
                    existingRecord?.status ||
                    student.attendance_status ||
                    ""
                );

                const currentRemarks = (
                    existingRecord?.remarks ||
                    student.remarks ||
                    ""
                );

                return {

                    ...student,

                    attendance_id: existingRecord?.id || null,

                    status: currentStatus,

                    remarks: currentRemarks,

                    originalStatus: currentStatus,

                    originalRemarks: currentRemarks

                };

            });


            setStudents(formattedStudents);

        } catch (err) {

            console.error(
                "LECTURE STUDENTS ERROR:",
                err
            );

            setStudents([]);

            setError(getErrorMessage(err));

        } finally {

            setLoadingStudents(false);

        }

    }, [
        selectedTimetableId,
        attendanceDate,
        dateMatchesTimetable
    ]);


    // =====================================
    // LOAD STUDENTS WHEN SELECTION CHANGES
    // =====================================

    useEffect(() => {

        if (!selectedTimetableId || !attendanceDate) {

            setStudents([]);

            setLoadingStudents(false);

            return;

        }

        if (!dateMatchesTimetable) {

            setStudents([]);

            setLoadingStudents(false);

            setError("");

            setSuccess("");

            return;

        }

        fetchLectureStudents();

    }, [
        selectedTimetableId,
        attendanceDate,
        dateMatchesTimetable,
        fetchLectureStudents
    ]);


    // =====================================
    // UPDATE STUDENT STATUS
    // =====================================

    const updateStudentStatus = (studentId, status) => {

        setStudents(previous =>

            previous.map(student =>

                student.student_id === studentId

                    ? {
                        ...student,
                        status
                    }

                    : student

            )

        );

        setError("");

        setSuccess("");

    };


    // =====================================
    // UPDATE STUDENT REMARKS
    // =====================================

    const updateStudentRemarks = (studentId, remarks) => {

        setStudents(previous =>

            previous.map(student =>

                student.student_id === studentId

                    ? {
                        ...student,
                        remarks
                    }

                    : student

            )

        );

        setError("");

        setSuccess("");

    };


    // =====================================
    // MARK ALL STUDENTS PRESENT
    // =====================================

    const markAllPresent = () => {

        setStudents(previous =>

            previous.map(student => ({
                ...student,
                status: "Present"
            }))

        );

        setError("");

        setSuccess("");

    };


    // =====================================
    // ATTENDANCE STATISTICS
    // =====================================

    const statistics = useMemo(() => {

        return {

            total: students.length,

            present: students.filter(
                student => student.status === "Present"
            ).length,

            absent: students.filter(
                student => student.status === "Absent"
            ).length,

            late: students.filter(
                student => student.status === "Late"
            ).length,

            leave: students.filter(
                student => student.status === "Leave"
            ).length,

            unmarked: students.filter(
                student => !student.status
            ).length

        };

    }, [students]);


    // =====================================
    // SUBMIT ATTENDANCE
    // =====================================

    const handleSubmit = async () => {

        setError("");

        setSuccess("");


        if (!selectedTimetableId) {

            setError("Please select a lecture.");

            return;

        }


        if (!dateMatchesTimetable) {

            setError(
                `Please select a date scheduled for ${selectedTimetable?.day_of_week}.`
            );

            return;

        }


        if (students.length === 0) {

            setError("No students available for this lecture.");

            return;

        }


        // CHECK ALL STUDENTS HAVE A STATUS

        const unmarkedStudents = students.filter(
            student => !STATUS_OPTIONS.includes(student.status)
        );

        if (unmarkedStudents.length > 0) {

            setError(
                `Please mark attendance for all students. ${unmarkedStudents.length} students are still unmarked.`
            );

            return;

        }


        // NEW ATTENDANCE RECORDS

        const newRecords = students.filter(
            student => !student.attendance_id
        );


        // EXISTING RECORDS THAT WERE CHANGED

        const updatedRecords = students.filter(student => {

            if (!student.attendance_id) {
                return false;
            }

            return (
                student.status !== student.originalStatus ||
                student.remarks !== student.originalRemarks
            );

        });


        if (
            newRecords.length === 0 &&
            updatedRecords.length === 0
        ) {

            setSuccess("Attendance is already up to date.");

            return;

        }


        setSaving(true);

        try {


            // UPDATE EXISTING ATTENDANCE

            if (updatedRecords.length > 0) {

                await Promise.all(

                    updatedRecords.map(student =>

                        API.put(
                            `/attendance/${student.attendance_id}`,
                            {
                                status: student.status,
                                remarks: student.remarks.trim() || null
                            }
                        )

                    )

                );

            }


            // CREATE NEW ATTENDANCE IN BULK

            if (newRecords.length > 0) {

                const payload = {

                    timetable_id: Number(selectedTimetableId),

                    attendance_date: attendanceDate,

                    records: newRecords.map(student => ({

                        student_id: student.student_id,

                        status: student.status,

                        remarks: student.remarks.trim() || null

                    }))

                };


                await API.post(
                    "/attendance/bulk",
                    payload
                );

            }


            setSuccess(
                `Attendance saved successfully for ${students.length} students.`
            );


            // REFRESH ATTENDANCE RECORDS

            await fetchLectureStudents();

        } catch (err) {

            console.error(
                "SAVE ATTENDANCE ERROR:",
                err
            );

            setError(getErrorMessage(err));

            // Reload to show the latest server records.
            await fetchLectureStudents();

        } finally {

            setSaving(false);

        }

    };


    // =====================================
    // MAIN RENDER
    // =====================================

    return (

        <div className="mark-attendance-page">


            {/* PAGE HEADER */}

            <div className="mark-attendance-header">

                <div>

                    <h2>Mark Attendance</h2>

                    <p>
                        Record and manage student attendance for your lectures.
                    </p>

                </div>


                <button
                    className="attendance-refresh-button"
                    onClick={() => {
                        fetchTimetable();
                    }}
                    disabled={timetableLoading}
                >

                    <RefreshCw
                        size={17}
                        className={
                            timetableLoading
                                ? "attendance-spin"
                                : ""
                        }
                    />

                    Refresh

                </button>

            </div>


            {/* SELECTION PANEL */}

            <div className="attendance-selection-panel">


                <div className="attendance-selection-heading">

                    <div className="attendance-selection-icon">

                        <CalendarDays size={21} />

                    </div>

                    <div>

                        <h3>Lecture Details</h3>

                        <p>
                            Select your lecture and attendance date.
                        </p>

                    </div>

                </div>


                <div className="attendance-selection-grid">


                    {/* TIMETABLE SELECT */}

                    <div className="attendance-form-group">

                        <label htmlFor="attendance-timetable">
                            Select Lecture
                        </label>

                        <select
                            id="attendance-timetable"
                            value={selectedTimetableId}
                            onChange={e => {
                                setSelectedTimetableId(e.target.value);
                            }}
                            disabled={
                                timetableLoading ||
                                timetable.length === 0
                            }
                        >

                            <option value="">
                                Select a lecture
                            </option>


                            {timetable.map(item => {

                                const courseName =
                                    item.course?.name ||
                                    item.course_name ||
                                    `Course ${item.course_id}`;

                                const subjectName =
                                    item.subject?.name ||
                                    item.subject_name ||
                                    `Subject ${item.subject_id}`;

                                return (

                                    <option
                                        key={item.id}
                                        value={item.id}
                                    >

                                        {courseName} - {subjectName}
                                        {" | "}
                                        Lecture {item.lecture_number}
                                        {" | "}
                                        {item.day_of_week}
                                        {" "}
                                        ({item.start_time} - {item.end_time})

                                    </option>

                                );

                            })}

                        </select>

                    </div>


                    {/* DATE SELECT */}

                    <div className="attendance-form-group">

                        <label htmlFor="attendance-date">
                            Attendance Date
                        </label>

                        <input
                            id="attendance-date"
                            type="date"
                            value={attendanceDate}
                            onChange={e => {
                                setAttendanceDate(e.target.value);
                            }}
                        />

                    </div>

                </div>


                {/* SELECTED LECTURE INFORMATION */}

                {selectedTimetable && (

                    <div className="attendance-lecture-info">

                        <span>
                            <BookOpen size={15} />
                            {selectedTimetable.subject?.name ||
                                selectedTimetable.subject_name ||
                                "Subject"}
                        </span>

                        <span>
                            <GraduationCap size={15} />
                            {selectedTimetable.course?.name ||
                                selectedTimetable.course_name ||
                                "Course"}
                        </span>

                        <span>
                            <CalendarDays size={15} />
                            {selectedTimetable.day_of_week}
                        </span>

                    </div>

                )}


                {/* DATE VALIDATION */}

                {selectedTimetable && !dateMatchesTimetable && (

                    <div className="attendance-warning">

                        <AlertCircle size={17} />

                        <span>
                            This lecture is scheduled for{" "}
                            <strong>
                                {selectedTimetable.day_of_week}
                            </strong>.
                            Please select the correct date.
                        </span>

                    </div>

                )}


                {!timetableLoading && timetable.length === 0 && !error && (

                    <div className="attendance-warning">

                        <AlertCircle size={17} />

                        <span>
                            No active timetable lectures are assigned to you.
                        </span>

                    </div>

                )}

            </div>


            {/* STATISTICS */}

            <div className="attendance-stats-grid">


                <div className="attendance-stat-card">

                    <div className="attendance-stat-icon total">

                        <Users size={21} />

                    </div>

                    <div>

                        <span>Total Students</span>

                        <h3>
                            {loadingStudents ? "..." : statistics.total}
                        </h3>

                    </div>

                </div>


                <div className="attendance-stat-card">

                    <div className="attendance-stat-icon present">

                        <CheckCircle size={21} />

                    </div>

                    <div>

                        <span>Present</span>

                        <h3>
                            {statistics.present}
                        </h3>

                    </div>

                </div>


                <div className="attendance-stat-card">

                    <div className="attendance-stat-icon absent">

                        <XCircle size={21} />

                    </div>

                    <div>

                        <span>Absent</span>

                        <h3>
                            {statistics.absent}
                        </h3>

                    </div>

                </div>


                <div className="attendance-stat-card">

                    <div className="attendance-stat-icon late">

                        <Clock size={21} />

                    </div>

                    <div>

                        <span>Late</span>

                        <h3>
                            {statistics.late}
                        </h3>

                    </div>

                </div>


                <div className="attendance-stat-card">

                    <div className="attendance-stat-icon leave">

                        <CalendarDays size={21} />

                    </div>

                    <div>

                        <span>Leave</span>

                        <h3>
                            {statistics.leave}
                        </h3>

                    </div>

                </div>

            </div>


            {/* ERROR MESSAGE */}

            {error && (

                <div className="attendance-alert attendance-alert-error">

                    <AlertCircle size={18} />

                    {error}

                </div>

            )}


            {/* SUCCESS MESSAGE */}

            {success && (

                <div className="attendance-alert attendance-alert-success">

                    <CheckCircle size={18} />

                    {success}

                </div>

            )}


            {/* STUDENTS PANEL */}

            <div className="attendance-students-panel">


                <div className="attendance-students-heading">

                    <div>

                        <h3>Student Attendance</h3>

                        <p>
                            Mark attendance for each student.
                        </p>

                    </div>


                    {students.length > 0 && !loadingStudents && (

                        <button
                            className="attendance-mark-all"
                            onClick={markAllPresent}
                        >

                            <CheckCircle size={16} />

                            Mark All Present

                        </button>

                    )}

                </div>


                {/* LOADING */}

                {loadingStudents ? (

                    <div className="attendance-empty-state">

                        <RefreshCw
                            size={27}
                            className="attendance-spin"
                        />

                        <span>Loading students...</span>

                    </div>

                )


                /* NO CORRECT DATE */

                : selectedTimetable && !dateMatchesTimetable ? (

                    <div className="attendance-empty-state">

                        <CalendarDays size={32} />

                        <strong>Select a valid lecture date</strong>

                        <span>
                            The selected date must match the lecture's scheduled weekday.
                        </span>

                    </div>

                )


                /* EMPTY STUDENTS */

                : students.length === 0 ? (

                    <div className="attendance-empty-state">

                        <Users size={32} />

                        <strong>No students found</strong>

                        <span>
                            Select a lecture to view its students.
                        </span>

                    </div>

                )


                /* STUDENT TABLE */

                : (

                    <div className="attendance-table-wrapper">

                        <table className="attendance-table">

                            <thead>

                                <tr>

                                    <th>#</th>

                                    <th>Student Name</th>

                                    <th>Email</th>

                                    <th>Attendance Status</th>

                                    <th>Remarks</th>

                                </tr>

                            </thead>


                            <tbody>

                                {students.map((student, index) => (

                                    <tr key={student.student_id}>

                                        <td>
                                            {index + 1}
                                        </td>


                                        <td>

                                            <div className="attendance-student-name">

                                                <div className="attendance-avatar">

                                                    {student.name
                                                        ?.charAt(0)
                                                        .toUpperCase() || "S"}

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

                                            <select
                                                className={`attendance-status-select ${
                                                    student.status
                                                        ? `status-${student.status.toLowerCase()}`
                                                        : ""
                                                }`}
                                                value={student.status}
                                                onChange={e => {
                                                    updateStudentStatus(
                                                        student.student_id,
                                                        e.target.value
                                                    );
                                                }}
                                            >

                                                <option value="">
                                                    Select Status
                                                </option>

                                                {STATUS_OPTIONS.map(status => (

                                                    <option
                                                        key={status}
                                                        value={status}
                                                    >
                                                        {status}
                                                    </option>

                                                ))}

                                            </select>

                                        </td>


                                        <td>

                                            <input
                                                type="text"
                                                className="attendance-remarks-input"
                                                placeholder="Optional remarks"
                                                maxLength={255}
                                                value={student.remarks}
                                                onChange={e => {
                                                    updateStudentRemarks(
                                                        student.student_id,
                                                        e.target.value
                                                    );
                                                }}
                                            />

                                        </td>

                                    </tr>

                                ))}

                            </tbody>

                        </table>

                    </div>

                )}


                {/* BOTTOM ACTIONS */}

                {students.length > 0 && !loadingStudents && (

                    <div className="attendance-footer">


                        <div className="attendance-footer-info">

                            <span>
                                {statistics.unmarked} students unmarked
                            </span>

                            <span>
                                {statistics.total} total students
                            </span>

                        </div>


                        <button
                            className="attendance-submit-button"
                            onClick={handleSubmit}
                            disabled={
                                saving ||
                                statistics.unmarked > 0 ||
                                !dateMatchesTimetable
                            }
                        >

                            {saving ? (

                                <>

                                    <RefreshCw
                                        size={17}
                                        className="attendance-spin"
                                    />

                                    Saving...

                                </>

                            ) : (

                                <>

                                    <Save size={18} />

                                    Submit Attendance

                                </>

                            )}

                        </button>

                    </div>

                )}

            </div>


        </div>

    );

}

export default MarkAttendance;

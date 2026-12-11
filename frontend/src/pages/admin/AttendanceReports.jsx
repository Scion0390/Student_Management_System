import { useEffect, useState } from "react";

import {
    CalendarDays,
    Download,
    FileText,
    Users,
    Clock,
    AlertCircle,
    RefreshCw,
    X,
    CheckCircle,
    UserX
} from "lucide-react";

import API from "../../services/api";
import "./AttendanceReports.css";


// ==========================================
// INDIA DATE HELPERS
// ==========================================

function getToday() {
    const today = new Date();

    const parts = new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Kolkata",
        year: "numeric",
        month: "2-digit",
        day: "2-digit"
    }).formatToParts(today);

    const year = parts.find(part => part.type === "year").value;
    const month = parts.find(part => part.type === "month").value;
    const day = parts.find(part => part.type === "day").value;

    return `${year}-${month}-${day}`;
}


function getMonth() {
    return getToday().slice(0, 7);
}


function getCurrentYear() {
    return Number(getToday().slice(0, 4));
}


// ==========================================
// STATUS BADGE
// ==========================================

function StatusBadge({ status }) {

    const normalizedStatus = status?.toLowerCase() || "pending";

    const statusClass = {
        present: "present",
        absent: "absent",
        late: "late",
        pending: "pending"
    }[normalizedStatus] || "pending";

    return (
        <span className={`attendance-status-badge ${statusClass}`}>
            {status || "Pending"}
        </span>
    );
}


// ==========================================
// MAIN COMPONENT
// ==========================================

function AttendanceReports() {

    // PDF FORM VISIBILITY
    const [showPDFForm, setShowPDFForm] = useState(false);

    // REPORT FILTERS
    const [reportType, setReportType] = useState("daily");

    const [selectedDate, setSelectedDate] = useState(getToday());
    const [selectedMonth, setSelectedMonth] = useState(getMonth());

    const [selectedYear, setSelectedYear] = useState(
        String(getCurrentYear())
    );

    const [startDate, setStartDate] = useState(getToday());
    const [endDate, setEndDate] = useState(getToday());

    const [teacherId, setTeacherId] = useState("");

    // ATTENDANCE DATA
    const [teachers, setTeachers] = useState([]);
    const [totalTeachers, setTotalTeachers] = useState(0);
    const [attendanceDate, setAttendanceDate] = useState(getToday());

    // LOADING STATES
    const [loadingTeachers, setLoadingTeachers] = useState(true);
    const [downloading, setDownloading] = useState(false);

    // MESSAGES
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");


    // ==========================================
    // FETCH ATTENDANCE SUMMARY
    // ==========================================

    const fetchAttendanceSummary = async () => {

        setError("");
        setLoadingTeachers(true);

        try {

            const response = await API.get(
                "/attendance-reports/summary"
            );

            const data = response.data;

            setTeachers(data.teachers || []);
            setTotalTeachers(data.total_teachers || 0);
            setAttendanceDate(data.date || getToday());

        } catch (err) {

            console.error(
                "Attendance summary error:",
                err
            );

            setError(
                err.response?.data?.detail ||
                "Unable to load attendance summary."
            );

        } finally {

            setLoadingTeachers(false);

        }

    };


    useEffect(() => {

        fetchAttendanceSummary();

    }, []);


    // ==========================================
    // CALCULATE REPORT DATE RANGE
    // ==========================================

    const getDateRange = () => {

        if (reportType === "daily") {

            return {
                start_date: selectedDate,
                end_date: selectedDate
            };

        }

        if (reportType === "monthly") {

            const [year, month] = selectedMonth.split("-");

            const lastDay = new Date(
                Number(year),
                Number(month),
                0
            ).getDate();

            return {
                start_date: `${selectedMonth}-01`,
                end_date: `${selectedMonth}-${String(lastDay).padStart(2, "0")}`
            };

        }

        if (reportType === "yearly") {

            return {
                start_date: `${selectedYear}-01-01`,
                end_date: `${selectedYear}-12-31`
            };

        }

        return {
            start_date: startDate,
            end_date: endDate
        };

    };


    // ==========================================
    // DOWNLOAD PDF
    // ==========================================

    const handleDownload = async () => {

        setError("");
        setSuccess("");

        const dates = getDateRange();

        if (!dates.start_date || !dates.end_date) {

            setError("Please select the required dates.");
            return;

        }

        if (dates.start_date > dates.end_date) {

            setError("Start date cannot be after end date.");
            return;

        }

        if (
            reportType === "yearly" &&
            (
                !/^\d{4}$/.test(selectedYear) ||
                Number(selectedYear) < 2000 ||
                Number(selectedYear) > getCurrentYear()
            )
        ) {

            setError("Please enter a valid year.");
            return;

        }

        setDownloading(true);

        try {

            const params = {
                start_date: dates.start_date,
                end_date: dates.end_date
            };

            if (teacherId) {
                params.teacher_id = Number(teacherId);
            }

            const response = await API.get(
                "/attendance-reports/pdf",
                {
                    params,
                    responseType: "blob"
                }
            );

            const pdfBlob = new Blob(
                [response.data],
                {
                    type: "application/pdf"
                }
            );

            const downloadUrl = window.URL.createObjectURL(pdfBlob);

            const link = document.createElement("a");

            link.href = downloadUrl;

            link.download =
                `teacher_attendance_${dates.start_date}_to_${dates.end_date}.pdf`;

            document.body.appendChild(link);

            link.click();

            document.body.removeChild(link);

            window.URL.revokeObjectURL(downloadUrl);

            setSuccess(
                "Attendance PDF downloaded successfully."
            );

        } catch (err) {

            console.error(
                "PDF download error:",
                err
            );

            let message = "Unable to download attendance report.";

            if (err.response?.data instanceof Blob) {

                try {

                    const errorText = await err.response.data.text();

                    const errorData = JSON.parse(errorText);

                    message = errorData.detail || message;

                } catch {

                    // Keep default message.

                }

            } else if (err.response?.data?.detail) {

                message = err.response.data.detail;

            }

            setError(message);

        } finally {

            setDownloading(false);

        }

    };


    // ==========================================
    // CLOSE PDF FORM
    // ==========================================

    const closePDFForm = () => {

        setShowPDFForm(false);

        setError("");
        setSuccess("");

    };


    // ==========================================
    // RENDER
    // ==========================================

    return (

        <div className="attendance-reports-page">

            {/* PAGE HEADER */}

            <div className="attendance-report-header">

                <div>

                    <h1>Teacher Attendance Reports</h1>

                    <p>
                        Monitor teacher attendance and download reports.
                    </p>

                </div>

                <div className="attendance-report-header-icon">
                    <FileText size={28} />
                </div>

            </div>


            {/* SUMMARY CARDS */}

            <div className="attendance-report-info-grid">

                <div className="attendance-report-info-card">

                    <div className="attendance-info-icon blue">
                        <Users size={22} />
                    </div>

                    <div>
                        <h3>{totalTeachers}</h3>
                        <p>Registered Teachers</p>
                    </div>

                </div>


                <div className="attendance-report-info-card">

                    <div className="attendance-info-icon green">
                        <CheckCircle size={22} />
                    </div>

                    <div>
                        <h3>
                            {
                                teachers.filter(
                                    teacher =>
                                        teacher.today_status?.toLowerCase() === "present"
                                ).length
                            }
                        </h3>

                        <p>Present Today</p>
                    </div>

                </div>


                <div className="attendance-report-info-card">

                    <div className="attendance-info-icon purple">
                        <Clock size={22} />
                    </div>

                    <div>
                        <h3>
                            {
                                teachers.filter(
                                    teacher =>
                                        teacher.today_status?.toLowerCase() === "late"
                                ).length
                            }
                        </h3>

                        <p>Late Today</p>
                    </div>

                </div>


                <div className="attendance-report-info-card">

                    <div className="attendance-info-icon red">
                        <UserX size={22} />
                    </div>

                    <div>
                        <h3>
                            {
                                teachers.filter(
                                    teacher =>
                                        teacher.today_status?.toLowerCase() === "absent"
                                ).length
                            }
                        </h3>

                        <p>Absent Today</p>
                    </div>

                </div>

            </div>


            {/* ATTENDANCE TABLE */}

            <div className="attendance-report-card">

                <div className="attendance-report-card-header">

                    <div>
                        <h2>Teacher Attendance Overview</h2>

                        <p>
                            Attendance summary for all teachers.
                        </p>

                        <small>
                            Date: {attendanceDate}
                        </small>
                    </div>

                    <button
                        type="button"
                        className="attendance-refresh-button"
                        onClick={fetchAttendanceSummary}
                        disabled={loadingTeachers}
                        title="Refresh attendance"
                    >
                        <RefreshCw
                            size={18}
                            className={loadingTeachers ? "spinning" : ""}
                        />
                    </button>

                </div>


                {error && !showPDFForm && (

                    <div className="attendance-report-message error">
                        <AlertCircle size={18} />
                        {error}
                    </div>

                )}


                {loadingTeachers ? (

                    <div className="attendance-table-loading">
                        <RefreshCw size={22} className="spinning" />
                        <p>Loading attendance records...</p>
                    </div>

                ) : teachers.length === 0 ? (

                    <div className="attendance-empty-state">
                        <Users size={35} />

                        <h3>No Teachers Found</h3>

                        <p>
                            No teacher records are available.
                        </p>
                    </div>

                ) : (

                    <div className="attendance-table-wrapper">

                        <table className="attendance-overview-table">

                            <thead>

                                <tr>
                                    <th>Teacher Name</th>
                                    <th>Employee ID</th>
                                    <th>Present</th>
                                    <th>Absent</th>
                                    <th>Late</th>
                                    <th>Today's Status</th>
                                </tr>

                            </thead>

                            <tbody>

                                {teachers.map((teacher) => (

                                    <tr key={teacher.id}>

                                        <td>
                                            <div className="attendance-teacher-name">
                                                <strong>{teacher.name}</strong>
                                                <small>{teacher.email}</small>
                                            </div>
                                        </td>

                                        <td>
                                            {teacher.employee_id || "-"}
                                        </td>

                                        <td>
                                            <span className="attendance-count present-count">
                                                {teacher.present}
                                            </span>
                                        </td>

                                        <td>
                                            <span className="attendance-count absent-count">
                                                {teacher.absent}
                                            </span>
                                        </td>

                                        <td>
                                            <span className="attendance-count late-count">
                                                {teacher.late}
                                            </span>
                                        </td>

                                        <td>
                                            <StatusBadge
                                                status={teacher.today_status}
                                            />

                                            {teacher.today_login_time && (

                                                <small className="attendance-login-time">
                                                    {teacher.today_login_time}
                                                </small>

                                            )}
                                        </td>

                                    </tr>

                                ))}

                            </tbody>

                        </table>

                    </div>

                )}

            </div>


            {/* PDF DOWNLOAD SECTION */}

            <div className="attendance-report-download-section">

                <div>

                    <div className="attendance-download-section-icon">
                        <FileText size={24} />
                    </div>

                    <div>
                        <h2>Attendance PDF Report</h2>

                        <p>
                            Download daily, monthly, yearly or custom attendance reports.
                        </p>
                    </div>

                </div>

                <button
                    type="button"
                    className="attendance-download-button"
                    onClick={() => {
                        setShowPDFForm(true);
                        setError("");
                        setSuccess("");
                    }}
                >
                    <Download size={19} />
                    Download PDF
                </button>

            </div>


            {/* PDF FORM MODAL */}

            {showPDFForm && (

                <div
                    className="attendance-pdf-modal-overlay"
                    onClick={closePDFForm}
                >

                    <div
                        className="attendance-pdf-modal"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="attendance-pdf-modal-header">

                            <div>
                                <h2>Generate Attendance Report</h2>

                                <p>
                                    Select report type, date and teacher.
                                </p>
                            </div>

                            <button
                                type="button"
                                className="attendance-modal-close"
                                onClick={closePDFForm}
                                disabled={downloading}
                                aria-label="Close PDF form"
                            >
                                <X size={21} />
                            </button>

                        </div>


                        {/* REPORT TYPE */}

                        <div className="attendance-report-field">

                            <label>Report Type</label>

                            <div className="attendance-report-type-grid">

                                <button
                                    type="button"
                                    className={reportType === "daily" ? "selected" : ""}
                                    onClick={() => {
                                        setReportType("daily");
                                        setError("");
                                        setSuccess("");
                                    }}
                                >
                                    <Clock size={19} />
                                    Daily
                                </button>

                                <button
                                    type="button"
                                    className={reportType === "monthly" ? "selected" : ""}
                                    onClick={() => {
                                        setReportType("monthly");
                                        setError("");
                                        setSuccess("");
                                    }}
                                >
                                    <CalendarDays size={19} />
                                    Monthly
                                </button>

                                <button
                                    type="button"
                                    className={reportType === "yearly" ? "selected" : ""}
                                    onClick={() => {
                                        setReportType("yearly");
                                        setError("");
                                        setSuccess("");
                                    }}
                                >
                                    <CalendarDays size={19} />
                                    Yearly
                                </button>

                                <button
                                    type="button"
                                    className={reportType === "custom" ? "selected" : ""}
                                    onClick={() => {
                                        setReportType("custom");
                                        setError("");
                                        setSuccess("");
                                    }}
                                >
                                    <FileText size={19} />
                                    Custom
                                </button>

                            </div>

                        </div>


                        {/* DATE FILTERS */}

                        <div className="attendance-report-field">

                            <label>Select Date Range</label>

                            {reportType === "daily" && (

                                <input
                                    type="date"
                                    value={selectedDate}
                                    max={getToday()}
                                    onChange={(e) => setSelectedDate(e.target.value)}
                                />

                            )}


                            {reportType === "monthly" && (

                                <input
                                    type="month"
                                    value={selectedMonth}
                                    max={getMonth()}
                                    onChange={(e) => setSelectedMonth(e.target.value)}
                                />

                            )}


                            {reportType === "yearly" && (

                                <input
                                    type="number"
                                    min="2000"
                                    max={getCurrentYear()}
                                    value={selectedYear}
                                    onChange={(e) => setSelectedYear(e.target.value)}
                                    placeholder="Enter year"
                                />

                            )}


                            {reportType === "custom" && (

                                <div className="attendance-custom-date-grid">

                                    <div>
                                        <label>Start Date</label>

                                        <input
                                            type="date"
                                            value={startDate}
                                            max={getToday()}
                                            onChange={(e) => setStartDate(e.target.value)}
                                        />
                                    </div>

                                    <div>
                                        <label>End Date</label>

                                        <input
                                            type="date"
                                            value={endDate}
                                            max={getToday()}
                                            onChange={(e) => setEndDate(e.target.value)}
                                        />
                                    </div>

                                </div>

                            )}

                        </div>


                        {/* TEACHER FILTER */}

                        <div className="attendance-report-field">

                            <label>Select Teacher</label>

                            <select
                                value={teacherId}
                                onChange={(e) => setTeacherId(e.target.value)}
                                disabled={loadingTeachers}
                            >

                                <option value="">
                                    All Teachers
                                </option>

                                {teachers.map((teacher) => (

                                    <option
                                        key={teacher.id}
                                        value={teacher.id}
                                    >
                                        {teacher.name} ({teacher.employee_id})
                                    </option>

                                ))}

                            </select>

                        </div>


                        {/* ERROR MESSAGE */}

                        {error && (

                            <div className="attendance-report-message error">
                                <AlertCircle size={18} />
                                {error}
                            </div>

                        )}


                        {/* SUCCESS MESSAGE */}

                        {success && (

                            <div className="attendance-report-message success">
                                {success}
                            </div>

                        )}


                        {/* ACTIONS */}

                        <div className="attendance-report-actions">

                            <button
                                type="button"
                                className="attendance-cancel-button"
                                onClick={closePDFForm}
                                disabled={downloading}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="attendance-download-button"
                                onClick={handleDownload}
                                disabled={downloading || loadingTeachers}
                            >

                                <Download size={19} />

                                {downloading
                                    ? "Generating PDF..."
                                    : "Download Attendance PDF"}

                            </button>

                        </div>

                    </div>

                </div>

            )}

        </div>

    );

}


export default AttendanceReports;

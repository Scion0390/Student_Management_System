import { useEffect, useState } from "react";
import {
    Download,
    Upload,
    FileSpreadsheet,
    AlertCircle,
    CheckCircle,
    RefreshCw
} from "lucide-react";

import API from "../../services/api";
import "./StudentExcel.css";

function StudentExcel() {
    const [courses, setCourses] = useState([]);

    const [period, setPeriod] = useState("monthly");
    const [courseId, setCourseId] = useState("");
    const [year, setYear] = useState(new Date().getFullYear());
    const [month, setMonth] = useState(new Date().getMonth() + 1);
    const [semester, setSemester] = useState(1);
    const [startDate, setStartDate] = useState("");
    const [endDate, setEndDate] = useState("");

    const [importCourseId, setImportCourseId] = useState("");
    const [file, setFile] = useState(null);

    const [loadingCourses, setLoadingCourses] = useState(false);
    const [exporting, setExporting] = useState(false);
    const [importing, setImporting] = useState(false);

    const [message, setMessage] = useState("");
    const [error, setError] = useState("");
    const [importResult, setImportResult] = useState(null);

    useEffect(() => {
        fetchCourses();
    }, []);

    const fetchCourses = async () => {
        setLoadingCourses(true);

        try {
            const response = await API.get("/courses/");

            const data = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];

            setCourses(data);
        } catch (err) {
            setError(
                err.response?.data?.detail || "Unable to load courses."
            );
        } finally {
            setLoadingCourses(false);
        }
    };

    const handleExport = async () => {
        setError("");
        setMessage("");
        setExporting(true);

        try {
            const params = {
                period,
                year
            };

            if (courseId) {
                params.course_id = Number(courseId);
            }

            if (period === "monthly") {
                params.month = Number(month);
            }

            if (period === "semester") {
                params.semester = Number(semester);
            }

            if (period === "custom") {
                if (!startDate || !endDate) {
                    setError("Please select both start and end dates.");
                    return;
                }

                if (startDate > endDate) {
                    setError("Start date cannot be after end date.");
                    return;
                }

                params.start_date = startDate;
                params.end_date = endDate;
            }

            const response = await API.get("/students-excel/export", {
                params,
                responseType: "blob"
            });

            const blob = new Blob(
                [response.data],
                {
                    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                }
            );

            const url = window.URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = `students_${period}_${year}.xlsx`;

            document.body.appendChild(link);
            link.click();
            link.remove();

            window.URL.revokeObjectURL(url);

            setMessage("Student Excel file downloaded successfully.");
        } catch (err) {
            setError("Unable to export students. Please check the selected filters.");
        } finally {
            setExporting(false);
        }
    };

    const handleImport = async (event) => {
        event.preventDefault();

        setError("");
        setMessage("");
        setImportResult(null);

        if (!importCourseId) {
            setError("Please select a course for importing students.");
            return;
        }

        if (!file) {
            setError("Please select an Excel file.");
            return;
        }

        const formData = new FormData();
        formData.append("file", file);

        setImporting(true);

        try {
            const response = await API.post(
                "/students-excel/import",
                formData,
                {
                    params: {
                        course_id: Number(importCourseId)
                    }
                }
            );

            setImportResult(response.data);

            setMessage(
                `${response.data.imported ?? 0} students imported successfully.`
            );

            setFile(null);

            event.target.reset();
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to import students. Please check your Excel file."
            );
        } finally {
            setImporting(false);
        }
    };

    return (
        <div className="student-excel-page">

            <div className="student-excel-heading">
                <div>
                    <h2>Student Excel Management</h2>
                    <p>Import students and export student records using Excel.</p>
                </div>

                <FileSpreadsheet size={34} />
            </div>

            {message && (
                <div className="excel-message success">
                    <CheckCircle size={18} />
                    {message}
                </div>
            )}

            {error && (
                <div className="excel-message error">
                    <AlertCircle size={18} />
                    {error}
                </div>
            )}

            <div className="excel-cards">

                {/* EXPORT SECTION */}

                <div className="excel-card">

                    <div className="excel-card-heading">
                        <div className="excel-icon export-icon">
                            <Download size={23} />
                        </div>

                        <div>
                            <h3>Export Students</h3>
                            <p>Download student records in Excel format.</p>
                        </div>
                    </div>

                    <div className="excel-form-group">
                        <label>Export Period</label>

                        <select
                            value={period}
                            onChange={(e) => setPeriod(e.target.value)}
                        >
                            <option value="monthly">Monthly</option>
                            <option value="semester">Semester-wise</option>
                            <option value="yearly">Yearly</option>
                            <option value="custom">Custom Date Range</option>
                        </select>
                    </div>

                    <div className="excel-form-group">
                        <label>Course Filter</label>

                        <select
                            value={courseId}
                            onChange={(e) => setCourseId(e.target.value)}
                        >
                            <option value="">All Courses</option>

                            {courses.map((course) => (
                                <option key={course.id} value={course.id}>
                                    {course.name}
                                </option>
                            ))}
                        </select>
                    </div>

                    {period !== "custom" && (
                        <div className="excel-form-group">
                            <label>Year</label>

                            <input
                                type="number"
                                min="2000"
                                max="2100"
                                value={year}
                                onChange={(e) => setYear(e.target.value)}
                            />
                        </div>
                    )}

                    {period === "monthly" && (
                        <div className="excel-form-group">
                            <label>Month</label>

                            <select
                                value={month}
                                onChange={(e) => setMonth(e.target.value)}
                            >
                                {Array.from({ length: 12 }, (_, index) => (
                                    <option key={index + 1} value={index + 1}>
                                        {new Date(2000, index).toLocaleString(
                                            "en-IN",
                                            { month: "long" }
                                        )}
                                    </option>
                                ))}
                            </select>
                        </div>
                    )}

                    {period === "semester" && (
                        <div className="excel-form-group">
                            <label>Semester</label>

                            <select
                                value={semester}
                                onChange={(e) => setSemester(e.target.value)}
                            >
                                <option value={1}>Semester 1 (January - June)</option>
                                <option value={2}>Semester 2 (July - December)</option>
                            </select>
                        </div>
                    )}

                    {period === "custom" && (
                        <div className="excel-date-grid">
                            <div className="excel-form-group">
                                <label>Start Date</label>

                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                />
                            </div>

                            <div className="excel-form-group">
                                <label>End Date</label>

                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                />
                            </div>
                        </div>
                    )}

                    <button
                        className="excel-primary-button"
                        onClick={handleExport}
                        disabled={exporting || loadingCourses}
                    >
                        {exporting ? (
                            <>
                                <RefreshCw size={18} className="excel-spin" />
                                Exporting...
                            </>
                        ) : (
                            <>
                                <Download size={18} />
                                Download Excel
                            </>
                        )}
                    </button>

                </div>


                {/* IMPORT SECTION */}

                <div className="excel-card">

                    <div className="excel-card-heading">
                        <div className="excel-icon import-icon">
                            <Upload size={23} />
                        </div>

                        <div>
                            <h3>Import Students</h3>
                            <p>Upload an Excel file to add students to a course.</p>
                        </div>
                    </div>

                    <form onSubmit={handleImport}>

                        <div className="excel-form-group">
                            <label>Select Course *</label>

                            <select
                                value={importCourseId}
                                onChange={(e) => setImportCourseId(e.target.value)}
                                required
                            >
                                <option value="">Choose a course</option>

                                {courses.map((course) => (
                                    <option key={course.id} value={course.id}>
                                        {course.name}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="excel-form-group">
                            <label>Excel File (.xlsx) *</label>

                            <input
                                type="file"
                                accept=".xlsx"
                                onChange={(e) => setFile(e.target.files?.[0] || null)}
                                required
                            />
                        </div>

                        <div className="excel-import-note">
                            <AlertCircle size={17} />

                            <p>
                                Use the required Excel headers:
                                name, father_name, mother_name, age, email,
                                phone, address, admission_amount and payment_mode.
                                Optional subject_ids should contain comma-separated
                                subject IDs.
                            </p>
                        </div>

                        <button
                            type="submit"
                            className="excel-primary-button import-button"
                            disabled={importing || loadingCourses}
                        >
                            {importing ? (
                                <>
                                    <RefreshCw size={18} className="excel-spin" />
                                    Importing...
                                </>
                            ) : (
                                <>
                                    <Upload size={18} />
                                    Import Students
                                </>
                            )}
                        </button>

                    </form>

                </div>

            </div>


            {/* IMPORT RESULTS */}

            {importResult && (
                <div className="excel-results-card">

                    <h3>Import Results</h3>

                    <div className="excel-result-stats">
                        <div>
                            <strong>{importResult.imported ?? 0}</strong>
                            <span>Imported</span>
                        </div>

                        <div>
                            <strong>{importResult.failed ?? 0}</strong>
                            <span>Failed</span>
                        </div>
                    </div>

                    {importResult.failed_rows?.length > 0 && (
                        <div className="excel-failed-table-wrapper">
                            <h4>Rows with Errors</h4>

                            <table className="excel-failed-table">
                                <thead>
                                    <tr>
                                        <th>Row</th>
                                        <th>Student</th>
                                        <th>Error</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {importResult.failed_rows.map((row, index) => (
                                        <tr key={index}>
                                            <td>{row.row}</td>
                                            <td>{row.name || "-"}</td>
                                            <td>{row.error}</td>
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
}

export default StudentExcel;

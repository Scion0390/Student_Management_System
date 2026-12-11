import { useEffect, useMemo, useState } from "react";
import {
    Plus,
    Search,
    Download,
    Edit,
    Trash2,
    X,
    CalendarDays,
    Clock,
    FileText,
    RefreshCw
} from "lucide-react";

import API from "../../services/api";
import "./Examinations.css";


const today = () => {
    const date = new Date();
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const day = String(date.getDate()).padStart(2, "0");

    return `${year}-${month}-${day}`;
};


const getEndTime = (startTime) => {
    if (!startTime) return "";

    const [hours, minutes] = startTime.split(":").map(Number);
    const totalMinutes = hours * 60 + minutes + 180;

    if (totalMinutes >= 24 * 60) {
        return "";
    }

    const endHours = Math.floor(totalMinutes / 60);
    const endMinutes = totalMinutes % 60;

    return `${String(endHours).padStart(2, "0")}:${String(endMinutes).padStart(2, "0")}`;
};


const initialForm = {
    exam_name: "MST-1",
    semester: "1",
    course_id: "",
    subject_id: "",
    exam_date: today(),
    start_time: "09:00",
    end_time: "12:00",
    total_marks: "100",
    passing_marks: "25",
    room_number: "101"
};


function getErrorMessage(error) {
    const detail = error?.response?.data?.detail;

    if (Array.isArray(detail)) {
        return detail.map((item) => item.msg).join(", ");
    }

    if (typeof detail === "string") {
        return detail;
    }

    return "Something went wrong. Please try again.";
}


function formatDate(date) {
    if (!date) return "-";

    return new Date(`${date}T00:00:00`).toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });
}


function formatTime(time) {
    if (!time) return "-";

    const [hours, minutes] = time.split(":");
    const date = new Date();

    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
}


function Examinations() {

    const [examinations, setExaminations] = useState([]);
    const [courses, setCourses] = useState([]);
    const [subjects, setSubjects] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // Delete confirmation states
    const [examToDelete, setExamToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const [showForm, setShowForm] = useState(false);
    const [editingExam, setEditingExam] = useState(null);

    const [form, setForm] = useState(initialForm);

    const [search, setSearch] = useState("");
    const [courseFilter, setCourseFilter] = useState("all");
    const [semesterFilter, setSemesterFilter] = useState("all");

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const activeCourses = useMemo(
        () => courses.filter((course) => course.is_active !== false),
        [courses]
    );

    const selectedCourse = activeCourses.find(
        (course) => Number(course.id) === Number(form.course_id)
    );


    // ==========================================
    // LOAD DATA
    // ==========================================

    const fetchExaminations = async () => {
        try {
            setLoading(true);

            const response = await API.get("/examinations/");

            setExaminations(
                Array.isArray(response.data)
                    ? response.data
                    : response.data?.data || []
            );
        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };


    const fetchCourses = async () => {
        try {
            const response = await API.get("/courses/");

            setCourses(
                Array.isArray(response.data)
                    ? response.data
                    : response.data?.data || []
            );
        } catch (err) {
            setError(getErrorMessage(err));
        }
    };


    const fetchSubjects = async (courseId) => {
        if (!courseId) {
            setSubjects([]);
            return;
        }

        try {
            const response = await API.get(
                `/subjects/course/${courseId}`
            );

            setSubjects(
                Array.isArray(response.data)
                    ? response.data
                    : response.data?.data || []
            );
        } catch (err) {
            setSubjects([]);
            setError(getErrorMessage(err));
        }
    };


    useEffect(() => {
        fetchExaminations();
        fetchCourses();
    }, []);


    // ==========================================
    // FORM HANDLING
    // ==========================================

    const openAddForm = () => {
        setEditingExam(null);
        setForm(initialForm);
        setSubjects([]);
        setError("");
        setSuccess("");
        setShowForm(true);
    };


    const openEditForm = async (exam) => {
        setEditingExam(exam);

        const courseId = String(exam.course_id);

        setForm({
            exam_name: exam.exam_name,
            semester: String(exam.semester),
            course_id: courseId,
            subject_id: String(exam.subject_id),
            exam_date: exam.exam_date,
            start_time: exam.start_time?.slice(0, 5),
            end_time: exam.end_time?.slice(0, 5),
            total_marks: String(exam.total_marks),
            passing_marks: String(exam.passing_marks),
            room_number: String(exam.room_number)
        });

        setError("");
        setSuccess("");
        setShowForm(true);

        await fetchSubjects(courseId);
    };


    const closeForm = () => {
        if (saving) return;

        setShowForm(false);
        setEditingExam(null);
        setForm(initialForm);
        setSubjects([]);
        setError("");
    };


    const handleChange = (event) => {
        const { name, value } = event.target;

        setForm((previous) => {
            const updated = {
                ...previous,
                [name]: value
            };

            if (name === "course_id") {
                updated.subject_id = "";
            }

            if (name === "start_time") {
                updated.end_time = getEndTime(value);
            }

            return updated;
        });

        if (name === "course_id") {
            fetchSubjects(value);
        }

        setError("");
    };


    // ==========================================
    // FINAL EXAM DATE VALIDATION
    // ==========================================

    const validateFinalExamDate = () => {
        if (form.exam_name !== "Final") {
            return true;
        }

        const semester = Number(form.semester);
        const month = Number(form.exam_date.split("-")[1]);

        if ([2, 4, 6].includes(semester) && ![5, 6].includes(month)) {
            setError(
                "Even semester Final exams must be scheduled in May or June."
            );
            return false;
        }

        if ([1, 3, 5].includes(semester) && ![12, 1].includes(month)) {
            setError(
                "Odd semester Final exams must be scheduled in December or January."
            );
            return false;
        }

        return true;
    };


    // ==========================================
    // SAVE EXAMINATION
    // ==========================================

    const handleSubmit = async (event) => {
        event.preventDefault();

        setError("");
        setSuccess("");

        if (!form.course_id || !form.subject_id) {
            setError("Please select a course and subject.");
            return;
        }

        if (!validateFinalExamDate()) {
            return;
        }

        if (!form.end_time) {
            setError(
                "The end time must be on the same day. Select an earlier start time."
            );
            return;
        }

        if (form.end_time <= form.start_time) {
            setError("End time must be later than start time.");
            return;
        }

        if (Number(form.passing_marks) > Number(form.total_marks)) {
            setError("Passing marks cannot exceed total marks.");
            return;
        }

        if (Number(form.passing_marks) < 25) {
            setError("Passing marks must be at least 25.");
            return;
        }

        const payload = {
            exam_name: form.exam_name,
            semester: Number(form.semester),
            course_id: Number(form.course_id),
            subject_id: Number(form.subject_id),
            exam_date: form.exam_date,
            start_time: form.start_time,
            end_time: form.end_time,
            total_marks: Number(form.total_marks),
            passing_marks: Number(form.passing_marks),
            room_number: form.room_number
        };

        try {
            setSaving(true);

            if (editingExam) {
                await API.put(
                    `/examinations/${editingExam.id}`,
                    payload
                );

                setSuccess("Examination updated successfully.");
            } else {
                await API.post("/examinations/", payload);

                setSuccess("Examination created successfully.");
            }

            setShowForm(false);
            setEditingExam(null);
            setForm(initialForm);
            setSubjects([]);

            await fetchExaminations();

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };


    // ==========================================
    // DELETE EXAMINATION
    // ==========================================

    // Open confirmation modal
    const handleDelete = (exam) => {
        setError("");
        setSuccess("");
        setExamToDelete(exam);
    };


    // Confirm and delete examination
    const confirmDelete = async () => {
        if (!examToDelete || deleting) return;

        try {
            setDeleting(true);
            setError("");
            setSuccess("");

            await API.delete(`/examinations/${examToDelete.id}`);

            setExamToDelete(null);
            setSuccess("Examination deleted successfully.");

            await fetchExaminations();

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setDeleting(false);
        }
    };


    // Close confirmation modal
    const closeDeleteModal = () => {
        if (deleting) return;

        setExamToDelete(null);
    };


    // ==========================================
    // DOWNLOAD PDF
    // ==========================================

    const downloadPDF = async () => {
        try {
            setError("");

            const response = await API.get("/examinations/pdf", {
                responseType: "blob"
            });

            const blob = new Blob([response.data], {
                type: "application/pdf"
            });

            const url = window.URL.createObjectURL(blob);

            const link = document.createElement("a");
            link.href = url;
            link.download = "Examination_Schedule.pdf";

            document.body.appendChild(link);
            link.click();
            link.remove();

            window.URL.revokeObjectURL(url);

        } catch (err) {
            setError("Unable to download examination schedule.");
        }
    };


    // ==========================================
    // FILTER EXAMINATIONS
    // ==========================================

    const filteredExaminations = examinations.filter((exam) => {
        const searchValue = search.toLowerCase();

        const matchesSearch =
            exam.exam_name?.toLowerCase().includes(searchValue) ||
            exam.course_name?.toLowerCase().includes(searchValue) ||
            exam.subject_name?.toLowerCase().includes(searchValue) ||
            String(exam.semester).includes(searchValue);

        const matchesCourse =
            courseFilter === "all" ||
            String(exam.course_id) === courseFilter;

        const matchesSemester =
            semesterFilter === "all" ||
            String(exam.semester) === semesterFilter;

        return matchesSearch && matchesCourse && matchesSemester;
    });


    // ==========================================
    // UI
    // ==========================================

    return (
        <div className="exam-page">

            {/* HEADER */}

            <div className="exam-header">
                <div>
                    <h2>Examination Management</h2>

                    <p>
                        Create and manage examination schedules.
                    </p>
                </div>

                <div className="exam-header-actions">

                    <button
                        className="exam-btn exam-btn-secondary"
                        onClick={downloadPDF}
                    >
                        <Download size={17} />
                        Download PDF
                    </button>

                    <button
                        className="exam-btn exam-btn-primary"
                        onClick={openAddForm}
                    >
                        <Plus size={18} />
                        Add Examination
                    </button>

                </div>
            </div>


            {/* MESSAGES */}

            {error && !showForm && (
                <div className="exam-alert exam-alert-error">
                    {error}

                    <button onClick={() => setError("")}>
                        <X size={16} />
                    </button>
                </div>
            )}

            {success && (
                <div className="exam-alert exam-alert-success">
                    {success}

                    <button onClick={() => setSuccess("")}>
                        <X size={16} />
                    </button>
                </div>
            )}


            {/* SUMMARY CARDS */}

            <div className="exam-summary">

                <div className="exam-summary-card">
                    <div className="exam-summary-icon">
                        <FileText size={22} />
                    </div>

                    <div>
                        <span>Total Examinations</span>
                        <h3>{examinations.length}</h3>
                    </div>
                </div>


                <div className="exam-summary-card">
                    <div className="exam-summary-icon">
                        <CalendarDays size={22} />
                    </div>

                    <div>
                        <span>Upcoming Examinations</span>

                        <h3>
                            {
                                examinations.filter(
                                    (exam) => exam.exam_date >= today()
                                ).length
                            }
                        </h3>
                    </div>
                </div>


                <div className="exam-summary-card">
                    <div className="exam-summary-icon">
                        <Clock size={22} />
                    </div>

                    <div>
                        <span>Final Examinations</span>

                        <h3>
                            {
                                examinations.filter(
                                    (exam) => exam.exam_name === "Final"
                                ).length
                            }
                        </h3>
                    </div>
                </div>

            </div>


            {/* FILTERS */}

            <div className="exam-filter-section">

                <div className="exam-search">
                    <Search size={18} />

                    <input
                        type="text"
                        placeholder="Search exam, course or subject..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />
                </div>


                <select
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(e.target.value)}
                >
                    <option value="all">All Courses</option>

                    {courses.map((course) => (
                        <option key={course.id} value={course.id}>
                            {course.name}
                        </option>
                    ))}
                </select>


                <select
                    value={semesterFilter}
                    onChange={(e) => setSemesterFilter(e.target.value)}
                >
                    <option value="all">All Semesters</option>

                    {[1, 2, 3, 4, 5, 6].map((semester) => (
                        <option key={semester} value={semester}>
                            Semester {semester}
                        </option>
                    ))}
                </select>


                <button
                    className="exam-refresh-btn"
                    onClick={fetchExaminations}
                    title="Refresh"
                >
                    <RefreshCw size={18} />
                </button>

            </div>


            {/* EXAMINATION TABLE */}

            <div className="exam-table-container">

                <table className="exam-table">

                    <thead>
                        <tr>
                            <th>Exam</th>
                            <th>Course</th>
                            <th>Semester</th>
                            <th>Subject</th>
                            <th>Date</th>
                            <th>Time</th>
                            <th>Marks</th>
                            <th>Room</th>
                            <th>Actions</th>
                        </tr>
                    </thead>


                    <tbody>

                        {loading ? (

                            <tr>
                                <td colSpan="9" className="exam-empty">
                                    Loading examinations...
                                </td>
                            </tr>

                        ) : filteredExaminations.length === 0 ? (

                            <tr>
                                <td colSpan="9" className="exam-empty">
                                    No examinations found.
                                </td>
                            </tr>

                        ) : (

                            filteredExaminations.map((exam) => (

                                <tr key={exam.id}>

                                    <td>
                                        <span className={`exam-name-badge ${
                                            exam.exam_name === "Final"
                                                ? "exam-final"
                                                : "exam-mst"
                                        }`}>
                                            {exam.exam_name}
                                        </span>
                                    </td>

                                    <td>{exam.course_name || "-"}</td>

                                    <td>Semester {exam.semester}</td>

                                    <td>{exam.subject_name || "-"}</td>

                                    <td>{formatDate(exam.exam_date)}</td>

                                    <td>
                                        {formatTime(exam.start_time)}
                                        <span className="exam-time-separator">
                                            {" "}–{" "}
                                        </span>
                                        {formatTime(exam.end_time)}
                                    </td>

                                    <td>
                                        {exam.passing_marks}/{exam.total_marks}
                                    </td>

                                    <td>{exam.room_number}</td>

                                    <td>
                                        <div className="exam-actions">

                                            <button
                                                className="exam-action-edit"
                                                title="Edit"
                                                onClick={() => openEditForm(exam)}
                                            >
                                                <Edit size={16} />
                                            </button>

                                            <button
                                                className="exam-action-delete"
                                                title="Delete"
                                                onClick={() => handleDelete(exam)}
                                            >
                                                <Trash2 size={16} />
                                            </button>

                                        </div>
                                    </td>

                                </tr>

                            ))

                        )}

                    </tbody>

                </table>

            </div>


            {/* ADD / EDIT FORM */}

            {showForm && (

                <div className="exam-modal-overlay">

                    <div className="exam-modal">

                        <div className="exam-modal-header">

                            <div>
                                <h3>
                                    {editingExam
                                        ? "Update Examination"
                                        : "Create Examination"}
                                </h3>

                                <p>
                                    Enter the examination details below.
                                </p>
                            </div>

                            <button
                                className="exam-modal-close"
                                onClick={closeForm}
                                disabled={saving}
                                type="button"
                                aria-label="Close"
                            >
                                <X size={21} />
                            </button>

                        </div>


                        {error && (
                            <div className="exam-alert exam-alert-error">
                                {error}
                            </div>
                        )}


                        <form onSubmit={handleSubmit}>

                            <div className="exam-form-grid">

                                {/* EXAM NAME */}

                                <div className="exam-form-group">
                                    <label>Examination Name *</label>

                                    <select
                                        name="exam_name"
                                        value={form.exam_name}
                                        onChange={handleChange}
                                        required
                                    >
                                        <option value="MST-1">MST-1</option>
                                        <option value="MST-2">MST-2</option>
                                        <option value="Final">Final</option>
                                    </select>
                                </div>


                                {/* SEMESTER */}

                                <div className="exam-form-group">
                                    <label>Semester *</label>

                                    <select
                                        name="semester"
                                        value={form.semester}
                                        onChange={handleChange}
                                        required
                                    >
                                        {[1, 2, 3, 4, 5, 6].map((semester) => (
                                            <option
                                                key={semester}
                                                value={semester}
                                            >
                                                Semester {semester}
                                            </option>
                                        ))}
                                    </select>
                                </div>


                                {/* COURSE */}

                                <div className="exam-form-group">
                                    <label>Course *</label>

                                    <select
                                        name="course_id"
                                        value={form.course_id}
                                        onChange={handleChange}
                                        required
                                    >
                                        <option value="">
                                            Select Course
                                        </option>

                                        {activeCourses.map((course) => (
                                            <option
                                                key={course.id}
                                                value={course.id}
                                            >
                                                {course.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>


                                {/* SUBJECT */}

                                <div className="exam-form-group">
                                    <label>Subject *</label>

                                    <select
                                        name="subject_id"
                                        value={form.subject_id}
                                        onChange={handleChange}
                                        required
                                        disabled={!form.course_id}
                                    >
                                        <option value="">
                                            Select Subject
                                        </option>

                                        {subjects
                                            .filter(
                                                (subject) =>
                                                    subject.is_active !== false
                                            )
                                            .map((subject) => (
                                                <option
                                                    key={subject.id}
                                                    value={subject.id}
                                                >
                                                    {subject.name}
                                                </option>
                                            ))}
                                    </select>
                                </div>


                                {/* EXAM DATE */}

                                <div className="exam-form-group">
                                    <label>Examination Date *</label>

                                    <input
                                        type="date"
                                        name="exam_date"
                                        min={today()}
                                        value={form.exam_date}
                                        onChange={handleChange}
                                        required
                                    />

                                    {form.exam_name === "Final" && (
                                        <small>
                                            Even semesters: May–June.
                                            Odd semesters: December–January.
                                        </small>
                                    )}
                                </div>


                                {/* BUILDING */}

                                <div className="exam-form-group">
                                    <label>Building Name</label>

                                    <input
                                        type="text"
                                        value={selectedCourse?.name || ""}
                                        placeholder="Automatically filled"
                                        readOnly
                                    />
                                </div>


                                {/* START TIME */}

                                <div className="exam-form-group">
                                    <label>Start Time *</label>

                                    <input
                                        type="time"
                                        name="start_time"
                                        value={form.start_time}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>


                                {/* END TIME */}

                                <div className="exam-form-group">
                                    <label>End Time *</label>

                                    <input
                                        type="time"
                                        name="end_time"
                                        value={form.end_time}
                                        onChange={handleChange}
                                        required
                                    />

                                    <small>
                                        Automatically set to 3 hours after start time.
                                        You can change it.
                                    </small>
                                </div>


                                {/* TOTAL MARKS */}

                                <div className="exam-form-group">
                                    <label>Total Marks *</label>

                                    <input
                                        type="number"
                                        name="total_marks"
                                        min="1"
                                        max="100"
                                        value={form.total_marks}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>


                                {/* PASSING MARKS */}

                                <div className="exam-form-group">
                                    <label>Passing Marks *</label>

                                    <input
                                        type="number"
                                        name="passing_marks"
                                        min="25"
                                        max="100"
                                        value={form.passing_marks}
                                        onChange={handleChange}
                                        required
                                    />
                                </div>


                                {/* ROOM */}

                                <div className="exam-form-group">
                                    <label>Room Number *</label>

                                    <select
                                        name="room_number"
                                        value={form.room_number}
                                        onChange={handleChange}
                                        required
                                    >
                                        <option value="101">101</option>
                                        <option value="102">102</option>
                                        <option value="103">103</option>
                                    </select>
                                </div>

                            </div>


                            <div className="exam-form-footer">

                                <button
                                    type="button"
                                    className="exam-btn exam-btn-secondary"
                                    onClick={closeForm}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="exam-btn exam-btn-primary"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Saving..."
                                        : editingExam
                                            ? "Update Examination"
                                            : "Create Examination"}
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}


            {/* DELETE CONFIRMATION MODAL */}

            {examToDelete && (
                <div
                    className="exam-modal-overlay exam-delete-overlay"
                    onMouseDown={(event) => {
                        if (
                            event.target === event.currentTarget &&
                            !deleting
                        ) {
                            closeDeleteModal();
                        }
                    }}
                >
                    <div
                        className="exam-confirm-modal"
                        onMouseDown={(event) => event.stopPropagation()}
                    >
                        <button
                            type="button"
                            className="exam-confirm-close"
                            onClick={closeDeleteModal}
                            disabled={deleting}
                            aria-label="Close"
                        >
                            <X size={20} />
                        </button>

                        <div className="exam-confirm-icon">
                            <Trash2 size={27} />
                        </div>

                        <h3>Delete Examination?</h3>

                        <p>
                            Are you sure you want to permanently delete{" "}
                            <strong>{examToDelete.exam_name}</strong> for{" "}
                            <strong>
                                {examToDelete.subject_name || "this subject"}
                            </strong>
                            ? This action cannot be undone.
                        </p>

                        <div className="exam-confirm-actions">

                            <button
                                type="button"
                                className="exam-btn exam-btn-secondary"
                                onClick={closeDeleteModal}
                                disabled={deleting}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="exam-confirm-delete-btn"
                                onClick={confirmDelete}
                                disabled={deleting}
                            >
                                {deleting
                                    ? "Deleting..."
                                    : "Delete Examination"}
                            </button>

                        </div>
                    </div>
                </div>
            )}

        </div>
    );
}

export default Examinations;
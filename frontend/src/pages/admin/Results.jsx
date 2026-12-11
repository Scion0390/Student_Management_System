import { useEffect, useMemo, useState } from "react";

import {
    Plus,
    Search,
    Edit,
    Trash2,
    X,
    RefreshCw,
    Award,
    FileText,
    Eye,
    EyeOff,
    CheckCircle,
    XCircle
} from "lucide-react";

import API from "../../services/api";
import "./Results.css";


const initialForm = {
    exam_id: "",
    student_id: "",
    marks_obtained: "",
    remarks: ""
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


function getArray(data) {
    if (Array.isArray(data)) return data;
    if (Array.isArray(data?.data)) return data.data;
    if (Array.isArray(data?.results)) return data.results;
    if (Array.isArray(data?.students)) return data.students;
    if (Array.isArray(data?.examinations)) return data.examinations;
    if (Array.isArray(data?.courses)) return data.courses;

    return [];
}


function Results() {

    const [results, setResults] = useState([]);
    const [examinations, setExaminations] = useState([]);
    const [students, setStudents] = useState([]);
    const [courses, setCourses] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);
    const [publishing, setPublishing] = useState(false);

    const [showForm, setShowForm] = useState(false);
    const [editingResult, setEditingResult] = useState(null);
    const [form, setForm] = useState(initialForm);

    const [resultToDelete, setResultToDelete] = useState(null);

    const [showVisibilityModal, setShowVisibilityModal] = useState(false);
    const [visibilityCourse, setVisibilityCourse] = useState("");
    const [visibilityAction, setVisibilityAction] = useState("publish");

    const [search, setSearch] = useState("");
    const [courseFilter, setCourseFilter] = useState("all");
    const [examFilter, setExamFilter] = useState("all");

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");


    // ==========================================
    // LOAD DATA
    // ==========================================

    const fetchResults = async () => {
        try {
            setLoading(true);

            const response = await API.get("/results/");

            setResults(getArray(response.data));

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setLoading(false);
        }
    };


    const fetchExaminations = async () => {
        try {
            const response = await API.get("/examinations/");
            setExaminations(getArray(response.data));
        } catch (err) {
            setError(getErrorMessage(err));
        }
    };


    const fetchStudents = async () => {
        try {
            const response = await API.get("/students/");
            setStudents(getArray(response.data));
        } catch (err) {
            setError(getErrorMessage(err));
        }
    };


    const fetchCourses = async () => {
        try {
            const response = await API.get("/courses/");
            setCourses(getArray(response.data));
        } catch (err) {
            setError(getErrorMessage(err));
        }
    };


    const refreshData = async () => {
        await Promise.all([
            fetchResults(),
            fetchExaminations(),
            fetchStudents(),
            fetchCourses()
        ]);
    };


    useEffect(() => {
        refreshData();
    }, []);


    // ==========================================
    // SELECTED EXAMINATION
    // ==========================================

    const selectedExam = examinations.find(
        (exam) => Number(exam.id) === Number(form.exam_id)
    );


    const eligibleStudents = useMemo(() => {
        if (!selectedExam) return [];

        return students.filter(
            (student) =>
                Number(student.course_id) === Number(selectedExam.course_id)
        );
    }, [students, selectedExam]);


    // ==========================================
    // FORM HANDLING
    // ==========================================

    const openAddForm = () => {
        setEditingResult(null);
        setForm(initialForm);
        setError("");
        setSuccess("");
        setShowForm(true);
    };


    const openEditForm = (result) => {
        setEditingResult(result);

        setForm({
            exam_id: String(result.exam_id),
            student_id: String(result.student_id),
            marks_obtained: String(result.marks_obtained),
            remarks: result.remarks || ""
        });

        setError("");
        setSuccess("");
        setShowForm(true);
    };


    const closeForm = () => {
        if (saving) return;

        setShowForm(false);
        setEditingResult(null);
        setForm(initialForm);
        setError("");
    };


    const handleChange = (event) => {
        const { name, value } = event.target;

        setForm((previous) => ({
            ...previous,
            [name]: value,
            ...(name === "exam_id" ? { student_id: "" } : {})
        }));

        setError("");
    };


    // ==========================================
    // SAVE RESULT
    // ==========================================

    const handleSubmit = async (event) => {
        event.preventDefault();

        setError("");
        setSuccess("");

        if (!editingResult && (!form.exam_id || !form.student_id)) {
            setError("Please select an examination and student.");
            return;
        }

        if (!editingResult && !selectedExam) {
            setError("Please select a valid examination.");
            return;
        }

        if (
            selectedExam &&
            Number(form.marks_obtained) > Number(selectedExam.total_marks)
        ) {
            setError(
                `Marks cannot exceed ${selectedExam.total_marks}.`
            );
            return;
        }

        const payload = editingResult
            ? {
                marks_obtained: Number(form.marks_obtained),
                remarks: form.remarks || null
            }
            : {
                exam_id: Number(form.exam_id),
                student_id: Number(form.student_id),
                marks_obtained: Number(form.marks_obtained),
                remarks: form.remarks || null
            };

        try {
            setSaving(true);

            if (editingResult) {
                await API.put(
                    `/results/${editingResult.id}`,
                    payload
                );

                setSuccess("Result updated successfully.");
            } else {
                await API.post("/results/", payload);

                setSuccess("Result created successfully.");
            }

            setShowForm(false);
            setEditingResult(null);
            setForm(initialForm);

            await fetchResults();

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setSaving(false);
        }
    };


    // ==========================================
    // DELETE RESULT
    // ==========================================

    const confirmDelete = async () => {
        if (!resultToDelete || deleting) return;

        try {
            setDeleting(true);
            setError("");
            setSuccess("");

            await API.delete(`/results/${resultToDelete.id}`);

            setResultToDelete(null);
            setSuccess("Result deleted successfully.");

            await fetchResults();

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setDeleting(false);
        }
    };


    // ==========================================
    // RESULT VISIBILITY
    // ==========================================

    const handleVisibility = async (event) => {
        event.preventDefault();

        if (!visibilityCourse) {
            setError("Please select a course.");
            return;
        }

        try {
            setPublishing(true);
            setError("");
            setSuccess("");

            const isPublished = visibilityAction === "publish";

            await API.put(
                `/results/visibility/course/${visibilityCourse}`,
                null,
                {
                    params: {
                        is_published: isPublished
                    }
                }
            );

            setSuccess(
                isPublished
                    ? "Results published successfully for the selected course."
                    : "Results unpublished successfully for the selected course."
            );

            setShowVisibilityModal(false);
            setVisibilityCourse("");

            await fetchResults();

        } catch (err) {
            setError(getErrorMessage(err));
        } finally {
            setPublishing(false);
        }
    };


    // ==========================================
    // FILTER RESULTS
    // ==========================================

    const filteredResults = results.filter((result) => {

        const searchValue = search.toLowerCase();

        const studentName = (
            result.student_name ||
            result.student?.name ||
            ""
        ).toLowerCase();

        const examName = (
            result.exam_name ||
            result.examination?.exam_name ||
            ""
        ).toLowerCase();

        const courseName = (
            result.course_name ||
            result.examination?.course?.name ||
            ""
        ).toLowerCase();

        const subjectName = (
            result.subject_name ||
            result.examination?.subject?.name ||
            ""
        ).toLowerCase();

        const matchesSearch =
            studentName.includes(searchValue) ||
            examName.includes(searchValue) ||
            courseName.includes(searchValue) ||
            subjectName.includes(searchValue);

        const matchesCourse =
            courseFilter === "all" ||
            String(result.course_id || result.examination?.course_id) === courseFilter;

        const matchesExam =
            examFilter === "all" ||
            String(result.exam_id) === examFilter;

        return matchesSearch && matchesCourse && matchesExam;
    });


    // ==========================================
    // SUMMARY
    // ==========================================

    const publishedCount = results.filter(
        (result) => result.is_published
    ).length;

    const passedCount = results.filter(
        (result) => result.status?.toLowerCase() === "pass"
    ).length;

    const failedCount = results.filter(
        (result) => result.status?.toLowerCase() === "fail"
    ).length;


    // ==========================================
    // UI
    // ==========================================

    return (
        <div className="results-page">

            {/* HEADER */}

            <div className="results-header">
                <div>
                    <h2>Results Management</h2>
                    <p>Create, update and manage student examination results.</p>
                </div>

                <div className="results-header-actions">

                    <button
                        className="results-btn results-btn-secondary"
                        onClick={() => {
                            setVisibilityCourse("");
                            setVisibilityAction("publish");
                            setShowVisibilityModal(true);
                            setError("");
                        }}
                    >
                        <Eye size={17} />
                        Manage Result Visibility
                    </button>

                    <button
                        className="results-btn results-btn-primary"
                        onClick={openAddForm}
                    >
                        <Plus size={18} />
                        Add Result
                    </button>

                </div>
            </div>


            {/* MESSAGES */}

            {error && !showForm && !showVisibilityModal && (
                <div className="results-alert results-alert-error">
                    {error}
                    <button onClick={() => setError("")}>
                        <X size={16} />
                    </button>
                </div>
            )}

            {success && (
                <div className="results-alert results-alert-success">
                    {success}
                    <button onClick={() => setSuccess("")}>
                        <X size={16} />
                    </button>
                </div>
            )}


            {/* SUMMARY */}

            <div className="results-summary">

                <div className="results-summary-card">
                    <div className="results-summary-icon">
                        <FileText size={22} />
                    </div>
                    <div>
                        <span>Total Results</span>
                        <h3>{results.length}</h3>
                    </div>
                </div>

                <div className="results-summary-card">
                    <div className="results-summary-icon">
                        <Eye size={22} />
                    </div>
                    <div>
                        <span>Published Results</span>
                        <h3>{publishedCount}</h3>
                    </div>
                </div>

                <div className="results-summary-card">
                    <div className="results-summary-icon">
                        <CheckCircle size={22} />
                    </div>
                    <div>
                        <span>Passed</span>
                        <h3>{passedCount}</h3>
                    </div>
                </div>

                <div className="results-summary-card">
                    <div className="results-summary-icon">
                        <XCircle size={22} />
                    </div>
                    <div>
                        <span>Failed</span>
                        <h3>{failedCount}</h3>
                    </div>
                </div>

            </div>


            {/* FILTERS */}

            <div className="results-filter-section">

                <div className="results-search">
                    <Search size={18} />
                    <input
                        type="text"
                        placeholder="Search student, exam, course or subject..."
                        value={search}
                        onChange={(event) => setSearch(event.target.value)}
                    />
                </div>

                <select
                    value={courseFilter}
                    onChange={(event) => setCourseFilter(event.target.value)}
                >
                    <option value="all">All Courses</option>
                    {courses.map((course) => (
                        <option key={course.id} value={course.id}>
                            {course.name}
                        </option>
                    ))}
                </select>

                <select
                    value={examFilter}
                    onChange={(event) => setExamFilter(event.target.value)}
                >
                    <option value="all">All Examinations</option>
                    {examinations.map((exam) => (
                        <option key={exam.id} value={exam.id}>
                            {exam.exam_name} - {exam.course_name || "Course"}
                        </option>
                    ))}
                </select>

                <button
                    className="results-refresh-btn"
                    onClick={refreshData}
                    title="Refresh"
                >
                    <RefreshCw size={18} />
                </button>

            </div>


            {/* RESULTS TABLE */}

            <div className="results-table-container">
                <table className="results-table">

                    <thead>
                        <tr>
                            <th>Student</th>
                            <th>Examination</th>
                            <th>Course</th>
                            <th>Subject</th>
                            <th>Marks</th>
                            <th>Percentage</th>
                            <th>Grade</th>
                            <th>Status</th>
                            <th>Visibility</th>
                            <th>Actions</th>
                        </tr>
                    </thead>

                    <tbody>

                        {loading ? (
                            <tr>
                                <td colSpan="10" className="results-empty">
                                    Loading results...
                                </td>
                            </tr>
                        ) : filteredResults.length === 0 ? (
                            <tr>
                                <td colSpan="10" className="results-empty">
                                    No results found.
                                </td>
                            </tr>
                        ) : (
                            filteredResults.map((result) => {

                                const studentName =
                                    result.student_name ||
                                    result.student?.name ||
                                    "-";

                                const examName =
                                    result.exam_name ||
                                    result.examination?.exam_name ||
                                    "-";

                                const courseName =
                                    result.course_name ||
                                    result.examination?.course?.name ||
                                    "-";

                                const subjectName =
                                    result.subject_name ||
                                    result.examination?.subject?.name ||
                                    "-";

                                const totalMarks =
                                    result.total_marks ??
                                    result.examination?.total_marks ??
                                    "-";

                                return (
                                    <tr key={result.id}>

                                        <td>
                                            <strong>{studentName}</strong>
                                        </td>

                                        <td>{examName}</td>
                                        <td>{courseName}</td>
                                        <td>{subjectName}</td>

                                        <td>
                                            {result.marks_obtained} / {totalMarks}
                                        </td>

                                        <td>{result.percentage}%</td>

                                        <td>
                                            <span className="results-grade">
                                                {result.grade}
                                            </span>
                                        </td>

                                        <td>
                                            <span className={`results-status ${
                                                result.status?.toLowerCase() === "pass"
                                                    ? "passed"
                                                    : "failed"
                                            }`}>
                                                {result.status}
                                            </span>
                                        </td>

                                        <td>
                                            <span className={`results-visibility ${
                                                result.is_published ? "published" : "unpublished"
                                            }`}>
                                                {result.is_published
                                                    ? "Published"
                                                    : "Hidden"}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="results-actions">

                                                <button
                                                    className="results-action-edit"
                                                    title="Edit"
                                                    onClick={() => openEditForm(result)}
                                                >
                                                    <Edit size={16} />
                                                </button>

                                                <button
                                                    className="results-action-delete"
                                                    title="Delete"
                                                    onClick={() => setResultToDelete(result)}
                                                >
                                                    <Trash2 size={16} />
                                                </button>

                                            </div>
                                        </td>

                                    </tr>
                                );
                            })
                        )}

                    </tbody>
                </table>
            </div>


            {/* ADD / EDIT MODAL */}

            {showForm && (
                <div className="results-modal-overlay">
                    <div className="results-modal">

                        <div className="results-modal-header">
                            <div>
                                <h3>
                                    {editingResult ? "Update Result" : "Add Result"}
                                </h3>
                                <p>Enter the student's examination marks.</p>
                            </div>

                            <button
                                className="results-modal-close"
                                onClick={closeForm}
                                disabled={saving}
                                type="button"
                            >
                                <X size={21} />
                            </button>
                        </div>

                        {error && (
                            <div className="results-alert results-alert-error">
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleSubmit}>
                            <div className="results-form-grid">

                                <div className="results-form-group">
                                    <label>Examination *</label>
                                    <select
                                        name="exam_id"
                                        value={form.exam_id}
                                        onChange={handleChange}
                                        required
                                        disabled={Boolean(editingResult)}
                                    >
                                        <option value="">Select Examination</option>

                                        {examinations.map((exam) => (
                                            <option key={exam.id} value={exam.id}>
                                                {exam.exam_name} - {exam.course_name || "Course"} - Semester {exam.semester}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="results-form-group">
                                    <label>Student *</label>
                                    <select
                                        name="student_id"
                                        value={form.student_id}
                                        onChange={handleChange}
                                        required
                                        disabled={Boolean(editingResult) || !form.exam_id}
                                    >
                                        <option value="">Select Student</option>

                                        {eligibleStudents.map((student) => (
                                            <option key={student.id} value={student.id}>
                                                {student.name}
                                            </option>
                                        ))}
                                    </select>
                                </div>

                                <div className="results-form-group">
                                    <label>Marks Obtained *</label>
                                    <input
                                        type="number"
                                        name="marks_obtained"
                                        min="0"
                                        max={selectedExam?.total_marks || undefined}
                                        step="0.01"
                                        value={form.marks_obtained}
                                        onChange={handleChange}
                                        required
                                    />

                                    {selectedExam && (
                                        <small>
                                            Maximum marks: {selectedExam.total_marks}
                                        </small>
                                    )}
                                </div>

                                <div className="results-form-group">
                                    <label>Remarks</label>
                                    <input
                                        type="text"
                                        name="remarks"
                                        maxLength="255"
                                        value={form.remarks}
                                        onChange={handleChange}
                                        placeholder="Optional remarks"
                                    />
                                </div>

                            </div>

                            <div className="results-form-footer">
                                <button
                                    type="button"
                                    className="results-btn results-btn-secondary"
                                    onClick={closeForm}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="results-btn results-btn-primary"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Saving..."
                                        : editingResult
                                            ? "Update Result"
                                            : "Create Result"}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}


            {/* VISIBILITY MODAL */}

            {showVisibilityModal && (
                <div className="results-modal-overlay">
                    <div className="results-modal results-visibility-modal">

                        <div className="results-modal-header">
                            <div>
                                <h3>Manage Result Visibility</h3>
                                <p>Publish or hide all results for a selected course.</p>
                            </div>

                            <button
                                className="results-modal-close"
                                onClick={() => setShowVisibilityModal(false)}
                                disabled={publishing}
                                type="button"
                            >
                                <X size={21} />
                            </button>
                        </div>

                        {error && (
                            <div className="results-alert results-alert-error">
                                {error}
                            </div>
                        )}

                        <form onSubmit={handleVisibility}>

                            <div className="results-form-group">
                                <label>Select Course *</label>

                                <select
                                    value={visibilityCourse}
                                    onChange={(event) => setVisibilityCourse(event.target.value)}
                                    required
                                >
                                    <option value="">Select Course</option>

                                    {courses.map((course) => (
                                        <option key={course.id} value={course.id}>
                                            {course.name}
                                        </option>
                                    ))}
                                </select>
                            </div>

                            <div className="results-form-group">
                                <label>Visibility Action *</label>

                                <select
                                    value={visibilityAction}
                                    onChange={(event) => setVisibilityAction(event.target.value)}
                                >
                                    <option value="publish">Publish Results</option>
                                    <option value="unpublish">Unpublish Results</option>
                                </select>
                            </div>

                            <div className="results-visibility-note">
                                <Award size={20} />
                                <p>
                                    This action applies to every result belonging
                                    to the selected course.
                                </p>
                            </div>

                            <div className="results-form-footer">
                                <button
                                    type="button"
                                    className="results-btn results-btn-secondary"
                                    onClick={() => setShowVisibilityModal(false)}
                                    disabled={publishing}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="results-btn results-btn-primary"
                                    disabled={publishing}
                                >
                                    {publishing
                                        ? "Updating..."
                                        : visibilityAction === "publish"
                                            ? "Publish Results"
                                            : "Unpublish Results"}
                                </button>
                            </div>

                        </form>
                    </div>
                </div>
            )}


            {/* DELETE CONFIRMATION */}

            {resultToDelete && (
                <div className="results-modal-overlay">
                    <div className="results-confirm-modal">

                        <button
                            className="results-modal-close"
                            onClick={() => setResultToDelete(null)}
                            disabled={deleting}
                            type="button"
                        >
                            <X size={20} />
                        </button>

                        <div className="results-confirm-icon">
                            <Trash2 size={26} />
                        </div>

                        <h3>Delete Result?</h3>

                        <p>
                            Are you sure you want to delete this student's result?
                            This action cannot be undone.
                        </p>

                        <div className="results-form-footer">
                            <button
                                className="results-btn results-btn-secondary"
                                onClick={() => setResultToDelete(null)}
                                disabled={deleting}
                            >
                                Cancel
                            </button>

                            <button
                                className="results-confirm-delete"
                                onClick={confirmDelete}
                                disabled={deleting}
                            >
                                {deleting ? "Deleting..." : "Delete Result"}
                            </button>
                        </div>

                    </div>
                </div>
            )}

        </div>
    );
}

export default Results;
import { useEffect, useState } from "react";

import {
    Plus,
    Search,
    Edit,
    Trash2,
    BookOpen,
    X,
    RefreshCw
} from "lucide-react";

import API from "../../services/api";
import "./Subjects.css";

function Subjects() {
    const [subjects, setSubjects] = useState([]);
    const [courses, setCourses] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [search, setSearch] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editingSubject, setEditingSubject] = useState(null);
    const [saving, setSaving] = useState(false);

    // DELETE CONFIRMATION STATES
    const [subjectToDelete, setSubjectToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const initialForm = {
        name: "",
        code: "",
        description: "",
        course_ids: []
    };

    const [formData, setFormData] = useState(initialForm);


    // =====================================
    // FETCH SUBJECTS AND COURSES
    // =====================================

    const fetchData = async () => {
        try {
            setLoading(true);
            setError("");

            const [subjectResponse, courseResponse] =
                await Promise.all([
                    API.get("/subjects/"),
                    API.get("/courses/")
                ]);

            const subjectData = Array.isArray(subjectResponse.data)
                ? subjectResponse.data
                : subjectResponse.data?.data || [];

            const courseData = Array.isArray(courseResponse.data)
                ? courseResponse.data
                : courseResponse.data?.data || [];

            setSubjects(subjectData);
            setCourses(courseData);

        } catch (err) {
            console.error(err);

            setError(
                err.response?.data?.detail ||
                "Unable to load subjects."
            );

        } finally {
            setLoading(false);
        }
    };


    useEffect(() => {
        fetchData();
    }, []);


    // =====================================
    // HANDLE INPUT CHANGE
    // =====================================

    const handleChange = (e) => {
        const { name, value } = e.target;

        setFormData(prev => ({
            ...prev,
            [name]: value
        }));
    };


    // =====================================
    // COURSE CHECKBOX SELECTION
    // =====================================

    const handleCourseSelection = (courseId) => {
        setFormData(prev => {
            const selectedCourses = prev.course_ids;

            const updatedCourses = selectedCourses.includes(courseId)
                ? selectedCourses.filter(id => id !== courseId)
                : [...selectedCourses, courseId];

            return {
                ...prev,
                course_ids: updatedCourses
            };
        });
    };


    // =====================================
    // OPEN ADD FORM
    // =====================================

    const openAddForm = () => {
        setEditingSubject(null);
        setFormData({ ...initialForm });

        setError("");
        setSuccess("");

        setShowForm(true);
    };


    // =====================================
    // OPEN EDIT FORM
    // =====================================

    const openEditForm = (subject) => {
        setEditingSubject(subject);

        const selectedCourseIds = subject.course_ids?.length
            ? subject.course_ids.map(Number)
            : subject.course_id
                ? [Number(subject.course_id)]
                : [];

        setFormData({
            name: subject.name || "",
            code: subject.code || "",
            description: subject.description || "",
            course_ids: selectedCourseIds
        });

        setError("");
        setSuccess("");

        setShowForm(true);
    };


    // =====================================
    // CLOSE FORM
    // =====================================

    const closeForm = () => {
        if (saving) return;

        setShowForm(false);
        setEditingSubject(null);
        setFormData({ ...initialForm });
    };


    // =====================================
    // SAVE SUBJECT
    // =====================================

    const handleSubmit = async (e) => {
        e.preventDefault();

        setError("");
        setSuccess("");

        if (formData.course_ids.length === 0) {
            setError("Please select at least one course.");
            return;
        }

        const payload = {
            name: formData.name.trim(),
            code: formData.code.trim(),
            description: formData.description.trim() || null,
            course_ids: formData.course_ids.map(Number)
        };

        try {
            setSaving(true);

            if (editingSubject) {
                await API.put(
                    `/subjects/${editingSubject.id}`,
                    payload
                );

                setSuccess("Subject updated successfully.");

            } else {
                await API.post(
                    "/subjects/",
                    payload
                );

                setSuccess("Subject added successfully.");
            }

            setShowForm(false);
            setEditingSubject(null);
            setFormData({ ...initialForm });

            await fetchData();

        } catch (err) {
            console.error(err);

            const detail = err.response?.data?.detail;

            setError(
                typeof detail === "string"
                    ? detail
                    : "Unable to save subject. Please check the backend API."
            );

        } finally {
            setSaving(false);
        }
    };


    // =====================================
    // ACTIVATE / DEACTIVATE SUBJECT
    // =====================================

    const toggleStatus = async (subject) => {
        setError("");
        setSuccess("");

        try {
            await API.put(
                `/subjects/${subject.id}`,
                {
                    is_active: !subject.is_active
                }
            );

            setSuccess(
                `Subject ${subject.is_active ? "deactivated" : "activated"} successfully.`
            );

            await fetchData();

        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to update subject status."
            );
        }
    };


    // =====================================
    // OPEN DELETE CONFIRMATION MODAL
    // =====================================

    const handleDelete = (subject) => {
        setError("");
        setSuccess("");
        setSubjectToDelete(subject);
    };


    // =====================================
    // CONFIRM DELETE SUBJECT
    // =====================================

    const confirmDeleteSubject = async () => {
        if (!subjectToDelete || deleting) return;

        try {
            setDeleting(true);
            setError("");
            setSuccess("");

            await API.delete(`/subjects/${subjectToDelete.id}`);

            setSubjectToDelete(null);
            setSuccess("Subject deleted successfully.");

            await fetchData();

        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to delete subject."
            );

        } finally {
            setDeleting(false);
        }
    };


    // =====================================
    // GET COURSE NAMES
    // =====================================

    const getCourseNames = (subject) => {
        const courseIds = subject.course_ids?.length
            ? subject.course_ids
            : subject.course_id
                ? [subject.course_id]
                : [];

        const names = courseIds.map(courseId => {
            const course = courses.find(
                item => Number(item.id) === Number(courseId)
            );

            return course?.name;
        }).filter(Boolean);

        return names.length > 0
            ? names.join(", ")
            : "Unknown Course";
    };


    // =====================================
    // FILTER SUBJECTS
    // =====================================

    const filteredSubjects = subjects.filter(subject => {
        const courseNames = getCourseNames(subject).toLowerCase();
        const searchValue = search.trim().toLowerCase();

        return (
            subject.name?.toLowerCase().includes(searchValue) ||
            subject.code?.toLowerCase().includes(searchValue) ||
            courseNames.includes(searchValue)
        );
    });


    // =====================================
    // ACTIVE COURSES
    // =====================================

    const activeCourses = courses.filter(
        course => course.is_active
    );


    // =====================================
    // JSX
    // =====================================

    return (
        <div className="subjects-page">

            {/* HEADER */}

            <div className="subjects-header">
                <div>
                    <h2>Subject Management</h2>
                    <p>
                        Manage subjects and assign them to courses.
                    </p>
                </div>

                <button
                    className="subjects-add-button"
                    onClick={openAddForm}
                    type="button"
                >
                    <Plus size={18} />
                    Add Subject
                </button>
            </div>


            {/* STATISTICS */}

            <div className="subjects-stats">

                <div className="subjects-stat-card">
                    <BookOpen size={23} />

                    <div>
                        <h3>{subjects.length}</h3>
                        <p>Total Subjects</p>
                    </div>
                </div>

                <div className="subjects-stat-card">
                    <BookOpen size={23} />

                    <div>
                        <h3>
                            {subjects.filter(
                                subject => subject.is_active
                            ).length}
                        </h3>
                        <p>Active Subjects</p>
                    </div>
                </div>

                <div className="subjects-stat-card">
                    <BookOpen size={23} />

                    <div>
                        <h3>
                            {subjects.filter(
                                subject => !subject.is_active
                            ).length}
                        </h3>
                        <p>Inactive Subjects</p>
                    </div>
                </div>

            </div>


            {/* MESSAGES */}

            {error && !showForm && (
                <div className="subjects-alert error">
                    {error}
                </div>
            )}

            {success && (
                <div className="subjects-alert success">
                    {success}
                </div>
            )}


            {/* SUBJECT TABLE */}

            <div className="subjects-table-card">

                <div className="subjects-table-header">
                    <div>
                        <h3>All Subjects</h3>
                        <p>Manage your course subjects.</p>
                    </div>

                    <div className="subjects-search">
                        <Search size={17} />

                        <input
                            type="text"
                            placeholder="Search subjects..."
                            value={search}
                            onChange={e => setSearch(e.target.value)}
                        />
                    </div>

                    <button
                        className="subjects-refresh-button"
                        onClick={fetchData}
                        title="Refresh"
                        type="button"
                    >
                        <RefreshCw size={18} />
                    </button>
                </div>


                {loading ? (
                    <div className="subjects-loading">
                        Loading subjects...
                    </div>

                ) : filteredSubjects.length === 0 ? (
                    <div className="subjects-empty">
                        <BookOpen size={40} />

                        <h3>No subjects found</h3>

                        <p>
                            Add your first subject to get started.
                        </p>
                    </div>

                ) : (
                    <div className="subjects-table-wrapper">

                        <table className="subjects-table">

                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Subject Name</th>
                                    <th>Subject Code</th>
                                    <th>Courses</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredSubjects.map((subject, index) => (
                                    <tr key={subject.id}>

                                        <td>{index + 1}</td>

                                        <td>
                                            <strong>{subject.name}</strong>
                                        </td>

                                        <td>{subject.code}</td>

                                        <td>
                                            {getCourseNames(subject)}
                                        </td>

                                        <td>
                                            <span
                                                className={`subjects-status ${
                                                    subject.is_active
                                                        ? "active"
                                                        : "inactive"
                                                }`}
                                            >
                                                {subject.is_active
                                                    ? "Active"
                                                    : "Inactive"}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="subjects-actions">

                                                <button
                                                    className="subjects-edit-button"
                                                    onClick={() => openEditForm(subject)}
                                                    title="Edit"
                                                    type="button"
                                                >
                                                    <Edit size={16} />
                                                </button>

                                                <button
                                                    className="subjects-toggle-button"
                                                    onClick={() => toggleStatus(subject)}
                                                    type="button"
                                                >
                                                    {subject.is_active
                                                        ? "Deactivate"
                                                        : "Activate"}
                                                </button>

                                                <button
                                                    className="subjects-delete-button"
                                                    onClick={() => handleDelete(subject)}
                                                    title="Delete"
                                                    type="button"
                                                >
                                                    <Trash2 size={16} />
                                                </button>

                                            </div>
                                        </td>

                                    </tr>
                                ))}
                            </tbody>

                        </table>

                    </div>
                )}

            </div>


            {/* ADD / EDIT MODAL */}

            {showForm && (
                <div
                    className="subjects-modal-overlay"
                    onClick={closeForm}
                >
                    <div
                        className="subjects-modal"
                        onClick={e => e.stopPropagation()}
                    >

                        <div className="subjects-modal-header">
                            <div>
                                <h2>
                                    {editingSubject
                                        ? "Edit Subject"
                                        : "Add New Subject"}
                                </h2>

                                <p>
                                    Enter the subject information below.
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={closeForm}
                                aria-label="Close form"
                            >
                                <X size={21} />
                            </button>
                        </div>


                        <form onSubmit={handleSubmit}>

                            {error && (
                                <div className="subjects-alert error">
                                    {error}
                                </div>
                            )}

                            <div className="subjects-modal-grid">

                                <div className="subjects-form-group">
                                    <label>Subject Name *</label>

                                    <input
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        required
                                        minLength={2}
                                        maxLength={150}
                                        placeholder="Enter subject name"
                                    />
                                </div>

                                <div className="subjects-form-group">
                                    <label>Subject Code *</label>

                                    <input
                                        type="text"
                                        name="code"
                                        value={formData.code}
                                        onChange={handleChange}
                                        required
                                        minLength={2}
                                        maxLength={50}
                                        placeholder="Example: MATH101"
                                    />
                                </div>


                                {/* COURSE CHECKBOXES */}

                                <div className="subjects-form-group full-width">
                                    <label>
                                        Select Courses *
                                    </label>

                                    <p className="subjects-course-help">
                                        Select one or more courses for this subject.
                                    </p>

                                    <div className="subjects-course-checkboxes">

                                        {activeCourses.length === 0 ? (
                                            <p>
                                                No active courses available.
                                            </p>

                                        ) : (
                                            activeCourses.map(course => (
                                                <label
                                                    key={course.id}
                                                    className="subjects-course-option"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        checked={formData.course_ids.includes(
                                                            Number(course.id)
                                                        )}
                                                        onChange={() => handleCourseSelection(
                                                            Number(course.id)
                                                        )}
                                                    />

                                                    <span>
                                                        <strong>{course.name}</strong>

                                                        <small>
                                                            {course.code}
                                                        </small>
                                                    </span>
                                                </label>
                                            ))
                                        )}

                                    </div>

                                    <small className="subjects-selected-count">
                                        {formData.course_ids.length} course(s) selected
                                    </small>
                                </div>


                                {/* DESCRIPTION */}

                                <div className="subjects-form-group full-width">
                                    <label>Description</label>

                                    <textarea
                                        name="description"
                                        value={formData.description}
                                        onChange={handleChange}
                                        rows="3"
                                        placeholder="Enter subject description"
                                    />
                                </div>

                            </div>


                            <div className="subjects-modal-actions">

                                <button
                                    type="button"
                                    className="subjects-cancel-button"
                                    onClick={closeForm}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="subjects-save-button"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Saving..."
                                        : editingSubject
                                            ? "Update Subject"
                                            : "Save Subject"}
                                </button>

                            </div>

                        </form>

                    </div>
                </div>
            )}


            {/* DELETE CONFIRMATION MODAL */}

            {subjectToDelete && (
                <div
                    className="subjects-modal-overlay"
                    onClick={() => {
                        if (!deleting) {
                            setSubjectToDelete(null);
                        }
                    }}
                >
                    <div
                        className="subjects-delete-modal"
                        onClick={e => e.stopPropagation()}
                    >

                        <div className="subjects-delete-icon">
                            <Trash2 size={26} />
                        </div>

                        <h2>Delete Subject?</h2>

                        <p>
                            Are you sure you want to delete{" "}
                            <strong>{subjectToDelete.name}</strong>?
                            This action cannot be undone.
                        </p>

                        <div className="subjects-delete-actions">

                            <button
                                type="button"
                                className="subjects-cancel-button"
                                disabled={deleting}
                                onClick={() => setSubjectToDelete(null)}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="subjects-confirm-delete-button"
                                disabled={deleting}
                                onClick={confirmDeleteSubject}
                            >
                                {deleting
                                    ? "Deleting..."
                                    : "Delete Subject"}
                            </button>

                        </div>

                    </div>
                </div>
            )}

        </div>
    );
}

export default Subjects;
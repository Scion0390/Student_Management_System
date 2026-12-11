import { useEffect, useState } from "react";

import {
    Plus,
    Search,
    BookOpen,
    Edit,
    Trash2,
    RefreshCw,
    X
} from "lucide-react";

import API from "../../services/api";
import "./Courses.css";

function Courses({ onCoursesChange, onAvailableSeatsChange }) {

    const [courses, setCourses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editingCourse, setEditingCourse] = useState(null);

    // DELETE CONFIRMATION STATES
    const [courseToDelete, setCourseToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const emptyForm = {
        name: "",
        code: "",
        description: "",
        duration: "",
        total_fees: "",
        total_semesters: 1,
        semester_duration: 6,
        total_seats: 1,
        is_active: true
    };

    const [formData, setFormData] = useState(emptyForm);


    // ==========================================
    // FETCH COURSES
    // ==========================================

    const fetchCourses = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await API.get("/courses/");

            const courseData = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];

            setCourses(courseData);

            // GET ACTIVE COURSES
            const activeCourses = courseData.filter(
                (course) => course.is_active === true
            );

            // UPDATE ACTIVE COURSE COUNT
            if (onCoursesChange) {
                onCoursesChange(activeCourses.length);
            }

            // CALCULATE AVAILABLE SEATS
            const totalAvailableSeats = activeCourses.reduce(
                (total, course) => {
                    return total + Number(course.available_seats ?? 0);
                },
                0
            );

            // UPDATE DASHBOARD AVAILABLE SEATS
            if (onAvailableSeatsChange) {
                onAvailableSeatsChange(totalAvailableSeats);
            }

        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to load courses."
            );
        } finally {
            setLoading(false);
        }
    };


    useEffect(() => {
        fetchCourses();
    }, []);


    // ==========================================
    // FORM INPUT HANDLING
    // ==========================================

    const handleChange = (e) => {
        const { name, value, type, checked } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: type === "checkbox" ? checked : value
        }));
    };


    // ==========================================
    // OPEN ADD FORM
    // ==========================================

    const openAddForm = () => {
        setEditingCourse(null);
        setFormData({ ...emptyForm });
        setError("");
        setShowForm(true);
    };


    // ==========================================
    // OPEN EDIT FORM
    // ==========================================

    const openEditForm = (course) => {
        setEditingCourse(course);

        setFormData({
            name: course.name,
            code: course.code,
            description: course.description || "",
            duration: course.duration || "",
            total_fees: course.total_fees,
            total_semesters: course.total_semesters,
            semester_duration: course.semester_duration,
            total_seats: course.total_seats ?? 1,
            is_active: course.is_active
        });

        setError("");
        setShowForm(true);
    };


    // ==========================================
    // ADD / UPDATE COURSE
    // ==========================================

    const handleSubmit = async (e) => {
        e.preventDefault();

        try {
            setError("");

            const payload = {
                ...formData,
                total_fees: Number(formData.total_fees),
                total_semesters: Number(formData.total_semesters),
                semester_duration: 6,
                total_seats: Number(formData.total_seats),
                is_active: Boolean(formData.is_active)
            };

            if (editingCourse) {
                await API.put(
                    `/courses/${editingCourse.id}`,
                    payload
                );
            } else {
                await API.post("/courses/", payload);
            }

            setShowForm(false);
            setFormData({ ...emptyForm });
            setEditingCourse(null);

            // FETCH UPDATED COURSES AND DASHBOARD STATISTICS
            await fetchCourses();

        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to save course."
            );
        }
    };


    // ==========================================
    // ACTIVATE / DEACTIVATE COURSE
    // ==========================================

    const toggleCourseStatus = async (course) => {
        const action = course.is_active
            ? "deactivate"
            : "activate";

        if (!window.confirm(`Are you sure you want to ${action} this course?`)) {
            return;
        }

        try {
            setError("");

            await API.put(`/courses/${course.id}`, {
                is_active: !course.is_active
            });

            await fetchCourses();

        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to update course status."
            );
        }
    };


    // ==========================================
    // OPEN DELETE CONFIRMATION MODAL
    // ==========================================

    const deleteCourse = (course) => {
        setError("");
        setCourseToDelete(course);
    };


    // ==========================================
    // CONFIRM DELETE COURSE
    // ==========================================

    const confirmDeleteCourse = async () => {
        if (!courseToDelete || deleting) return;

        try {
            setDeleting(true);
            setError("");

            await API.delete(`/courses/${courseToDelete.id}`);

            setCourseToDelete(null);

            await fetchCourses();

        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to delete course."
            );
        } finally {
            setDeleting(false);
        }
    };


    // ==========================================
    // SEARCH FILTER
    // ==========================================

    const filteredCourses = courses.filter((course) =>
        (course.name || "").toLowerCase().includes(search.toLowerCase()) ||
        (course.code || "").toLowerCase().includes(search.toLowerCase())
    );


    // ==========================================
    // JSX
    // ==========================================

    return (
        <div className="courses-page">

            {/* HEADER */}
            <div className="courses-header">
                <div>
                    <h2>Course Management</h2>
                    <p>Manage your college courses and fees.</p>
                </div>

                <button
                    className="course-add-button"
                    onClick={openAddForm}
                >
                    <Plus size={18} />
                    Add Course
                </button>
            </div>


            {/* STATISTICS */}
            <div className="courses-stats">

                <div className="course-stat-card">
                    <BookOpen size={22} />
                    <div>
                        <h3>{courses.length}</h3>
                        <p>Total Courses</p>
                    </div>
                </div>

                <div className="course-stat-card">
                    <BookOpen size={22} />
                    <div>
                        <h3>
                            {courses.filter((c) => c.is_active).length}
                        </h3>
                        <p>Active Courses</p>
                    </div>
                </div>

                <div className="course-stat-card">
                    <BookOpen size={22} />
                    <div>
                        <h3>
                            {courses.filter((c) => !c.is_active).length}
                        </h3>
                        <p>Inactive Courses</p>
                    </div>
                </div>

            </div>


            {/* TABLE SECTION */}
            <div className="courses-table-container">

                <div className="courses-table-toolbar">
                    <div>
                        <h3>All Courses</h3>
                        <p>View and manage available courses.</p>
                    </div>

                    <div className="courses-search">
                        <Search size={17} />

                        <input
                            type="text"
                            placeholder="Search courses..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                        />
                    </div>

                    <button
                        className="course-refresh-button"
                        onClick={fetchCourses}
                        title="Refresh"
                    >
                        <RefreshCw size={18} />
                    </button>
                </div>


                {/* ERROR MESSAGE */}
                {error && (
                    <div className="courses-error">
                        {error}
                    </div>
                )}


                {/* LOADING / EMPTY / TABLE */}
                {loading ? (
                    <div className="courses-message">
                        Loading courses...
                    </div>
                ) : filteredCourses.length === 0 ? (
                    <div className="courses-message">
                        <BookOpen size={35} />
                        <h3>No courses found</h3>
                        <p>Add a course to get started.</p>
                    </div>
                ) : (
                    <div className="courses-table-scroll">

                        <table className="courses-table">

                            <thead>
                                <tr>
                                    <th>Course</th>
                                    <th>Code</th>
                                    <th>Duration</th>
                                    <th>Fees</th>
                                    <th>Semesters</th>
                                    <th>Total Seats</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>
                                {filteredCourses.map((course) => (
                                    <tr key={course.id}>

                                        <td>
                                            <strong>{course.name}</strong>
                                        </td>

                                        <td>{course.code}</td>

                                        <td>{course.duration || "-"}</td>

                                        <td>
                                            ₹{Number(course.total_fees).toLocaleString("en-IN")}
                                        </td>

                                        <td>{course.total_semesters}</td>

                                        <td>
                                            <strong>{course.total_seats ?? 0}</strong>
                                        </td>

                                        <td>
                                            <span
                                                className={`course-status ${
                                                    course.is_active
                                                        ? "active"
                                                        : "inactive"
                                                }`}
                                            >
                                                {course.is_active ? "Active" : "Inactive"}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="course-actions">

                                                {/* EDIT */}
                                                <button
                                                    onClick={() => openEditForm(course)}
                                                    title="Edit"
                                                >
                                                    <Edit size={17} />
                                                </button>

                                                {/* ACTIVATE / DEACTIVATE */}
                                                <button
                                                    onClick={() => toggleCourseStatus(course)}
                                                    title={course.is_active ? "Deactivate" : "Activate"}
                                                >
                                                    <RefreshCw size={17} />
                                                </button>

                                                {/* DELETE */}
                                                <button
                                                    className="course-delete"
                                                    onClick={() => deleteCourse(course)}
                                                    title="Delete"
                                                >
                                                    <Trash2 size={17} />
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


            {/* ======================================
                ADD / EDIT COURSE MODAL
            ====================================== */}

            {showForm && (
                <div
                    className="course-modal-overlay"
                    onClick={() => setShowForm(false)}
                >

                    <div
                        className="course-modal"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="course-modal-header">
                            <div>
                                <h2>
                                    {editingCourse ? "Edit Course" : "Add New Course"}
                                </h2>
                                <p>Enter the course information below.</p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setShowForm(false)}
                            >
                                <X size={21} />
                            </button>
                        </div>


                        <form onSubmit={handleSubmit}>

                            <div className="course-form-grid">

                                <div className="course-form-group">
                                    <label>Course Name *</label>
                                    <input
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        required
                                        minLength={2}
                                        maxLength={150}
                                        placeholder="Enter course name"
                                    />
                                </div>

                                <div className="course-form-group">
                                    <label>Course Code *</label>
                                    <input
                                        name="code"
                                        value={formData.code}
                                        onChange={handleChange}
                                        required
                                        minLength={2}
                                        maxLength={50}
                                        placeholder="Example: BCA"
                                    />
                                </div>

                                <div className="course-form-group">
                                    <label>Duration</label>
                                    <input
                                        name="duration"
                                        value={formData.duration}
                                        onChange={handleChange}
                                        placeholder="Example: 3 Years"
                                    />
                                </div>

                                <div className="course-form-group">
                                    <label>Total Fees (₹) *</label>
                                    <input
                                        type="number"
                                        name="total_fees"
                                        value={formData.total_fees}
                                        onChange={handleChange}
                                        required
                                        min="0"
                                        step="0.01"
                                        placeholder="Enter total fees"
                                    />
                                </div>

                                <div className="course-form-group">
                                    <label>Total Semesters *</label>
                                    <input
                                        type="number"
                                        name="total_semesters"
                                        value={formData.total_semesters}
                                        onChange={handleChange}
                                        required
                                        min="1"
                                        max="20"
                                    />
                                </div>

                                <div className="course-form-group">
                                    <label>Total Seats *</label>
                                    <input
                                        type="number"
                                        name="total_seats"
                                        value={formData.total_seats}
                                        onChange={handleChange}
                                        required
                                        min="1"
                                        step="1"
                                        placeholder="Enter total seats"
                                    />
                                </div>

                                <div className="course-form-group">
                                    <label>Semester Duration</label>
                                    <input
                                        value="6 Months"
                                        disabled
                                    />
                                </div>

                                <div className="course-form-group">
                                    <label>Course Status *</label>
                                    <select
                                        name="is_active"
                                        value={String(formData.is_active)}
                                        onChange={(e) =>
                                            setFormData((prev) => ({
                                                ...prev,
                                                is_active: e.target.value === "true"
                                            }))
                                        }
                                    >
                                        <option value="true">Active</option>
                                        <option value="false">Inactive</option>
                                    </select>
                                </div>

                                <div className="course-form-group full-width">
                                    <label>Description</label>
                                    <textarea
                                        name="description"
                                        value={formData.description}
                                        onChange={handleChange}
                                        rows="3"
                                        placeholder="Enter course description"
                                    />
                                </div>

                            </div>


                            <div className="course-modal-actions">

                                <button
                                    type="button"
                                    className="course-cancel-button"
                                    onClick={() => setShowForm(false)}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="course-save-button"
                                >
                                    {editingCourse ? "Update Course" : "Save Course"}
                                </button>

                            </div>

                        </form>

                    </div>
                </div>
            )}


            {/* ======================================
                DELETE CONFIRMATION MODAL
            ====================================== */}

            {courseToDelete && (
                <div
                    className="course-modal-overlay"
                    onClick={() => {
                        if (!deleting) {
                            setCourseToDelete(null);
                        }
                    }}
                >

                    <div
                        className="course-delete-modal"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="course-delete-icon">
                            <Trash2 size={26} />
                        </div>

                        <h2>Delete Course?</h2>

                        <p>
                            Are you sure you want to delete{" "}
                            <strong>{courseToDelete.name}</strong>?
                            This action cannot be undone.
                        </p>

                        <div className="course-delete-actions">

                            <button
                                type="button"
                                className="course-cancel-button"
                                disabled={deleting}
                                onClick={() => setCourseToDelete(null)}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="course-confirm-delete-button"
                                disabled={deleting}
                                onClick={confirmDeleteCourse}
                            >
                                {deleting ? "Deleting..." : "Delete Course"}
                            </button>

                        </div>

                    </div>
                </div>
            )}

        </div>
    );
}

export default Courses;
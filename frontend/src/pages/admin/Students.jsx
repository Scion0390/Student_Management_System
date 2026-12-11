import { useEffect, useState } from "react";

import {
    Plus,
    Search,
    Pencil,
    Trash2,
    X,
    Users,
    RefreshCw,
    Camera,
    UserRound,
    AlertTriangle
} from "lucide-react";

import API, { API_ORIGIN } from "../../services/api";
import "./Students.css";

function Students({ onStudentsChange }) {

    const [students, setStudents] = useState([]);
    const [courses, setCourses] = useState([]);
    const [subjects, setSubjects] = useState([]);

    const [search, setSearch] = useState("");
    const [selectedCourse, setSelectedCourse] = useState("all");
    const [sortOrder, setSortOrder] = useState("newest");

    // PAGINATION
    const [currentPage, setCurrentPage] = useState(1);
    const STUDENTS_PER_PAGE = 10;

    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [deleting, setDeleting] = useState(false);

    const [showForm, setShowForm] = useState(false);
    const [editingStudent, setEditingStudent] = useState(null);
    const [selectedStudent, setSelectedStudent] = useState(null);

    // DELETE CONFIRMATION
    const [studentToDelete, setStudentToDelete] = useState(null);

    const [detailSubjects, setDetailSubjects] = useState([]);
    const [detailsLoading, setDetailsLoading] = useState(false);

    const [profileFile, setProfileFile] = useState(null);
    const [profilePreview, setProfilePreview] = useState("");

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const initialForm = {
        name: "",
        father_name: "",
        mother_name: "",
        age: "",
        email: "",
        phone: "",
        address: "",
        course_id: "",
        subject_ids: [],
        admission_amount: "",
        payment_mode: "",
        transaction_reference: "",
        payment_plan: ""
    };

    const [formData, setFormData] = useState(initialForm);


    // =====================================
    // IMAGE URL
    // =====================================

    const getImageUrl = (image) => {

        if (!image) return "";

        if (image.startsWith("http")) return image;

        return `${API_ORIGIN}${image}`;

    };


    // =====================================
    // ERROR HANDLER
    // =====================================

    const getErrorMessage = (err, fallback) => {

        const detail = err.response?.data?.detail;

        if (typeof detail === "string") return detail;

        if (Array.isArray(detail)) {
            return detail.map(item => item.msg).join(", ");
        }

        return fallback;

    };


    // =====================================
    // FETCH STUDENTS
    // =====================================

    const fetchStudents = async () => {

        try {

            setLoading(true);

            const response = await API.get("/students/");

            const studentData = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];

            setStudents(studentData);

        } catch (err) {

            setError(
                getErrorMessage(err, "Unable to load students.")
            );

        } finally {

            setLoading(false);

        }

    };


    // =====================================
    // FETCH COURSES
    // =====================================

    const fetchCourses = async () => {

        try {

            const response = await API.get("/courses/");

            const courseData = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];

            setCourses(
                courseData.filter(course => course.is_active)
            );

        } catch (err) {

            setError(
                getErrorMessage(err, "Unable to load courses.")
            );

        }

    };


    // =====================================
    // FETCH SUBJECTS BY COURSE
    // =====================================

    const fetchSubjects = async (courseId) => {

        if (!courseId) {

            setSubjects([]);

            return [];

        }

        try {

            const response = await API.get(
                `/subjects/course/${courseId}`
            );

            setSubjects(response.data);

            return response.data;

        } catch (err) {

            setSubjects([]);

            setError(
                getErrorMessage(err, "Unable to load subjects.")
            );

            return [];

        }

    };


    // =====================================
    // INITIAL DATA LOAD
    // =====================================

    useEffect(() => {

        fetchStudents();

        fetchCourses();

    }, []);


    // =====================================
    // FORM INPUT HANDLING
    // =====================================

    const handleChange = (e) => {

        const { name, value } = e.target;

        if (name === "payment_plan") {

            if (value === "Full Payment") {

                const selectedCourseData = courses.find(
                    course =>
                        Number(course.id) === Number(formData.course_id)
                );

                setFormData(prev => ({
                    ...prev,
                    payment_plan: value,
                    admission_amount: selectedCourseData?.total_fees ?? ""
                }));

            } else {

                setFormData(prev => ({
                    ...prev,
                    payment_plan: value,
                    admission_amount: ""
                }));

            }

            return;

        }

        setFormData(prev => ({
            ...prev,
            [name]: value,

            ...(name === "payment_mode" && value === "Cash"
                ? { transaction_reference: "" }
                : {})
        }));

    };


    // =====================================
    // PROFILE IMAGE SELECTION
    // =====================================

    const handleProfileImageChange = (e) => {

        const file = e.target.files?.[0];

        if (!file) return;

        const allowedTypes = [
            "image/jpeg",
            "image/png",
            "image/webp"
        ];

        if (!allowedTypes.includes(file.type)) {

            setError("Only JPG, PNG and WEBP images are allowed.");

            e.target.value = "";

            return;

        }

        if (file.size > 5 * 1024 * 1024) {

            setError("Image size must not exceed 5 MB.");

            e.target.value = "";

            return;

        }

        setError("");

        setProfileFile(file);

        setProfilePreview(URL.createObjectURL(file));

    };


    // =====================================
    // COURSE CHANGE
    // =====================================

    const handleCourseChange = async (e) => {

        const courseId = e.target.value;

        setError("");

        const selectedCourseData = courses.find(
            course => Number(course.id) === Number(courseId)
        );

        setFormData(prev => ({
            ...prev,

            course_id: courseId,

            subject_ids: [],

            admission_amount:
                prev.payment_plan === "Full Payment"
                    ? selectedCourseData?.total_fees ?? ""
                    : prev.admission_amount
        }));

        await fetchSubjects(courseId);

    };


    // =====================================
    // SUBJECT SELECTION
    // =====================================

    const handleSubjectChange = (subjectId) => {

        setFormData(prev => {

            const selected = prev.subject_ids;

            const updated = selected.includes(subjectId)
                ? selected.filter(id => id !== subjectId)
                : [...selected, subjectId];

            return {
                ...prev,
                subject_ids: updated
            };

        });

    };


    // =====================================
    // OPEN ADD FORM
    // =====================================

    const openAddForm = () => {

        setEditingStudent(null);

        setFormData(initialForm);

        setSubjects([]);

        setProfileFile(null);

        setProfilePreview("");

        setError("");

        setSuccess("");

        setShowForm(true);

    };


    // =====================================
    // OPEN EDIT FORM
    // =====================================

    const openEditForm = async (student) => {

        setEditingStudent(student);

        setError("");

        setSuccess("");

        setProfileFile(null);

        setProfilePreview(
            getImageUrl(student.profile_image)
        );

        setFormData({

            name: student.name || "",

            father_name: student.father_name || "",

            mother_name: student.mother_name || "",

            age: student.age || "",

            email: student.email || "",

            phone: student.phone || "",

            address: student.address || "",

            course_id: String(student.course_id),

            subject_ids: (student.subject_ids || []).map(Number),

            admission_amount: student.admission_amount || "",

            payment_mode: "",

            transaction_reference: "",

            payment_plan: ""

        });

        setShowForm(true);

        await fetchSubjects(student.course_id);

    };


    // =====================================
    // CLOSE FORM
    // =====================================

    const closeForm = () => {

        setShowForm(false);

        setEditingStudent(null);

        setProfileFile(null);

        setProfilePreview("");

        setError("");

    };


    // =====================================
    // UPLOAD PROFILE IMAGE
    // =====================================

    const uploadProfileImage = async (studentId) => {

        if (!profileFile) return;

        const imageFormData = new FormData();

        imageFormData.append("file", profileFile);

        await API.post(
            `/students/${studentId}/profile-image`,
            imageFormData
        );

    };


    // =====================================
    // SAVE STUDENT
    // =====================================

    const handleSubmit = async (e) => {

        e.preventDefault();

        setError("");

        setSuccess("");

        const studentAge = Number(formData.age);

        if (
            !Number.isInteger(studentAge) ||
            studentAge < 17 ||
            studentAge > 59
        ) {

            setError("Student age must be between 17 and 59 years.");

            return;

        }

        if (!formData.course_id) {

            setError("Please select a course.");

            return;

        }

        if (!editingStudent) {

            const admissionAmount = Number(formData.admission_amount);

            if (
                formData.admission_amount === "" ||
                !Number.isFinite(admissionAmount) ||
                admissionAmount <= 0
            ) {

                setError(
                    "Admission amount is mandatory and must be greater than ₹0."
                );

                return;

            }

            if (!formData.payment_plan) {

                setError("Please select a payment plan.");

                return;

            }

            if (!formData.payment_mode) {

                setError("Please select a payment mode.");

                return;

            }

            if (
                formData.payment_mode !== "Cash" &&
                !formData.transaction_reference.trim()
            ) {

                setError(
                    "Transaction reference is required for non-cash payments."
                );

                return;

            }

        }

        setSaving(true);

        try {

            const payload = {

                name: formData.name.trim(),

                father_name: formData.father_name.trim(),

                mother_name: formData.mother_name.trim(),

                age: studentAge,

                email: formData.email.trim(),

                phone: formData.phone.trim(),

                address: formData.address.trim(),

                course_id: Number(formData.course_id),

                subject_ids: formData.subject_ids

            };

            let studentId;

            if (editingStudent) {

                await API.put(
                    `/students/${editingStudent.id}`,
                    payload
                );

                studentId = editingStudent.id;

            } else {

                payload.admission_amount = Number(
                    formData.admission_amount
                );

                payload.payment_mode = formData.payment_mode;

                payload.transaction_reference =
                    formData.transaction_reference.trim() || null;

                payload.payment_plan = formData.payment_plan;

                const response = await API.post(
                    "/students/",
                    payload
                );

                studentId = response.data.id;

            }

            if (profileFile) {

                await uploadProfileImage(studentId);

            }

            setSuccess(
                editingStudent
                    ? "Student updated successfully."
                    : "Student added successfully."
            );

            closeForm();

            await fetchStudents();

            await onStudentsChange?.();

        } catch (err) {

            setError(
                getErrorMessage(err, "Unable to save student.")
            );

        } finally {

            setSaving(false);

        }

    };


    // =====================================
    // VIEW STUDENT DETAILS + SUBJECTS
    // =====================================

    const openStudentDetails = async (student) => {

        setSelectedStudent(null);

        setDetailSubjects([]);

        setDetailsLoading(true);

        setError("");

        try {

            const response = await API.get(
                `/students/${student.id}`
            );

            const studentData = response.data;

            setSelectedStudent(studentData);

            const subjectResponse = await API.get(
                `/subjects/course/${studentData.course_id}`
            );

            const selectedIds = (
                studentData.subject_ids || []
            ).map(Number);

            const assignedSubjects = subjectResponse.data.filter(
                subject => selectedIds.includes(Number(subject.id))
            );

            setDetailSubjects(assignedSubjects);

        } catch (err) {

            setError(
                getErrorMessage(
                    err,
                    "Unable to load student details."
                )
            );

        } finally {

            setDetailsLoading(false);

        }

    };


    // =====================================
    // OPEN DELETE CONFIRMATION
    // =====================================

    const openDeleteConfirmation = (student) => {

        setStudentToDelete(student);

        setError("");

        setSuccess("");

    };


    // =====================================
    // CLOSE DELETE CONFIRMATION
    // =====================================

    const closeDeleteConfirmation = () => {

        if (deleting) return;

        setStudentToDelete(null);

    };


    // =====================================
    // CONFIRM STUDENT ARCHIVE
    // =====================================

    const handleDelete = async () => {

        if (!studentToDelete || deleting) return;

        try {

            setDeleting(true);

            setError("");

            setSuccess("");

            await API.delete(
                `/students/${studentToDelete.id}`
            );

            setSuccess(
                `${studentToDelete.name} archived successfully.`
            );

            if (selectedStudent?.id === studentToDelete.id) {

                setSelectedStudent(null);

            }

            setStudentToDelete(null);

            await fetchStudents();

            await onStudentsChange?.();

        } catch (err) {

            setError(
                getErrorMessage(
                    err,
                    "Unable to archive student."
                )
            );

        } finally {

            setDeleting(false);

        }

    };


    // =====================================
    // GET COURSE NAME
    // =====================================

    const getCourseName = (courseId) => {

        const course = courses.find(
            course => Number(course.id) === Number(courseId)
        );

        return course?.name || "Unknown Course";

    };


    // =====================================
    // FILTER STUDENTS
    // =====================================

    const filteredStudents = students

        .filter(student => {

            const matchesCourse =
                selectedCourse === "all" ||
                Number(student.course_id) === Number(selectedCourse);

            const searchValue = search.trim().toLowerCase();

            const matchesSearch =
                student.name?.toLowerCase().includes(searchValue) ||
                student.email?.toLowerCase().includes(searchValue) ||
                student.phone?.toLowerCase().includes(searchValue) ||
                student.father_name?.toLowerCase().includes(searchValue);

            return matchesCourse && matchesSearch;

        })

        .sort((a, b) => {

            if (sortOrder === "oldest") {

                return new Date(a.created_at || 0) -
                    new Date(b.created_at || 0);

            }

            if (sortOrder === "az") {

                return (a.name || "").localeCompare(
                    b.name || "",
                    undefined,
                    { sensitivity: "base" }
                );

            }

            if (sortOrder === "za") {

                return (b.name || "").localeCompare(
                    a.name || "",
                    undefined,
                    { sensitivity: "base" }
                );

            }

            const dateDifference =
                new Date(b.created_at || 0) -
                new Date(a.created_at || 0);

            return dateDifference || Number(b.id) - Number(a.id);

        });


    // =====================================
    // PAGINATION CALCULATIONS
    // =====================================

    const totalStudents = filteredStudents.length;

    const totalPages = Math.max(
        1,
        Math.ceil(totalStudents / STUDENTS_PER_PAGE)
    );

    const startIndex = (currentPage - 1) * STUDENTS_PER_PAGE;

    const endIndex = Math.min(
        startIndex + STUDENTS_PER_PAGE,
        totalStudents
    );

    const paginatedStudents = filteredStudents.slice(
        startIndex,
        endIndex
    );

    const goToPreviousPage = () => {
        setCurrentPage(prev => Math.max(1, prev - 1));
    };

    const goToNextPage = () => {
        setCurrentPage(prev => Math.min(totalPages, prev + 1));
    };

    // =====================================
    // RESET PAGE WHEN FILTERS CHANGE
    // =====================================

    useEffect(() => {

        setCurrentPage(1);

    }, [search, selectedCourse, sortOrder]);


    // =====================================
    // KEEP PAGE VALID AFTER DELETION
    // =====================================

    useEffect(() => {

        if (totalPages === 0 && currentPage !== 1) {

            setCurrentPage(1);

        } else if (totalPages > 0 && currentPage > totalPages) {

            setCurrentPage(totalPages);

        }

    }, [currentPage, totalPages]);


    const selectedCourseName = selectedCourse === "all"
        ? "All Courses"
        : getCourseName(selectedCourse);


    // =====================================
    // JSX
    // =====================================

    return (

        <div className="students-page">

            {/* PAGE HEADER */}

            <div className="students-header">

                <div>
                    <h2>Student Management</h2>
                    <p>Manage student records and admissions.</p>
                </div>

                <button
                    className="students-add-btn"
                    onClick={openAddForm}
                >
                    <Plus size={18} />
                    Add Student
                </button>

            </div>


            {/* PAGE MESSAGES */}

            {error && !showForm && !studentToDelete && (

                <div className="students-alert error">

                    <span>{error}</span>

                    <button
                        onClick={() => setError("")}
                        aria-label="Dismiss error"
                    >
                        <X size={16} />
                    </button>

                </div>

            )}


            {success && (

                <div className="students-alert success">

                    <span>{success}</span>

                    <button
                        onClick={() => setSuccess("")}
                        aria-label="Dismiss success"
                    >
                        <X size={16} />
                    </button>

                </div>

            )}


            {/* STUDENT STATISTICS */}

            <div className="students-summary">

                <div className="students-summary-icon">
                    <Users size={25} />
                </div>

                <div>
                    <h3>{students.length}</h3>
                    <p>Total Students</p>
                </div>

            </div>


            {/* SEARCH AND FILTER */}

            <div className="students-toolbar">

                <div className="students-search">

                    <Search size={18} />

                    <input
                        type="text"
                        placeholder="Search by name, email, phone..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />

                </div>


                <div className="students-course-filter">

                    <select
                        value={selectedCourse}
                        onChange={(e) => setSelectedCourse(e.target.value)}
                        aria-label="Filter students by course"
                    >

                        <option value="all">All Courses</option>

                        {courses.map(course => (

                            <option
                                key={course.id}
                                value={course.id}
                            >
                                {course.name}
                            </option>

                        ))}

                    </select>

                </div>


                <div className="students-sort-filter">

                    <select
                        value={sortOrder}
                        onChange={(e) => setSortOrder(e.target.value)}
                        aria-label="Sort students"
                    >

                        <option value="newest">Newest to Oldest</option>
                        <option value="oldest">Oldest to Newest</option>
                        <option value="az">A-Z</option>
                        <option value="za">Z-A</option>

                    </select>

                </div>


                <button
                    className="students-refresh-btn"
                    onClick={fetchStudents}
                    title="Refresh students"
                    type="button"
                >
                    <RefreshCw size={17} />
                </button>

            </div>


            {/* FILTER RESULT */}

            <div className="students-filter-info">

                <span>
                    Showing{" "}
                    <strong>
                        {totalStudents === 0 ? 0 : startIndex + 1}
                    </strong>
                    {" "}to{" "}
                    <strong>{endIndex}</strong>
                    {" "}of{" "}
                    <strong>{totalStudents}</strong>
                    {" "}students in{" "}
                    <strong>{selectedCourseName}</strong>
                </span>

                {selectedCourse !== "all" && (

                    <button
                        type="button"
                        onClick={() => setSelectedCourse("all")}
                    >
                        Clear Filter
                    </button>

                )}

            </div>


            {/* STUDENTS TABLE */}

            <div className="students-table-container">

                <table className="students-table">

                    <thead>

                        <tr>
                            <th>ID</th>
                            <th>Student Name</th>
                            <th>Father Name</th>
                            <th>Email</th>
                            <th>Phone</th>
                            <th>Course</th>
                            <th>Actions</th>
                        </tr>

                    </thead>


                    <tbody>

                        {loading ? (

                            <tr>
                                <td colSpan="7" className="students-empty">
                                    Loading students...
                                </td>
                            </tr>

                        ) : filteredStudents.length === 0 ? (

                            <tr>
                                <td colSpan="7" className="students-empty">
                                    No students found.
                                </td>
                            </tr>

                        ) : (

                            paginatedStudents.map(student => (

                                <tr key={student.id}>

                                    <td>#{student.id}</td>

                                    <td>

                                        <button
                                            type="button"
                                            className="student-name-cell student-name-clickable"
                                            onClick={() => openStudentDetails(student)}
                                            title="View student details"
                                        >

                                            {student.profile_image ? (

                                                <img
                                                    src={getImageUrl(student.profile_image)}
                                                    alt={student.name}
                                                />

                                            ) : (

                                                <div className="student-avatar">
                                                    {student.name?.charAt(0).toUpperCase()}
                                                </div>

                                            )}

                                            <span>{student.name}</span>

                                        </button>

                                    </td>

                                    <td>{student.father_name}</td>

                                    <td>{student.email}</td>

                                    <td>{student.phone}</td>

                                    <td>{getCourseName(student.course_id)}</td>

                                    <td>

                                        <div className="students-actions">

                                            <button
                                                className="student-edit-btn"
                                                onClick={() => openEditForm(student)}
                                                title="Edit student"
                                                type="button"
                                            >
                                                <Pencil size={16} />
                                            </button>

                                            <button
                                                className="student-delete-btn"
                                                onClick={() => openDeleteConfirmation(student)}
                                                title="Archive student"
                                                type="button"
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


            {/* STUDENT PAGINATION */}

            {!loading && totalStudents > 0 && (

                <div className="students-pagination">

                    <div className="students-pagination-info">
                        Showing <strong>{startIndex + 1}</strong> to{" "}
                        <strong>{endIndex}</strong> of{" "}
                        <strong>{totalStudents}</strong> students
                    </div>

                    <div className="students-pagination-controls">

                        <button
                            type="button"
                            className="students-page-btn"
                            disabled={currentPage <= 1}
                            onClick={goToPreviousPage}
                            aria-label="Previous page"
                        >
                            ‹
                        </button>

                        <span className="students-page-status">
                            Page <strong>{currentPage}</strong> of{" "}
                            <strong>{totalPages}</strong>
                        </span>

                        <button
                            type="button"
                            className="students-page-btn"
                            disabled={currentPage >= totalPages}
                            onClick={goToNextPage}
                            aria-label="Next page"
                        >
                            ›
                        </button>

                    </div>

                </div>

            )}


            {/* ADD / EDIT STUDENT MODAL */}

            {showForm && (

                <div className="students-modal-overlay">

                    <div className="students-modal">

                        <div className="students-modal-header">

                            <div>

                                <h2>
                                    {editingStudent ? "Edit Student" : "Add New Student"}
                                </h2>

                                <p>Enter the student information below.</p>

                            </div>

                            <button
                                type="button"
                                className="students-modal-close"
                                onClick={closeForm}
                                aria-label="Close student form"
                            >
                                <X size={21} />
                            </button>

                        </div>


                        <form onSubmit={handleSubmit}>

                            {error && (

                                <div className="students-alert error students-form-error">

                                    <span>{error}</span>

                                    <button
                                        type="button"
                                        onClick={() => setError("")}
                                        aria-label="Close error"
                                    >
                                        <X size={16} />
                                    </button>

                                </div>

                            )}


                            {/* PROFILE IMAGE */}

                            <div className="student-profile-upload">

                                <div className="student-profile-preview">

                                    {profilePreview ? (

                                        <img
                                            src={profilePreview}
                                            alt="Student preview"
                                        />

                                    ) : (

                                        <UserRound size={45} />

                                    )}

                                </div>


                                <div className="student-profile-upload-info">

                                    <label
                                        htmlFor="student-profile-image"
                                        className="student-profile-upload-btn"
                                    >
                                        <Camera size={17} />
                                        {profileFile ? "Change Picture" : "Upload Picture"}
                                    </label>

                                    <input
                                        id="student-profile-image"
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={handleProfileImageChange}
                                        hidden
                                    />

                                    <p>JPG, PNG or WEBP. Maximum 5 MB.</p>

                                </div>

                            </div>


                            <div className="students-form-grid">

                                <div className="students-form-group">

                                    <label>Student Name *</label>

                                    <input
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        minLength="2"
                                        maxLength="100"
                                        required
                                    />

                                </div>


                                <div className="students-form-group">

                                    <label>Father Name *</label>

                                    <input
                                        type="text"
                                        name="father_name"
                                        value={formData.father_name}
                                        onChange={handleChange}
                                        minLength="2"
                                        maxLength="100"
                                        required
                                    />

                                </div>


                                <div className="students-form-group">

                                    <label>Mother Name *</label>

                                    <input
                                        type="text"
                                        name="mother_name"
                                        value={formData.mother_name}
                                        onChange={handleChange}
                                        minLength="2"
                                        maxLength="100"
                                        required
                                    />

                                </div>


                                <div className="students-form-group">

                                    <label>Age (17–59) *</label>

                                    <input
                                        type="number"
                                        name="age"
                                        value={formData.age}
                                        onChange={handleChange}
                                        min="17"
                                        max="59"
                                        step="1"
                                        required
                                    />

                                </div>


                                <div className="students-form-group">

                                    <label>Email *</label>

                                    <input
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        required
                                    />

                                </div>


                                <div className="students-form-group">

                                    <label>Phone *</label>

                                    <input
                                        type="tel"
                                        name="phone"
                                        value={formData.phone}
                                        onChange={handleChange}
                                        minLength="10"
                                        maxLength="20"
                                        required
                                    />

                                </div>


                                <div className="students-form-group full-width">

                                    <label>Address *</label>

                                    <textarea
                                        name="address"
                                        value={formData.address}
                                        onChange={handleChange}
                                        minLength="2"
                                        maxLength="255"
                                        rows="2"
                                        required
                                    />

                                </div>


                                <div className="students-form-group full-width">

                                    <label>Course *</label>

                                    <select
                                        name="course_id"
                                        value={formData.course_id}
                                        onChange={handleCourseChange}
                                        required
                                    >

                                        <option value="">Select Course</option>

                                        {courses.map(course => (

                                            <option
                                                key={course.id}
                                                value={course.id}
                                            >
                                                {course.name} — {course.available_seats} seats available
                                            </option>

                                        ))}

                                    </select>

                                </div>


                                {/* SUBJECTS */}

                                {formData.course_id && (

                                    <div className="students-form-group full-width">

                                        <label>Select Subjects</label>

                                        <div className="students-subjects">

                                            {subjects.length === 0 ? (

                                                <p>
                                                    No active subjects available for this course.
                                                </p>

                                            ) : (

                                                subjects.map(subject => (

                                                    <label
                                                        key={subject.id}
                                                        className="student-subject-option"
                                                    >

                                                        <input
                                                            type="checkbox"
                                                            checked={formData.subject_ids.includes(Number(subject.id))}
                                                            onChange={() => handleSubjectChange(Number(subject.id))}
                                                        />

                                                        <span>{subject.name}</span>

                                                    </label>

                                                ))

                                            )}

                                        </div>

                                    </div>

                                )}


                                {/* ADMISSION PAYMENT */}

                                {!editingStudent && (

                                    <>

                                        <div className="students-form-group">

                                            <label>Payment Plan *</label>

                                            <select
                                                name="payment_plan"
                                                value={formData.payment_plan}
                                                onChange={handleChange}
                                                required
                                            >

                                                <option value="">Select Payment Plan</option>
                                                <option value="Full Payment">Full Payment</option>
                                                <option value="Installments">Pay in Installments</option>

                                            </select>

                                        </div>


                                        <div className="students-form-group">

                                            <label>Admission Amount (₹) *</label>

                                            <input
                                                type="number"
                                                name="admission_amount"
                                                value={formData.admission_amount}
                                                onChange={handleChange}
                                                min="0.01"
                                                step="0.01"
                                                required
                                                readOnly={formData.payment_plan === "Full Payment"}
                                            />

                                            {formData.payment_plan === "Full Payment" && (
                                                <small>
                                                    Full course fees are automatically filled.
                                                </small>
                                            )}

                                            {formData.payment_plan === "Installments" && (
                                                <small>
                                                    Enter the amount paid at admission.
                                                </small>
                                            )}

                                        </div>


                                        <div className="students-form-group">

                                            <label>Payment Mode *</label>

                                            <select
                                                name="payment_mode"
                                                value={formData.payment_mode}
                                                onChange={handleChange}
                                                required
                                            >

                                                <option value="">Select Payment Mode</option>
                                                <option value="Cash">Cash</option>
                                                <option value="UPI">UPI</option>
                                                <option value="Bank Transfer">Bank Transfer</option>
                                                <option value="Card">Card</option>
                                                <option value="Cheque">Cheque</option>

                                            </select>

                                        </div>


                                        <div className="students-form-group">

                                            <label>
                                                Transaction Reference
                                                {formData.payment_mode !== "Cash" && " *"}
                                                {formData.payment_mode === "Cash" && " (Optional)"}
                                            </label>

                                            <input
                                                type="text"
                                                name="transaction_reference"
                                                value={formData.transaction_reference}
                                                onChange={handleChange}
                                                placeholder={
                                                    formData.payment_mode === "Cash"
                                                        ? "Optional for cash payment"
                                                        : "Enter transaction reference"
                                                }
                                                maxLength="150"
                                                required={formData.payment_mode !== "Cash"}
                                                disabled={!formData.payment_mode}
                                            />

                                            <small>
                                                {formData.payment_mode === "Cash"
                                                    ? "Reference is optional for cash payments."
                                                    : formData.payment_mode
                                                        ? "Transaction reference is mandatory for this payment mode."
                                                        : "Select a payment mode first."}
                                            </small>

                                        </div>

                                    </>

                                )}

                            </div>


                            <div className="students-form-buttons">

                                <button
                                    type="button"
                                    className="students-cancel-btn"
                                    onClick={closeForm}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="students-submit-btn"
                                    disabled={saving}
                                >

                                    {saving
                                        ? "Saving..."
                                        : editingStudent
                                            ? "Update Student"
                                            : "Add Student"
                                    }

                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}


            {/* STUDENT DETAILS MODAL */}

            {selectedStudent && (

                <div className="students-modal-overlay">

                    <div className="students-modal student-details-modal">

                        <div className="students-modal-header">

                            <div>
                                <h2>Student Profile</h2>
                                <p>Complete student information.</p>
                            </div>

                            <button
                                type="button"
                                className="students-modal-close"
                                onClick={() => setSelectedStudent(null)}
                                aria-label="Close student details"
                            >
                                <X size={21} />
                            </button>

                        </div>


                        <div className="student-details-content">

                            <div className="student-details-photo">

                                {selectedStudent.profile_image ? (

                                    <img
                                        src={getImageUrl(selectedStudent.profile_image)}
                                        alt={selectedStudent.name}
                                    />

                                ) : (

                                    <UserRound size={65} />

                                )}

                            </div>


                            <h2>{selectedStudent.name}</h2>

                            <p className="student-details-id">
                                Student ID: #{selectedStudent.id}
                            </p>


                            <div className="student-details-grid">

                                <div>
                                    <span>Father Name</span>
                                    <strong>{selectedStudent.father_name}</strong>
                                </div>

                                <div>
                                    <span>Mother Name</span>
                                    <strong>{selectedStudent.mother_name}</strong>
                                </div>

                                <div>
                                    <span>Age</span>
                                    <strong>{selectedStudent.age}</strong>
                                </div>

                                <div>
                                    <span>Email</span>
                                    <strong>{selectedStudent.email}</strong>
                                </div>

                                <div>
                                    <span>Phone</span>
                                    <strong>{selectedStudent.phone}</strong>
                                </div>

                                <div>
                                    <span>Course</span>
                                    <strong>
                                        {getCourseName(selectedStudent.course_id)}
                                    </strong>
                                </div>

                                <div>
                                    <span>Admission Amount</span>

                                    <strong>
                                        ₹{Number(
                                            selectedStudent.admission_amount || 0
                                        ).toLocaleString("en-IN")}
                                    </strong>

                                </div>

                                <div className="full-width">
                                    <span>Address</span>
                                    <strong>{selectedStudent.address}</strong>
                                </div>

                            </div>


                            {/* ASSIGNED SUBJECTS */}

                            <div className="student-details-subjects">

                                <h3>Enrolled Subjects</h3>

                                {detailsLoading ? (

                                    <p className="student-subjects-message">
                                        Loading subjects...
                                    </p>

                                ) : detailSubjects.length > 0 ? (

                                    <div className="student-details-subject-list">

                                        {detailSubjects.map(subject => (

                                            <span
                                                key={subject.id}
                                                className="student-details-subject-tag"
                                            >
                                                {subject.name}
                                            </span>

                                        ))}

                                    </div>

                                ) : (

                                    <p className="student-subjects-message">
                                        No subjects assigned to this student.
                                    </p>

                                )}

                            </div>


                            <div className="student-details-actions">

                                <button
                                    className="students-cancel-btn"
                                    onClick={() => setSelectedStudent(null)}
                                    type="button"
                                >
                                    Close
                                </button>

                                <button
                                    className="students-submit-btn"
                                    onClick={() => {

                                        const student = selectedStudent;

                                        setSelectedStudent(null);

                                        openEditForm(student);

                                    }}
                                    type="button"
                                >
                                    <Pencil size={16} />
                                    Edit Student
                                </button>

                            </div>

                        </div>

                    </div>

                </div>

            )}


            {/* CUSTOM DELETE CONFIRMATION MODAL */}

            {studentToDelete && (

                <div
                    className="students-modal-overlay delete-confirmation-overlay"
                    onClick={closeDeleteConfirmation}
                >

                    <div
                        className="delete-confirmation-modal"
                        role="dialog"
                        aria-modal="true"
                        aria-labelledby="delete-student-title"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="delete-confirmation-icon">
                            <AlertTriangle size={28} />
                        </div>

                        <h2 id="delete-student-title">
                            Archive Student?
                        </h2>

                        <p>
                            Are you sure you want to archive{" "}
                            <strong>{studentToDelete.name}</strong>?

                            <br />

                            This student will no longer appear in the active
                            student list.
                        </p>

                        <div className="delete-confirmation-actions">

                            <button
                                type="button"
                                className="delete-cancel-btn"
                                onClick={closeDeleteConfirmation}
                                disabled={deleting}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="delete-confirm-btn"
                                onClick={handleDelete}
                                disabled={deleting}
                            >
                                <Trash2 size={16} />

                                {deleting ? "Archiving..." : "Confirm Delete"}
                            </button>

                        </div>

                    </div>

                </div>

            )}

        </div>

    );

}

export default Students;
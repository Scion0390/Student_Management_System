import { useEffect, useState } from "react";

import {
    Plus,
    Search,
    Edit,
    Trash2,
    Users,
    X,
    RefreshCw,
    GraduationCap,
    UserRound,
    Camera
} from "lucide-react";

import API from "../../services/api";
import "./Teachers.css";

function Teachers({ onTeachersChange }) {

    const initialForm = {
        name: "",
        age: "",
        email: "",
        password: "",
        employee_id: "",
        phone: "",
        qualification: "",
        subject_ids: [],
        is_active: true
    };

    const [teachers, setTeachers] = useState([]);
    const [subjects, setSubjects] = useState([]);

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [search, setSearch] = useState("");
    const [subjectFilter, setSubjectFilter] = useState("");

    const [showForm, setShowForm] = useState(false);
    const [editingTeacher, setEditingTeacher] = useState(null);
    const [selectedTeacher, setSelectedTeacher] = useState(null);

    const [saving, setSaving] = useState(false);
    const [formData, setFormData] = useState(initialForm);

    const [profileFile, setProfileFile] = useState(null);
    const [profilePreview, setProfilePreview] = useState("");

    const [teacherToDeactivate, setTeacherToDeactivate] = useState(null);
    const [deactivating, setDeactivating] = useState(false);


    // IMAGE URL
    const getImageUrl = (imagePath) => {

        if (!imagePath) return "";

        const path = String(imagePath).trim().replace(/\\/g, "/");

        // Already a complete URL
        if (
            path.startsWith("http://") ||
            path.startsWith("https://")
        ) {
            return path;
        }

        // Backend API base URL
        const baseURL = (API.defaults.baseURL || "")
            .replace(/\/+$/, "");

        // Remove extra leading slashes
        const cleanPath = path.replace(/^\/+/, "");

        if (!cleanPath) return "";

        return `${baseURL}/${cleanPath}`;
    };


    // FORMAT API ERRORS
    const getApiErrorMessage = (err) => {

        const detail = err.response?.data?.detail;

        if (Array.isArray(detail)) {

            const ageError = detail.find(
                (item) => item.loc?.includes("age")
            );

            if (ageError) {
                return "Teacher age must be between 22 and 66 years.";
            }

            return detail
                .map((item) => item.msg)
                .join(", ");
        }

        if (typeof detail === "string") {
            return detail;
        }

        return "Unable to save teacher. Please try again.";
    };


    // FETCH TEACHERS AND SUBJECTS
    const fetchData = async () => {

        try {

            setLoading(true);
            setError("");

            const [teacherResponse, subjectResponse] = await Promise.all([
                API.get("/teachers/"),
                API.get("/teachers/subjects/available")
            ]);

            const teacherData = Array.isArray(teacherResponse.data)
                ? teacherResponse.data
                : teacherResponse.data?.data || [];

            const subjectData = Array.isArray(subjectResponse.data)
                ? subjectResponse.data
                : subjectResponse.data?.data || [];

            setTeachers(teacherData);
            setSubjects(subjectData);

            if (onTeachersChange) {
                onTeachersChange();
            }

        } catch (err) {

            console.error("Fetch Teachers Error:", err);

            setError(
                getApiErrorMessage(err) || "Unable to load teachers."
            );

        } finally {

            setLoading(false);
        }
    };


    useEffect(() => {
        fetchData();
    }, []);


    // INPUT CHANGE
    const handleChange = (e) => {

        const { name, value } = e.target;

        setFormData((prev) => ({
            ...prev,
            [name]: value
        }));

        if (name === "age") {
            setError("");
        }
    };


    // PROFILE IMAGE SELECTION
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

        if (profilePreview.startsWith("blob:")) {
            URL.revokeObjectURL(profilePreview);
        }

        setProfileFile(file);
        setProfilePreview(URL.createObjectURL(file));
    };


    // UPLOAD PROFILE IMAGE
    const uploadProfileImage = async (teacherId) => {

        if (!profileFile) return;

        const imageFormData = new FormData();

        imageFormData.append("file", profileFile);

        await API.post(
            `/teachers/${teacherId}/profile-image`,
            imageFormData
        );
    };


    // CLEAR IMAGE SELECTION
    const clearProfileImage = () => {

        if (profilePreview.startsWith("blob:")) {
            URL.revokeObjectURL(profilePreview);
        }

        setProfileFile(null);
        setProfilePreview("");
    };


    // SUBJECT SELECTION
    const handleSubjectChange = (subjectId) => {

        setFormData((prev) => {

            const selected = prev.subject_ids.includes(subjectId);

            return {
                ...prev,
                subject_ids: selected
                    ? prev.subject_ids.filter((id) => id !== subjectId)
                    : [...prev.subject_ids, subjectId]
            };
        });
    };


    // GET SUBJECT NAME
    const getSubjectName = (subjectId) => {

        const subject = subjects.find(
            (item) => Number(item.id) === Number(subjectId)
        );

        return subject?.name || "Unknown Subject";
    };


    // OPEN ADD FORM
    const openAddForm = () => {

        clearProfileImage();

        setEditingTeacher(null);
        setFormData({ ...initialForm });

        setError("");
        setSuccess("");
        setShowForm(true);
    };


    // OPEN EDIT FORM
    const openEditForm = (teacher) => {

        clearProfileImage();

        setEditingTeacher(teacher);

        setFormData({
            name: teacher.name || "",
            age: teacher.age ?? "",
            email: teacher.email || "",
            password: "",
            employee_id: teacher.employee_id || "",
            phone: teacher.phone || "",
            qualification: teacher.qualification || "",
            subject_ids: teacher.subject_ids || [],
            is_active: teacher.is_active ?? true
        });

        setError("");
        setSuccess("");
        setSelectedTeacher(null);
        setShowForm(true);
    };


    // CLOSE FORM
    const closeForm = () => {

        if (saving) return;

        clearProfileImage();

        setShowForm(false);
        setEditingTeacher(null);
        setFormData({ ...initialForm });
        setError("");
    };


    // SAVE TEACHER
    const handleSubmit = async (e) => {

        e.preventDefault();

        setError("");
        setSuccess("");

        const age = Number(formData.age);

        // VALIDATE AGE
        if (
            formData.age === "" ||
            !Number.isInteger(age) ||
            age < 22 ||
            age > 66
        ) {

            setError(
                "Teacher age must be between 22 and 66 years."
            );

            return;
        }

        // VALIDATE SUBJECTS
        if (formData.subject_ids.length === 0) {

            setError("Please assign at least one subject.");
            return;
        }

        const payload = editingTeacher
            ? {
                age: age,
                employee_id: formData.employee_id.trim(),
                phone: formData.phone.trim(),
                qualification: formData.qualification.trim(),
                subject_ids: formData.subject_ids,
                is_active: formData.is_active
            }
            : {
                name: formData.name.trim(),
                age: age,
                email: formData.email.trim(),
                password: formData.password,
                employee_id: formData.employee_id.trim(),
                phone: formData.phone.trim(),
                qualification: formData.qualification.trim(),
                subject_ids: formData.subject_ids
            };

        try {

            setSaving(true);

            let teacherId;

            if (editingTeacher) {

                await API.put(
                    `/teachers/${editingTeacher.id}`,
                    payload
                );

                teacherId = editingTeacher.id;

            } else {

                const response = await API.post(
                    "/teachers/",
                    payload
                );

                teacherId = response.data.id;
            }

            // UPLOAD SELECTED PROFILE IMAGE
            if (profileFile) {
                await uploadProfileImage(teacherId);
            }

            setSuccess(
                editingTeacher
                    ? "Teacher updated successfully."
                    : "Teacher added successfully."
            );

            clearProfileImage();

            setShowForm(false);
            setEditingTeacher(null);
            setFormData({ ...initialForm });

            await fetchData();

        } catch (err) {

            console.error("Teacher Save Error:", err);

            await fetchData();

            setError(getApiErrorMessage(err));

        } finally {

            setSaving(false);
        }
    };


    // OPEN DEACTIVATION CONFIRMATION MODAL
    const handleDeactivate = (teacher) => {

        setError("");
        setSuccess("");

        setTeacherToDeactivate(teacher);
    };


    // CONFIRM TEACHER DEACTIVATION
    const confirmDeactivateTeacher = async () => {

        if (!teacherToDeactivate || deactivating) return;

        try {

            setDeactivating(true);

            setError("");
            setSuccess("");

            await API.delete(`/teachers/${teacherToDeactivate.id}`);

            setTeacherToDeactivate(null);

            setSuccess("Teacher deactivated successfully.");

            await fetchData();

        } catch (err) {

            console.error(err);

            setError(
                getApiErrorMessage(err) ||
                "Unable to deactivate teacher."
            );

        } finally {

            setDeactivating(false);
        }
    };


    // SEARCH AND SUBJECT FILTER
    const filteredTeachers = teachers.filter((teacher) => {

        const searchValue = search.toLowerCase();

        const teacherSubjects = (teacher.subject_ids || [])
            .map(getSubjectName)
            .join(" ")
            .toLowerCase();

        const matchesSearch =
            teacher.name?.toLowerCase().includes(searchValue) ||
            teacher.email?.toLowerCase().includes(searchValue) ||
            teacher.employee_id?.toLowerCase().includes(searchValue) ||
            teacher.phone?.toLowerCase().includes(searchValue) ||
            teacherSubjects.includes(searchValue);

        const matchesSubject =
            !subjectFilter ||
            (teacher.subject_ids || []).some(
                (id) => Number(id) === Number(subjectFilter)
            );

        return matchesSearch && matchesSubject;
    });


    return (

        <div className="teachers-page">

            {/* HEADER */}
            <div className="teachers-header">

                <div>
                    <h2>Teacher Management</h2>
                    <p>Manage teachers and assign subjects to them.</p>
                </div>

                <button
                    className="teachers-add-button"
                    onClick={openAddForm}
                >
                    <Plus size={18} />
                    Add Teacher
                </button>

            </div>


            {/* STATISTICS */}
            <div className="teachers-stats">

                <div className="teachers-stat-card">
                    <Users size={23} />

                    <div>
                        <h3>{teachers.length}</h3>
                        <p>Total Teachers</p>
                    </div>
                </div>

                <div className="teachers-stat-card">
                    <GraduationCap size={23} />

                    <div>
                        <h3>
                            {teachers.filter(
                                (teacher) => teacher.is_active
                            ).length}
                        </h3>

                        <p>Active Teachers</p>
                    </div>
                </div>

                <div className="teachers-stat-card">
                    <GraduationCap size={23} />

                    <div>
                        <h3>
                            {new Set(
                                teachers.flatMap(
                                    (teacher) => teacher.subject_ids || []
                                )
                            ).size}
                        </h3>

                        <p>Subjects Assigned</p>
                    </div>
                </div>

            </div>


            {/* MESSAGES */}
            {error && !showForm && (
                <div className="teachers-alert error">
                    {error}
                </div>
            )}

            {success && (
                <div className="teachers-alert success">
                    {success}
                </div>
            )}


            {/* TEACHER TABLE */}
            <div className="teachers-table-card">

                <div className="teachers-table-header">

                    <div>
                        <h3>All Teachers</h3>
                        <p>Manage your teaching staff.</p>
                    </div>

                    <div className="teachers-filters">

                        <div className="teachers-search">
                            <Search size={17} />

                            <input
                                type="text"
                                placeholder="Search teachers..."
                                value={search}
                                onChange={(e) => setSearch(e.target.value)}
                                autoComplete="off"
                            />
                        </div>

                        <select
                            className="teachers-subject-filter"
                            value={subjectFilter}
                            onChange={(e) => setSubjectFilter(e.target.value)}
                        >
                            <option value="">All Subjects</option>

                            {subjects.map((subject) => (
                                <option
                                    key={subject.id}
                                    value={subject.id}
                                >
                                    {subject.name}
                                </option>
                            ))}
                        </select>

                        <button
                            className="teachers-refresh-button"
                            onClick={fetchData}
                            title="Refresh"
                        >
                            <RefreshCw size={18} />
                        </button>

                    </div>

                </div>


                {loading ? (

                    <div className="teachers-loading">
                        Loading teachers...
                    </div>

                ) : filteredTeachers.length === 0 ? (

                    <div className="teachers-empty">
                        <Users size={40} />
                        <h3>No teachers found</h3>
                        <p>Try changing your search or subject filter.</p>
                    </div>

                ) : (

                    <div className="teachers-table-wrapper">

                        <table className="teachers-table">

                            <thead>
                                <tr>
                                    <th>#</th>
                                    <th>Profile</th>
                                    <th>Teacher Name</th>
                                    <th>Employee ID</th>
                                    <th>Email</th>
                                    <th>Phone</th>
                                    <th>Qualification</th>
                                    <th>Assigned Subjects</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>

                            <tbody>

                                {filteredTeachers.map((teacher, index) => (

                                    <tr key={teacher.id}>

                                        <td>{index + 1}</td>

                                        <td>
                                            <div className="teacher-table-avatar">

                                                {teacher.profile_image ? (

                                                    <img
                                                        src={getImageUrl(teacher.profile_image)}
                                                        alt={teacher.name}
                                                        onError={(e) => {
                                                            console.error(
                                                                "Teacher image failed to load:",
                                                                e.currentTarget.src
                                                            );
                                                            e.currentTarget.style.display = "none";
                                                        }}
                                                    />

                                                ) : (

                                                    <UserRound size={22} />

                                                )}

                                            </div>
                                        </td>

                                        <td>
                                            <button
                                                type="button"
                                                className="teachers-name-button"
                                                onClick={() =>
                                                    setSelectedTeacher(teacher)
                                                }
                                            >
                                                <strong>{teacher.name}</strong>
                                            </button>
                                        </td>

                                        <td>{teacher.employee_id}</td>
                                        <td>{teacher.email}</td>
                                        <td>{teacher.phone}</td>
                                        <td>{teacher.qualification}</td>

                                        <td>
                                            <div className="teachers-subject-list">

                                                {(teacher.subject_ids || []).map(
                                                    (id) => (
                                                        <span key={id}>
                                                            {getSubjectName(id)}
                                                        </span>
                                                    )
                                                )}

                                            </div>
                                        </td>

                                        <td>
                                            <span
                                                className={`teachers-status ${
                                                    teacher.is_active
                                                        ? "active"
                                                        : "inactive"
                                                }`}
                                            >
                                                {teacher.is_active
                                                    ? "Active"
                                                    : "Inactive"}
                                            </span>
                                        </td>

                                        <td>
                                            <div className="teachers-actions">

                                                <button
                                                    className="teachers-edit-button"
                                                    onClick={() =>
                                                        openEditForm(teacher)
                                                    }
                                                    title="Edit"
                                                >
                                                    <Edit size={16} />
                                                </button>

                                                {teacher.is_active && (

                                                    <button
                                                        className="teachers-delete-button"
                                                        onClick={() =>
                                                            handleDeactivate(teacher)
                                                        }
                                                        title="Deactivate"
                                                    >
                                                        <Trash2 size={16} />
                                                    </button>

                                                )}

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
                    className="teachers-modal-overlay"
                    onClick={closeForm}
                >

                    <div
                        className="teachers-modal"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="teachers-modal-header">

                            <div>
                                <h2>
                                    {editingTeacher
                                        ? "Edit Teacher"
                                        : "Add New Teacher"}
                                </h2>

                                <p>
                                    Enter teacher information and assign subjects.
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

                        <form onSubmit={handleSubmit} autoComplete="off">

                            {error && (
                                <div className="teachers-alert error">
                                    {error}
                                </div>
                            )}


                            {/* PROFILE IMAGE UPLOAD */}
                            <div className="teacher-profile-upload">

                                <div className="teacher-profile-preview">

                                    {profilePreview ? (

                                        <img
                                            src={profilePreview}
                                            alt="Selected profile"
                                        />

                                    ) : editingTeacher?.profile_image ? (

                                        <img
                                            src={getImageUrl(editingTeacher.profile_image)}
                                            alt={editingTeacher.name}
                                            onError={(e) => {
                                                console.error(
                                                    "Teacher image failed to load:",
                                                    e.currentTarget.src
                                                );
                                                e.currentTarget.style.display = "none";
                                            }}
                                        />

                                    ) : (

                                        <UserRound size={38} />

                                    )}

                                </div>

                                <div className="teacher-profile-upload-controls">

                                    <label
                                        htmlFor="teacher-profile-image"
                                        className="teacher-upload-button"
                                    >
                                        <Camera size={17} />
                                        {editingTeacher
                                            ? "Change Picture"
                                            : "Upload Picture"}
                                    </label>

                                    <input
                                        id="teacher-profile-image"
                                        type="file"
                                        accept="image/jpeg,image/png,image/webp"
                                        onChange={handleProfileImageChange}
                                        hidden
                                    />

                                    <small>
                                        JPG, PNG or WEBP. Maximum 5 MB.
                                    </small>

                                    {profileFile && (

                                        <button
                                            type="button"
                                            className="teacher-remove-image"
                                            onClick={clearProfileImage}
                                        >
                                            Remove selected picture
                                        </button>

                                    )}

                                </div>

                            </div>


                            <div className="teachers-modal-grid">

                                <div className="teachers-form-group">
                                    <label>Teacher Name *</label>

                                    <input
                                        type="text"
                                        name="name"
                                        value={formData.name}
                                        onChange={handleChange}
                                        required
                                        minLength={2}
                                        maxLength={100}
                                        disabled={!!editingTeacher}
                                        placeholder="Enter teacher name"
                                    />
                                </div>

                                <div className="teachers-form-group">
                                    <label>Age *</label>

                                    <input
                                        type="number"
                                        name="age"
                                        value={formData.age}
                                        onChange={handleChange}
                                        required
                                        min="22"
                                        max="66"
                                        step="1"
                                        placeholder="Enter age (22–66)"
                                    />

                                    <small>
                                        Teacher age must be between 22 and 66 years.
                                    </small>
                                </div>

                                <div className="teachers-form-group">
                                    <label>Email *</label>

                                    <input
                                        type="email"
                                        name="email"
                                        value={formData.email}
                                        onChange={handleChange}
                                        required
                                        disabled={!!editingTeacher}
                                        placeholder="Enter email address"
                                    />
                                </div>

                                {!editingTeacher && (

                                    <div className="teachers-form-group">
                                        <label>Password *</label>

                                        <input
                                            type="password"
                                            name="password"
                                            value={formData.password}
                                            onChange={handleChange}
                                            required
                                            minLength={8}
                                            placeholder="Minimum 8 characters"
                                            autoComplete="new-password"
                                        />
                                    </div>

                                )}

                                <div className="teachers-form-group">
                                    <label>Employee ID *</label>

                                    <input
                                        type="text"
                                        name="employee_id"
                                        value={formData.employee_id}
                                        onChange={handleChange}
                                        required
                                        minLength={2}
                                        maxLength={50}
                                        placeholder="Example: EMP001"
                                    />
                                </div>

                                <div className="teachers-form-group">
                                    <label>Phone *</label>

                                    <input
                                        type="tel"
                                        name="phone"
                                        value={formData.phone}
                                        onChange={handleChange}
                                        required
                                        minLength={10}
                                        maxLength={20}
                                        placeholder="Enter phone number"
                                    />
                                </div>

                                <div className="teachers-form-group full-width">
                                    <label>Qualification *</label>

                                    <input
                                        type="text"
                                        name="qualification"
                                        value={formData.qualification}
                                        onChange={handleChange}
                                        required
                                        minLength={2}
                                        maxLength={150}
                                        placeholder="Example: M.Sc. Mathematics"
                                    />
                                </div>


                                {/* ACTIVE STATUS */}
                                {editingTeacher && (

                                    <div className="teachers-form-group full-width">
                                        <label>Teacher Account Status</label>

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

                                        <small>
                                            Inactive teachers cannot log in.
                                        </small>
                                    </div>

                                )}


                                {/* SUBJECT SELECTION */}
                                <div className="teachers-form-group full-width">
                                    <label>Assigned Subjects *</label>

                                    <div className="teachers-subject-selection">

                                        {subjects.length === 0 ? (

                                            <p>No active subjects available.</p>

                                        ) : (

                                            subjects.map((subject) => (

                                                <label
                                                    key={subject.id}
                                                    className="teachers-subject-option"
                                                >

                                                    <input
                                                        type="checkbox"
                                                        checked={formData.subject_ids.includes(
                                                            subject.id
                                                        )}
                                                        onChange={() =>
                                                            handleSubjectChange(subject.id)
                                                        }
                                                    />

                                                    <span>
                                                        {subject.name}
                                                        {subject.code
                                                            ? ` (${subject.code})`
                                                            : ""}
                                                    </span>

                                                </label>

                                            ))

                                        )}

                                    </div>

                                    <small>
                                        Select at least one subject for this teacher.
                                    </small>
                                </div>

                            </div>


                            <div className="teachers-modal-actions">

                                <button
                                    type="button"
                                    className="teachers-cancel-button"
                                    onClick={closeForm}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>

                                <button
                                    type="submit"
                                    className="teachers-save-button"
                                    disabled={saving || subjects.length === 0}
                                >
                                    {saving
                                        ? "Saving..."
                                        : editingTeacher
                                            ? "Update Teacher"
                                            : "Save Teacher"}
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}


            {/* TEACHER DETAILS MODAL */}
            {selectedTeacher && (

                <div
                    className="teachers-modal-overlay"
                    onClick={() => setSelectedTeacher(null)}
                >

                    <div
                        className="teachers-modal teachers-details-modal"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="teachers-modal-header">

                            <div>
                                <h2>Teacher Details</h2>
                                <p>Complete teacher information.</p>
                            </div>

                            <button
                                type="button"
                                onClick={() => setSelectedTeacher(null)}
                                aria-label="Close details"
                            >
                                <X size={21} />
                            </button>

                        </div>


                        <div className="teachers-details-content">

                            <div className="teachers-details-avatar">

                                {selectedTeacher.profile_image ? (

                                    <img
                                        src={getImageUrl(selectedTeacher.profile_image)}
                                        alt={selectedTeacher.name}
                                        onError={(e) => {
                                            console.error(
                                                "Teacher image failed to load:",
                                                e.currentTarget.src
                                            );
                                            e.currentTarget.style.display = "none";
                                        }}
                                    />

                                ) : (

                                    <UserRound size={40} />

                                )}

                            </div>

                            <h3>{selectedTeacher.name}</h3>

                            <span
                                className={`teachers-status ${
                                    selectedTeacher.is_active
                                        ? "active"
                                        : "inactive"
                                }`}
                            >
                                {selectedTeacher.is_active
                                    ? "Active"
                                    : "Inactive"}
                            </span>


                            <div className="teachers-details-grid">

                                <div>
                                    <small>Employee ID</small>
                                    <strong>{selectedTeacher.employee_id}</strong>
                                </div>

                                <div>
                                    <small>Age</small>
                                    <strong>{selectedTeacher.age}</strong>
                                </div>

                                <div>
                                    <small>Email</small>
                                    <strong>{selectedTeacher.email}</strong>
                                </div>

                                <div>
                                    <small>Phone</small>
                                    <strong>{selectedTeacher.phone}</strong>
                                </div>

                                <div>
                                    <small>Qualification</small>
                                    <strong>{selectedTeacher.qualification}</strong>
                                </div>

                                <div className="full-width">
                                    <small>Assigned Subjects</small>

                                    <div className="teachers-subject-list">

                                        {(selectedTeacher.subject_ids || []).map(
                                            (id) => (
                                                <span key={id}>
                                                    {getSubjectName(id)}
                                                </span>
                                            )
                                        )}

                                    </div>
                                </div>

                            </div>


                            <div className="teachers-modal-actions">

                                <button
                                    className="teachers-cancel-button"
                                    onClick={() => setSelectedTeacher(null)}
                                >
                                    Close
                                </button>

                                <button
                                    className="teachers-save-button"
                                    onClick={() => openEditForm(selectedTeacher)}
                                >
                                    <Edit size={16} />
                                    Edit Teacher
                                </button>

                            </div>

                        </div>

                    </div>

                </div>

            )}


            {/* CUSTOM DEACTIVATE CONFIRMATION MODAL */}
            {teacherToDeactivate && (

                <div
                    className="teachers-modal-overlay"
                    onClick={() => {
                        if (!deactivating) {
                            setTeacherToDeactivate(null);
                        }
                    }}
                >

                    <div
                        className="teachers-delete-modal"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="teachers-delete-icon">
                            <Trash2 size={26} />
                        </div>

                        <h2>Deactivate Teacher?</h2>

                        <p>
                            Are you sure you want to deactivate{" "}
                            <strong>{teacherToDeactivate.name}</strong>?
                            This teacher will no longer be able to log in.
                        </p>

                        <div className="teachers-delete-actions">

                            <button
                                type="button"
                                className="teachers-cancel-button"
                                disabled={deactivating}
                                onClick={() => setTeacherToDeactivate(null)}
                            >
                                Cancel
                            </button>

                            <button
                                type="button"
                                className="teachers-confirm-delete-button"
                                disabled={deactivating}
                                onClick={confirmDeactivateTeacher}
                            >
                                {deactivating
                                    ? "Deactivating..."
                                    : "Deactivate Teacher"}
                            </button>

                        </div>

                    </div>

                </div>

            )}

        </div>
    );
}

export default Teachers;
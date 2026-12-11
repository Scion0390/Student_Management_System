
import { useEffect, useMemo, useState } from "react";

import {
    Plus,
    Search,
    Pencil,
    Trash2,
    FileDown,
    CalendarDays,
    X,
    Clock,
    BookOpen,
    GraduationCap,
    RefreshCw
} from "lucide-react";

import API from "../../services/api";
import "./Timetable.css";

const DAYS = [
    "Monday",
    "Tuesday",
    "Wednesday",
    "Thursday",
    "Friday"
];

const PERIODS = [
    { value: "09:00", label: "09:00 AM - 10:00 AM" },
    { value: "10:00", label: "10:00 AM - 11:00 AM" },
    { value: "11:00", label: "11:00 AM - 12:00 PM" },
    { value: "13:00", label: "01:00 PM - 02:00 PM" },
    { value: "14:00", label: "02:00 PM - 03:00 PM" }
];

const ROOMS = ["101", "102", "103"];

const EMPTY_FORM = {
    day_of_week: "Monday",
    start_time: "09:00",
    course_id: "",
    subject_id: "",
    teacher_id: "",
    room: "101"
};

function formatTime(time) {
    if (!time) return "-";

    const [hours, minutes] = String(time).split(":");

    const date = new Date();

    date.setHours(Number(hours), Number(minutes), 0, 0);

    return date.toLocaleTimeString("en-IN", {
        hour: "2-digit",
        minute: "2-digit",
        hour12: true
    });
}

function getPeriodLabel(startTime) {
    const period = PERIODS.find(
        (item) => item.value === String(startTime).slice(0, 5)
    );

    return period?.label || formatTime(startTime);
}

function Timetable() {

    const [timetable, setTimetable] = useState([]);
    const [courses, setCourses] = useState([]);
    const [subjects, setSubjects] = useState([]);
    const [teachers, setTeachers] = useState([]);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    // ADD / EDIT MODAL
    const [showModal, setShowModal] = useState(false);
    const [editingEntry, setEditingEntry] = useState(null);

    // DELETE CONFIRMATION MODAL
    const [entryToDelete, setEntryToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const [form, setForm] = useState(EMPTY_FORM);

    const [courseFilter, setCourseFilter] = useState("");
    const [dayFilter, setDayFilter] = useState("");
    const [search, setSearch] = useState("");
    const [sortBy, setSortBy] = useState("time");
    const [sortOrder, setSortOrder] = useState("asc");


    // ==========================================
    // FILTER TEACHERS BY SELECTED SUBJECT
    // ==========================================

    const filteredTeachers = useMemo(() => {

        if (!form.subject_id) return [];

        return teachers.filter((teacher) => {

            const assignedSubjects = teacher.subject_ids || [];

            return assignedSubjects.some((subjectId) => {

                const id =
                    typeof subjectId === "object"
                        ? subjectId.id
                        : subjectId;

                return String(id) === String(form.subject_id);
            });
        });

    }, [teachers, form.subject_id]);


    // ==========================================
    // INITIAL DATA
    // ==========================================

    useEffect(() => {
        loadInitialData();
    }, []);

    useEffect(() => {

        if (form.course_id) {
            loadSubjects(form.course_id);
        } else {
            setSubjects([]);
        }

    }, [form.course_id]);


    const loadInitialData = async () => {

        setLoading(true);
        setError("");

        try {

            const [
                courseResponse,
                teacherResponse,
                timetableResponse
            ] = await Promise.all([
                API.get("/courses/"),
                API.get("/teachers/"),
                API.get("/timetable/")
            ]);

            setCourses(
                Array.isArray(courseResponse.data)
                    ? courseResponse.data
                    : courseResponse.data?.courses || []
            );

            setTeachers(
                Array.isArray(teacherResponse.data)
                    ? teacherResponse.data
                    : teacherResponse.data?.teachers || []
            );

            setTimetable(
                Array.isArray(timetableResponse.data)
                    ? timetableResponse.data
                    : timetableResponse.data?.timetable || []
            );

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to load timetable information."
            );

        } finally {

            setLoading(false);
        }
    };


    // ==========================================
    // LOAD SUBJECTS
    // ==========================================

    const loadSubjects = async (courseId) => {

        try {

            const response = await API.get(
                `/subjects/course/${courseId}`
            );

            setSubjects(
                Array.isArray(response.data)
                    ? response.data
                    : response.data?.subjects || []
            );

        } catch (err) {

            setSubjects([]);

            setError(
                err.response?.data?.detail ||
                "Unable to load subjects for this course."
            );
        }
    };


    // ==========================================
    // LOAD TIMETABLE
    // ==========================================

    const loadTimetable = async () => {

        try {

            const response = await API.get("/timetable/");

            setTimetable(
                Array.isArray(response.data)
                    ? response.data
                    : response.data?.timetable || []
            );

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to refresh timetable."
            );
        }
    };


    // ==========================================
    // OPEN ADD MODAL
    // ==========================================

    const openAddModal = () => {

        setEditingEntry(null);
        setForm(EMPTY_FORM);
        setSubjects([]);
        setError("");
        setSuccess("");
        setShowModal(true);
    };


    // ==========================================
    // OPEN EDIT MODAL
    // ==========================================

    const openEditModal = async (entry) => {

        setEditingEntry(entry);

        setError("");
        setSuccess("");

        const courseId = String(entry.course_id);

        setForm({
            day_of_week: entry.day_of_week,
            start_time: String(entry.start_time).slice(0, 5),
            course_id: courseId,
            subject_id: String(entry.subject_id),
            teacher_id: String(entry.teacher_id),
            room: String(entry.room)
        });

        try {

            const response = await API.get(
                `/subjects/course/${courseId}`
            );

            setSubjects(
                Array.isArray(response.data)
                    ? response.data
                    : response.data?.subjects || []
            );

        } catch {

            setSubjects([]);
        }

        setShowModal(true);
    };


    // ==========================================
    // CLOSE ADD / EDIT MODAL
    // ==========================================

    const closeModal = () => {

        if (saving) return;

        setShowModal(false);
        setEditingEntry(null);
        setForm(EMPTY_FORM);
        setSubjects([]);
        setError("");
    };


    // ==========================================
    // FORM CHANGE HANDLER
    // ==========================================

    const handleChange = (event) => {

        const { name, value } = event.target;

        // When course changes, reset subject and teacher.
        if (name === "course_id") {

            setForm((previous) => ({
                ...previous,
                course_id: value,
                subject_id: "",
                teacher_id: ""
            }));

            return;
        }

        // When subject changes, reset teacher.
        if (name === "subject_id") {

            setForm((previous) => ({
                ...previous,
                subject_id: value,
                teacher_id: ""
            }));

            return;
        }

        setForm((previous) => ({
            ...previous,
            [name]: value
        }));
    };


    // ==========================================
    // SUBMIT FORM
    // ==========================================

    const handleSubmit = async (event) => {

        event.preventDefault();

        setError("");
        setSuccess("");

        if (
            !form.course_id ||
            !form.subject_id ||
            !form.teacher_id ||
            !form.day_of_week ||
            !form.start_time ||
            !form.room
        ) {

            setError("Please fill in all fields.");

            return;
        }

        // AUTOMATICALLY CALCULATE LECTURE NUMBER
        // 09:00 = 1, 10:00 = 2, 11:00 = 3,
        // 13:00 = 4, 14:00 = 5.

        const lectureNumber = PERIODS.findIndex(
            (period) => period.value === form.start_time
        ) + 1;

        if (lectureNumber < 1 || lectureNumber > 5) {

            setError("Please select a valid class time.");

            return;
        }

        const payload = {
            lecture_number: lectureNumber,
            day_of_week: form.day_of_week,
            start_time: form.start_time,
            course_id: Number(form.course_id),
            subject_id: Number(form.subject_id),
            teacher_id: Number(form.teacher_id),
            room: form.room
        };

        setSaving(true);

        try {

            if (editingEntry) {

                await API.put(
                    `/timetable/${editingEntry.id}`,
                    payload
                );

                setSuccess(
                    "Timetable entry updated successfully."
                );

            } else {

                await API.post("/timetable/", payload);

                setSuccess(
                    "Timetable entry added successfully."
                );
            }

            setShowModal(false);
            setEditingEntry(null);
            setForm(EMPTY_FORM);

            await loadTimetable();

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to save timetable entry."
            );

        } finally {

            setSaving(false);
        }
    };


    // ==========================================
    // OPEN DELETE CONFIRMATION MODAL
    // ==========================================

    const handleDelete = (entry) => {

        setError("");
        setSuccess("");

        setEntryToDelete(entry);
    };


    // ==========================================
    // CONFIRM PERMANENT DELETE
    // ==========================================

    const confirmDelete = async () => {

        if (!entryToDelete || deleting) return;

        setDeleting(true);

        setError("");
        setSuccess("");

        try {

            await API.delete(
                `/timetable/${entryToDelete.id}`
            );

            setTimetable((previous) =>
                previous.filter(
                    (item) => item.id !== entryToDelete.id
                )
            );

            setEntryToDelete(null);

            setSuccess(
                "Timetable entry permanently deleted."
            );

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to delete timetable entry."
            );

        } finally {

            setDeleting(false);
        }
    };


    // ==========================================
    // CLOSE DELETE CONFIRMATION MODAL
    // ==========================================

    const closeDeleteModal = () => {

        if (deleting) return;

        setEntryToDelete(null);
    };


    // ==========================================
    // EXPORT COURSE PDF
    // ==========================================

    const handleExportPDF = async () => {

        if (!courseFilter) {

            setError(
                "Please select a course before exporting its timetable."
            );

            return;
        }

        setError("");

        try {

            const response = await API.get(
                `/timetable/reports/course/${courseFilter}/pdf`,
                {
                    responseType: "blob"
                }
            );

            const blob = new Blob(
                [response.data],
                { type: "application/pdf" }
            );

            const url = window.URL.createObjectURL(blob);

            const link = document.createElement("a");

            link.href = url;
            link.download = "course-timetable.pdf";

            document.body.appendChild(link);

            link.click();

            link.remove();

            window.URL.revokeObjectURL(url);

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to export timetable PDF."
            );
        }
    };


    // ==========================================
    // FILTER AND SORT TIMETABLE
    // ==========================================

    const filteredTimetable = useMemo(() => {

        let result = [...timetable];

        if (courseFilter) {

            result = result.filter(
                (entry) =>
                    String(entry.course_id) === String(courseFilter)
            );
        }

        if (dayFilter) {

            result = result.filter(
                (entry) => entry.day_of_week === dayFilter
            );
        }

        const searchValue = search.trim().toLowerCase();

        if (searchValue) {

            result = result.filter((entry) => {

                const searchableValues = [
                    entry.course_name,
                    entry.subject_name,
                    entry.teacher_name,
                    entry.teacher_email,
                    entry.employee_id,
                    entry.building,
                    entry.room,
                    entry.day_of_week
                ];

                return searchableValues.some((value) =>
                    String(value || "")
                        .toLowerCase()
                        .includes(searchValue)
                );
            });
        }

        const dayOrder = DAYS;

        result.sort((a, b) => {

            let comparison = 0;

            if (sortBy === "course") {

                comparison = String(
                    a.course_name || ""
                ).localeCompare(
                    String(b.course_name || "")
                );

            } else if (sortBy === "day") {

                comparison =
                    dayOrder.indexOf(a.day_of_week) -
                    dayOrder.indexOf(b.day_of_week);

            } else if (sortBy === "teacher") {

                comparison = String(
                    a.teacher_name || ""
                ).localeCompare(
                    String(b.teacher_name || "")
                );

            } else {

                comparison = String(a.start_time).localeCompare(
                    String(b.start_time)
                );
            }

            return sortOrder === "desc"
                ? -comparison
                : comparison;
        });

        return result;

    }, [
        timetable,
        courseFilter,
        dayFilter,
        search,
        sortBy,
        sortOrder
    ]);


    const selectedCourseName = courses.find(
        (course) =>
            String(course.id) === String(courseFilter)
    )?.name;


    // ==========================================
    // RENDER
    // ==========================================

    return (

        <div className="timetable-page">

            {/* HEADER */}

            <div className="timetable-header">

                <div>
                    <h1>Timetable Management</h1>

                    <p>
                        Manage course schedules, teachers and classrooms.
                    </p>
                </div>

                <div className="timetable-header-actions">

                    <button
                        className="tt-btn tt-btn-secondary"
                        onClick={loadTimetable}
                        type="button"
                    >
                        <RefreshCw size={17} />
                        Refresh
                    </button>

                    <button
                        className="tt-btn tt-btn-primary"
                        onClick={openAddModal}
                        type="button"
                    >
                        <Plus size={18} />
                        Add Timetable
                    </button>

                </div>

            </div>


            {/* ALERTS */}

            {error && (

                <div className="tt-alert tt-alert-error">

                    <span>{error}</span>

                    <button
                        onClick={() => setError("")}
                        type="button"
                    >
                        <X size={17} />
                    </button>

                </div>
            )}

            {success && (

                <div className="tt-alert tt-alert-success">

                    <span>{success}</span>

                    <button
                        onClick={() => setSuccess("")}
                        type="button"
                    >
                        <X size={17} />
                    </button>

                </div>
            )}


            {/* SUMMARY CARDS */}

            <div className="tt-summary-grid">

                <div className="tt-summary-card">

                    <div className="tt-summary-icon">
                        <CalendarDays size={22} />
                    </div>

                    <div>
                        <span>Total Classes</span>
                        <h2>{timetable.length}</h2>
                    </div>

                </div>

                <div className="tt-summary-card">

                    <div className="tt-summary-icon">
                        <GraduationCap size={22} />
                    </div>

                    <div>
                        <span>Courses</span>
                        <h2>{courses.length}</h2>
                    </div>

                </div>

                <div className="tt-summary-card">

                    <div className="tt-summary-icon">
                        <BookOpen size={22} />
                    </div>

                    <div>
                        <span>Teachers</span>
                        <h2>{teachers.length}</h2>
                    </div>

                </div>

            </div>


            {/* FILTERS */}

            <div className="tt-filter-card">

                <div className="tt-filter-heading">

                    <div>

                        <h3>Timetable Records</h3>

                        <p>
                            {filteredTimetable.length} entries found
                            {selectedCourseName
                                ? ` for ${selectedCourseName}`
                                : ""}
                        </p>

                    </div>

                    <button
                        className="tt-btn tt-btn-pdf"
                        type="button"
                        onClick={handleExportPDF}
                    >
                        <FileDown size={17} />
                        Export Course PDF
                    </button>

                </div>


                <div className="tt-filters">

                    <div className="tt-search-box">

                        <Search size={18} />

                        <input
                            type="text"
                            placeholder="Search course, subject, teacher or room..."
                            value={search}
                            onChange={(event) =>
                                setSearch(event.target.value)
                            }
                        />

                    </div>


                    <select
                        value={courseFilter}
                        onChange={(event) =>
                            setCourseFilter(event.target.value)
                        }
                    >

                        <option value="">All Courses</option>

                        {courses.map((course) => (

                            <option
                                key={course.id}
                                value={course.id}
                            >
                                {course.name}
                            </option>

                        ))}

                    </select>


                    <select
                        value={dayFilter}
                        onChange={(event) =>
                            setDayFilter(event.target.value)
                        }
                    >

                        <option value="">All Days</option>

                        {DAYS.map((day) => (

                            <option key={day} value={day}>
                                {day}
                            </option>

                        ))}

                    </select>


                    <select
                        value={sortBy}
                        onChange={(event) =>
                            setSortBy(event.target.value)
                        }
                    >
                        <option value="time">Sort by Time</option>
                        <option value="course">Sort by Course</option>
                        <option value="day">Sort by Day</option>
                        <option value="teacher">Sort by Teacher</option>
                    </select>


                    <select
                        value={sortOrder}
                        onChange={(event) =>
                            setSortOrder(event.target.value)
                        }
                    >
                        <option value="asc">Ascending</option>
                        <option value="desc">Descending</option>
                    </select>

                </div>

            </div>


            {/* TIMETABLE TABLE */}

            <div className="tt-table-card">

                {loading ? (

                    <div className="tt-loading">

                        <div className="tt-spinner"></div>

                        <p>Loading timetable...</p>

                    </div>

                ) : filteredTimetable.length === 0 ? (

                    <div className="tt-empty">

                        <CalendarDays size={42} />

                        <h3>No timetable entries found</h3>

                        <p>
                            Add a timetable entry or change your filters.
                        </p>

                    </div>

                ) : (

                    <div className="tt-table-wrapper">

                        <table className="tt-table">

                            <thead>

                                <tr>
                                    <th>Day</th>
                                    <th>Time</th>
                                    <th>Course / Building</th>
                                    <th>Subject</th>
                                    <th>Teacher</th>
                                    <th>Room</th>
                                    <th>Actions</th>
                                </tr>

                            </thead>


                            <tbody>

                                {filteredTimetable.map((entry) => (

                                    <tr key={entry.id}>

                                        <td>
                                            <span className="tt-day-badge">
                                                {entry.day_of_week}
                                            </span>
                                        </td>


                                        <td>

                                            <div className="tt-time-cell">

                                                <Clock size={15} />

                                                <span>
                                                    {formatTime(entry.start_time)}
                                                    {" - "}
                                                    {formatTime(entry.end_time)}
                                                </span>

                                            </div>

                                        </td>


                                        <td>

                                            <strong>
                                                {entry.course_name || "-"}
                                            </strong>

                                            <small>
                                                Building: {entry.building || "-"}
                                            </small>

                                        </td>


                                        <td>
                                            {entry.subject_name || "-"}
                                        </td>


                                        <td>

                                            <strong>
                                                {entry.teacher_name || "-"}
                                            </strong>

                                            <small>
                                                {entry.employee_id ||
                                                    entry.teacher_email ||
                                                    ""}
                                            </small>

                                        </td>


                                        <td>

                                            <span className="tt-room-badge">
                                                {entry.room || "-"}
                                            </span>

                                        </td>


                                        <td>

                                            <div className="tt-action-buttons">

                                                <button
                                                    className="tt-icon-btn tt-edit-btn"
                                                    title="Edit"
                                                    type="button"
                                                    onClick={() =>
                                                        openEditModal(entry)
                                                    }
                                                >
                                                    <Pencil size={16} />
                                                </button>


                                                <button
                                                    className="tt-icon-btn tt-delete-btn"
                                                    title="Permanently delete"
                                                    type="button"
                                                    onClick={() =>
                                                        handleDelete(entry)
                                                    }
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


            {/* ==========================================
                ADD / EDIT MODAL
            ========================================== */}

            {showModal && (

                <div
                    className="tt-modal-overlay"
                    onMouseDown={(event) => {

                        if (event.target === event.currentTarget) {
                            closeModal();
                        }

                    }}
                >

                    <div className="tt-modal">

                        <div className="tt-modal-header">

                            <div>

                                <h2>
                                    {editingEntry
                                        ? "Update Timetable"
                                        : "Add Timetable"}
                                </h2>

                                <p>
                                    Each class lasts one hour. Lunch break is
                                    12 PM to 1 PM.
                                </p>

                            </div>


                            {/* DARK MODE FRIENDLY CLOSE BUTTON */}

                            <button
                                className="tt-modal-close"
                                onClick={closeModal}
                                type="button"
                                aria-label="Close"
                                disabled={saving}
                            >
                                <X size={20} />
                            </button>

                        </div>


                        <form onSubmit={handleSubmit}>

                            <div className="tt-form-grid">


                                {/* COURSE */}

                                <div className="tt-form-group">

                                    <label>Course</label>

                                    <select
                                        name="course_id"
                                        value={form.course_id}
                                        onChange={handleChange}
                                        required
                                    >

                                        <option value="">
                                            Select Course
                                        </option>

                                        {courses.map((course) => (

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

                                <div className="tt-form-group">

                                    <label>Subject</label>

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

                                        {subjects.map((subject) => (

                                            <option
                                                key={subject.id}
                                                value={subject.id}
                                            >
                                                {subject.name}
                                            </option>

                                        ))}

                                    </select>

                                </div>


                                {/* TEACHER */}

                                <div className="tt-form-group">

                                    <label>Teacher</label>

                                    <select
                                        name="teacher_id"
                                        value={form.teacher_id}
                                        onChange={handleChange}
                                        required
                                        disabled={!form.subject_id}
                                    >

                                        <option value="">

                                            {!form.subject_id
                                                ? "Select subject first"
                                                : filteredTeachers.length === 0
                                                    ? "No teachers assigned to this subject"
                                                    : "Select Teacher"}

                                        </option>

                                        {filteredTeachers.map((teacher) => (

                                            <option
                                                key={teacher.id}
                                                value={teacher.id}
                                            >

                                                {teacher.name ||
                                                    teacher.user?.name ||
                                                    teacher.employee_id}

                                                {teacher.employee_id
                                                    ? ` (${teacher.employee_id})`
                                                    : ""}

                                            </option>

                                        ))}

                                    </select>

                                </div>


                                {/* DAY */}

                                <div className="tt-form-group">

                                    <label>Day</label>

                                    <select
                                        name="day_of_week"
                                        value={form.day_of_week}
                                        onChange={handleChange}
                                        required
                                    >

                                        {DAYS.map((day) => (

                                            <option
                                                key={day}
                                                value={day}
                                            >
                                                {day}
                                            </option>

                                        ))}

                                    </select>

                                </div>


                                {/* CLASS TIME */}

                                <div className="tt-form-group">

                                    <label>Class Time</label>

                                    <select
                                        name="start_time"
                                        value={form.start_time}
                                        onChange={handleChange}
                                        required
                                    >

                                        {PERIODS.map((period) => (

                                            <option
                                                key={period.value}
                                                value={period.value}
                                            >
                                                {period.label}
                                            </option>

                                        ))}

                                    </select>

                                </div>


                                {/* BUILDING */}

                                <div className="tt-form-group">

                                    <label>Building</label>

                                    <input
                                        type="text"
                                        value={
                                            courses.find(
                                                (course) =>
                                                    String(course.id) ===
                                                    String(form.course_id)
                                            )?.name ||
                                            "Select a course first"
                                        }
                                        disabled
                                    />

                                    <small>
                                        Building name is taken from the course.
                                    </small>

                                </div>


                                {/* ROOM */}

                                <div className="tt-form-group">

                                    <label>Room</label>

                                    <select
                                        name="room"
                                        value={form.room}
                                        onChange={handleChange}
                                        required
                                    >

                                        {ROOMS.map((room) => (

                                            <option
                                                key={room}
                                                value={room}
                                            >
                                                Room {room}
                                            </option>

                                        ))}

                                    </select>

                                </div>


                                {/* END TIME */}

                                <div className="tt-form-group">

                                    <label>End Time</label>

                                    <input
                                        type="text"
                                        value={
                                            form.start_time === "14:00"
                                                ? "03:00 PM"
                                                : formatTime(
                                                    `${Number(
                                                        form.start_time.slice(0, 2)
                                                    ) + 1}:00`
                                                )
                                        }
                                        disabled
                                    />

                                    <small>
                                        Automatically calculated as one hour.
                                    </small>

                                </div>

                            </div>


                            <div className="tt-form-note">

                                Classes are Monday to Friday, 9 AM to 3 PM.
                                No classes are allowed during the 12 PM to 1 PM
                                lunch break.

                            </div>


                            {error && (

                                <div className="tt-alert tt-alert-error">
                                    {error}
                                </div>

                            )}


                            <div className="tt-modal-actions">

                                <button
                                    type="button"
                                    className="tt-btn tt-btn-secondary"
                                    onClick={closeModal}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>


                                <button
                                    type="submit"
                                    className="tt-btn tt-btn-primary"
                                    disabled={saving}
                                >

                                    {saving
                                        ? "Saving..."
                                        : editingEntry
                                            ? "Update Timetable"
                                            : "Save Timetable"}

                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}


            {/* ==========================================
                DELETE CONFIRMATION MODAL
            ========================================== */}

            {entryToDelete && (

                <div
                    className="tt-modal-overlay"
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
                        className="tt-confirm-modal"
                        onMouseDown={(event) =>
                            event.stopPropagation()
                        }
                    >

                        <div className="tt-confirm-icon">
                            <Trash2 size={26} />
                        </div>


                        <h2>Delete Timetable?</h2>


                        <p>
                            Are you sure you want to permanently delete the
                            timetable entry for{" "}

                            <strong>
                                {entryToDelete.course_name || "this course"}
                            </strong>

                            {" "}on{" "}

                            <strong>
                                {entryToDelete.day_of_week}
                            </strong>

                            ? This action cannot be undone.
                        </p>


                        <div className="tt-confirm-actions">

                            <button
                                type="button"
                                className="tt-btn tt-btn-secondary"
                                disabled={deleting}
                                onClick={closeDeleteModal}
                            >
                                Cancel
                            </button>


                            <button
                                type="button"
                                className="tt-confirm-delete"
                                disabled={deleting}
                                onClick={confirmDelete}
                            >
                                {deleting
                                    ? "Deleting..."
                                    : "Delete Timetable"}
                            </button>

                        </div>

                    </div>

                </div>

            )}

        </div>
    );
}

export default Timetable;

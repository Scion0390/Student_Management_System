import { useCallback, useEffect, useMemo, useState } from "react";

import {
    Upload,
    RefreshCw,
    Search,
    Eye,
    Download,
    Pencil,
    Trash2,
    X,
    FileText,
    Filter,
    ArrowUpDown,
    AlertCircle,
    CheckCircle2
} from "lucide-react";

import API from "../../services/api";
import "./Documents.css";


const emptyForm = {
    student_id: "",
    document_title: "",
    document_type: "",
    description: "",
    file: null
};


function Documents() {

    const [documents, setDocuments] = useState([]);
    const [students, setStudents] = useState([]);
    const [courses, setCourses] = useState([]);

    const [options, setOptions] = useState({
        document_titles: [],
        document_types: [],
        allowed_extensions: [],
        max_file_size_mb: 10
    });

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);

    // DELETE CONFIRMATION STATES
    const [documentToDelete, setDocumentToDelete] = useState(null);
    const [deleting, setDeleting] = useState(false);

    const [search, setSearch] = useState("");
    const [studentFilter, setStudentFilter] = useState("");
    const [courseFilter, setCourseFilter] = useState("");
    const [titleFilter, setTitleFilter] = useState("");
    const [typeFilter, setTypeFilter] = useState("");
    const [sortBy, setSortBy] = useState("newest");

    const [modalOpen, setModalOpen] = useState(false);
    const [editingDocument, setEditingDocument] = useState(null);

    const [form, setForm] = useState(emptyForm);
    const [selectedFileName, setSelectedFileName] = useState("");

    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");


    // ==========================================
    // FETCH DOCUMENTS
    // ==========================================

    const fetchDocuments = useCallback(async () => {

        setLoading(true);

        try {

            const params = { sort_by: sortBy };

            if (search.trim()) params.search = search.trim();
            if (studentFilter) params.student_id = studentFilter;
            if (courseFilter) params.course_id = courseFilter;
            if (titleFilter) params.document_title = titleFilter;
            if (typeFilter) params.document_type = typeFilter;

            const response = await API.get("/student-documents/", {
                params
            });

            setDocuments(
                Array.isArray(response.data) ? response.data : []
            );

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to load documents."
            );

        } finally {

            setLoading(false);

        }

    }, [
        search,
        studentFilter,
        courseFilter,
        titleFilter,
        typeFilter,
        sortBy
    ]);


    // ==========================================
    // FETCH INITIAL DATA
    // ==========================================

    const fetchInitialData = useCallback(async () => {

        try {

            const [
                optionsRes,
                studentsRes,
                coursesRes
            ] = await Promise.all([
                API.get("/student-documents/options"),
                API.get("/students/"),
                API.get("/courses/")
            ]);

            setOptions(optionsRes.data || {});

            const studentData = Array.isArray(studentsRes.data)
                ? studentsRes.data
                : studentsRes.data?.data || [];

            const courseData = Array.isArray(coursesRes.data)
                ? coursesRes.data
                : coursesRes.data?.data || [];

            setStudents(studentData);
            setCourses(courseData);

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to load form options."
            );

        }

    }, []);


    useEffect(() => {
        fetchInitialData();
    }, [fetchInitialData]);


    useEffect(() => {
        fetchDocuments();
    }, [fetchDocuments]);


    // ==========================================
    // STUDENT NAME
    // ==========================================

    const studentName = (studentId) => {

        return students.find(
            (student) =>
                Number(student.id) === Number(studentId)
        )?.name || "Student";

    };


    // ==========================================
    // OPEN CREATE MODAL
    // ==========================================

    const openCreateModal = () => {

        setEditingDocument(null);
        setForm(emptyForm);
        setSelectedFileName("");

        setError("");
        setModalOpen(true);

    };


    // ==========================================
    // OPEN EDIT MODAL
    // ==========================================

    const openEditModal = (document) => {

        setEditingDocument(document);

        setForm({
            student_id: String(document.student_id),
            document_title: document.document_title,
            document_type: document.document_type,
            description: document.description || "",
            file: null
        });

        setSelectedFileName("");
        setError("");
        setModalOpen(true);

    };


    // ==========================================
    // CLOSE FORM MODAL
    // ==========================================

    const closeModal = () => {

        if (saving) return;

        setModalOpen(false);
        setEditingDocument(null);
        setForm(emptyForm);
        setSelectedFileName("");

    };


    // ==========================================
    // FORM HANDLING
    // ==========================================

    const handleFieldChange = (event) => {

        const { name, value } = event.target;

        setForm((current) => ({
            ...current,
            [name]: value
        }));

    };


    const handleFileChange = (event) => {

        const file = event.target.files?.[0] || null;

        setForm((current) => ({
            ...current,
            file
        }));

        setSelectedFileName(file?.name || "");

    };


    // ==========================================
    // SUBMIT DOCUMENT
    // ==========================================

    const submitDocument = async (event) => {

        event.preventDefault();

        setError("");
        setSuccess("");

        if (
            !form.student_id ||
            !form.document_title ||
            !form.document_type
        ) {

            setError("Please complete all required fields.");
            return;

        }

        if (!form.file) {

            setError(
                editingDocument
                    ? "Please select the replacement file to update this document."
                    : "Please select a document file."
            );

            return;

        }

        const extension = `.${form.file.name.split(".").pop().toLowerCase()}`;
        const allowed = options.allowed_extensions?.length
            ? options.allowed_extensions
            : [".pdf", ".jpg", ".jpeg", ".png", ".webp", ".docx"];
        if (!allowed.includes(extension) || !form.file.size) {
            setError("Select a non-empty file with an allowed extension.");
            return;
        }

        const maxBytes =
            Number(options.max_file_size_mb || 10) *
            1024 * 1024;

        if (form.file.size > maxBytes) {

            setError(
                `File size must not exceed ${options.max_file_size_mb || 10} MB.`
            );

            return;

        }

        const data = new FormData();

        data.append("student_id", form.student_id);
        data.append("document_title", form.document_title);
        data.append("document_type", form.document_type);
        data.append("description", form.description);
        data.append("file", form.file);

        setSaving(true);

        try {

            if (editingDocument) {

                await API.put(
                    `/student-documents/${editingDocument.id}`,
                    data
                );

                setSuccess("Document updated successfully.");

            } else {

                await API.post(
                    "/student-documents/",
                    data
                );

                setSuccess("Document uploaded successfully.");

            }

            setModalOpen(false);
            setEditingDocument(null);
            setForm(emptyForm);
            setSelectedFileName("");

            await fetchDocuments();

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to save document."
            );

        } finally {

            setSaving(false);

        }

    };


    // ==========================================
    // VIEW / DOWNLOAD DOCUMENT
    // ==========================================

    const downloadBlob = async (document, mode) => {
        setError("");
        setSuccess("");
        // Open synchronously to avoid popup blockers after the API request.
        const preview = mode === "view" ? window.open("about:blank", "_blank") : null;
        if (mode === "view" && !preview) {
            setError("Allow popups for this site to preview documents.");
            return;
        }
        if (preview) preview.opener = null;
        let blobUrl;
        try {
            const response = await API.get(
                `/student-documents/${document.id}/${mode}`,
                { responseType: "blob" }
            );
            if (mode === "view" && !["application/pdf", "image/jpeg", "image/png", "image/webp"].includes(response.data.type.split(";")[0])) {
                throw new Error("This file cannot be previewed. Please download it.");
            }
            blobUrl = URL.createObjectURL(response.data);
            if (preview) {
                if (preview.closed) throw new Error("Preview window was closed.");
                preview.location.replace(blobUrl);
            } else {
                const link = window.document.createElement("a");
                link.href = blobUrl;
                link.download = document.original_filename || "student-document";
                window.document.body.appendChild(link);
                link.click();
                link.remove();
            }
            const url = blobUrl;
            setTimeout(() => URL.revokeObjectURL(url), 60000);
        } catch (err) {
            if (preview && !preview.closed) preview.close();
            if (blobUrl) URL.revokeObjectURL(blobUrl);
            let detail = err.response?.data?.detail;
            if (err.response?.data instanceof Blob) {
                try {
                    detail = JSON.parse(await err.response.data.text()).detail;
                } catch { /* Non-JSON error response */ }
            }
            setError(typeof detail === "string" ? detail :
                (err.response ? "Unable to open this document." : err.message || "Unable to open this document."));
        }
    };

    // ==========================================
    // DELETE DOCUMENT
    // ==========================================

    // Open confirmation modal
    const deleteDocument = (document) => {

        setError("");
        setSuccess("");

        setDocumentToDelete(document);

    };


    // Confirm document deletion
    const confirmDeleteDocument = async () => {

        if (!documentToDelete || deleting) return;

        setDeleting(true);
        setError("");
        setSuccess("");

        try {

            const response = await API.delete(
                `/student-documents/${documentToDelete.id}`
            );

            setDocumentToDelete(null);

            if (response.data?.file_cleanup_required) {
                setError("Document record deleted, but storage cleanup is still required. Contact the administrator.");
            } else {
                setSuccess("Document permanently deleted.");
            }

            await fetchDocuments();

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to delete document."
            );

        } finally {

            setDeleting(false);

        }

    };


    // Close confirmation modal
    const closeDeleteModal = () => {

        if (deleting) return;

        setDocumentToDelete(null);

    };


    // ==========================================
    // VISIBLE DOCUMENT COUNT
    // ==========================================

    const visibleCount = useMemo(
        () => documents.length,
        [documents]
    );


    // ==========================================
    // UI
    // ==========================================

    return (

        <div className="documents-page">

            {/* HEADER */}

            <div className="documents-heading">

                <div>
                    <h1>Student Documents</h1>

                    <p>
                        Upload, view, update and manage student documents.
                    </p>
                </div>

                <div className="documents-heading-actions">

                    <button
                        className="documents-btn documents-btn-light"
                        onClick={fetchDocuments}
                    >
                        <RefreshCw size={16} />
                        Refresh
                    </button>

                    <button
                        className="documents-btn documents-btn-primary"
                        onClick={openCreateModal}
                    >
                        <Upload size={16} />
                        Upload Document
                    </button>

                </div>

            </div>


            {/* ERROR MESSAGE */}

            {error && !modalOpen && (
                <div className="documents-alert documents-alert-error">

                    <AlertCircle size={17} />

                    {error}

                    <button
                        onClick={() => setError("")}
                        aria-label="Dismiss error"
                    >
                        <X size={16} />
                    </button>

                </div>
            )}


            {/* SUCCESS MESSAGE */}

            {success && (
                <div className="documents-alert documents-alert-success">

                    <CheckCircle2 size={17} />

                    {success}

                    <button
                        onClick={() => setSuccess("")}
                        aria-label="Dismiss message"
                    >
                        <X size={16} />
                    </button>

                </div>
            )}


            {/* TOOLBAR */}

            <div className="documents-toolbar">

                <label className="documents-search">

                    <Search size={17} />

                    <input
                        value={search}
                        onChange={(event) =>
                            setSearch(event.target.value)
                        }
                        placeholder="Search student, title, type or filename..."
                    />

                </label>


                <div className="documents-filter">

                    <Filter size={16} />

                    <select
                        value={courseFilter}
                        onChange={(e) =>
                            setCourseFilter(e.target.value)
                        }
                    >

                        <option value="">All courses</option>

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


                <select
                    className="documents-select"
                    value={studentFilter}
                    onChange={(e) =>
                        setStudentFilter(e.target.value)
                    }
                >

                    <option value="">All students</option>

                    {students.map((student) => (
                        <option
                            key={student.id}
                            value={student.id}
                        >
                            {student.name}
                        </option>
                    ))}

                </select>


                <select
                    className="documents-select"
                    value={titleFilter}
                    onChange={(e) =>
                        setTitleFilter(e.target.value)
                    }
                >

                    <option value="">All document titles</option>

                    {options.document_titles?.map((title) => (
                        <option key={title} value={title}>
                            {title}
                        </option>
                    ))}

                </select>


                <select
                    className="documents-select"
                    value={typeFilter}
                    onChange={(e) =>
                        setTypeFilter(e.target.value)
                    }
                >

                    <option value="">All types</option>

                    {options.document_types?.map((type) => (
                        <option key={type} value={type}>
                            {type}
                        </option>
                    ))}

                </select>


                <div className="documents-sort">

                    <ArrowUpDown size={16} />

                    <select
                        value={sortBy}
                        onChange={(e) =>
                            setSortBy(e.target.value)
                        }
                    >

                        <option value="newest">Newest first</option>
                        <option value="oldest">Oldest first</option>
                        <option value="title_asc">Title A–Z</option>
                        <option value="title_desc">Title Z–A</option>
                        <option value="student_asc">Student A–Z</option>
                        <option value="student_desc">Student Z–A</option>

                    </select>

                </div>

            </div>


            {/* DOCUMENT TABLE */}

            <div className="documents-table-card">

                <div className="documents-table-header">

                    <div>
                        <h3>Uploaded Documents</h3>

                        <p>
                            {visibleCount} document
                            {visibleCount === 1 ? "" : "s"} found
                        </p>
                    </div>

                </div>


                {loading ? (

                    <div className="documents-empty">

                        <RefreshCw
                            className="documents-spin"
                            size={24}
                        />

                        Loading documents...

                    </div>

                ) : documents.length === 0 ? (

                    <div className="documents-empty">

                        <FileText size={38} />

                        <h3>No documents found</h3>

                        <p>
                            Upload a student document or change your filters.
                        </p>

                    </div>

                ) : (

                    <div className="documents-table-wrap">

                        <table className="documents-table">

                            <thead>

                                <tr>
                                    <th>Document</th>
                                    <th>Student</th>
                                    <th>Course</th>
                                    <th>Type</th>
                                    <th>Filename</th>
                                    <th>Upload Date</th>
                                    <th>Size</th>
                                    <th>Actions</th>
                                </tr>

                            </thead>


                            <tbody>

                                {documents.map((document) => (

                                    <tr key={document.id}>

                                        <td>

                                            <div className="documents-title-cell">

                                                <span className="documents-file-icon">
                                                    <FileText size={18} />
                                                </span>

                                                <div>

                                                    <strong>
                                                        {document.document_title}
                                                    </strong>

                                                    {document.description && (
                                                        <small>
                                                            {document.description}
                                                        </small>
                                                    )}

                                                </div>

                                            </div>

                                        </td>


                                        <td>
                                            {document.student_name ||
                                                studentName(document.student_id)}
                                        </td>


                                        <td>
                                            {document.course_name || "—"}
                                        </td>


                                        <td>
                                            <span className="documents-type-badge">
                                                {document.document_type}
                                            </span>
                                        </td>


                                        <td className="documents-filename">
                                            {document.original_filename}
                                        </td>


                                        <td>
                                            {document.upload_date
                                                ? new Date(
                                                    document.upload_date
                                                ).toLocaleDateString("en-IN")
                                                : "—"}
                                        </td>


                                        <td>
                                            {document.file_size
                                                ? `${(
                                                    document.file_size / 1024
                                                ).toFixed(1)} KB`
                                                : "—"}
                                        </td>


                                        <td>

                                            <div className="documents-row-actions">

                                                <button
                                                    title="View"
                                                    onClick={() =>
                                                        downloadBlob(
                                                            document,
                                                            "view"
                                                        )
                                                    }
                                                >
                                                    <Eye size={16} />
                                                </button>


                                                <button
                                                    title="Download"
                                                    onClick={() =>
                                                        downloadBlob(
                                                            document,
                                                            "download"
                                                        )
                                                    }
                                                >
                                                    <Download size={16} />
                                                </button>


                                                <button
                                                    title="Edit (upload replacement file)"
                                                    onClick={() =>
                                                        openEditModal(document)
                                                    }
                                                >
                                                    <Pencil size={16} />
                                                </button>


                                                <button
                                                    className="documents-delete-action"
                                                    title="Permanently delete"
                                                    onClick={() =>
                                                        deleteDocument(document)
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
                ADD / EDIT DOCUMENT MODAL
            ========================================== */}

            {modalOpen && (

                <div
                    className="documents-modal-backdrop"
                    onMouseDown={(e) => {
                        if (e.target === e.currentTarget) {
                            closeModal();
                        }
                    }}
                >

                    <div className="documents-modal">

                        <div className="documents-modal-header">

                            <div>

                                <h2>
                                    {editingDocument
                                        ? "Update Document"
                                        : "Upload Student Document"}
                                </h2>

                                <p>
                                    {editingDocument
                                        ? "Select a replacement file and update the details."
                                        : "Choose a student and document details."}
                                </p>

                            </div>


                            <button
                                onClick={closeModal}
                                aria-label="Close modal"
                                disabled={saving}
                                type="button"
                            >
                                <X size={20} />
                            </button>

                        </div>


                        {error && (

                            <div className="documents-alert documents-alert-error">

                                <AlertCircle size={17} />

                                {error}

                            </div>

                        )}


                        <form
                            onSubmit={submitDocument}
                            className="documents-form"
                        >

                            <label>

                                <div className="documents-label-text">
                                    Student <span>*</span>
                                </div>

                                <select
                                    name="student_id"
                                    value={form.student_id}
                                    onChange={handleFieldChange}
                                    required
                                >

                                    <option value="">
                                        Select student
                                    </option>

                                    {students.map((student) => (

                                        <option
                                            key={student.id}
                                            value={student.id}
                                        >
                                            {student.name}
                                            {student.email
                                                ? ` — ${student.email}`
                                                : ""}
                                        </option>

                                    ))}

                                </select>

                            </label>


                            <div className="documents-form-grid">

                                <label>

                                    <div className="documents-label-text">
                                        Document Title <span>*</span>
                                    </div>

                                    <select
                                        name="document_title"
                                        value={form.document_title}
                                        onChange={handleFieldChange}
                                        required
                                    >

                                        <option value="">
                                            Select document title
                                        </option>

                                        {options.document_titles?.map((title) => (

                                            <option key={title} value={title}>
                                                {title}
                                            </option>

                                        ))}

                                    </select>

                                </label>


                                <label>

                                    <div className="documents-label-text">
                                        Document Type <span>*</span>
                                    </div>

                                    <select
                                        name="document_type"
                                        value={form.document_type}
                                        onChange={handleFieldChange}
                                        required
                                    >

                                        <option value="">
                                            Select document type
                                        </option>

                                        {options.document_types?.map((type) => (

                                            <option key={type} value={type}>
                                                {type}
                                            </option>

                                        ))}

                                    </select>

                                </label>

                            </div>


                            <label>

                                Description <small>(Optional)</small>

                                <textarea
                                    name="description"
                                    value={form.description}
                                    onChange={handleFieldChange}
                                    rows="3"
                                    maxLength="1000"
                                    placeholder="Add a short description..."
                                />

                            </label>


                            {editingDocument && (

                                <div className="documents-current-file">

                                    Current file:

                                    <strong>
                                        {editingDocument.original_filename}
                                    </strong>

                                </div>

                            )}


                            <label className="documents-file-picker">

                                <Upload size={20} />

                                <strong>
                                    {selectedFileName ||
                                        (editingDocument
                                            ? "Choose replacement file"
                                            : "Choose document file")}
                                </strong>

                                <span>
                                    PDF, JPG, JPEG, PNG, WEBP or DOCX ·
                                    Maximum {options.max_file_size_mb || 10} MB
                                </span>

                                <input
                                    type="file"
                                    accept=".pdf,.jpg,.jpeg,.png,.webp,.docx"
                                    onChange={handleFileChange}
                                />

                            </label>


                            <div className="documents-generated-note">

                                Document ID, original filename, upload date
                                and file path are generated automatically.

                            </div>


                            <div className="documents-modal-actions">

                                <button
                                    type="button"
                                    className="documents-btn documents-btn-light"
                                    onClick={closeModal}
                                    disabled={saving}
                                >
                                    Cancel
                                </button>


                                <button
                                    type="submit"
                                    className="documents-btn documents-btn-primary"
                                    disabled={saving}
                                >
                                    {saving
                                        ? "Saving..."
                                        : editingDocument
                                            ? "Save Changes"
                                            : "Upload Document"}
                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}


            {/* ==========================================
                DELETE CONFIRMATION MODAL
            ========================================== */}

            {documentToDelete && (

                <div
                    className="documents-modal-backdrop documents-delete-backdrop"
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
                        className="documents-delete-modal"
                        onMouseDown={(event) => event.stopPropagation()}
                    >

                        {/* CLOSE BUTTON */}

                        <button
                            type="button"
                            className="documents-delete-close"
                            onClick={closeDeleteModal}
                            disabled={deleting}
                            aria-label="Close confirmation"
                        >
                            <X size={20} />
                        </button>


                        {/* WARNING ICON */}

                        <div className="documents-delete-icon">
                            <Trash2 size={27} />
                        </div>


                        {/* TITLE */}

                        <h2>Delete Document?</h2>


                        {/* DESCRIPTION */}

                        <p>
                            Are you sure you want to permanently delete{" "}

                            <strong>
                                {documentToDelete.document_title}
                            </strong>

                            {" "}for{" "}

                            <strong>
                                {documentToDelete.student_name ||
                                    studentName(documentToDelete.student_id)}
                            </strong>
                            ?

                            <br />

                            This action cannot be undone.
                        </p>


                        {/* ACTION BUTTONS */}

                        <div className="documents-delete-actions">

                            <button
                                type="button"
                                className="documents-btn documents-btn-light"
                                onClick={closeDeleteModal}
                                disabled={deleting}
                            >
                                Cancel
                            </button>


                            <button
                                type="button"
                                className="documents-confirm-delete-btn"
                                onClick={confirmDeleteDocument}
                                disabled={deleting}
                            >
                                {deleting
                                    ? "Deleting..."
                                    : "Delete Document"}
                            </button>

                        </div>

                    </div>

                </div>

            )}

        </div>

    );

}

export default Documents;
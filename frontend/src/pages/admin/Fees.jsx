import { Fragment, useEffect, useMemo, useRef, useState } from "react";

import {
    IndianRupee,
    Users,
    Wallet,
    CircleAlert,
    Search,
    RefreshCw,
    Receipt,
    ChevronDown,
    ChevronUp,
    CreditCard,
    Download,
    Printer,
    X,
    CheckCircle
} from "lucide-react";

import API from "../../services/api";
import "./Fees.css";


function formatAmount(amount) {

    return Number(amount || 0).toLocaleString("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    });

}


function formatDate(date) {

    if (!date) return "—";

    const dateValue = String(date).slice(0, 10);
    const parts = dateValue.split("-");

    if (parts.length !== 3) return "—";

    const [year, month, day] = parts.map(Number);

    const parsedDate = new Date(year, month - 1, day);

    if (Number.isNaN(parsedDate.getTime())) return "—";

    return parsedDate.toLocaleDateString("en-IN", {
        day: "2-digit",
        month: "short",
        year: "numeric"
    });

}


function getFeeDueDate(fee) {

    if (fee.due_date) {
        return fee.due_date;
    }

    const firstInstallment = fee.installments
        ?.filter((item) => item.due_date)
        .slice()
        .sort(
            (a, b) => a.semester_number - b.semester_number
        )[0];

    return firstInstallment?.due_date || null;

}


function todayInIndia() {
    const parts = new Intl.DateTimeFormat("en-GB", {
        timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit"
    }).formatToParts(new Date());
    const get = (type) => parts.find((part) => part.type === type).value;
    return `${get("year")}-${get("month")}-${get("day")}`;
}

function Fees() {
    const submittingRef = useRef(false);
    const attemptRef = useRef(null);
    const [retryPending, setRetryPending] = useState(false);

    const [fees, setFees] = useState([]);

    const [summary, setSummary] = useState({
        total_students: 0,
        total_amount: 0,
        paid_amount: 0,
        remaining_amount: 0
    });

    const [courses, setCourses] = useState([]);

    const [courseFilter, setCourseFilter] = useState("");
    const [sortBy, setSortBy] = useState("newest");
    const [search, setSearch] = useState("");

    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [success, setSuccess] = useState("");

    const [expandedFee, setExpandedFee] = useState(null);

    const [selectedInstallment, setSelectedInstallment] = useState(null);

    const [paymentForm, setPaymentForm] = useState({
        amount: "",
        payment_mode: "Cash",
        transaction_reference: "",
        payment_date: todayInIndia(),
        remarks: ""
    });

    const [paymentLoading, setPaymentLoading] = useState(false);
    const [paymentError, setPaymentError] = useState("");

    const [receiptLoadingId, setReceiptLoadingId] = useState(null);
    const [receiptError, setReceiptError] = useState("");


    // ==========================================
    // FETCH COURSES
    // ==========================================

    const fetchCourses = async () => {

        try {

            const response = await API.get("/courses/");

            const data = response.data;

            setCourses(
                Array.isArray(data)
                    ? data
                    : data.courses || data.data || []
            );

        } catch (err) {

            console.error("Courses Error:", err);

        }

    };


    // ==========================================
    // FETCH FEES
    // ==========================================

    const fetchFees = async () => {

        try {

            setLoading(true);
            setError("");

            const params = {
                sort_by: sortBy
            };

            if (courseFilter) {
                params.course_id = courseFilter;
            }

            const response = await API.get("/fees/", { params });

            setFees(response.data.fees || []);

            setSummary(response.data.summary || {
                total_students: 0,
                total_amount: 0,
                paid_amount: 0,
                remaining_amount: 0
            });

        } catch (err) {

            setError(
                err.response?.data?.detail ||
                "Unable to load fee records."
            );

        } finally {

            setLoading(false);

        }

    };


    useEffect(() => {
        fetchCourses();
    }, []);


    useEffect(() => {
        fetchFees();
    }, [courseFilter, sortBy]);


    // ==========================================
    // SEARCH
    // Student, email, course and receipt number
    // ==========================================

    const filteredFees = useMemo(() => {

        const value = search.trim().toLowerCase();

        if (!value) return fees;

        return fees.filter((fee) => {

            const studentName = fee.student?.name || "";
            const email = fee.student?.email || "";
            const courseName = fee.course?.name || "";

            // Search by receipt number.
            // Receipt format: RCP-000001
            const receiptMatches = (fee.payments || []).some((payment) => {

                const receiptNumber =
                    `RCP-${String(payment.id).padStart(6, "0")}`;

                return receiptNumber.toLowerCase().includes(value);

            });

            return (
                studentName.toLowerCase().includes(value) ||
                email.toLowerCase().includes(value) ||
                courseName.toLowerCase().includes(value) ||
                receiptMatches
            );

        });

    }, [fees, search]);


    // ==========================================
    // STATUS CLASS
    // ==========================================

    const getStatusClass = (status) => {

        switch (status) {

            case "Paid":
                return "fees-status-paid";

            case "Partial":
                return "fees-status-partial";

            case "Overdue":
                return "fees-status-overdue";

            default:
                return "fees-status-pending";

        }

    };


    // ==========================================
    // OPEN PAYMENT MODAL
    // ==========================================

    const openPaymentModal = (fee, installment) => {
        if (submittingRef.current || attemptRef.current) return;

        setSelectedInstallment({
            fee,
            installment
        });

        setPaymentForm({
            amount: String(installment.remaining_amount),
            payment_mode: "Cash",
            transaction_reference: "",
            payment_date: todayInIndia(),
            remarks: ""
        });

        setPaymentError("");
        setSuccess("");

    };


    // ==========================================
    // CLOSE PAYMENT MODAL
    // ==========================================

    const closePaymentModal = () => {

        if (submittingRef.current || attemptRef.current) return;

        setSelectedInstallment(null);
        setPaymentError("");

    };


    // ==========================================
    // HANDLE PAYMENT INPUT
    // ==========================================

    const handlePaymentChange = (e) => {

        if (submittingRef.current || attemptRef.current) return;
        const { name, value } = e.target;

        setPaymentForm((previous) => ({
            ...previous,
            [name]: value,
            ...(name === "payment_mode" && value === "Cash"
                ? { transaction_reference: "" }
                : {})
        }));

    };


    // ==========================================
    // SUBMIT INSTALLMENT PAYMENT
    // ==========================================

    const handlePaymentSubmit = async (e) => {

        e.preventDefault();

        if (!selectedInstallment || submittingRef.current) return;

        const amount = Number(paymentForm.amount);

        const remaining = Number(
            selectedInstallment.installment.remaining_amount
        );

        const transactionReference =
            paymentForm.transaction_reference.trim();

        if (!/^\d+(?:\.\d{1,2})?$/.test(paymentForm.amount) || !Number.isFinite(amount) || amount <= 0 || amount > 99999999.99) {

            setPaymentError("Enter a positive amount with at most two decimal places.");
            return;

        }

        if (amount > remaining) {

            setPaymentError(
                `Maximum payable amount is ${formatAmount(remaining)}.`
            );

            return;

        }

        if (
            paymentForm.payment_mode !== "Cash" &&
            !transactionReference
        ) {
            setPaymentError(
                "Transaction reference is required for non-cash payments."
            );
            return;
        }

        if (!paymentForm.payment_date || (!attemptRef.current && paymentForm.payment_date > todayInIndia())) {

            setPaymentError("Enter a payment date that is not in the future.");
            return;

        }

        submittingRef.current = true;
        try {
            setPaymentLoading(true);
            setPaymentError("");

            if (!attemptRef.current) {
                attemptRef.current = {
                    installmentId: selectedInstallment.installment.id,
                    payload: {
                        amount: paymentForm.amount,
                        payment_mode: paymentForm.payment_mode,
                        transaction_reference: transactionReference || null,
                        payment_date: paymentForm.payment_date,
                        remarks: paymentForm.remarks.trim() || null,
                        idempotency_key: crypto.randomUUID()
                    }
                };
            }
            const attempt = attemptRef.current;
            const response = await API.post(
                `/fees/installments/${attempt.installmentId}/pay`,
                attempt.payload
            );
            attemptRef.current = null;
            setRetryPending(false);
            setSelectedInstallment(null);
            setSuccess(response.data.message || "Payment recorded successfully.");
            await fetchFees();
        } catch (err) {
            const status = err.response?.status;
            const detail = err.response?.data?.detail;
            const message = typeof detail === "string" ? detail :
                Array.isArray(detail) ? detail.map((item) => item.msg || "Invalid payment").join("; ") :
                "Unable to confirm payment.";
            // Only unlock a definitively rejected first request. After an
            // uncertain result, retain the original key even on later errors.
            if (!retryPending && [400, 401, 403, 404, 422].includes(status)) {
                attemptRef.current = null;
                setPaymentError(message);
            } else if (attemptRef.current) {
                setRetryPending(true);
                setPaymentError(`${message} Retry the same payment to confirm its result. Do not create a new payment.`);
            } else {
                setPaymentError(message);
            }
        } finally {
            submittingRef.current = false;
            setPaymentLoading(false);
        }

    };


    // ==========================================
    // PRINT OR DOWNLOAD PAYMENT RECEIPT
    // ==========================================

    const handleReceipt = async (paymentId, action) => {

        if (!paymentId) return;

        let printWindow = null;

        // Open the print window immediately so the browser does not block it.
        if (action === "print") {
            printWindow = window.open("", "_blank");

            if (!printWindow) {
                setReceiptError("Please allow pop-ups to print the receipt.");
                return;
            }

            printWindow.document.write("<p style='font-family:Arial;padding:24px'>Preparing receipt...</p>");
            printWindow.document.close();
        }

        try {

            setReceiptLoadingId(paymentId);
            setReceiptError("");

            const response = await API.get(
                `/fees/payments/${paymentId}/receipt`,
                {
                    params: { download: action === "download" },
                    responseType: "blob"
                }
            );

            const pdfBlob = new Blob(
                [response.data],
                { type: "application/pdf" }
            );

            const pdfUrl = window.URL.createObjectURL(pdfBlob);

            if (action === "download") {

                const link = document.createElement("a");
                link.href = pdfUrl;
                link.download = `RCP-${String(paymentId).padStart(6, "0")}.pdf`;
                document.body.appendChild(link);
                link.click();
                link.remove();

                window.setTimeout(() => {
                    window.URL.revokeObjectURL(pdfUrl);
                }, 1000);

            } else if (printWindow) {

                printWindow.document.open();
                printWindow.document.write(`
                    <!DOCTYPE html>
                    <html>
                        <head>
                            <title>Payment Receipt</title>
                            <style>
                                html, body, iframe {
                                    width: 100%;
                                    height: 100%;
                                    margin: 0;
                                    border: 0;
                                }
                            </style>
                        </head>
                        <body>
                            <iframe id="receipt-frame" src="${pdfUrl}"></iframe>
                            <script>
                                const frame = document.getElementById("receipt-frame");
                                frame.onload = function () {
                                    frame.contentWindow.focus();
                                    frame.contentWindow.print();
                                };
                            </script>
                        </body>
                    </html>
                `);
                printWindow.document.close();

                // Keep the object URL available while the print window is open.
                printWindow.addEventListener("beforeunload", () => {
                    window.URL.revokeObjectURL(pdfUrl);
                });

            }

        } catch (err) {

            if (printWindow && !printWindow.closed) {
                printWindow.close();
            }

            setReceiptError(
                err.response?.data?.detail ||
                "Unable to generate the payment receipt."
            );

        } finally {

            setReceiptLoadingId(null);

        }

    };


    // ==========================================
    // TOGGLE INSTALLMENTS
    // ==========================================

    const toggleInstallments = (feeId) => {

        setExpandedFee((previous) =>
            previous === feeId ? null : feeId
        );

    };


    // ==========================================
    // RENDER
    // ==========================================

    return (

        <div className="fees-page">

            {/* HEADER */}

            <div className="fees-header">

                <div>
                    <h1>Fee Management</h1>
                    <p>Manage student fees and installment payments.</p>
                </div>

                <button
                    className="fees-refresh-btn"
                    onClick={fetchFees}
                    disabled={loading}
                >
                    <RefreshCw size={16} />
                    Refresh
                </button>

            </div>


            {/* SUCCESS MESSAGE */}

            {success && (

                <div className="fees-success">
                    <CheckCircle size={18} />
                    {success}

                    <button onClick={() => setSuccess("")}>
                        <X size={16} />
                    </button>
                </div>

            )}


            {/* SUMMARY CARDS */}

            <div className="fees-summary-grid">

                <div className="fees-summary-card">

                    <div className="fees-summary-icon purple">
                        <Users size={21} />
                    </div>

                    <div>
                        <span>Total Students</span>
                        <h2>{summary.total_students}</h2>
                    </div>

                </div>


                <div className="fees-summary-card">

                    <div className="fees-summary-icon blue">
                        <IndianRupee size={21} />
                    </div>

                    <div>
                        <span>Total Fees</span>
                        <h2>{formatAmount(summary.total_amount)}</h2>
                    </div>

                </div>


                <div className="fees-summary-card">

                    <div className="fees-summary-icon green">
                        <Wallet size={21} />
                    </div>

                    <div>
                        <span>Collected Amount</span>
                        <h2>{formatAmount(summary.paid_amount)}</h2>
                    </div>

                </div>


                <div className="fees-summary-card">

                    <div className="fees-summary-icon orange">
                        <CircleAlert size={21} />
                    </div>

                    <div>
                        <span>Remaining Amount</span>
                        <h2>{formatAmount(summary.remaining_amount)}</h2>
                    </div>

                </div>

            </div>


            {/* FILTERS */}

            <div className="fees-filter-panel">

                <div className="fees-search-box">

                    <Search size={18} />

                    <input
                        type="text"
                        placeholder="Search student, email, course or receipt number..."
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                    />

                </div>


                <select
                    value={courseFilter}
                    onChange={(e) => setCourseFilter(e.target.value)}
                >
                    <option value="">All Courses</option>

                    {courses.map((course) => (

                        <option key={course.id} value={course.id}>
                            {course.name}
                        </option>

                    ))}

                </select>


                <select
                    value={sortBy}
                    onChange={(e) => setSortBy(e.target.value)}
                >
                    <option value="newest">Newest to Oldest</option>
                    <option value="oldest">Oldest to Newest</option>
                    <option value="amount_high">Amount: Highest to Lowest</option>
                    <option value="amount_low">Amount: Lowest to Highest</option>
                    <option value="name_az">Student Name: A–Z</option>
                    <option value="name_za">Student Name: Z–A</option>
                </select>

            </div>


            {/* ERROR */}

            {error && (

                <div className="fees-error">
                    {error}
                </div>

            )}

            {receiptError && (
                <div className="fees-error">
                    {receiptError}
                    <button
                        type="button"
                        onClick={() => setReceiptError("")}
                        aria-label="Dismiss receipt error"
                    >
                        <X size={15} />
                    </button>
                </div>
            )}


            {/* FEE TABLE */}

            <div className="fees-table-card">

                <div className="fees-table-heading">

                    <div>
                        <h2>Student Fee Records</h2>
                        <p>
                            Showing {filteredFees.length} records
                        </p>
                    </div>

                    <Receipt size={22} />

                </div>


                {loading ? (

                    <div className="fees-empty-state">
                        Loading fee records...
                    </div>

                ) : filteredFees.length === 0 ? (

                    <div className="fees-empty-state">
                        No fee records found.
                    </div>

                ) : (

                    <div className="fees-table-wrapper">

                        <table className="fees-table">

                            <thead>
                                <tr>
                                    <th>Student</th>
                                    <th>Course</th>
                                    <th>Total Fees</th>
                                    <th>Paid</th>
                                    <th>Remaining</th>
                                    <th>Due Date</th>
                                    <th>Status</th>
                                    <th>Installments</th>
                                </tr>
                            </thead>


                            <tbody>

                                {filteredFees.map((fee) => (

                                    <Fragment key={fee.id}>

                                        <tr>

                                            <td>
                                                <div className="fees-student-info">

                                                    <strong>
                                                        {fee.student?.name || "—"}
                                                    </strong>

                                                    <span>
                                                        {fee.student?.email || "—"}
                                                    </span>

                                                </div>
                                            </td>


                                            <td>
                                                {fee.course?.name || "—"}
                                            </td>


                                            <td className="fees-amount">
                                                {formatAmount(fee.total_amount)}
                                            </td>


                                            <td className="fees-paid">
                                                {formatAmount(fee.paid_amount)}
                                            </td>


                                            <td className="fees-remaining">
                                                {formatAmount(fee.remaining_amount)}
                                            </td>


                                            <td>
                                                {formatDate(getFeeDueDate(fee))}
                                            </td>


                                            <td>
                                                <span
                                                    className={`fees-status ${getStatusClass(fee.status)}`}
                                                >
                                                    {fee.status}
                                                </span>
                                            </td>


                                            <td>

                                                <button
                                                    className="fees-installment-toggle"
                                                    onClick={() => toggleInstallments(fee.id)}
                                                >

                                                    {expandedFee === fee.id ? (
                                                        <ChevronUp size={16} />
                                                    ) : (
                                                        <ChevronDown size={16} />
                                                    )}

                                                    View Installments

                                                </button>

                                            </td>

                                        </tr>


                                        {/* INSTALLMENT DETAILS */}

                                        {expandedFee === fee.id && (

                                            <tr>

                                                <td colSpan="8">

                                                    <div className="fees-installments-section">

                                                        <h3>
                                                            Installments - {fee.student?.name}
                                                        </h3>


                                                        {fee.installments?.length > 0 ? (

                                                            <div className="fees-installment-list">

                                                                {fee.installments
                                                                    .slice()
                                                                    .sort(
                                                                        (a, b) =>
                                                                            a.semester_number - b.semester_number
                                                                    )
                                                                    .map((installment) => (

                                                                        <div
                                                                            className="fees-installment-card"
                                                                            key={installment.id}
                                                                        >

                                                                            <div>
                                                                                <span>Semester</span>
                                                                                <strong>
                                                                                    {installment.semester_number}
                                                                                </strong>
                                                                            </div>


                                                                            <div>
                                                                                <span>Amount</span>
                                                                                <strong>
                                                                                    {formatAmount(installment.amount)}
                                                                                </strong>
                                                                            </div>


                                                                            <div>
                                                                                <span>Paid</span>
                                                                                <strong className="fees-paid">
                                                                                    {formatAmount(installment.paid_amount)}
                                                                                </strong>
                                                                            </div>


                                                                            <div>
                                                                                <span>Remaining</span>
                                                                                <strong className="fees-remaining">
                                                                                    {formatAmount(installment.remaining_amount)}
                                                                                </strong>
                                                                            </div>


                                                                            <div>
                                                                                <span>Due Date</span>
                                                                                <strong>
                                                                                    {formatDate(installment.due_date)}
                                                                                </strong>
                                                                            </div>


                                                                            <div>
                                                                                <span>Status</span>

                                                                                <span
                                                                                    className={`fees-status ${getStatusClass(installment.status)}`}
                                                                                >
                                                                                    {installment.status}
                                                                                </span>
                                                                            </div>


                                                                            <div>

                                                                                {installment.remaining_amount > 0 ? (

                                                                                    <button
                                                                                        className="fees-pay-btn"
                                                                                        onClick={() =>
                                                                                            openPaymentModal(fee, installment)
                                                                                        }
                                                                                    >
                                                                                        <CreditCard size={15} />
                                                                                        Pay Installment
                                                                                    </button>

                                                                                ) : (

                                                                                    <span className="fees-fully-paid">
                                                                                        <CheckCircle size={15} />
                                                                                        Completed
                                                                                    </span>

                                                                                )}

                                                                            </div>

                                                                        </div>

                                                                    ))}

                                                            </div>

                                                        ) : (

                                                            <p className="fees-no-installments">
                                                                No installments found for this student.
                                                            </p>

                                                        )}


                                                        {/* PAYMENT HISTORY */}

                                                        <div className="fees-payment-history">

                                                            <h3>Payment History</h3>

                                                            {fee.payments?.length > 0 ? (

                                                                <div className="fees-table-wrapper">

                                                                    <table className="fees-table">

                                                                        <thead>
                                                                            <tr>
                                                                                <th>Receipt Type</th>
                                                                                <th>Amount</th>
                                                                                <th>Mode</th>
                                                                                <th>Reference</th>
                                                                                <th>Payment Date</th>
                                                                                <th>Remarks</th>
                                                                                <th>Receipt</th>
                                                                            </tr>
                                                                        </thead>


                                                                        <tbody>

                                                                            {fee.payments.map((payment) => (

                                                                                <tr key={payment.id}>

                                                                                    <td>
                                                                                        {payment.installment_id == null
                                                                                            ? "Admission"
                                                                                            : "Installment"}
                                                                                    </td>

                                                                                    <td className="fees-paid">
                                                                                        {formatAmount(payment.amount)}
                                                                                    </td>

                                                                                    <td>
                                                                                        {payment.payment_mode}
                                                                                    </td>

                                                                                    <td>
                                                                                        {payment.transaction_reference || "—"}
                                                                                    </td>

                                                                                    <td>
                                                                                        {formatDate(payment.payment_date)}
                                                                                    </td>

                                                                                    <td>
                                                                                        {payment.remarks || "—"}
                                                                                    </td>

                                                                                    <td>
                                                                                        <div className="fees-receipt-actions">
                                                                                            <button
                                                                                                type="button"
                                                                                                className="fees-receipt-btn fees-receipt-print"
                                                                                                onClick={() => handleReceipt(payment.id, "print")}
                                                                                                disabled={receiptLoadingId === payment.id}
                                                                                                title="Open and print this receipt"
                                                                                                aria-label={`Print receipt ${payment.id}`}
                                                                                            >
                                                                                                <Printer size={15} />
                                                                                                <span>Print</span>
                                                                                            </button>

                                                                                            <button
                                                                                                type="button"
                                                                                                className="fees-receipt-btn fees-receipt-download"
                                                                                                onClick={() => handleReceipt(payment.id, "download")}
                                                                                                disabled={receiptLoadingId === payment.id}
                                                                                                title="Download PDF receipt"
                                                                                                aria-label={`Download receipt ${payment.id}`}
                                                                                            >
                                                                                                <Download size={15} />
                                                                                                <span>PDF</span>
                                                                                            </button>
                                                                                        </div>
                                                                                        {receiptLoadingId === payment.id && (
                                                                                            <small className="fees-receipt-loading">
                                                                                                <span className="fees-receipt-spinner" />
                                                                                                Preparing receipt...
                                                                                            </small>
                                                                                        )}
                                                                                    </td>

                                                                                </tr>

                                                                            ))}

                                                                        </tbody>

                                                                    </table>

                                                                </div>

                                                            ) : (

                                                                <p className="fees-no-installments">
                                                                    No payments recorded yet.
                                                                </p>

                                                            )}

                                                        </div>

                                                    </div>

                                                </td>

                                            </tr>

                                        )}

                                    </Fragment>

                                ))}

                            </tbody>

                        </table>

                    </div>

                )}

            </div>


            {/* PAYMENT MODAL */}

            {selectedInstallment && (

                <div
                    className="fees-modal-overlay"
                    onClick={closePaymentModal}
                >

                    <div
                        className="fees-payment-modal"
                        onClick={(e) => e.stopPropagation()}
                    >

                        <div className="fees-modal-header">

                            <div>
                                <h2>Pay Installment</h2>
                                <p>
                                    {selectedInstallment.fee.student?.name}
                                </p>
                            </div>

                            <button
                                type="button"
                                onClick={closePaymentModal}
                                disabled={paymentLoading || retryPending}
                                aria-label="Close payment form"
                            >
                                <X size={21} />
                            </button>

                        </div>


                        <div className="fees-payment-info">

                            <div>
                                <span>Semester</span>
                                <strong>
                                    {selectedInstallment.installment.semester_number}
                                </strong>
                            </div>

                            <div>
                                <span>Installment Amount</span>
                                <strong>
                                    {formatAmount(selectedInstallment.installment.amount)}
                                </strong>
                            </div>

                            <div>
                                <span>Already Paid</span>
                                <strong>
                                    {formatAmount(selectedInstallment.installment.paid_amount)}
                                </strong>
                            </div>

                            <div>
                                <span>Remaining</span>
                                <strong className="fees-remaining">
                                    {formatAmount(selectedInstallment.installment.remaining_amount)}
                                </strong>
                            </div>

                        </div>


                        <form
                            className="fees-payment-form"
                            onSubmit={handlePaymentSubmit}
                        >

                            <label>
                                Payment Amount (₹)

                                <input
                                    type="number"
                                    name="amount"
                                    min="0.01"
                                    max={selectedInstallment.installment.remaining_amount}
                                    step="0.01"
                                    value={paymentForm.amount}
                                    onChange={handlePaymentChange}
                                    disabled={paymentLoading || retryPending}
                                    required
                                />

                            </label>


                            <label>
                                Payment Mode

                                <select
                                    name="payment_mode"
                                    value={paymentForm.payment_mode}
                                    onChange={handlePaymentChange}
                                    disabled={paymentLoading || retryPending}
                                    required
                                >
                                    <option value="Cash">Cash</option>
                                    <option value="UPI">UPI</option>
                                    <option value="Bank Transfer">Bank Transfer</option>
                                    <option value="Card">Card</option>
                                    <option value="Cheque">Cheque</option>
                                </select>

                            </label>


                            <label>
                                Transaction Reference
                                {paymentForm.payment_mode === "Cash"
                                    ? " (Optional)"
                                    : " *"}

                                <input
                                    type="text"
                                    name="transaction_reference"
                                    placeholder={
                                        paymentForm.payment_mode === "Cash"
                                            ? "Enter reference (optional)"
                                            : "Enter transaction ID or receipt number"
                                    }
                                    value={paymentForm.transaction_reference}
                                    onChange={handlePaymentChange}
                                    disabled={paymentLoading || retryPending}
                                    maxLength={150}
                                    required={paymentForm.payment_mode !== "Cash"}
                                />

                                <small>
                                    {paymentForm.payment_mode === "Cash"
                                        ? "Reference is optional for cash payments."
                                        : "Reference is required for this payment mode."}
                                </small>

                            </label>


                            <label>
                                Payment Date

                                <input
                                    type="date"
                                    name="payment_date"
                                    max={todayInIndia()}
                                    value={paymentForm.payment_date}
                                    onChange={handlePaymentChange}
                                    disabled={paymentLoading || retryPending}
                                    required
                                />

                            </label>


                            <label>
                                Remarks

                                <textarea
                                    name="remarks"
                                    placeholder="Optional remarks..."
                                    value={paymentForm.remarks}
                                    onChange={handlePaymentChange}
                                    disabled={paymentLoading || retryPending}
                                    rows="3"
                                    maxLength={255}
                                />

                            </label>


                            {paymentError && (

                                <div className="fees-payment-error">
                                    {paymentError}
                                </div>

                            )}


                            <div className="fees-modal-actions">

                                <button
                                    type="button"
                                    className="fees-cancel-btn"
                                    onClick={closePaymentModal}
                                    disabled={paymentLoading || retryPending}
                                >
                                    Cancel
                                </button>


                                <button
                                    type="submit"
                                    className="fees-submit-payment-btn"
                                    disabled={paymentLoading}
                                >

                                    <CreditCard size={17} />

                                    {paymentLoading
                                        ? "Processing..."
                                        : retryPending ? "Retry Same Payment" : "Confirm Payment"
                                    }

                                </button>

                            </div>

                        </form>

                    </div>

                </div>

            )}

        </div>

    );

}


export default Fees;
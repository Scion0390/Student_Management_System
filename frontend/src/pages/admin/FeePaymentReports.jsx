import { useCallback, useEffect, useMemo, useState } from "react";
import {
    CalendarDays,
    Download,
    FileSpreadsheet,
    FileText,
    RefreshCw,
    Search,
    Wallet,
    CreditCard,
    Banknote,
    Smartphone,
    Building2,
    Receipt
} from "lucide-react";

import API from "../../services/api";
import "./FeePaymentReports.css";

const PAYMENT_MODES = ["Cash", "UPI", "Card", "Bank Transfer", "Cheque"];

const formatCurrency = (value) =>
    new Intl.NumberFormat("en-IN", {
        style: "currency",
        currency: "INR",
        maximumFractionDigits: 2
    }).format(Number(value || 0));

const todayISO = () => {
    const now = new Date();
    const local = new Date(now.getTime() - now.getTimezoneOffset() * 60000);
    return local.toISOString().slice(0, 10);
};

const getMonthStart = () => {
    const today = todayISO();
    return `${today.slice(0, 7)}-01`;
};

const getYearStart = () => `${todayISO().slice(0, 4)}-01-01`;

function FeePaymentReports() {
    const [report, setReport] = useState({
        summary: { total_payments: 0, total_collected: 0, by_payment_mode: {} },
        payments: []
    });
    const [courses, setCourses] = useState([]);
    const [startDate, setStartDate] = useState(getMonthStart);
    const [endDate, setEndDate] = useState(todayISO);
    const [courseId, setCourseId] = useState("");
    const [paymentMode, setPaymentMode] = useState("");
    const [searchTerm, setSearchTerm] = useState("");
    const [loading, setLoading] = useState(false);
    const [exporting, setExporting] = useState("");
    const [error, setError] = useState("");
    const [preset, setPreset] = useState("month");

    const fetchCourses = useCallback(async () => {
        try {
            const response = await API.get("/courses/");
            const data = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];
            setCourses(data);
        } catch (err) {
            console.error("Unable to load courses:", err);
        }
    }, []);

    const fetchReport = useCallback(async () => {
        setLoading(true);
        setError("");

        try {
            const params = {};
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;
            if (courseId) params.course_id = Number(courseId);
            if (paymentMode) params.payment_mode = paymentMode;

            const response = await API.get("/fees/reports/summary", { params });
            setReport({
                summary: response.data?.summary || {
                    total_payments: 0,
                    total_collected: 0,
                    by_payment_mode: {}
                },
                payments: Array.isArray(response.data?.payments)
                    ? response.data.payments
                    : []
            });
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to load fee payment reports. Please try again."
            );
        } finally {
            setLoading(false);
        }
    }, [startDate, endDate, courseId, paymentMode]);

    useEffect(() => {
        fetchCourses();
    }, [fetchCourses]);

    useEffect(() => {
        fetchReport();
    }, [fetchReport]);

    const applyPreset = (value) => {
        const today = todayISO();
        setPreset(value);

        if (value === "today") {
            setStartDate(today);
            setEndDate(today);
        } else if (value === "month") {
            setStartDate(getMonthStart());
            setEndDate(today);
        } else if (value === "year") {
            setStartDate(getYearStart());
            setEndDate(today);
        } else if (value === "all") {
            setStartDate("");
            setEndDate("");
        } else {
            setPreset("custom");
        }
    };

    const filteredPayments = useMemo(() => {
        const query = searchTerm.trim().toLowerCase();
        if (!query) return report.payments;

        return report.payments.filter((payment) =>
            [
                payment.student_name,
                payment.student_email,
                payment.course_name,
                payment.receipt_number,
                payment.transaction_reference,
                payment.payment_mode
            ].some((value) => String(value || "").toLowerCase().includes(query))
        );
    }, [report.payments, searchTerm]);

    const exportReport = async (type) => {
        setExporting(type);
        setError("");

        try {
            const params = {};
            if (startDate) params.start_date = startDate;
            if (endDate) params.end_date = endDate;
            if (courseId) params.course_id = Number(courseId);
            if (paymentMode) params.payment_mode = paymentMode;

            const response = await API.get(`/fees/reports/${type}`, {
                params,
                responseType: "blob"
            });

            const mimeType = type === "pdf"
                ? "application/pdf"
                : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
            const extension = type === "pdf" ? "pdf" : "xlsx";
            const blob = new Blob([response.data], { type: mimeType });
            const url = window.URL.createObjectURL(blob);
            const link = document.createElement("a");

            link.href = url;
            link.download = `fee_payment_report_${todayISO()}.${extension}`;
            document.body.appendChild(link);
            link.click();
            link.remove();
            window.URL.revokeObjectURL(url);
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                `Unable to export ${type.toUpperCase()} report.`
            );
        } finally {
            setExporting("");
        }
    };

    const summary = report.summary || {};
    const modeTotals = summary.by_payment_mode || {};

    const modeCards = [
        { label: "Cash Collection", mode: "Cash", icon: Banknote },
        { label: "UPI Collection", mode: "UPI", icon: Smartphone },
        { label: "Card Collection", mode: "Card", icon: CreditCard },
        { label: "Bank Transfer", mode: "Bank Transfer", icon: Building2 },
        { label: "Cheque Collection", mode: "Cheque", icon: Receipt }
    ];

    return (
        <div className="fee-reports-page">
            <div className="fee-reports-heading">
                <div>
                    <h1>Fee Payment Reports</h1>
                    <p>Track collections, payment methods and student transactions.</p>
                </div>

                <div className="fee-report-export-actions">
                    <button
                        type="button"
                        className="fee-report-export-btn pdf"
                        onClick={() => exportReport("pdf")}
                        disabled={Boolean(exporting)}
                    >
                        <FileText size={17} />
                        {exporting === "pdf" ? "Preparing..." : "Export PDF"}
                    </button>
                    <button
                        type="button"
                        className="fee-report-export-btn excel"
                        onClick={() => exportReport("excel")}
                        disabled={Boolean(exporting)}
                    >
                        <FileSpreadsheet size={17} />
                        {exporting === "excel" ? "Preparing..." : "Export Excel"}
                    </button>
                </div>
            </div>

            <section className="fee-report-filter-panel">
                <div className="fee-report-filter-title">
                    <div>
                        <CalendarDays size={19} />
                        <h3>Report Filters</h3>
                    </div>
                    <button
                        type="button"
                        className="fee-report-refresh"
                        onClick={fetchReport}
                        disabled={loading}
                    >
                        <RefreshCw size={15} className={loading ? "spinning" : ""} />
                        Refresh
                    </button>
                </div>

                <div className="fee-report-presets">
                    {[
                        ["today", "Today"],
                        ["month", "This Month"],
                        ["year", "This Year"],
                        ["all", "All Time"],
                        ["custom", "Custom"]
                    ].map(([value, label]) => (
                        <button
                            type="button"
                            key={value}
                            className={preset === value ? "selected" : ""}
                            onClick={() => applyPreset(value)}
                        >
                            {label}
                        </button>
                    ))}
                </div>

                <div className="fee-report-filter-grid">
                    <label>
                        <span>Start Date</span>
                        <input
                            type="date"
                            value={startDate}
                            max={endDate || undefined}
                            onChange={(event) => {
                                setPreset("custom");
                                setStartDate(event.target.value);
                            }}
                        />
                    </label>

                    <label>
                        <span>End Date</span>
                        <input
                            type="date"
                            value={endDate}
                            min={startDate || undefined}
                            onChange={(event) => {
                                setPreset("custom");
                                setEndDate(event.target.value);
                            }}
                        />
                    </label>

                    <label>
                        <span>Course</span>
                        <select value={courseId} onChange={(event) => setCourseId(event.target.value)}>
                            <option value="">All Courses</option>
                            {courses.map((course) => (
                                <option key={course.id} value={course.id}>
                                    {course.name}
                                </option>
                            ))}
                        </select>
                    </label>

                    <label>
                        <span>Payment Mode</span>
                        <select value={paymentMode} onChange={(event) => setPaymentMode(event.target.value)}>
                            <option value="">All Payment Modes</option>
                            {PAYMENT_MODES.map((mode) => (
                                <option key={mode} value={mode}>{mode}</option>
                            ))}
                        </select>
                    </label>
                </div>
            </section>

            {error && <div className="fee-report-error">{error}</div>}

            <section className="fee-report-summary-grid">
                <div className="fee-report-summary-card total">
                    <div className="fee-report-summary-icon"><Wallet size={21} /></div>
                    <span>Total Collection</span>
                    <strong>{formatCurrency(summary.total_collected)}</strong>
                    <small>{Number(summary.total_payments || 0)} payment transactions</small>
                </div>

                {modeCards.map(({ label, mode, icon: Icon }) => (
                    <div className="fee-report-summary-card" key={mode}>
                        <div className="fee-report-summary-icon"><Icon size={20} /></div>
                        <span>{label}</span>
                        <strong>{formatCurrency(modeTotals[mode])}</strong>
                        <small>{mode}</small>
                    </div>
                ))}
            </section>

            <section className="fee-report-table-panel">
                <div className="fee-report-table-header">
                    <div>
                        <h3>Payment History</h3>
                        <p>{filteredPayments.length} transactions found</p>
                    </div>

                    <div className="fee-report-search">
                        <Search size={17} />
                        <input
                            type="search"
                            placeholder="Search student, course, receipt..."
                            value={searchTerm}
                            onChange={(event) => setSearchTerm(event.target.value)}
                        />
                    </div>
                </div>

                {loading ? (
                    <div className="fee-report-state">Loading payment report...</div>
                ) : filteredPayments.length === 0 ? (
                    <div className="fee-report-state">
                        <Wallet size={34} />
                        <strong>No payment records found</strong>
                        <span>Try changing the date range or filters.</span>
                    </div>
                ) : (
                    <div className="fee-report-table-wrap">
                        <table className="fee-report-table">
                            <thead>
                                <tr>
                                    <th>Date</th>
                                    <th>Receipt No.</th>
                                    <th>Student</th>
                                    <th>Course</th>
                                    <th>Type</th>
                                    <th>Amount</th>
                                    <th>Payment Mode</th>
                                    <th>Reference</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredPayments.map((payment) => (
                                    <tr key={payment.payment_id}>
                                        <td>{payment.payment_date || "—"}</td>
                                        <td><span className="fee-report-receipt">{payment.receipt_number || "—"}</span></td>
                                        <td>
                                            <strong>{payment.student_name || "—"}</strong>
                                            <small>{payment.student_email || ""}</small>
                                        </td>
                                        <td>{payment.course_name || "—"}</td>
                                        <td>
                                            <span className={`fee-report-type ${String(payment.payment_type || "").toLowerCase()}`}>
                                                {payment.payment_type || "—"}
                                            </span>
                                        </td>
                                        <td className="fee-report-amount">{formatCurrency(payment.amount)}</td>
                                        <td>{payment.payment_mode || "—"}</td>
                                        <td>{payment.transaction_reference || "—"}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </section>
        </div>
    );
}

export default FeePaymentReports;

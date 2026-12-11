import { useEffect, useState } from "react";
import { BookOpen, RefreshCw } from "lucide-react";
import API from "../../services/api";

function CourseSeats() {
    const [courses, setCourses] = useState([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");

    const fetchCourses = async () => {
        try {
            setLoading(true);
            setError("");

            const response = await API.get("/courses/");

            const data = Array.isArray(response.data)
                ? response.data
                : response.data?.data || [];

            setCourses(data);
        } catch (err) {
            setError(
                err.response?.data?.detail ||
                "Unable to load course seats."
            );
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchCourses();
    }, []);

    const activeCourses = courses.filter(
        (course) => course.is_active
    );

    return (
        <div className="courses-page">
            <div className="courses-header">
                <div>
                    <h2>Course Seats</h2>
                    <p>Check course capacity and available seats.</p>
                </div>

                <button
                    className="course-refresh-button"
                    onClick={fetchCourses}
                    title="Refresh"
                    disabled={loading}
                >
                    <RefreshCw size={18} />
                </button>
            </div>

            {error && (
                <div className="courses-error">{error}</div>
            )}

            {loading ? (
                <div className="courses-message">
                    Loading course seats...
                </div>
            ) : (
                <div className="courses-table-container">
                    {activeCourses.length > 0 ? (
                        <div className="courses-table-scroll">
                            <table className="courses-table">
                                <thead>
                                    <tr>
                                        <th>Course</th>
                                        <th>Code</th>
                                        <th>Total Seats</th>
                                        <th>Enrolled Students</th>
                                        <th>Available Seats</th>
                                        <th>Status</th>
                                    </tr>
                                </thead>

                                <tbody>
                                    {activeCourses.map((course) => (
                                        <tr key={course.id}>
                                            <td>
                                                <strong>{course.name}</strong>
                                            </td>

                                            <td>{course.code}</td>

                                            <td>{course.total_seats}</td>

                                            <td>{course.enrolled_students}</td>

                                            <td>
                                                <strong>
                                                    {course.available_seats}
                                                </strong>
                                            </td>

                                            <td>
                                                <span className="course-status active">
                                                    Active
                                                </span>
                                            </td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : (
                        <div className="courses-message">
                            <BookOpen size={35} />
                            <h3>No active courses</h3>
                            <p>There are currently no active courses.</p>
                        </div>
                    )}
                </div>
            )}
        </div>
    );
}

export default CourseSeats;
import Login from "./pages/auth/Login";
import AdminDashboard from "./pages/admin/AdminDashboard";
import TeacherDashboard from "./pages/teacher/TeacherDashboard";

function App() {
    const token = localStorage.getItem("access_token");
    const userData = localStorage.getItem("user");

    if (!token || !userData) {
        return <Login />;
    }

    let user;

    try {
        user = JSON.parse(userData);
    } catch {
        localStorage.removeItem("access_token");
        localStorage.removeItem("user");

        return <Login />;
    }

    switch (user.role) {
        case "admin":
            return <AdminDashboard />;

        case "teacher":
            return <TeacherDashboard />;

        case "headmaster":
            return <h1>Welcome to Head Master Dashboard</h1>;

        default:
            localStorage.removeItem("access_token");
            localStorage.removeItem("user");

            return <Login />;
    }
}

export default App;
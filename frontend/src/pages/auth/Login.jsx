import { useState } from "react";

import {
    GraduationCap,
    Mail,
    Lock,
    Eye,
    EyeOff,
    ShieldCheck,
    ArrowRight
} from "lucide-react";

import API from "../../services/api";
import "./Login.css";

function Login() {
    const [email, setEmail] = useState("");
    const [password, setPassword] = useState("");

    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState("");
    const [loading, setLoading] = useState(false);

    const handleLogin = async (e) => {
        e.preventDefault();

        setError("");

        if (!email || !password) {
            setError("Please enter your email and password.");
            return;
        }

        try {
            setLoading(true);

            const response = await API.post("/auth/login", {
                email: email.trim().toLowerCase(),
                password: password
            });

            const { access_token, user } = response.data;

            // Save authentication details
            localStorage.setItem("access_token", access_token);
            localStorage.setItem("user", JSON.stringify(user));

            // Refresh App to display the correct dashboard
            window.location.reload();

        } catch (err) {
            if (err.response) {
                setError(
                    err.response.data.detail || "Login failed. Please try again."
                );
            } else {
                setError("Unable to connect to the server. Please try again.");
            }
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="login-container">

            <div className="login-decoration login-decoration-one"></div>
            <div className="login-decoration login-decoration-two"></div>

            <div className="login-box">

                <div className="login-logo">
                    <GraduationCap size={38} />
                </div>

                <div className="login-header">
                    <h1>Welcome Back</h1>

                    <p>
                        Sign in to access your Student Management System.
                    </p>
                </div>

                <div className="login-security">
                    <ShieldCheck size={15} />
                    <span>Secure Login Portal</span>
                </div>

                <form onSubmit={handleLogin}>

                    <div className="login-field">
                        <label>Email Address</label>

                        <div className="login-input-wrapper">
                            <Mail size={18} />

                            <input
                                type="email"
                                placeholder="Enter your email"
                                value={email}
                                onChange={(e) => setEmail(e.target.value)}
                                required
                            />
                        </div>
                    </div>

                    <div className="login-field">
                        <label>Password</label>

                        <div className="login-input-wrapper">
                            <Lock size={18} />

                            <input
                                type={showPassword ? "text" : "password"}
                                placeholder="Enter your password"
                                value={password}
                                onChange={(e) => setPassword(e.target.value)}
                                required
                            />

                            <button
                                type="button"
                                className="password-toggle"
                                onClick={() => setShowPassword(!showPassword)}
                            >
                                {showPassword
                                    ? <EyeOff size={18} />
                                    : <Eye size={18} />
                                }
                            </button>
                        </div>
                    </div>

                    {error && (
                        <div className="login-error">
                            {error}
                        </div>
                    )}

                    <button
                        type="submit"
                        className="login-submit-btn"
                        disabled={loading}
                    >
                        {loading ? "Signing In..." : "Sign In"}

                        {!loading && <ArrowRight size={18} />}
                    </button>

                </form>

                <div className="login-footer">
                    <ShieldCheck size={14} />
                    <span>Student Management System</span>
                </div>

            </div>
        </div>
    );
}

export default Login;
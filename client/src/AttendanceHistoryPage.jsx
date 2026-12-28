
import { useEffect, useState } from "react";
import { api } from "./api";

function formatDate(value) {
  if (!value) return "Not recorded";

  const date = new Date(value);

  return Number.isNaN(date.getTime())
    ? "Invalid date"
    : date.toLocaleString();
}

export default function AttendanceHistoryPage({
  clubId,
  role,
}) {
  const [history, setHistory] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [selectedSessionId, setSelectedSessionId] =
    useState("");
  const [sessionAttendance, setSessionAttendance] =
    useState([]);
  const [loading, setLoading] = useState(true);
  const [sessionLoading, setSessionLoading] =
    useState(false);
  const [error, setError] = useState("");
  const [sessionError, setSessionError] = useState("");

  const canViewSession =
    role === "Club Admin" || role === "Coach";

  useEffect(() => {
    let cancelled = false;

    setHistory([]);
    setSessions([]);
    setSelectedSessionId("");
    setSessionAttendance([]);
    setError("");
    setSessionError("");
    setLoading(true);

    async function loadData() {
      try {
        const [historyData, sessionData] =
          await Promise.all([
            api("/api/training/attendance/history"),
            canViewSession
              ? api("/api/training")
              : Promise.resolve({ sessions: [] }),
          ]);

        if (cancelled) return;

        setHistory(historyData.attendance || []);
        setSessions(sessionData.sessions || []);
      } catch (err) {
        if (!cancelled) {
          setError(err.message);
        }
      } finally {
        if (!cancelled) {
          setLoading(false);
        }
      }
    }

    loadData();

    return () => {
      cancelled = true;
    };
  }, [clubId, canViewSession]);

  async function loadSessionAttendance() {
    if (!selectedSessionId) return;

    setSessionLoading(true);
    setSessionError("");
    setSessionAttendance([]);

    try {
      const data = await api(
        `/api/training/${selectedSessionId}/attendance`
      );

      setSessionAttendance(data.attendance || []);
    } catch (err) {
      setSessionError(err.message);
    } finally {
      setSessionLoading(false);
    }
  }

  return (
    <section>
      <h2>Attendance History</h2>

      <h3>My Attendance</h3>

      {loading && <p>Loading attendance history...</p>}
      {error && <p role="alert">{error}</p>}

      {!loading && !error && history.length === 0 && (
        <p>No attendance records found.</p>
      )}

      {!loading && history.length > 0 && (
        <table>
          <thead>
            <tr>
              <th>Training Session</th>
              <th>Status</th>
              <th>Method</th>
              <th>Check-In Time</th>
            </tr>
          </thead>

          <tbody>
            {history.map((record) => (
              <tr key={record._id}>
                <td>
                  {record.sessionId?.title ||
                    "Deleted session"}
                </td>
                <td>{record.status}</td>
                <td>{record.method || "Not specified"}</td>
                <td>{formatDate(record.checkedInAt)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {canViewSession && (
        <div>
          <h3>Session Attendance</h3>
          <p>
            View members who attended a training session.
          </p>

          <label htmlFor="attendance-session">
            Select training session
          </label>

          <select
            id="attendance-session"
            value={selectedSessionId}
            onChange={(event) => {
              setSelectedSessionId(event.target.value);
              setSessionAttendance([]);
              setSessionError("");
            }}
          >
            <option value="">Choose a session</option>

            {sessions.map((session) => (
              <option
                key={session._id}
                value={session._id}
              >
                {session.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={loadSessionAttendance}
            disabled={
              !selectedSessionId || sessionLoading
            }
          >
            {sessionLoading
              ? "Loading..."
              : "View Attendance"}
          </button>

          {sessionError && (
            <p role="alert">{sessionError}</p>
          )}

          {sessionAttendance.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Status</th>
                  <th>Method</th>
                  <th>Check-In Time</th>
                </tr>
              </thead>

              <tbody>
                {sessionAttendance.map((record) => (
                  <tr key={record._id}>
                    <td>
                      {record.userId?.name ||
                        "Unknown member"}
                    </td>
                    <td>{record.status}</td>
                    <td>
                      {record.method || "Not specified"}
                    </td>
                    <td>
                      {formatDate(record.checkedInAt)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}
    </section>
  );
}



import { useEffect, useState } from "react";
import { api } from "./api";

export default function CoachAssignmentPanel({ clubId }) {
  const [coaches, setCoaches] = useState([]);
  const [sessions, setSessions] = useState([]);
  const [sessionId, setSessionId] = useState("");
  const [coachId, setCoachId] = useState("");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function loadData() {
    setLoading(true);
    setError("");

    try {
      const [coachData, sessionData] = await Promise.all([
        api("/api/training/coaches"),
        api("/api/training"),
      ]);

      setCoaches(coachData.coaches || []);
      setSessions(sessionData.sessions || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    setSessionId("");
    setCoachId("");
    setMessage("");
    loadData();
  }, [clubId]);

  async function assignCoach(event) {
    event.preventDefault();

    if (!sessionId || !coachId) {
      setError("Select a session and a Coach.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      await api(`/api/training/${sessionId}/coach`, {
        method: "PATCH",
        body: JSON.stringify({ coachId }),
      });

      setMessage("Coach assigned successfully.");
      await loadData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return <p>Loading Coach assignments...</p>;
  }

  return (
    <section>
      <h2>Coach Assignment</h2>
      <p>Assign an eligible Coach to a training session.</p>

      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}

      {coaches.length === 0 && (
        <p>
          No active Coaches found in this club.
          A Club Admin must arrange a Coach membership first.
        </p>
      )}

      {sessions.length === 0 && (
        <p>
          No training sessions available.
          Create a training session first.
        </p>
      )}

      <form onSubmit={assignCoach}>
        <div>
          <label htmlFor="assignment-session">
            Training Session
          </label>

          <select
            id="assignment-session"
            value={sessionId}
            onChange={(e) => setSessionId(e.target.value)}
            required
          >
            <option value="">Select session</option>

            {sessions.map((session) => (
              <option key={session._id} value={session._id}>
                {session.title}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="assignment-coach">
            Available Coach
          </label>

          <select
            id="assignment-coach"
            value={coachId}
            onChange={(e) => setCoachId(e.target.value)}
            required
          >
            <option value="">Select Coach</option>

            {coaches.map((coach) => (
              <option key={coach._id} value={coach._id}>
                {coach.name} ({coach.email})
              </option>
            ))}
          </select>
        </div>

        <button
          type="submit"
          disabled={
            saving ||
            coaches.length === 0 ||
            sessions.length === 0
          }
        >
          {saving ? "Assigning..." : "Assign Coach"}
        </button>
      </form>

      <h3>Training Sessions</h3>

      {sessions.map((session) => {
        const assignedCoach = coaches.find(
          (coach) => coach._id === session.assignedCoachId
        );

        return (
          <article key={session._id}>
            <h4>{session.title}</h4>
            <p>Location: {session.location}</p>
            <p>
              Assigned Coach:{" "}
              {assignedCoach
                ? assignedCoach.name
                : session.assignedCoachId
                  ? "Assigned Coach unavailable"
                  : "Not assigned"}
            </p>
          </article>
        );
      })}
    </section>
  );
}

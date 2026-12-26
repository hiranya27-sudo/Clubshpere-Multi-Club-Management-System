
import { useEffect, useState } from "react";
import { api } from "./api";

export default function TrainingSchedulePage({ clubId, role }) {
  const [sessions, setSessions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);

  const [form, setForm] = useState({
    title: "",
    description: "",
    location: "",
    startTime: "",
    endTime: "",
  });

  const canManage =
    role === "Club Admin" || role === "Coach";

  // Retrieve training sessions for the active club.
  useEffect(() => {
    let cancelled = false;

    async function loadSessions() {
      setLoading(true);
      setError("");

      try {
        const data = await api("/api/training");

        if (!cancelled) {
          setSessions(data.sessions || []);
        }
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

    if (clubId) {
      loadSessions();
    }

    return () => {
      cancelled = true;
    };
  }, [clubId, refresh]);

  // Create a new training session.
  async function createSession(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    const start = new Date(form.startTime);
    const end = new Date(form.endTime);

    if (
      !Number.isFinite(start.getTime()) ||
      !Number.isFinite(end.getTime()) ||
      end <= start
    ) {
      setError("End time must be after start time.");
      return;
    }

    setSaving(true);

    try {
      await api("/api/training", {
        method: "POST",
        body: JSON.stringify({
          title: form.title,
          description: form.description,
          location: form.location,
          startTime: start.toISOString(),
          endTime: end.toISOString(),
        }),
      });

      setForm({
        title: "",
        description: "",
        location: "",
        startTime: "",
        endTime: "",
      });

      setMessage("Training session created successfully.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="training-page">
      <h2>Training Schedule</h2>

      <p>View training sessions for your selected club.</p>

      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}

      {canManage && (
        <section>
          <h3>Create Training Session</h3>

          <form onSubmit={createSession}>
            <div>
              <label>
                Session Title
                <input
                  type="text"
                  value={form.title}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      title: e.target.value,
                    })
                  }
                  required
                  maxLength={100}
                />
              </label>
            </div>

            <div>
              <label>
                Description
                <textarea
                  value={form.description}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      description: e.target.value,
                    })
                  }
                  maxLength={1000}
                />
              </label>
            </div>

            <div>
              <label>
                Location
                <input
                  type="text"
                  value={form.location}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      location: e.target.value,
                    })
                  }
                  required
                />
              </label>
            </div>

            <div>
              <label>
                Start Time
                <input
                  type="datetime-local"
                  value={form.startTime}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      startTime: e.target.value,
                    })
                  }
                  required
                />
              </label>
            </div>

            <div>
              <label>
                End Time
                <input
                  type="datetime-local"
                  value={form.endTime}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      endTime: e.target.value,
                    })
                  }
                  required
                />
              </label>
            </div>

            <button type="submit" disabled={saving}>
              {saving ? "Creating..." : "Create Session"}
            </button>
          </form>
        </section>
      )}

      <h3>Scheduled Training Sessions</h3>

      {loading ? (
        <p>Loading training sessions...</p>
      ) : sessions.length === 0 ? (
        <p>No training sessions scheduled yet.</p>
      ) : (
        <div className="training-list">
          {sessions.map((session) => (
            <article key={session._id}>
              <h4>{session.title}</h4>

              <p>{session.description}</p>

              <p>Location: {session.location}</p>

              <p>
                Start:{" "}
                {new Date(
                  session.startTime
                ).toLocaleString()}
              </p>

              <p>
                End:{" "}
                {new Date(
                  session.endTime
                ).toLocaleString()}
              </p>

              <hr />
            </article>
          ))}
        </div>
      )}
    </section>
  );
}

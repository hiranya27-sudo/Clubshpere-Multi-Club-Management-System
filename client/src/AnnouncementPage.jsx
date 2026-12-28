import { useEffect, useState } from "react";
import { api } from "./api";

const EMPTY_FORM = { title: "", body: "" };

// refreshKey changes when a live notification arrives, which reloads the list
export default function AnnouncementPage({ role, refreshKey }) {
  const [announcements, setAnnouncements] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const canManage = role === "Club Admin" || role === "Coach";

  async function load() {
    try {
      const data = await api("/api/announcements");
      setAnnouncements(data.announcements);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [refreshKey]);

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  async function save(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api(editingId ? `/api/announcements/${editingId}` : "/api/announcements", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify(form),
      });
      resetForm();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function remove(announcement) {
    if (!window.confirm(`Delete "${announcement.title}"?`)) return;
    setError("");
    try {
      await api(`/api/announcements/${announcement._id}`, { method: "DELETE" });
      if (editingId === announcement._id) resetForm();
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <h2>Announcements</h2>
      {error && <p role="alert">{error}</p>}

      {canManage && (
        <form onSubmit={save}>
          <label>
            Announcement title{" "}
            <input
              maxLength={150}
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              required
            />
          </label>{" "}
          <label>
            Announcement message{" "}
            <textarea
              maxLength={2000}
              value={form.body}
              onChange={(event) => setForm({ ...form, body: event.target.value })}
              required
            />
          </label>{" "}
          <button disabled={saving}>
            {editingId ? "Save announcement" : "Post announcement"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm}>
              Cancel
            </button>
          )}
        </form>
      )}

      {loading ? (
        <p>Loading announcements...</p>
      ) : announcements.length === 0 ? (
        <p>No announcements yet.</p>
      ) : (
        <ul>
          {announcements.map((announcement) => (
            <li key={announcement._id}>
              <strong>{announcement.title}</strong>
              <p style={{ whiteSpace: "pre-wrap" }}>{announcement.body}</p>
              <small>
                {announcement.createdBy?.name || "Unknown"},{" "}
                {new Date(announcement.createdAt).toLocaleString()}
              </small>
              {canManage && (
                <div>
                  <button
                    onClick={() => {
                      setEditingId(announcement._id);
                      setForm({ title: announcement.title, body: announcement.body });
                    }}
                  >
                    Edit
                  </button>
                  <button onClick={() => remove(announcement)}>Delete</button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

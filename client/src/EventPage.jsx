import { useEffect, useState } from "react";
import { api } from "./api";
import EventWorkflowPanel from "./EventWorkflowPanel";

const EMPTY_FORM = {
  title: "",
  description: "",
  location: "",
  startTime: "",
  endTime: "",
  categoriesText: "",
};

function toLocalDateTime(value) {
  const date = new Date(value);
  const localDate = new Date(
    date.getTime() - date.getTimezoneOffset() * 60000
  );

  return localDate.toISOString().slice(0, 16);
}

function parseCategories(value) {
  const categories = value
    .split(",")
    .map((category) => category.trim())
    .filter(Boolean);

  const normalized = categories.map((category) => category.toLowerCase());
  return new Set(normalized).size === categories.length ? categories : null;
}

export default function EventPage({ clubId, role }) {
  const [events, setEvents] = useState([]);
  const [selectedEvent, setSelectedEvent] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [detailsLoading, setDetailsLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [refresh, setRefresh] = useState(0);

  const canManage = role === "Club Admin" || role === "Coach";

  useEffect(() => {
    let cancelled = false;

    async function loadEvents() {
      setLoading(true);
      setError("");

      try {
        const data = await api("/api/events");
        if (!cancelled) {
          setEvents(data.events || []);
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
      loadEvents();
    }

    return () => {
      cancelled = true;
    };
  }, [clubId, refresh]);

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  async function viewEvent(eventId) {
    setError("");
    setMessage("");
    setSelectedEvent(null);
    resetForm();
    setDetailsLoading(true);

    try {
      const data = await api(`/api/events/${eventId}`);
      setSelectedEvent(data.event);
    } catch (err) {
      setError(err.message);
    } finally {
      setDetailsLoading(false);
    }
  }

  function startEditing(event) {
    setSelectedEvent(event);
    setEditingId(event._id);
    setForm({
      title: event.title,
      description: event.description || "",
      location: event.location,
      startTime: toLocalDateTime(event.startTime),
      endTime: toLocalDateTime(event.endTime),
      categoriesText: (event.categories || []).join(", "),
    });
    setError("");
    setMessage("");
  }

  async function saveEvent(event) {
    event.preventDefault();
    setError("");
    setMessage("");

    const start = new Date(form.startTime);
    const end = new Date(form.endTime);
    const categories = parseCategories(form.categoriesText);

    if (categories === null) {
      setError("Category names must be unique.");
      return;
    }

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
      const data = await api(
        editingId ? `/api/events/${editingId}` : "/api/events",
        {
          method: editingId ? "PATCH" : "POST",
          body: JSON.stringify({
            title: form.title,
            description: form.description,
            location: form.location,
            startTime: start.toISOString(),
            endTime: end.toISOString(),
            categories,
          }),
        }
      );

      setSelectedEvent(data.event);
      resetForm();
      setMessage(editingId ? "Event updated." : "Event created.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteEvent(event) {
    if (!window.confirm(`Delete "${event.title}"?`)) {
      return;
    }

    setError("");
    setMessage("");
    setSaving(true);

    try {
      await api(`/api/events/${event._id}`, { method: "DELETE" });
      setSelectedEvent(null);
      resetForm();
      setMessage("Event deleted.");
      setRefresh((value) => value + 1);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  return (
    <section>
      <h2>Events</h2>

      {message && <p role="status">{message}</p>}
      {error && <p role="alert">{error}</p>}

      {canManage && (
        <section>
          <h3>{editingId ? "Edit event" : "Create event"}</h3>

          <form onSubmit={saveEvent}>
            <div>
              <label>
                Title
                <input
                  value={form.title}
                  onChange={(event) =>
                    setForm({ ...form, title: event.target.value })
                  }
                  maxLength={100}
                  required
                />
              </label>
            </div>

            <div>
              <label>
                Description
                <textarea
                  value={form.description}
                  onChange={(event) =>
                    setForm({ ...form, description: event.target.value })
                  }
                  maxLength={1000}
                />
              </label>
            </div>

            <div>
              <label>
                Categories, separated by commas
                <input
                  value={form.categoriesText}
                  onChange={(event) =>
                    setForm({ ...form, categoriesText: event.target.value })
                  }
                  placeholder="Open, Under 18, Lightweight"
                />
              </label>
            </div>

            <div>
              <label>
                Location
                <input
                  value={form.location}
                  onChange={(event) =>
                    setForm({ ...form, location: event.target.value })
                  }
                  maxLength={200}
                  required
                />
              </label>
            </div>

            <div>
              <label>
                Start time
                <input
                  type="datetime-local"
                  value={form.startTime}
                  onChange={(event) =>
                    setForm({ ...form, startTime: event.target.value })
                  }
                  required
                />
              </label>
            </div>

            <div>
              <label>
                End time
                <input
                  type="datetime-local"
                  value={form.endTime}
                  onChange={(event) =>
                    setForm({ ...form, endTime: event.target.value })
                  }
                  required
                />
              </label>
            </div>

            <button type="submit" disabled={saving}>
              {saving
                ? "Saving..."
                : editingId
                  ? "Save changes"
                  : "Create event"}
            </button>

            {editingId && (
              <button type="button" onClick={resetForm} disabled={saving}>
                Cancel
              </button>
            )}
          </form>
        </section>
      )}

      <h3>Event listing</h3>

      {loading ? (
        <p>Loading events...</p>
      ) : events.length === 0 ? (
        <p>No events scheduled yet.</p>
      ) : (
        <ul>
          {events.map((event) => (
            <li key={event._id}>
              <strong>{event.title}</strong>
              {" — "}
              {new Date(event.startTime).toLocaleString()}
              <button type="button" onClick={() => viewEvent(event._id)}>
                View details
              </button>
            </li>
          ))}
        </ul>
      )}

      {detailsLoading && <p>Loading event details...</p>}

      {selectedEvent && (
        <article>
          <h3>{selectedEvent.title}</h3>
          <p>{selectedEvent.description || "No description provided."}</p>
          <p>Location: {selectedEvent.location}</p>
          <p>
            Categories:{" "}
            {(selectedEvent.categories || []).length
              ? selectedEvent.categories.join(", ")
              : "None"}
          </p>
          <p>Starts: {new Date(selectedEvent.startTime).toLocaleString()}</p>
          <p>Ends: {new Date(selectedEvent.endTime).toLocaleString()}</p>

          {canManage && (
            <>
              <button
                type="button"
                onClick={() => startEditing(selectedEvent)}
                disabled={saving}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => deleteEvent(selectedEvent)}
                disabled={saving}
              >
                Delete
              </button>
            </>
          )}

          <EventWorkflowPanel
            key={selectedEvent._id}
            event={selectedEvent}
            role={role}
          />
        </article>
      )}
    </section>
  );
}
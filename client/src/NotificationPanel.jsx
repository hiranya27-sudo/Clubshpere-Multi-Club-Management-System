import { useEffect, useState } from "react";
import { api } from "./api";

// refreshKey changes when the server sends a live notification
export default function NotificationPanel({ refreshKey }) {
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [error, setError] = useState("");

  async function load() {
    try {
      const data = await api("/api/notifications");
      setNotifications(data.notifications);
      setUnreadCount(data.unreadCount);
      setError("");
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, [refreshKey]);

  async function markRead(path) {
    try {
      await api(path, { method: "PATCH" });
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <h2 aria-live="polite">Notifications ({unreadCount} unread)</h2>
      {error && <p role="alert">{error}</p>}
      {unreadCount > 0 && (
        <button onClick={() => markRead("/api/notifications/read-all")}>
          Mark all as read
        </button>
      )}

      {notifications.length === 0 ? (
        <p>No notifications yet.</p>
      ) : (
        <ul>
          {notifications.map((item) => (
            <li key={item._id}>
              {item.read ? item.message : <strong>{item.message}</strong>}{" "}
              <small>
                {item.clubId?.name}, {new Date(item.createdAt).toLocaleString()}
              </small>{" "}
              {!item.read && (
                <button onClick={() => markRead(`/api/notifications/${item._id}/read`)}>
                  Mark as read
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

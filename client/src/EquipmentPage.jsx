import { useEffect, useState } from "react";
import { api } from "./api";
import AllocationPanel from "./AllocationPanel";

const EMPTY_FORM = { name: "", totalQuantity: 1, condition: "good" };

export default function EquipmentPage({ role }) {
  const [items, setItems] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // The server checks this too. Here it only hides buttons the user can't use.
  const canManage = role === "Club Admin" || role === "Equipment Manager";

  async function loadItems() {
    try {
      const data = await api("/api/equipment");
      setItems(data.equipment);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadItems();
  }, []);

  function resetForm() {
    setForm(EMPTY_FORM);
    setEditingId(null);
  }

  function startEdit(item) {
    setEditingId(item._id);
    setForm({
      name: item.name,
      totalQuantity: item.totalQuantity,
      condition: item.condition,
    });
  }

  async function saveItem(event) {
    event.preventDefault();
    setSaving(true);
    setError("");
    try {
      await api(editingId ? `/api/equipment/${editingId}` : "/api/equipment", {
        method: editingId ? "PATCH" : "POST",
        body: JSON.stringify({ ...form, totalQuantity: Number(form.totalQuantity) }),
      });
      resetForm();
      await loadItems();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  async function deleteItem(item) {
    if (!window.confirm(`Delete ${item.name}?`)) return;
    setError("");
    try {
      await api(`/api/equipment/${item._id}`, { method: "DELETE" });
      if (editingId === item._id) resetForm();
      await loadItems();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section>
      <h2>Equipment</h2>
      {error && <p role="alert">{error}</p>}

      {canManage && (
        <form onSubmit={saveItem}>
          <label>
            Name{" "}
            <input
              value={form.name}
              onChange={(event) => setForm({ ...form, name: event.target.value })}
              required
            />
          </label>{" "}
          <label>
            Quantity{" "}
            <input
              type="number"
              min="0"
              step="1"
              value={form.totalQuantity}
              onChange={(event) =>
                setForm({ ...form, totalQuantity: event.target.value })
              }
              required
            />
          </label>{" "}
          <label>
            Condition{" "}
            <select
              value={form.condition}
              onChange={(event) => setForm({ ...form, condition: event.target.value })}
            >
              <option value="good">Good</option>
              <option value="fair">Fair</option>
              <option value="damaged">Damaged</option>
            </select>
          </label>{" "}
          <button disabled={saving}>
            {saving ? "Saving..." : editingId ? "Save changes" : "Add equipment"}
          </button>
          {editingId && (
            <button type="button" onClick={resetForm}>
              Cancel
            </button>
          )}
        </form>
      )}

      {loading ? (
        <p>Loading equipment...</p>
      ) : items.length === 0 ? (
        <p>No equipment yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Name</th>
              <th>Total</th>
              <th>Available</th>
              <th>Condition</th>
              {canManage && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {items.map((item) => (
              <tr key={item._id}>
                <td>{item.name}</td>
                <td>{item.totalQuantity}</td>
                <td>{item.availableQuantity}</td>
                <td>{item.condition}</td>
                {canManage && (
                  <td>
                    <button onClick={() => startEdit(item)}>Edit</button>
                    <button onClick={() => deleteItem(item)}>Delete</button>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}

      <AllocationPanel
        items={items}
        canManage={canManage}
        onStockChange={loadItems}
      />
    </section>
  );
}

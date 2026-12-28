import { useEffect, useState } from "react";
import { api } from "./api";

const EMPTY_FORM = { equipmentId: "", userId: "", quantity: 1, dueDate: "" };
const NO_LOSS = { damagedQuantity: 0, lostQuantity: 0 };

// Today's date as YYYY-MM-DD in the user's own time zone
function today() {
  return new Date().toLocaleDateString("en-CA");
}

function statusText(allocation) {
  if (allocation.status === "allocated") {
    return allocation.dueDate.slice(0, 10) < today() ? "Overdue" : "On loan";
  }
  const problems = [];
  if (allocation.damagedQuantity) problems.push(`${allocation.damagedQuantity} damaged`);
  if (allocation.lostQuantity) problems.push(`${allocation.lostQuantity} lost`);
  return problems.length ? `Returned (${problems.join(", ")})` : "Returned";
}

export default function AllocationPanel({ items, canManage, onStockChange }) {
  const [allocations, setAllocations] = useState([]);
  const [borrowers, setBorrowers] = useState([]);
  const [form, setForm] = useState(EMPTY_FORM);
  const [returningId, setReturningId] = useState(null);
  const [loss, setLoss] = useState(NO_LOSS);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  async function load() {
    try {
      const data = await api("/api/allocations");
      setAllocations(data.allocations);
      if (canManage) {
        const people = await api("/api/allocations/borrowers");
        setBorrowers(people.borrowers);
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, [canManage]);

  // Sends a change, then reloads the loans and the stock numbers
  async function send(path, method, body, onDone) {
    setSaving(true);
    setError("");
    try {
      await api(path, { method, body: JSON.stringify(body) });
      onDone();
      await Promise.all([load(), onStockChange()]);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  }

  function checkOut(event) {
    event.preventDefault();
    send(
      "/api/allocations",
      "POST",
      { ...form, quantity: Number(form.quantity) },
      () => setForm(EMPTY_FORM)
    );
  }

  function confirmReturn(event) {
    event.preventDefault();
    send(
      `/api/allocations/${returningId}/return`,
      "PATCH",
      {
        damagedQuantity: Number(loss.damagedQuantity),
        lostQuantity: Number(loss.lostQuantity),
      },
      () => setReturningId(null)
    );
  }

  const returning = allocations.find((item) => item._id === returningId);

  return (
    <section>
      <h3>{canManage ? "Equipment loans" : "My equipment loans"}</h3>
      {error && <p role="alert">{error}</p>}

      {canManage && (
        <form onSubmit={checkOut}>
          <label>
            Item{" "}
            <select
              value={form.equipmentId}
              onChange={(event) => setForm({ ...form, equipmentId: event.target.value })}
              required
            >
              <option value="">Select item</option>
              {items.map((item) => (
                <option
                  key={item._id}
                  value={item._id}
                  disabled={item.availableQuantity === 0}
                >
                  {item.name} ({item.availableQuantity} available)
                </option>
              ))}
            </select>
          </label>{" "}
          <label>
            Member{" "}
            <select
              value={form.userId}
              onChange={(event) => setForm({ ...form, userId: event.target.value })}
              required
            >
              <option value="">Select member</option>
              {borrowers.map((person) => (
                <option key={person._id} value={person._id}>
                  {person.name}
                </option>
              ))}
            </select>
          </label>{" "}
          <label>
            How many{" "}
            <input
              type="number"
              min="1"
              step="1"
              value={form.quantity}
              onChange={(event) => setForm({ ...form, quantity: event.target.value })}
              required
            />
          </label>{" "}
          <label>
            Due date{" "}
            <input
              type="date"
              min={today()}
              value={form.dueDate}
              onChange={(event) => setForm({ ...form, dueDate: event.target.value })}
              required
            />
          </label>{" "}
          <button disabled={saving}>Check out</button>
        </form>
      )}

      {returning && (
        <form onSubmit={confirmReturn}>
          <p>
            Returning {returning.quantity} × {returning.equipmentId?.name}. Enter any
            that are damaged or lost.
          </p>
          <label>
            Damaged{" "}
            <input
              type="number"
              min="0"
              max={returning.quantity}
              value={loss.damagedQuantity}
              onChange={(event) => setLoss({ ...loss, damagedQuantity: event.target.value })}
              required
            />
          </label>{" "}
          <label>
            Lost{" "}
            <input
              type="number"
              min="0"
              max={returning.quantity}
              value={loss.lostQuantity}
              onChange={(event) => setLoss({ ...loss, lostQuantity: event.target.value })}
              required
            />
          </label>{" "}
          <button disabled={saving}>Confirm return</button>
          <button type="button" onClick={() => setReturningId(null)}>
            Cancel
          </button>
        </form>
      )}

      {loading ? (
        <p>Loading loans...</p>
      ) : allocations.length === 0 ? (
        <p>No equipment has been given out yet.</p>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Item</th>
              <th>Member</th>
              <th>Quantity</th>
              <th>Due</th>
              <th>Status</th>
              {canManage && <th>Actions</th>}
            </tr>
          </thead>
          <tbody>
            {allocations.map((allocation) => (
              <tr key={allocation._id}>
                <td>{allocation.equipmentId?.name || "Deleted item"}</td>
                <td>{allocation.userId?.name || "Unknown member"}</td>
                <td>{allocation.quantity}</td>
                <td>{allocation.dueDate.slice(0, 10)}</td>
                <td>{statusText(allocation)}</td>
                {canManage && (
                  <td>
                    {allocation.status === "allocated" && (
                      <button
                        onClick={() => {
                          setReturningId(allocation._id);
                          setLoss(NO_LOSS);
                        }}
                      >
                        Return
                      </button>
                    )}
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}

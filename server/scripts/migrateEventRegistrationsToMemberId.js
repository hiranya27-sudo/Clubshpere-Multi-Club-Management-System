import mongoose from "mongoose";
import { connectDatabase } from "../src/config/db.js";

const collectionName = "eventregistrations";

await connectDatabase();

try {
  const database = mongoose.connection.db;
  const collections = await database
    .listCollections({ name: collectionName })
    .toArray();

  if (collections.length === 0) {
    console.log("No event registrations found; no migration needed.");
  } else {
    const collection = database.collection(collectionName);
    const indexes = await collection.indexes();

    const legacyIndex = indexes.find(
      (index) =>
        index.unique &&
        index.key.eventId === 1 &&
        index.key.userId === 1
    );

    await collection.updateMany(
      {
        userId: { $exists: true },
        memberId: { $exists: false },
      },
      [{ $set: { memberId: "$userId" } }]
    );

    const missingMemberIds = await collection.countDocuments({
      $or: [{ memberId: { $exists: false } }, { memberId: null }],
    });

    if (missingMemberIds > 0) {
      throw new Error(
        `${missingMemberIds} event registration(s) have no member ID`
      );
    }

    await collection.createIndex(
      { eventId: 1, memberId: 1 },
      { unique: true }
    );

    if (legacyIndex) {
      await collection.dropIndex(legacyIndex.name);
    }

    await collection.updateMany(
      { userId: { $exists: true } },
      { $unset: { userId: "" } }
    );

    console.log("Event registration memberId migration completed.");
  }
} finally {
  await mongoose.disconnect();
}
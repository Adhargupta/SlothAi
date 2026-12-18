import mongoose from "mongoose";

// Minimal copy of the Auth service's User model, bound to this service's mongoose connection.
// Same model name => same "users" collection.
const userSchema = new mongoose.Schema(
    {
        credits: { type: Number, default: 50 },
    },
    { timestamps: true, strict: false }
);

export const User = mongoose.models.User || mongoose.model("User", userSchema);

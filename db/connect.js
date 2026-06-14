import mongoose from "mongoose";

function isSrvDnsError(error) {
  return error?.code === "ECONNREFUSED" && error?.syscall === "querySrv";
}

export async function connectWithFallback() {
  const primaryUri = process.env.MONGODB_URI;
  const fallbackUri = process.env.MONGODB_URI_FALLBACK;

  if (!primaryUri) {
    throw new Error("Missing MONGODB_URI in environment variables.");
  }

  try {
    await mongoose.connect(primaryUri);
    return { connectedWith: "MONGODB_URI" };
  } catch (primaryError) {
    if (isSrvDnsError(primaryError) && fallbackUri) {
      await mongoose.connect(fallbackUri);
      return { connectedWith: "MONGODB_URI_FALLBACK" };
    }

    if (isSrvDnsError(primaryError) && !fallbackUri) {
      const error = new Error(
        "SRV DNS lookup failed for MONGODB_URI. Add MONGODB_URI_FALLBACK with a standard mongodb:// URI from Atlas, or fix DNS/network settings.",
      );
      error.cause = primaryError;
      throw error;
    }

    throw primaryError;
  }
}
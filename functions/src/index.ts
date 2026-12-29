import { initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { defineString } from "firebase-functions/params";
import { HttpsError, onCall } from "firebase-functions/v2/https";

initializeApp();

// These are Firebase App IDs (1:<project-number>:android:<hash>), not package names.
// Configure all three with the registered Android Firebase apps before deployment.
const pickupAppId = defineString("PICKUP_FIREBASE_APP_ID");
const medtimeAppId = defineString("MEDTIME_FIREBASE_APP_ID");
const roadwaveAppId = defineString("ROADWAVE_FIREBASE_APP_ID");

const appForFirebaseAppId = (firebaseAppId: string): "pickup" | "medtime" | "roadwave" | null => {
  if (firebaseAppId === pickupAppId.value()) return "pickup";
  if (firebaseAppId === medtimeAppId.value()) return "medtime";
  if (firebaseAppId === roadwaveAppId.value()) return "roadwave";
  return null;
};

/**
 * Exchange a Vault-authenticated Firebase session plus verified Firebase App Check
 * attestation for a short-lived custom token scoped to exactly one app namespace.
 *
 * The callable runtime verifies the Firebase ID token and, with enforceAppCheck,
 * validates the App Check token before this handler runs. No service-account
 * credential is shipped to a client.
 */
export const mintAppScopedToken = onCall(
  { enforceAppCheck: true, maxInstances: 20 },
  async (request) => {
    if (!request.auth?.uid) {
      throw new HttpsError("unauthenticated", "Sign in with your Vault account first.");
    }
    const firebaseAppId = request.app?.appId;
    if (!firebaseAppId) {
      throw new HttpsError("failed-precondition", "A verified Firebase App Check token is required.");
    }
    const appId = appForFirebaseAppId(firebaseAppId);
    if (!appId) {
      throw new HttpsError("permission-denied", "This app is not registered for Vault sync.");
    }

    // Preserve the Vault account UID. The custom claim is the only app namespace
    // authorization signal consumed by Firestore and Storage security rules.
    const token = await getAuth().createCustomToken(request.auth.uid, { appId });
    return { token, appId };
  },
);

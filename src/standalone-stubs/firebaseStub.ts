export function initializeApp() {
  return {};
}
export function getApps() {
  return [];
}
export function getAuth() {
  return {
    signOut: async () => {},
  };
}
export function signInWithPopup() {
  return Promise.reject(new Error('โหมด GAS / Netlify เชื่อมต่อผ่าน Google Apps Script โดยตรง'));
}
export function onAuthStateChanged(_auth: unknown, cb: (user: null) => void) {
  try {
    cb(null);
  } catch {
    // ignore
  }
  return () => {};
}
export class GoogleAuthProvider {
  addScope() {}
  static credentialFromResult() {
    return null;
  }
}

export function getAuth() {
  return {
    signOut: async () => {},
  };
}

export class GoogleAuthProvider {
  addScope() {}
  static credentialFromResult() {
    return null;
  }
}

export function onAuthStateChanged(_auth: unknown, cb: (user: null) => void) {
  cb(null);
  return () => {};
}

export async function signInWithPopup() {
  throw new Error('โหมด GAS / Netlify ใช้สิทธิ์จาก Google Apps Script โดยตรง');
}

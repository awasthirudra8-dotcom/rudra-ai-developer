export function isValidEmailFormat(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

export function mapFirebaseAuthError(error: unknown, fallbackMessage: string): string {
  const err = error as { code?: string; message?: string } | null;
  const code = (err?.code || '').toLowerCase();
  const msg = (err?.message || '').toLowerCase();

  if (code === 'auth/email-already-in-use') {
    return 'इस Email से अकाउंट पहले से बना है। कृपया Login करें या दूसरा Email उपयोग करें।';
  }

  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/invalid-login-credentials' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Email या Password गलत है। कृपया दोबारा जाँचें या Forgot Password का उपयोग करें।';
  }

  if (code === 'auth/invalid-email' || code === 'auth/missing-email') {
    return 'कृपया एक मान्य (Valid) Email पता लिखें।';
  }

  if (code === 'auth/weak-password') {
    return 'Password कम से कम 6 अक्षर का होना चाहिए।';
  }

  if (code === 'auth/missing-password') {
    return 'कृपया अपना Password लिखें।';
  }

  if (code === 'auth/too-many-requests') {
    return 'बहुत अधिक प्रयास किए गए हैं। सुरक्षा के लिए कृपया कुछ मिनट बाद प्रयास करें या Password Reset करें।';
  }

  if (code === 'auth/user-disabled') {
    return 'यह अकाउंट अस्थायी रूप से निष्क्रिय (Disabled) कर दिया गया है।';
  }

  if (code === 'auth/operation-not-allowed') {
    return 'Firebase Console में Email/Password Sign-in विकल्प सक्षम नहीं है।';
  }

  if (code === 'auth/network-request-failed') {
    return 'इंटरनेट कनेक्शन में समस्या है। नेटवर्क जाँचकर दोबारा प्रयास करें।';
  }

  if (
    code === 'auth/invalid-api-key' ||
    code.includes('api-key-not-valid') ||
    msg.includes('api-key-not-valid')
  ) {
    return 'Firebase API Key अमान्य है। Settings > Secrets में VITE_FIREBASE_API_KEY जाँचें।';
  }

  return err?.message || fallbackMessage;
}

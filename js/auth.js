import { getAuth, signInWithEmailAndPassword, GoogleAuthProvider, signInWithPopup, createUserWithEmailAndPassword, signOut, sendPasswordResetEmail, onAuthStateChanged, updateProfile } from "firebase/auth";
import { getFirestore, doc, setDoc, serverTimestamp } from "firebase/firestore";
import { app } from "./firebase-config.js";

const auth = getAuth(app);
const db = getFirestore(app);
const authError = document.getElementById('authError');

function showMessage(message, type = 'error') {
  if (!authError) return;
  authError.textContent = message;
  authError.className = type === 'success' ? 'success-box' : 'error-box';
  authError.classList.remove('hidden');
}

function clearMessage() {
  if (!authError) return;
  authError.textContent = '';
  authError.classList.add('hidden');
}

function setButtonLoading(button, loading) {
  if (!button) return;
  const spinner = button.querySelector('.button-spinner');
  button.disabled = loading;
  if (spinner) {
    spinner.classList.toggle('hidden', !loading);
  }
}

export async function loginWithEmail(email, password) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function loginWithGoogle() {
  const provider = new GoogleAuthProvider();
  return signInWithPopup(auth, provider);
}

export async function registerUser(email, password, displayName, interests, bio) {
  const credential = await createUserWithEmailAndPassword(auth, email, password);
  if (credential.user) {
    await updateProfile(credential.user, { displayName });
    const userRef = doc(db, 'users', credential.user.uid);
    await setDoc(userRef, {
      displayName,
      email,
      bio: bio || '',
      interests: interests || [],
      photoURL: '',
      postCount: 0,
      badges: ['Beginner Writer'],
      createdAt: serverTimestamp(),
      role: 'writer'
    });
  }
  return credential;
}

export async function logoutUser() {
  return signOut(auth);
}

export async function resetPassword(email) {
  return sendPasswordResetEmail(auth, email);
}

const loginForm = document.getElementById('loginForm');
const registerForm = document.getElementById('registerForm');
const googleButton = document.getElementById('googleSignIn');
const forgotButton = document.getElementById('forgotPassword');

if (loginForm) {
  loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessage();
    const formData = new FormData(loginForm);
    const email = formData.get('email');
    const password = formData.get('password');
    const submitButton = loginForm.querySelector('.auth-button');

    if (!email || !password) {
      showMessage('Please enter both email and password.');
      return;
    }

    try {
      setButtonLoading(submitButton, true);
      await loginWithEmail(email, password);
      window.location.href = 'dashboard.html';
    } catch (error) {
      showMessage(error.message || 'Unable to sign in.');
    } finally {
      setButtonLoading(submitButton, false);
    }
  });
}

if (registerForm) {
  registerForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    clearMessage();
    const formData = new FormData(registerForm);
    const displayName = formData.get('displayName');
    const email = formData.get('email');
    const password = formData.get('password');
    const confirmPassword = formData.get('confirmPassword');
    const bio = formData.get('bio');
    const interests = registerForm.querySelectorAll('input[name="interest"]:checked');
    const termsAccepted = formData.get('terms');
    const submitButton = registerForm.querySelector('.auth-button');

    if (!displayName || !email || !password || !confirmPassword) {
      showMessage('Please complete all required fields.');
      return;
    }

    if (password !== confirmPassword) {
      showMessage('Passwords do not match.');
      return;
    }

    if (!termsAccepted) {
      showMessage('You must agree to the terms to continue.');
      return;
    }

    const selectedInterests = Array.from(interests).map((input) => input.value);

    try {
      setButtonLoading(submitButton, true);
      await registerUser(email, password, displayName, selectedInterests, bio || '');
      window.location.href = 'dashboard.html';
    } catch (error) {
      showMessage(error.message || 'Unable to create your account.');
    } finally {
      setButtonLoading(submitButton, false);
    }
  });
}

if (googleButton) {
  googleButton.addEventListener('click', async () => {
    clearMessage();
    setButtonLoading(googleButton, true);
    try {
      await loginWithGoogle();
      window.location.href = 'dashboard.html';
    } catch (error) {
      showMessage(error.message || 'Google sign-in failed.');
    } finally {
      setButtonLoading(googleButton, false);
    }
  });
}

if (forgotButton) {
  forgotButton.addEventListener('click', async (event) => {
    event.preventDefault();
    const email = prompt('Enter your email address to reset your password.');
    if (!email) {
      return;
    }

    clearMessage();
    try {
      await resetPassword(email);
      showMessage('Password reset email sent.', 'success');
    } catch (error) {
      showMessage(error.message || 'Unable to send password reset email.');
    }
  });
}

onAuthStateChanged(auth, (user) => {
  const path = window.location.pathname.split('/').pop();
  const protectedPages = ['dashboard.html', 'write.html', 'explore.html', 'profile.html', 'journal.html', 'certificate.html', 'challenges.html'];

  if (user) {
    if (path === 'login.html' || path === 'register.html' || path === '' || path === 'index.html') {
      window.location.href = 'dashboard.html';
    }
    return;
  }

  if (protectedPages.includes(path)) {
    window.location.href = 'login.html';
  }
});

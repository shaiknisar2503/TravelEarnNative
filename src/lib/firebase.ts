import { initializeApp, getApps } from 'firebase/app';
import { getAuth } from 'firebase/auth';
import { getFirestore } from 'firebase/firestore';

const firebaseConfig = {
  projectId: 'gen-lang-client-0129974147',
  appId: '1:153453053428:web:7b710c477741e636db65a1',
  apiKey: 'AIzaSyBn8wPF7Mc6NkoAfWPJbRyWnTGVuu79YQE',
  authDomain: 'gen-lang-client-0129974147.firebaseapp.com',
  storageBucket: 'gen-lang-client-0129974147.firebasestorage.app',
  messagingSenderId: '153453053428'
};

export const firebaseApp = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
export const auth = getAuth(firebaseApp);
export const db = getFirestore(firebaseApp, 'ai-studio-e1edd6a6-572b-4474-aa4b-e78057d21c78');

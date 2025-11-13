// ============ CONFIGURAÇÃO FIREBASE ============
// INSTRUÇÕES: Substitua com suas credenciais do Firebase Console

const FIREBASE_CONFIG = {
    apiKey: "AIzaSyD9zZ7xZ7xZ7xZ7xZ7xZ7xZ7xZ7xZ7xZ7",
    authDomain: "seu-projeto.firebaseapp.com",
    databaseURL: "https://seu-projeto.firebaseio.com",
    projectId: "seu-projeto",
    storageBucket: "seu-projeto.appspot.com",
    messagingSenderId: "123456789",
    appId: "1:123456789:web:abc123def456"
};

// ============ REGRAS FIRESTORE / REALTIME DB ============
/*
Cole estas regras no Firebase Console → Realtime Database → Regras:

{
  "rules": {
    "tasks": {
      ".read": "auth != null",
      ".write": "auth != null",
      "$uid": {
        ".write": "$uid === auth.uid || auth != null"
      }
    },
    "logs": {
      ".read": "auth != null",
      ".write": "auth != null"
    }
  }
}

AUTENTICAÇÃO:
1. No Firebase Console → Authentication
2. Ativar Email/Password e Google (se usar)
3. Copiar as credenciais para FIREBASE_CONFIG acima
*/

console.log('✅ firebase-config.js carregado');

// Firebase設定檔。只有這一個檔要改。
// 1. 到Firebase主控台：Project settings → General → Your apps → 妳的Web app → SDK setup and configuration → 選「Config」。
// 2. 複製那一段，從 const firebaseConfig = { 開始，到 }; 結束，貼在下面兩條虛線之間。
//    不要貼 import 開頭的那幾行。
// 3. 貼好後檢查裡面有 databaseURL 這一行。沒有的話，到Realtime Database頁面複製最上方的網址，自己加一行 databaseURL: "那個網址",
// 這些值本來就會出現在網頁裡，不是密碼；資料的安全靠資料庫規則。不需要傳給任何人。
// ---------- 貼在這下面 ----------

const firebaseConfig = {
  apiKey: "AIzaSyA66_u6ITtPr4kv_eNpsuTLyCHcl7lcwYA",
  authDomain: "sr-accelerator.firebaseapp.com",
  databaseURL: "https://sr-accelerator-default-rtdb.asia-southeast1.firebasedatabase.app",
  projectId: "sr-accelerator",
  storageBucket: "sr-accelerator.firebasestorage.app",
  messagingSenderId: "596412869652",
  appId: "1:596412869652:web:c6ac350f89548ea9770b01"
};
// ---------- 貼在這上面 ----------
window.FIREBASE_CONFIG = (typeof firebaseConfig !== "undefined") ? firebaseConfig : {};

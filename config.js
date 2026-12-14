// Публичные настройки проекта Firebase (не секрет: они видны в коде любой страницы, доступ решают правила базы).
// С ?mock страницы работают на локальной «базе» в браузере, без Firebase.
window.NNC_FIREBASE = {
  apiKey: 'AIzaSyAThPtPpu61loAGTigHY0ZT74Ldv7Gi_74',
  authDomain: 'nonamechart.firebaseapp.com',
  databaseURL: 'https://nonamechart-default-rtdb.europe-west1.firebasedatabase.app',
  projectId: 'nonamechart',
  storageBucket: 'nonamechart.firebasestorage.app',
  messagingSenderId: '194504337688',
  appId: '1:194504337688:web:5f8671d9f37ae6c657d66d',
};
// Адрес Apps Script для новой версии: вход судей, перенос в таблицу, действия очереди, обложки, звук.
window.NNC_EXEC = 'https://script.google.com/macros/s/AKfycbz42bca44y63-seRiknEo22DkQYHdCtYLWpf3LONQ8d__4y30BovUx0UQz-QUVjH3q6CQ/exec';   // ОТДЕЛЬНОЕ развертывание «Firebase» (старое /exec не трогаем)

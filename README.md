# Exam site setup (GitHub Pages + Firebase, free)

## ১. Firebase (console.firebase.google.com)
1. Add project (নতুন project, journal এর টা না)। Analytics off রাখলেও চলে।
2. Build > Authentication > Get started > Sign-in method: **Anonymous** আর **Google** দুটোই Enable।
3. Build > Firestore Database > Create database > location: asia-south1 > Production mode।
4. Firestore > Rules: `firestore.rules` এর সব লেখা paste করে **Publish**।
5. Project settings > Your apps > Web (</>) > app register করে config কপি করো, `config.js` এ বসাও।

Firebase Storage লাগবে না (ছবি ছোট করে Firestore এ রাখা হয়), তাই card ছাড়া Spark plan এ চলবে।

## ২. GitHub Pages
1. নতুন public repository (যেমন `exam`)।
2. Add file > Upload files: সব file upload করে Commit।
3. Settings > Pages > Deploy from a branch > `main` / root > Save।

## ৩. Domain (ready.bd)
1. GitHub repo > Settings > Pages > Custom domain এ তোমার domain লিখে Save।
2. ready.bd এর DNS panel এ:
   - subdomain হলে: CNAME → `<github-username>.github.io`
   - পুরো domain (যেমন name.pro.bd) হলে: A record 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
3. DNS ঠিক হতে ২৪ ঘণ্টা পর্যন্ত লাগতে পারে। তারপর **Enforce HTTPS** tick দাও।
4. Firebase > Authentication > Settings > Authorized domains > তোমার domain **Add** করো (না করলে admin login হবে না)।

## ব্যবহার
- ছাত্র: `https://তোমার-domain/`
- Admin: `https://তোমার-domain/admin.html`
- আগে ব্যাংকে প্রশ্ন (Import), তারপর "পরীক্ষা" tab থেকে পরীক্ষা বানাও।

## জেনে রাখো
- ছাত্রের পরিচয় ওই ফোনের browser এ থাকে। Browser data মুছলে বা অন্য ফোনে গেলে পুরনো ফলাফল সে দেখবে না (admin দেখবে)।
- PDF থেকে বাংলা লেখা বা equation ভেঙে আসতে পারে, Preview দেখে ঠিক করো। Scan করা PDF থেকে লেখা আসবে না।
- Equation: `$F = ma$` এভাবে লিখলে সুন্দর দেখাবে।

## Import format
Paste করার format Import tab এর বাক্সে দেখানো আছে। JSON হলে:
```json
[{"type":"mcq","text":"বলের একক?","options":["Joule","Newton"],"answer":"B","marks":1,"chapter":"বল","topic":"একক"},
 {"type":"broad","text":"নিউটনের দ্বিতীয় সূত্র ব্যাখ্যা করো।","marks":5}]
```
`answer` এ অক্ষর ("B") বা 0 থেকে গোনা নম্বর (1) দুটোই চলে।

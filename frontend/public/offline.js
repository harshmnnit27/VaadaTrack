let saved, prefs;
try {
  prefs = JSON.parse(localStorage.getItem('vt.reading'));
  saved = JSON.parse(localStorage.getItem('vt.public.recent'));
} catch {}
const words = {
  en:['You’re offline','Recent public promises saved on','Visit the homepage online to save recent promises.','Try again'],
  hi:['आप ऑफ़लाइन हैं','हाल के वादे सहेजे गए','वादे सहेजने के लिए ऑनलाइन मुखपृष्ठ खोलें।','फिर प्रयास करें'],
  bn:['আপনি অফলাইনে আছেন','প্রতিশ্রুতি সংরক্ষিত হয়েছে','সংরক্ষণ করতে অনলাইনে হোম পেজ খুলুন।','আবার চেষ্টা করুন'],
  ta:['இணைய இணைப்பு இல்லை','வாக்குறுதிகள் சேமிக்கப்பட்ட நாள்','சேமிக்க இணையத்தில் முகப்பைத் திறக்கவும்.','மீண்டும் முயலவும்']
};
const lang = Object.hasOwn(words,prefs?.lang) ? prefs.lang : 'en';
document.documentElement.lang = lang;
document.documentElement.style.fontSize = (prefs?.size || 100) + '%';
const [heading, label, empty, retry] = words[lang];
document.querySelector('#heading').textContent = heading;
document.querySelector('#retry').textContent = retry;
document.querySelector('#retry').href = location.pathname;
document.querySelector('#note').textContent = saved?.items?.length ? label+' '+new Date(saved.time).toLocaleString(lang+'-IN') : empty;
for (const item of saved?.items || []) {
  const row = document.createElement('article');
  row.textContent = item.title;
  const detail = document.createElement('small');
  detail.textContent = [item.party,item.election,item.status].filter(Boolean).join(' · ');
  row.append(detail);
  document.querySelector('main').append(row);
}
